import { createHash, randomBytes } from "node:crypto";
import { schedule } from "./flights.js";
import { timing } from "./timing.js";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const day = 86400000;
const idPattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;
const fields = [
  "externalId",
  "driver",
  "plate",
  "terminal",
  "lat",
  "lng",
  "vehicleClass",
  "vehicle",
  "flight",
  "travel",
  "walk",
  "buffer",
  "flightDate",
];
const stages = ["assigned", "driving", "arrived", "met"];
const passengerStages = [
  "waiting",
  "landed",
  "passport",
  "baggage",
  "collected",
  "walking",
  "arrived",
];

export function validPin(pin, terminal) {
  return (
    Number.isFinite(pin?.lat) &&
    Number.isFinite(pin.lng) &&
    pin.lat >= 36.891 &&
    pin.lat <= 36.922 &&
    pin.lng >= 30.79 &&
    pin.lng <= 30.819 &&
    ["T1", "T2"].includes(terminal) &&
    (terminal === "T2") === pin.lat < 36.907
  );
}
function normalize(input) {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).some((k) => !fields.includes(k))
  )
    throw Error("fields");
  const text = (key, max) => {
    const v = input[key] ?? "";
    if (typeof v !== "string" || v.length > max || /[\u0000-\u001f]/.test(v))
      throw Error(key);
    return v.trim();
  };
  const num = (key, fallback, min, max) => {
    if (input[key] == null || input[key] === "") return fallback;
    if (
      !["string", "number"].includes(typeof input[key]) ||
      !/^\d+$/.test(String(input[key]))
    )
      throw Error(key);
    const n = Number(input[key]);
    if (n < min || n > max) throw Error(key);
    return n;
  };
  const externalId = text("externalId", 80);
  if (!idPattern.test(externalId)) throw Error("externalId");
  const terminal = text("terminal", 2).toUpperCase(),
    driver = text("driver", 40),
    plate = text("plate", 15);
  if (!driver) throw Error("driver");
  if (!plate) throw Error("plate");
  const pin = { lat: Number(input.lat), lng: Number(input.lng) };
  if (
    !["lat", "lng"].every((k) =>
      ["number", "string"].includes(typeof input[k]),
    ) ||
    !validPin(pin, terminal)
  )
    throw Error("pin");
  const vehicleClass = text("vehicleClass", 12) || "van";
  if (!["van", "sedan", "suv"].includes(vehicleClass))
    throw Error("vehicleClass");
  const flightDate = text("flightDate", 10);
  if (flightDate && !/^\d{4}-\d\d-\d\d$/.test(flightDate))
    throw Error("flightDate");
  return {
    externalId,
    driver,
    plate,
    terminal,
    pin,
    vehicleClass,
    vehicle: text("vehicle", 40),
    flight: text("flight", 20).toUpperCase().replace(/\s/g, ""),
    travel: num("travel", 10, 1, 180),
    walk: num("walk", 4, 1, 45),
    buffer: num("buffer", 30, 0, 180),
    // Undefined keeps the request digest of clients that do not send a date.
    flightDate: flightDate || undefined,
  };
}
// Daily flights reuse their number. The board publishes Antalya time.
const localDate = (time) =>
  new Date(time + 3 * 3600000).toISOString().slice(0, 10);
export class Crm {
  constructor(store, source, addRoom) {
    this.store = store;
    this.db = store.db;
    this.now = store.now;
    this.source = source;
    this.addRoom = addRoom;
  }
  authorize(req) {
    const token = req.headers.authorization?.match(
      /^Bearer (ad_[a-f0-9]{64})$/,
    )?.[1];
    if (!token) return null;
    return this.db
      .prepare("SELECT desk FROM crm_keys WHERE hash=? AND expires>?")
      .get(digest(token), this.now())?.desk;
  }
  key(device, action, reply, approve = false) {
    if (!device.owner) return reply(403);
    const { desk } = device;
    if (action === "crmRevoke") {
      this.db.prepare("DELETE FROM crm_keys WHERE desk=?").run(desk);
      return reply(200, { enabled: false });
    }
    if (action === "crmIssue") {
      const key = "ad_" + randomBytes(32).toString("hex");
      // An account can always sign in again to revoke its key. A desk without one
      // cannot, so its key ends with the owner device.
      const expires = this.store.accounts.byDesk.get(desk)
        ? this.now() + 365 * day
        : this.db
            .prepare("SELECT expires FROM devices WHERE hash=?")
            .get(device.hash).expires;
      this.db
        .prepare(
          "INSERT OR REPLACE INTO crm_keys(desk,hash,expires,approve) VALUES(?,?,?,?)",
        )
        .run(desk, digest(key), expires, approve ? 1 : 0);
      return reply(200, { key, expires, approve: !!approve });
    }
    const row = this.db
      .prepare(
        "SELECT expires,approve FROM crm_keys WHERE desk=? AND expires>?",
      )
      .get(desk, this.now());
    return reply(200, {
      enabled: !!row,
      expires: row?.expires,
      approve: !!row?.approve,
    });
  }
  // Invitations grant the passenger or driver role. Only a request for one
  // transfer returns them, so lists and CSV exports never contain any.
  result(link, invites = false) {
    const room = this.store.rooms.get(link.room);
    const data = { externalId: link.external, transferId: link.room };
    if (link.closed)
      return {
        ...data,
        status: link.closed,
        verifiedAt: link.verified ?? null,
      };
    if (!room?.info || room.expires <= this.now())
      return { ...data, status: "expired" };
    const { driver, passenger } = room.people;
    const { flight, stale, checked } = room.info;
    const plan = timing(room.info, room.people, this.now());
    const invite = (role) =>
      room.keys[role] && "/#" + [link.room, room.keys[role], role].join(".");
    return {
      ...data,
      status: room.status,
      driver: driver.declined
        ? "declined"
        : !driver.stage && driver.acceptedAt != null
          ? "accepted"
          : stages[driver.stage],
      passenger: passengerStages[passenger.stage],
      acceptedAt: driver.acceptedAt ?? null,
      verifiedAt: driver.verifiedAt ?? null,
      flight: flight && {
        number: flight.number,
        terminal: flight.terminal,
        scheduled: flight.scheduled,
        eta: flight.eta,
        status: flight.status,
        belt: flight.belt,
        checked,
        stale: !!stale,
      },
      departAt: plan?.depart ?? null,
      pickupAt: plan?.pickup ?? null,
      invites:
        invites && room.status === "active"
          ? { passenger: invite("passenger"), driver: invite("driver") }
          : undefined,
    };
  }
  link(desk, external) {
    return this.db
      .prepare(
        "SELECT * FROM crm_links WHERE desk=? AND external=? AND expires>?",
      )
      .get(desk, external, this.now());
  }
  // Rooms whose flight should be refreshed before answering a status request.
  tracked(desk, external) {
    return [...this.store.rooms].filter(
      ([, r]) =>
        r.desk === desk &&
        r.externalId &&
        r.info?.flight?.id &&
        (external === undefined || r.externalId === external),
    );
  }
  // Once the driver is on the way the clinic has to call, not the CRM.
  cancel(desk, external, reply) {
    const link = this.link(desk, external);
    if (!link) return reply(404, { error: "not_found" });
    const room = this.store.rooms.get(link.room);
    if (!link.closed && room?.info) {
      if (room.people.driver.stage) return reply(409, { error: "in_progress" });
      const next = {
        ...room,
        outcome: "cancelled",
        status: "done",
        people: {},
        info: null,
        expires: this.now() + 300000,
      };
      this.store.save(link.room, next);
      Object.assign(room, next);
    }
    return reply(200, this.result(this.link(desk, external)));
  }
  list(desk, external, reply) {
    if (external !== undefined) {
      const row = this.link(desk, external);
      return row
        ? reply(200, this.result(row, true))
        : reply(404, { error: "not_found" });
    }
    const rows = this.db
      .prepare(
        "SELECT * FROM crm_links WHERE desk=? AND expires>? ORDER BY rowid DESC",
      )
      .all(desk, this.now());
    return reply(200, { rows: rows.map((r) => this.result(r)) });
  }
  async ingest(
    desk,
    inputs,
    authorized,
    reply,
    { preview = false, single = false } = {},
  ) {
    if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 50)
      return reply(400, { error: "rows" });
    // The clinic approves inside its CRM only if the desk allowed that key to.
    let approved = false;
    if (single && inputs[0] && Object.hasOwn(inputs[0], "approved")) {
      const { approved: wanted, ...rest } = inputs[0];
      if (typeof wanted !== "boolean")
        return reply(422, { error: "approved", row: 1 });
      inputs = [rest];
      approved =
        wanted &&
        !!this.db.prepare("SELECT approve FROM crm_keys WHERE desk=?").get(desk)
          ?.approve;
    }
    const rows = [],
      ids = new Set();
    for (const input of inputs) {
      try {
        const data = normalize(input);
        if (ids.has(data.externalId)) throw Error("duplicate");
        ids.add(data.externalId);
        rows.push({ data, hash: digest(JSON.stringify(data)) });
      } catch (error) {
        return reply(422, { error: error.message, row: rows.length + 1 });
      }
    }
    const lookup = this.db.prepare(
      "SELECT * FROM crm_links WHERE desk=? AND external=? AND expires>?",
    );
    const existing = (r) => lookup.get(desk, r.data.externalId, this.now());
    const flights = rows.some((r) => r.data.flight && !existing(r))
      ? await this.source()
      : null;
    if (!authorized()) return reply(403);
    // Not the same as a flight missing from the board. The CRM should retry.
    if (flights?.checked === null) return reply(503, { error: "board" });
    let count = 0;
    for (const [index, r] of rows.entries()) {
      const {
        externalId,
        flight,
        flightDate,
        terminal,
        buffer,
        travel,
        ...rest
      } = r.data;
      r.link = existing(r);
      if (r.link) {
        if (r.hash !== r.link.hash)
          return reply(409, { error: "conflict", row: index + 1 });
        continue;
      }
      let match = null;
      if (flight) {
        const matches =
          flights?.rows.filter(
            (f) =>
              f.number.toUpperCase().replace(/\s/g, "") === flight &&
              (!flightDate || localDate(f.scheduled) === flightDate),
          ) ?? [];
        if (matches.length === 1 && matches[0].terminal !== terminal)
          return reply(422, {
            error: "terminal",
            terminal: matches[0].terminal,
            row: index + 1,
          });
        if (matches.length !== 1 || !schedule(matches[0], buffer, travel))
          return reply(422, { error: "flight", row: index + 1 });
        match = matches[0];
      }
      count++;
      r.info = {
        ...rest,
        terminal,
        buffer,
        travel,
        flight: match,
        checked: match ? flights.checked : null,
        phone: "",
        note: "",
        demo: false,
        // The CRM received the invitations and sends them itself.
        linked: single || undefined,
      };
    }
    if (count && this.store.full(desk, count))
      return reply(429, { error: "capacity" });
    const stats = { created: count, skipped: rows.length - count };
    if (preview) return reply(200, stats);
    const added = [];
    this.db.exec("BEGIN");
    try {
      for (const r of rows) {
        if (r.link) continue;
        const { id } = this.addRoom(r.info, desk, r.data.externalId, approved);
        added.push(id);
        const expires = this.store.rooms.get(id).expires + day;
        this.db
          .prepare(
            "INSERT OR REPLACE INTO crm_links(desk,external,room,hash,closed,expires) VALUES(?,?,?,?,NULL,?)",
          )
          .run(desk, r.data.externalId, id, r.hash, expires);
        r.link = { room: id, external: r.data.externalId };
      }
      this.db.exec("COMMIT");
    } catch {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      for (const id of added) this.store.rooms.delete(id);
      return reply(500, { error: "write_failed" });
    }
    return single
      ? reply(count ? 201 : 200, this.result(rows[0].link, true))
      : reply(200, stats);
  }
}
