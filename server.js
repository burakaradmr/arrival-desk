import { Crm, validPin } from "./crm.js";
import { pickupCodes } from "./pickup.js";
import { DeskStore } from "./desk.js";
import { timing, dispatchRow } from "./timing.js";
import { board, schedule } from "./flights.js";
import { distance, route as findWay } from "./roads.js";
import http from "node:http";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const files = {
  "/fleet.webp": "public/fleet.webp",
  "/mark.svg": "public/mark.svg",
  "/inter-variable.woff2": "node_modules/inter-ui/variable/InterVariable.woff2",
  "/inter-license.txt": "node_modules/inter-ui/LICENSE.txt",
  "/openapi.json": "public/openapi.json",
  "/crm.js": "public/crm.js",
  "/csv.js": "node_modules/csv-parse/dist/umd/sync.js",
  "/swipe.js": "public/swipe.js",
  "/desk.js": "public/desk.js",
  "/ops.js": "public/ops.js",
  "/languages.js": "public/languages.js",
  "/": "public/index.html",
  "/sunum": "public/sunum.html",
  "/sunum.js": "public/sunum.js",
  "/sunum.css": "public/sunum.css",
  "/sunum-klinik.webp": "public/sunum-klinik.webp",
  "/sunum-hasta.webp": "public/sunum-hasta.webp",
  "/sunum-sofor.webp": "public/sunum-sofor.webp",
  "/app.js": "public/app.js",
  "/style.css": "public/style.css",
  "/airport.json": "public/airport.json",
  "/antalya.json": "public/antalya.json",
  "/antalya-minor.json": "public/antalya-minor.json",
  "/leaflet.js": "node_modules/leaflet/dist/leaflet.js",
  "/leaflet.css": "node_modules/leaflet/dist/leaflet.css",
};
for (const n of "plane-landing car-front copy locate-fixed flag check arrow-right users send navigation person-standing map-pin plus minus clock x globe share-2 lock".split(
  " ",
))
  files["/" + n + ".svg"] = "node_modules/lucide-static/icons/" + n + ".svg";
const roles = ["clinic", "passenger", "driver"];
const point = (p) =>
  Number.isFinite(p?.lat) &&
  Number.isFinite(p.lng) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lng) <= 180;
const clean = (x) => (typeof x === "string" ? x.trim().slice(0, 160) : "");
export function recordArrival(person, pin, time) {
  if (!person.arrived) {
    delete person.near;
    delete person.arrivalTime;
    return;
  }
  if (person.arrivalTime !== undefined) return;
  person.arrivalTime = time;
  const p = person.pos;
  if (!p || p.demo || p.accuracy > 30 || time - p.time > 20000) return;
  const distance = Math.hypot(
    (pin.lat - p.lat) * 111195,
    (pin.lng - p.lng) * 88900,
  );
  person.near = distance + p.accuracy <= 60;
}
// Example drivers start in the city and drive the real roads. Their trip runs
// faster than real time, so a visitor sees the car reach the airport.
const demoStarts = {
  Deniz: { lat: 36.8535, lng: 30.757 },
  Ece: { lat: 36.8869, lng: 30.703 },
  Ada: { lat: 36.921, lng: 30.665 },
};
const demoSpeed = 10;
// Where an example passenger is after each reported stage: inside the terminal,
// then on foot to the meeting point.
const demoExit = { lat: 36.89865, lng: 30.8009 };
const demoWalk = [0, 0, 0.05, 0.15, 0.3, 0.6, 1];
function drive(r) {
  const d = r.people?.driver;
  if (!r.info?.demo || r.status !== "active" || !d || d.stage > 1) return;
  if (d.declined || d.arrived) return;
  const trip = findWay(demoStarts[r.info.driver] ?? demoStarts.Ece, r.info.pin);
  return { d, trip };
}
function moveDemo(r, time) {
  const p = r.people?.passenger;
  if (r.info?.demo && r.status === "active" && p && !p.arrived) {
    const f = demoWalk[p.stage];
    p.pos = {
      lat: demoExit.lat + (r.info.pin.lat - demoExit.lat) * f,
      lng: demoExit.lng + (r.info.pin.lng - demoExit.lng) * f,
      time,
      demo: true,
    };
  }
  const found = drive(r);
  if (!found) return;
  const { d, trip } = found;
  const done = d.stage
    ? Math.min(1, ((time - d.changed) * demoSpeed) / (trip.seconds * 1000))
    : 0;
  let left = trip.meters * done,
    at = trip.path.at(-1);
  for (let i = 1; i < trip.path.length; i++) {
    const [a, b] = [trip.path[i - 1], trip.path[i]].map(([lat, lng]) => ({
      lat,
      lng,
    }));
    const length = distance(a, b);
    if (left <= length) {
      const f = length ? left / length : 0;
      at = [a.lat + (b.lat - a.lat) * f, a.lng + (b.lng - a.lng) * f];
      break;
    }
    left -= length;
  }
  d.pos = { lat: at[0], lng: at[1], time, demo: true };
  d.road = {
    seconds: Math.round(trip.seconds * (1 - done)),
    meters: Math.round(trip.meters * (1 - done)),
    time,
  };
}
// The remaining way, thinned out because it is sent with every update.
function remainingPath(r) {
  const d = r.people?.driver;
  if (!d?.pos || !d.road || d.stage > 1) return undefined;
  const path = findWay(d.pos, r.info.pin)?.path;
  if (!path) return undefined;
  let last;
  return path
    .filter((p, i) => {
      const point = { lat: p[0], lng: p[1] };
      if (last && i < path.length - 1 && distance(last, point) < 25)
        return false;
      last = point;
      return true;
    })
    .map((p) => p.map((v) => Number(v.toFixed(5))));
}
function replacement(b) {
  const valid = (value, limit) =>
    typeof value === "string" &&
    value.length <= limit &&
    !/[\x00-\x1f]/.test(value);
  if (
    !valid(b.driver, 40) ||
    !b.driver.trim() ||
    !valid(b.plate, 15) ||
    !b.plate.trim() ||
    !valid(b.vehicle ?? "", 40) ||
    !["van", "sedan", "suv"].includes(b.vehicleClass) ||
    !Number.isInteger(b.travel) ||
    b.travel < 1 ||
    b.travel > 180 ||
    !valid(b.phone ?? "", 24)
  )
    return null;
  const phone = clean(b.phone).replace(/[ ()+-]/g, "");
  if (clean(b.phone) && !/^[1-9]\d{7,14}$/.test(phone)) return null;
  return {
    driver: clean(b.driver),
    plate: clean(b.plate),
    vehicle: clean(b.vehicle),
    vehicleClass: b.vehicleClass,
    travel: b.travel,
    phone,
  };
}
function syncFlight(r, data) {
  if (!r.info?.flight?.id) return;
  const before = JSON.stringify(r.info);
  const match = data.rows.filter((f) => f.id === r.info.flight.id);
  r.info.stale = match.length !== 1;
  if (!r.info.stale) {
    r.info.flight = match[0];
    r.info.checked = data.checked;
    r.expires = Math.max(r.expires, match[0].eta + 4 * 3600000);
  }
  return before !== JSON.stringify(r.info);
}
// open lets anyone plan transfers and create desks without an account. Only for
// local use. guests may try transfers in their own tab, without a desk or CRM.
export function create(
  now = Date.now,
  source = board,
  file = ":memory:",
  { open = false, guests = false } = {},
) {
  const store = new DeskStore(file, now, open),
    rooms = store.rooms;
  const codes = pickupCodes(now);
  const crm = new Crm(store, source, addRoom);
  function addRoom(info, desk, externalId, approved = false, guest) {
    const keys = Object.fromEntries(
      roles.map((role) => [role, randomBytes(24).toString("hex")]),
    );
    const id = randomBytes(6).toString("hex");
    if (desk) delete keys.clinic;
    const room = {
      keys,
      desk,
      guest,
      externalId,
      expires: Math.max(now(), info.flight?.eta || 0) + 4 * 3600000,
      people: { passenger: { stage: 0 }, driver: { stage: 0 } },
      status: approved ? "active" : "pending",
      info,
    };
    store.save(id, room);
    rooms.set(id, room);
    return { id, key: desk ? "desk" : keys.clinic };
  }
  function approve(r) {
    r.status = "active";
    moveDemo(r, now());
  }
  function dispatchDemo(desk, guest) {
    // Demo times and airport positions are fictional. Use the same state and
    // role links as normal transfers so the three views can be tested together.
    const time = now();
    return [
      ["Deniz", "van", "V-Class", "Frankfurt", 35],
      ["Ece", "sedan", "S-Class", "London", 8],
      ["Ada", "suv", "GLS", "Oslo", 2],
    ].map(([driver, vehicleClass, vehicle, city, elapsed], i) => {
      const eta = time - elapsed * 60000;
      const item = addRoom(
        {
          demo: true,
          pin: { lat: 36.90021, lng: 30.80166 },
          terminal: "T2",
          driver,
          vehicleClass,
          vehicle,
          plate: "07 DEMO " + (i + 1),
          phone: "",
          note: "",
          checked: null,
          buffer: 30,
          travel: 20,
          walk: 4,
          flight: {
            number: "DEMO 0" + (i + 1),
            city,
            terminal: "T2",
            eta,
            scheduled: eta,
            status: "Landed",
          },
        },
        desk,
        undefined,
        false,
        guest,
      );
      const room = rooms.get(item.id);
      if (i < 2) approve(room);
      if (i === 0) {
        const changed = time - 4 * 60000;
        Object.assign(room.people.passenger, {
          stage: 6,
          before: 5,
          changed,
          arrived: true,
          arrivalTime: changed,
          pos: { ...room.info.pin, time: changed, demo: true },
        });
      }
      store.save(item.id, room);
      return item;
    });
  }
  function sweep() {
    for (const [key, r] of rooms) {
      if (r.expires <= now()) {
        if (r.desk) store.drop.run(key);
        rooms.delete(key);
        continue;
      }
      // A driver behind the wheel loses signal or switches to navigation. Keep
      // the last place a little longer and show how old it is.
      for (const [role, a] of Object.entries(r.people)) {
        const keep = role === "driver" && !a.arrived ? 600000 : 60000;
        if (a.pos && !a.pos.demo && now() - a.pos.time > keep) {
          delete a.pos;
          delete a.road;
        }
      }
    }
  }
  const timer = setInterval(() => {
    sweep();
    store.sweep();
  }, 10000).unref();
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader(
      "Permissions-Policy",
      "geolocation=(self), camera=(), microphone=(), payment=()",
    );
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    );
    function reply(code, data = {}) {
      res.writeHead(code, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    }
    try {
      // Messaging apps may append their own query to a shared link.
      const path = req.url.split("?")[0];
      if (req.method === "GET" && Object.hasOwn(files, path)) {
        const f = files[path],
          data = await readFile(new URL(f, import.meta.url));
        // Safari refetches uncached icons after every render, so they flicker.
        if (/\.(woff2|svg)$|antalya/.test(f))
          res.setHeader("Cache-Control", "public, max-age=86400");
        res.writeHead(200, {
          "Content-Type": {
            html: "text/html; charset=utf-8",
            js: "text/javascript",
            css: "text/css",
            json: "application/json",
            svg: "image/svg+xml",
            webp: "image/webp",
            woff2: "font/woff2",
            txt: "text/plain; charset=utf-8",
          }[f.split(".").pop()],
        });
        return res.end(data);
      }
      const route = req.url.match(
        /^\/api\/v1\/transfers(?:\/([A-Za-z0-9][A-Za-z0-9_.-]{0,79}))?$/,
      );
      const target = route && crm.authorize(req);
      if (route) {
        if (!target) return reply(401, { error: "unauthorized" });
        sweep();
        if (req.method === "GET") {
          const tracked = crm.tracked(target, route[1]);
          if (tracked.length) {
            const data = await source();
            if (crm.authorize(req) !== target)
              return reply(401, { error: "unauthorized" });
            for (const [id, room] of tracked)
              if (rooms.get(id) === room && room.info && syncFlight(room, data))
                store.save(id, room);
          }
          return crm.list(target, route[1], reply);
        }
        if (req.method === "DELETE" && route[1])
          return crm.cancel(target, route[1], reply);
        if (req.method !== "POST" || route[1])
          return reply(405, { error: "method" });
      }
      if (req.method !== "POST" || (!route && req.url !== "/api"))
        return reply(404);
      if (
        req.headers["content-type"]?.split(";")[0].trim() !== "application/json"
      )
        return reply(415);
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > (route ? 4096 : 65536)) return reply(413);
      }
      if (req.headers["sec-fetch-site"] === "cross-site") return reply(403);
      const b = JSON.parse(raw);
      sweep();
      if (route)
        return await crm.ingest(
          target,
          [b],
          () => crm.authorize(req) === target,
          reply,
          { single: true },
        );
      if (!["crmPreview", "crmImport"].includes(b.action) && raw.length > 4096)
        return reply(413);
      if (b.action === "login") return await store.login(b, req, res, reply);
      if (b.action?.startsWith("desk")) return store.handle(b, req, res, reply);
      const device = store.device(req),
        desk = device?.desk;
      if (device) store.renew(device, req, res);
      if (b.action === "password")
        return await store.changePassword(b, device, req, reply);
      // Invited passengers and drivers have no account. Their actions below are
      // checked against the key in the invitation.
      if (
        !open &&
        !guests &&
        !device &&
        ["flights", "create", "dispatchDemo", "dispatch"].includes(b.action)
      )
        return reply(401);
      if (b.action === "flights") return reply(200, await source());
      const guest = !open && !device ? store.guest(req) : undefined;
      const authorized = () => !!desk && store.device(req)?.desk === desk;
      if (b.action?.startsWith("crm")) {
        if (!device || b.deskId !== desk) return reply(403);
        if (["crmIssue", "crmRevoke", "crmStatus"].includes(b.action))
          return crm.key(device, b.action, reply, b.approve === true);
        if (b.action === "crmExport") return crm.list(desk, undefined, reply);
        if (b.action === "crmPreview" || b.action === "crmImport")
          return await crm.ingest(desk, b.rows, authorized, reply, {
            preview: b.action === "crmPreview",
          });
        return reply(400);
      }
      if (
        ["dispatchDemo", "create"].includes(b.action) &&
        (b.deskId || undefined) !== desk
      )
        return reply(409);
      if (b.action === "dispatchDemo") {
        if (guest) store.recycle(guest, 3);
        if (store.full(desk, 3, guest)) return reply(429);
        return reply(201, { items: dispatchDemo(desk, guest) });
      }
      if (b.action === "dispatch") {
        if (!Array.isArray(b.items) || b.items.length > 24) return reply(400);
        const selected = new Map();
        if (desk) {
          for (const [id, r] of rooms)
            if (r.desk === desk && r.info) selected.set(id, r);
        } else
          for (const item of b.items) {
            const room = rooms.get(item?.id);
            if (room?.info && !room.desk && item.key === room.keys.clinic)
              selected.set(item.id, room);
          }
        if ([...selected.values()].some((room) => room.info.flight?.id)) {
          const data = await source();
          if (desk && !authorized()) return reply(403);
          for (const [id, room] of selected)
            if (
              rooms.get(id) === room &&
              room.expires > now() &&
              syncFlight(room, data)
            )
              store.save(id, room);
        }
        const checked = now(),
          rows = [];
        for (const [id, room] of selected) {
          moveDemo(room, checked);
          if (room.info && room.expires > checked && rooms.get(id) === room)
            rows.push({
              ...dispatchRow(id, room, checked),
              externalId: room.externalId,
            });
        }
        rows.sort(
          (a, b) =>
            Number(a.demo) - Number(b.demo) ||
            a.priority - b.priority ||
            (a.pickup ?? Infinity) - (b.pickup ?? Infinity),
        );
        return reply(200, {
          rows,
          checked,
          desk: store.profile(device),
          guest: !!guest,
        });
      }
      if (b.action === "create") {
        const walk = Number(b.walk ?? 4),
          buffer = Number(b.buffer ?? 30),
          travel = Number(b.travel ?? 10);
        const phone = clean(b.phone).replace(/[ ()+-]/g, "");
        if (
          !Number.isInteger(walk) ||
          walk < 1 ||
          walk > 45 ||
          !Number.isInteger(buffer) ||
          buffer < 0 ||
          buffer > 180 ||
          !Number.isInteger(travel) ||
          travel < 1 ||
          travel > 180 ||
          (phone && !/^[1-9]\d{7,14}$/.test(phone))
        )
          return reply(400);
        let flight = null,
          checked = null;
        if (b.demo === true) {
          if (b.terminal !== "T2") return reply(400);
          const scheduled = now() - 12 * 60000;
          flight = {
            number: "DEMO 03",
            city: "Frankfurt",
            terminal: "T2",
            eta: scheduled + 10 * 60000,
            scheduled,
            belt: "202",
            status: "Baggage On Belt",
          };
        } else if (b.flight) {
          const data = await source();
          const matches = data.rows.filter((f) => f.id === b.flight);
          if (
            matches.length !== 1 ||
            matches[0].terminal !== b.terminal ||
            !schedule(matches[0], buffer, travel)
          )
            return reply(409);
          flight = matches[0];
          checked = data.checked;
        }
        if (desk && !authorized()) return reply(403);
        if (store.full(desk, 1, guest)) return reply(429);
        if (!validPin(b.pin, b.terminal) || !clean(b.plate) || !clean(b.driver))
          return reply(400);
        return reply(
          201,
          addRoom(
            {
              pin: { lat: b.pin.lat, lng: b.pin.lng },
              vehicleClass: ["van", "sedan", "suv"].includes(b.vehicleClass)
                ? b.vehicleClass
                : "van",
              vehicle: clean(b.vehicle).slice(0, 40),
              phone,
              flight,
              checked,
              walk,
              buffer,
              travel,
              driver: clean(b.driver),
              plate: clean(b.plate),
              note: clean(b.note),
              terminal: b.terminal,
              demo: b.demo === true,
            },
            desk,
            undefined,
            false,
            guest,
          ),
        );
      }
      const r = rooms.get(b.id),
        role =
          r && b.key === "desk" && desk && r.desk === desk
            ? "clinic"
            : roles.find(
                (k) => r && typeof b.key === "string" && r.keys[k] === b.key,
              );
      if (!role) return reply(404);
      if (
        r.info?.flight?.id &&
        (b.action === "approve" || b.action === "read")
      ) {
        const data = await source();
        if (
          rooms.get(b.id) !== r ||
          (role === "driver" && r.keys.driver !== b.key) ||
          r.expires <= now() ||
          (role === "clinic" && r.desk && !authorized())
        )
          return reply(404);
        if (syncFlight(r, data)) store.save(b.id, r);
      }
      moveDemo(r, now());
      const conflict =
        r.info?.flight &&
        (r.info.flight.terminal !== r.info.terminal ||
          /cancel|divert/i.test(r.info.flight.status));
      const clinic = role === "clinic",
        active = r.status === "active",
        a = r.people[role];
      const verified = r.people.driver?.verifiedAt != null;
      if (verified) {
        const completing =
          role === "driver" && b.action === "step" && b.stage === 4;
        if (!completing && !["read", "finish", "stop"].includes(b.action))
          return reply(409);
      } else if (
        conflict &&
        ["accept", "step", "arrive", "approve", "estimate"].includes(b.action)
      )
        return reply(409);
      if (
        role === "driver" &&
        active &&
        ["accept", "step", "arrive"].includes(b.action)
      ) {
        if (b.revision != null && b.revision !== (a.revision ?? 0))
          return reply(409);
        if (b.action !== "accept" && !a.stage && a.acceptedAt == null)
          return reply(409);
      }
      switch (b.action) {
        case "decline": {
          if (role !== "driver" || !active) return reply(403);
          if (
            a.stage ||
            a.acceptedAt != null ||
            b.revision !== (a.revision ?? 0)
          )
            return reply(409);
          // Retire this link and discard every fix, estimate and contact field.
          const next = {
            ...r,
            keys: { ...r.keys },
            people: {
              ...r.people,
              driver: {
                stage: 0,
                declined: true,
                changed: now(),
                revision: b.revision + 1,
              },
            },
            info: { ...r.info, driver: "", plate: "", vehicle: "", phone: "" },
          };
          delete next.keys.driver;
          store.save(b.id, next);
          Object.assign(r, next);
          return reply(200, { role, status: "declined" });
        }
        case "reassign": {
          if (!clinic || !r.info) return reply(403);
          const driver = r.people.driver;
          if (
            driver.stage !== 0 ||
            b.status !== r.status ||
            b.revision !== (driver.revision ?? 0)
          )
            return reply(409);
          const fields = replacement(b);
          if (!fields) return reply(400);
          // Publish the replacement only after a successful desk write. Keep
          // the room identity for concurrent passenger reads, but rotate the driver key.
          const next = {
            ...r,
            keys: { ...r.keys, driver: randomBytes(24).toString("hex") },
            people: {
              ...r.people,
              driver: { stage: 0, revision: b.revision + 1 },
            },
            info: { ...r.info, ...fields, reassigned: active },
          };
          store.save(b.id, next);
          Object.assign(r, next);
          break;
        }
        case "accept":
          if (role !== "driver" || !active) return reply(403);
          if (a.acceptedAt != null || a.stage !== 0) return reply(409);
          a.acceptedAt = now();
          a.changed = a.acceptedAt;
          a.revision = (a.revision ?? 0) + 1;
          break;
        case "read":
          break;
        case "approve":
          if (!clinic || r.status !== "pending") return reply(403);
          if ((b.revision ?? 0) !== (r.people.driver.revision ?? 0))
            return reply(409);
          approve(r);
          break;
        case "estimate": {
          if (
            !active ||
            clinic ||
            a.arrived ||
            b.stage !== a.stage ||
            b.revision !== (a.revision ?? 0)
          )
            return reply(409);
          if (
            b.minutes !== null &&
            (!Number.isInteger(b.minutes) || b.minutes < 1 || b.minutes > 180)
          )
            return reply(400);
          a.revision = (a.revision ?? 0) + 1;
          if (b.minutes === null) {
            delete a.minutes;
            delete a.reported;
          } else {
            a.minutes = b.minutes;
            a.reported = now();
          }
          break;
        }
        case "step": {
          if (!active || clinic || r.people.driver.stage === 4)
            return reply(403);
          const target = b.stage;
          if (
            !Number.isInteger(target) ||
            target < 0 ||
            target > (role === "driver" ? 4 : 6) ||
            Math.abs(a.stage - target) !== 1
          )
            return reply(409);
          if (role === "driver" && target === 3) {
            if (b.revision !== (a.revision ?? 0)) return reply(409);
            const result = codes.verify(a, b.pickupCode);
            if (result !== 200) return reply(result);
            a.verifiedAt = now();
            delete a.pos;
            delete a.road;
            delete r.people.passenger.pos;
          }
          if (role === "driver" && target === 4) {
            r.outcome = "completed";
            r.verifiedAt = a.verifiedAt;
            r.status = "done";
            r.people = {};
            r.info = null;
            r.expires = now() + 300000;
            break;
          }
          if (target === (role === "driver" ? 2 : 6)) a.before = target - 1;
          a.stage = target;
          a.arrived = target >= (role === "driver" ? 2 : 6);
          a.changed = now();
          a.revision = (a.revision ?? 0) + 1;
          if (role === "passenger" || a.arrived) {
            delete a.minutes;
            delete a.reported;
          } else if (a.minutes != null) a.reported = a.changed;
          recordArrival(a, r.info.pin, a.changed);
          if (r.info.demo && a.arrived && a.verifiedAt == null)
            a.pos = { ...r.info.pin, time: now(), demo: true };
          break;
        }
        case "finish":
          if (!clinic) return reply(403);
          r.outcome = r.status === "pending" ? "cancelled" : "closed";
          r.verifiedAt = r.people.driver?.verifiedAt;
          r.status = "done";
          r.people = {};
          r.info = null;
          r.expires = now() + 300000;
          break;
        case "locate":
          if (!active || clinic || r.info.demo) return reply(403);
          if (!point(b) || !Number.isFinite(b.accuracy) || b.accuracy < 0)
            return reply(400);
          a.pos = {
            lat: b.lat,
            lng: b.lng,
            accuracy: Math.round(b.accuracy),
            time: now(),
          };
          if (role === "driver" && a.stage < 2) {
            const way = findWay(a.pos, r.info.pin);
            if (way)
              a.road = {
                seconds: way.seconds,
                meters: way.meters,
                time: a.pos.time,
              };
            else delete a.road;
          }
          break;
        case "stop":
          if (!active || clinic) return reply(403);
          delete a.pos;
          delete a.road;
          break;
        case "arrive":
          if (!active || clinic) return reply(403);
          if (role === "driver" && a.stage >= 3) return reply(409);
          if (typeof b.value !== "boolean" || b.value === !!a.arrived)
            return reply(409);
          a.arrived = b.value === true;
          if (a.arrived) {
            a.before = a.stage;
            a.stage = role === "driver" ? 2 : 6;
          } else a.stage = a.before ?? 0;
          a.changed = now();
          a.revision = (a.revision ?? 0) + 1;
          if (role === "passenger" || a.arrived) {
            delete a.minutes;
            delete a.reported;
          } else if (a.minutes != null) a.reported = a.changed;
          recordArrival(a, r.info.pin, a.changed);
          if (r.info.demo && a.arrived)
            a.pos = { ...r.info.pin, time: now(), demo: true };
          break;
        default:
          return reply(400);
      }
      if (!["read", "locate", "stop", "reassign"].includes(b.action))
        store.save(b.id, r);
      if (b.action !== "read") moveDemo(r, now());
      const visible =
        r.status === "active" || (clinic && r.status === "pending");
      reply(200, {
        role,
        status: r.status,
        pickupCode:
          role === "passenger" &&
          active &&
          !conflict &&
          r.people.driver.stage === 2
            ? codes.issue(r.people.driver)
            : undefined,
        driverRevision:
          clinic && visible ? (r.people.driver.revision ?? 0) : undefined,
        externalId: clinic && visible ? r.externalId : undefined,
        info: visible
          ? {
              ...r.info,
              plan: timing(r.info, r.people, now()),
            }
          : undefined,
        people: r.status === "active" ? r.people : undefined,
        path: r.status === "active" ? remainingPath(r) : undefined,
        invites:
          clinic && visible
            ? { driver: r.keys.driver, passenger: r.keys.passenger }
            : undefined,
      });
    } catch {
      reply(400);
    }
  });
  server.on("close", () => {
    clearInterval(timer);
    store.db.close();
  });
  return server;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  const filename =
    (process.env.HOST || "127.0.0.1").replace(/[^a-zA-Z0-9._-]/g, "_") +
    "-" +
    (Number(process.env.PORT) || 8037);
  create(
    Date.now,
    board,
    process.env.DESK_DB || ".state/" + filename + ".sqlite",
    {
      open: process.env.OPEN_ACCESS === "1",
      guests: process.env.GUEST_DEMO === "1",
    },
  ).listen(Number(process.env.PORT || 8037), process.env.HOST || "127.0.0.1");
}
