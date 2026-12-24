import { createHash, randomBytes } from "node:crypto";
import { schedule } from "./flights.js";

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
  };
}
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
  key(device, action, reply) {
    if (!device.owner) return reply(403);
    const { desk } = device;
    if (action === "crmRevoke") {
      this.db.prepare("DELETE FROM crm_keys WHERE desk=?").run(desk);
      return reply(200, { enabled: false });
    }
    if (action === "crmIssue") {
      const key = "ad_" + randomBytes(32).toString("hex");
      const { expires } = this.db
        .prepare("SELECT expires FROM devices WHERE hash=?")
        .get(device.hash);
      this.db
        .prepare("INSERT OR REPLACE INTO crm_keys VALUES(?,?,?)")
        .run(desk, digest(key), expires);
      return reply(200, { key, expires });
    }
    const row = this.db
      .prepare("SELECT expires FROM crm_keys WHERE desk=? AND expires>?")
      .get(desk, this.now());
    return reply(200, { enabled: !!row, expires: row?.expires });
  }
  result(link) {
    const room = this.store.rooms.get(link.room);
    const data = { externalId: link.external, transferId: link.room };
    if (link.closed) return { ...data, status: link.closed };
    if (!room?.info || room.expires <= this.now())
      return { ...data, status: "expired" };
    const { driver, passenger } = room.people;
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
    };
  }
  list(desk, external, reply) {
    if (external !== undefined) {
      const row = this.db
        .prepare(
          "SELECT * FROM crm_links WHERE desk=? AND external=? AND expires>?",
        )
        .get(desk, external, this.now());
      return row
        ? reply(200, this.result(row))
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
    let count = 0;
    for (const [index, r] of rows.entries()) {
      const { externalId, flight, terminal, buffer, travel, ...rest } = r.data;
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
            (f) => f.number.toUpperCase().replace(/\s/g, "") === flight,
          ) ?? [];
        if (
          matches.length !== 1 ||
          matches[0].terminal !== terminal ||
          !schedule(matches[0], buffer, travel)
        )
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
      };
    }
    if (this.store.rooms.size + count > 300)
      return reply(429, { error: "capacity" });
    const stats = { created: count, skipped: rows.length - count };
    if (preview) return reply(200, stats);
    const added = [];
    this.db.exec("BEGIN");
    try {
      for (const r of rows) {
        if (r.link) continue;
        const { id } = this.addRoom(r.info, desk, r.data.externalId);
        added.push(id);
        const expires = this.store.rooms.get(id).expires + day;
        this.db
          .prepare("INSERT OR REPLACE INTO crm_links VALUES(?,?,?,?,NULL,?)")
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
      ? reply(count ? 201 : 200, this.result(rows[0].link))
      : reply(200, stats);
  }
}
