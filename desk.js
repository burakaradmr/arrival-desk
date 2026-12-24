import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Accounts, network, validPassword } from "./accounts.js";

const week = 7 * 86400000;
const token = () => randomBytes(32).toString("hex");
const digest = (value) => createHash("sha256").update(value).digest("hex");

// With TRUST_PROXY=1 a proxy on this machine terminates HTTPS and must replace
// these headers. Requests from any other address cannot use them.
function connection(req) {
  const address = req.socket.remoteAddress;
  const proxied =
    process.env.TRUST_PROXY === "1" &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address);
  const header = (name) =>
    proxied ? req.headers[name]?.split(",").pop().trim() : undefined;
  return {
    ip: header("x-forwarded-for") || address,
    secure:
      !!req.socket.encrypted ||
      process.env.SECURE_COOKIE === "1" ||
      header("x-forwarded-proto") === "https",
  };
}

// Single server process per database. Room documents never include live fixes.
export class DeskStore {
  constructor(file, now, open) {
    this.now = now;
    this.open = open;
    if (file !== ":memory:")
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const db = (this.db = new DatabaseSync(file));
    db.exec(`
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS crm_keys(desk TEXT PRIMARY KEY,hash TEXT UNIQUE NOT NULL,expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS crm_links(desk TEXT NOT NULL,external TEXT NOT NULL,room TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,closed TEXT,expires INTEGER NOT NULL,PRIMARY KEY(desk,external));
      CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, body TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS devices(hash TEXT PRIMARY KEY, desk TEXT NOT NULL, name TEXT NOT NULL, owner INTEGER NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS pairing(hash TEXT PRIMARY KEY, desk TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL);
    `);
    const columns = (table) =>
      db
        .prepare("SELECT name FROM pragma_table_info(?)")
        .all(table)
        .map((c) => c.name);
    if (!columns("crm_keys").includes("approve"))
      db.exec(
        "ALTER TABLE crm_keys ADD COLUMN approve INTEGER NOT NULL DEFAULT 0",
      );
    if (!columns("crm_links").includes("verified"))
      db.exec("ALTER TABLE crm_links ADD COLUMN verified INTEGER");
    this.accounts = new Accounts(db, now);
    this.put = db.prepare("INSERT OR REPLACE INTO rooms VALUES(?,?,?)");
    this.drop = db.prepare("DELETE FROM rooms WHERE id=?");
    this.lookup = db.prepare(
      "SELECT desk,name,owner,expires FROM devices WHERE hash=? AND expires>?",
    );
    this.pending = new Map();
    this.attempts = new Map();
    this.sweep();
    this.rooms = new Map(
      db
        .prepare("SELECT id,body FROM rooms")
        .all()
        .map(({ id, body }) => [id, JSON.parse(body)]),
    );
  }
  save(id, room) {
    if (!room.desk) return;
    if (room.status === "done") {
      if (room.externalId) {
        this.db
          .prepare(
            "UPDATE crm_links SET closed=?,expires=?,verified=? WHERE room=? AND closed IS NULL",
          )
          .run(
            room.outcome ?? "closed",
            this.now() + 86400000,
            room.verifiedAt ?? null,
            id,
          );
      }
      this.drop.run(id);
      return;
    }
    const body = JSON.stringify(room, (k, v) =>
      k === "road" || (k === "pos" && !v?.demo) ? undefined : v,
    );
    this.put.run(id, body, room.expires);
    if (room.externalId)
      this.db
        .prepare(
          "UPDATE crm_links SET expires=? WHERE room=? AND closed IS NULL",
        )
        .run(room.expires + 86400000, id);
  }
  guest(req) {
    return network(connection(req).ip);
  }
  // One clinic must not be able to use up the capacity of the others, and
  // guests together leave room for 150 clinic transfers.
  full(desk, count, guest) {
    if (this.rooms.size + count > 300) return true;
    let own = count,
      guests = count;
    for (const room of this.rooms.values()) {
      if (!room.info) continue; // closed, kept briefly to tell the others
      if (desk ? room.desk === desk : room.guest === guest) own++;
      if (room.guest) guests++;
    }
    if (desk) return own > 100;
    return !!guest && (own > 24 || guests > 150);
  }
  // Opening the shared demo link again must keep working. Close the oldest
  // examples from the same address, never a transfer someone planned.
  recycle(guest, count) {
    for (const [id, room] of this.rooms) {
      if (!this.full(null, count, guest)) return;
      if (room.guest === guest && (room.info?.demo || !room.info))
        this.rooms.delete(id);
    }
  }
  sweep() {
    for (const table of [
      "rooms",
      "devices",
      "pairing",
      "crm_keys",
      "crm_links",
    ])
      this.db
        .prepare("DELETE FROM " + table + " WHERE expires<=?")
        .run(this.now());
    for (const [hash, until] of this.pending)
      if (until <= this.now()) this.pending.delete(hash);
    for (const [ip, a] of this.attempts)
      if (a.until <= this.now()) this.attempts.delete(ip);
    this.accounts.sweep();
  }
  cookieHash(req) {
    const value = req.headers.cookie?.match(
      /(?:^|;\s*)ad_device=([0-9a-f]{64})(?:;|$)/,
    )?.[1];
    return value ? digest(value) : null;
  }
  device(req) {
    const hash = this.cookieHash(req);
    if (!hash) return null;
    const row = this.lookup.get(hash, this.now());
    return row ? { ...row, hash } : null;
  }
  setCookie(req, res, val) {
    res.setHeader(
      "Set-Cookie",
      `ad_device=${val}; Path=/; Max-Age=${val ? week / 1000 : 0}; HttpOnly; SameSite=Strict${connection(req).secure ? "; Secure" : ""}`,
    );
  }
  // A desk used at least once a week stays signed in. Without an account its CRM
  // key lives as long as the owner device, so an abandoned desk cannot leave a
  // working key behind. Account keys have their own lifetime, see Crm.key.
  renew(device, req, res) {
    const expires = this.now() + week;
    if (device.expires > expires - 86400000) return;
    this.db
      .prepare("UPDATE devices SET expires=? WHERE hash=?")
      .run(expires, device.hash);
    if (device.owner && !this.accounts.byDesk.get(device.desk))
      this.db
        .prepare("UPDATE crm_keys SET expires=? WHERE desk=?")
        .run(expires, device.desk);
    this.setCookie(
      req,
      res,
      req.headers.cookie.match(/(?:^|;\s*)ad_device=([0-9a-f]{64})/)[1],
    );
  }
  profile(device) {
    if (!device) return null;
    const { desk, owner } = device;
    const account = this.accounts.byDesk.get(desk);
    const name = account?.name ?? device.name;
    const { count } = this.db
      .prepare("SELECT count(*) count FROM devices WHERE desk=? AND expires>?")
      .get(desk, this.now());
    return { id: desk, name, owner: !!owner, count, account: !!account };
  }
  async login(b, req, res, reply) {
    const { ip } = connection(req);
    const account = await this.accounts.check(b.login, b.password, ip);
    if (typeof account === "number") return reply(account);
    const value = token(),
      { desk, name } = account;
    this.db
      .prepare("DELETE FROM devices WHERE hash=?")
      .run(this.cookieHash(req) ?? "");
    this.db
      .prepare("INSERT INTO devices VALUES(?,?,?,1,?)")
      .run(digest(value), desk, name, this.now() + week);
    // Browsers that never signed out would otherwise pile up.
    this.db
      .prepare(
        "DELETE FROM devices WHERE desk=? AND hash NOT IN (SELECT hash FROM devices WHERE desk=? ORDER BY expires DESC, rowid DESC LIMIT 20)",
      )
      .run(desk, desk);
    this.setCookie(req, res, value);
    return reply(200, { ok: true });
  }
  async changePassword(b, device, req, reply) {
    const account = device?.owner && this.accounts.byDesk.get(device.desk);
    if (!account || device.desk !== b.deskId) return reply(403);
    if (!validPassword(b.next?.trim?.())) return reply(422);
    const { ip } = connection(req);
    const checked = await this.accounts.check(account.login, b.password, ip);
    if (typeof checked === "number") return reply(checked);
    await this.accounts.setPassword(account.login, b.next);
    this.db
      .prepare("DELETE FROM devices WHERE desk=? AND hash<>?")
      .run(device.desk, device.hash);
    this.db.prepare("DELETE FROM pairing WHERE desk=?").run(device.desk);
    return reply(200, { ok: true });
  }
  handle(b, req, res, reply) {
    const device = this.device(req),
      db = this.db;
    const cookie = (val) => this.setCookie(req, res, val);
    // Verify that this browser returns our HttpOnly cookie before consuming
    // a pairing code or replacing any existing clinic links.
    if (b.action === "deskPrepare") {
      if (device) return reply(409);
      if (this.pending.size >= 1000) return reply(429);
      const value = token();
      this.pending.set(digest(value), this.now() + 60000);
      cookie(value);
      return reply(200, { ok: true });
    }
    const hash = this.cookieHash(req);
    if (b.action === "deskCreate" || b.action === "deskJoin") {
      if (device) return reply(409);
      if (!(this.pending.get(hash) > this.now())) return reply(412);
      this.pending.delete(hash);
    }
    const connect = (desk, name, owner) =>
      db
        .prepare("INSERT INTO devices VALUES(?,?,?,?,?)")
        .run(hash, desk, name, owner, this.now() + week);
    if (b.action === "deskCreate") {
      if (!this.open) return reply(403);
      const name = typeof b.name === "string" ? b.name.trim() : "";
      if (
        !name ||
        name.length > 40 ||
        !Array.isArray(b.items) ||
        b.items.length > 24
      )
        return reply(400);
      if (db.prepare("SELECT count(*) n FROM devices").get().n >= 1000)
        return reply(429);
      const desk = token(),
        changed = new Map();
      for (const item of b.items) {
        const room = this.rooms.get(item?.id);
        if (room?.info && !room.desk && room.keys.clinic === item.key) {
          const updated = { ...room, desk, keys: { ...room.keys } };
          delete updated.keys.clinic;
          changed.set(item.id, updated);
        }
      }
      db.exec("BEGIN");
      try {
        for (const [id, r] of changed) this.save(id, r);
        connect(desk, name, 1);
        db.exec("COMMIT");
        for (const [id, r] of changed) this.rooms.set(id, r);
        return reply(200, { ok: true });
      } catch (e) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw e;
      }
    }
    if (b.action === "deskJoin") {
      const { ip } = connection(req),
        now = this.now();
      let a = this.attempts.get(ip);
      if (!a || a.until <= now)
        this.attempts.set(ip, (a = { count: 0, until: now + 60000 }));
      if (++a.count > 8) return reply(429);
      const code = String(b.code ?? "")
        .replace(/[\s-]/g, "")
        .toUpperCase();
      const entry = db
        .prepare(
          "SELECT p.desk,d.name FROM pairing p JOIN devices d ON p.desk=d.desk WHERE p.hash=? AND p.expires>? AND d.owner=1 AND d.expires>?",
        )
        .get(digest(code), now, now);
      if (!entry) return reply(403);
      db.prepare("DELETE FROM pairing WHERE desk=?").run(entry.desk);
      this.attempts.delete(ip);
      connect(entry.desk, entry.name, 0);
      return reply(200, { ok: true });
    }
    if (!device || device.desk !== b.deskId) return reply(403);
    if (b.action === "deskLeave") {
      db.prepare("DELETE FROM devices WHERE hash=?").run(device.hash);
      if (device.owner) {
        db.prepare("DELETE FROM pairing WHERE desk=?").run(device.desk);
        if (!this.accounts.byDesk.get(device.desk))
          db.prepare("DELETE FROM crm_keys WHERE desk=?").run(device.desk);
      }
      cookie("");
      return reply(200, { ok: true });
    }
    if (!device.owner) return reply(403);
    if (b.action === "deskPair") {
      if (this.profile(device).count >= 6) return reply(409);
      const code = randomBytes(6).toString("hex").toUpperCase();
      db.prepare("INSERT OR REPLACE INTO pairing VALUES(?,?,?)").run(
        digest(code),
        device.desk,
        this.now() + 300000,
      );
      return reply(200, { code });
    }
    if (b.action === "deskRevoke") {
      db.prepare("DELETE FROM pairing WHERE desk=?").run(device.desk);
      db.prepare("DELETE FROM devices WHERE desk=? AND hash<>?").run(
        device.desk,
        device.hash,
      );
      return reply(200, { ok: true });
    }
    return reply(400);
  }
}
