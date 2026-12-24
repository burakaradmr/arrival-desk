import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.js";
import { createBoard } from "../flights.js";

const day = 86400000;
const local = (time) => new Date(time + 3 * 3600000).toISOString().slice(0, 10);
const flight = (scheduled, more = {}) => ({
  id: "XQ131-" + scheduled,
  number: "XQ131",
  scheduled,
  eta: scheduled + 20 * 60000,
  terminal: "T2",
  city: "Munich",
  belt: "",
  status: "",
  ...more,
});
const row = {
  externalId: "CRM-1",
  driver: "Derya",
  plate: "07 TEST",
  terminal: "T2",
  lat: 36.90021,
  lng: 30.80166,
};
async function setup(t, rows = []) {
  const board = { rows, checked: Date.now() };
  const f = await fixture(t, async () => board);
  const call = f.client();
  await call("deskCreate", { name: "Pilot", items: [] });
  const { desk } = await call("dispatch", { items: [] });
  const ref = { deskId: desk.id };
  const issue = async (approve) =>
    (await call("crmIssue", { ...ref, approve })).key;
  const request = async (key, method, path = "", body, status = 200) => {
    const r = await fetch(f.origin() + "/api/v1/transfers" + path, {
      method,
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
    });
    const data = await r.json();
    assert.equal(r.status, status, JSON.stringify(data));
    return data;
  };
  const role = async (path, action, fields = {}, status = 200) => {
    const [id, key] = path.slice(2).split(".");
    const r = await fetch(f.origin() + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, key, action, ...fields }),
    });
    assert.equal(r.status, status, action);
    return r.json();
  };
  return { ...f, board, call, ref, issue, request, role };
}

test("Only a key the desk trusted can skip the clinic approval", async (t) => {
  const { issue, request } = await setup(t);
  const body = { ...row, approved: true };
  const strict = await issue(false);
  const waiting = await request(strict, "POST", "", body, 201);
  assert.equal(waiting.status, "pending");
  assert.equal(waiting.invites, undefined);
  const trusted = await issue(true);
  // Repeating the first request must not approve it afterwards.
  assert.equal((await request(trusted, "POST", "", body)).status, "pending");
  const started = await request(
    trusted,
    "POST",
    "",
    { ...body, externalId: "CRM-2" },
    201,
  );
  assert.equal(started.status, "active");
  assert.match(started.invites.passenger, /^\/#\w+\.\w{48}\.passenger$/);
  assert.match(started.invites.driver, /^\/#\w+\.\w{48}\.driver$/);
  const { rows } = await request(trusted, "GET");
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.invites === undefined));
  await request(trusted, "POST", "", { ...body, approved: "yes" }, 422);
});

test("A daily flight is matched on its date and reports its real terminal", async (t) => {
  const today = Date.now() + 2 * 3600000;
  const { issue, request, board } = await setup(t, [
    flight(today),
    flight(today + day),
  ]);
  const key = await issue(true);
  const body = { ...row, flight: "XQ 131" };
  const ambiguous = await request(key, "POST", "", body, 422);
  assert.equal(ambiguous.error, "flight");
  const wrong = { ...body, lat: 36.9159817, lng: 30.8031636, terminal: "T1" };
  const moved = await request(
    key,
    "POST",
    "",
    { ...wrong, flightDate: local(today + day) },
    422,
  );
  assert.deepEqual([moved.error, moved.terminal], ["terminal", "T2"]);
  const made = await request(
    key,
    "POST",
    "",
    { ...body, flightDate: local(today + day) },
    201,
  );
  assert.equal(made.flight.scheduled, today + day);
  // A status request reads the board again, without anyone opening the desk.
  board.rows[1] = flight(today + day, { eta: today + day + 3600000 });
  const later = await request(key, "GET", "/CRM-1");
  assert.equal(later.flight.eta, today + day + 3600000);
  assert.equal(later.pickupAt - made.pickupAt, 40 * 60000);
  board.rows = [];
  assert.equal((await request(key, "GET", "/CRM-1")).flight.stale, true);
});

test("The CRM cancels only before departure and can read the confirmation after closing", async (t) => {
  const { issue, request, role } = await setup(t);
  const key = await issue(true);
  const make = (externalId) =>
    request(key, "POST", "", { ...row, externalId, approved: true }, 201);
  const first = await make("CRM-1");
  assert.equal((await request(key, "DELETE", "/CRM-1")).status, "cancelled");
  assert.equal((await request(key, "DELETE", "/CRM-1")).status, "cancelled");
  assert.equal((await role(first.invites.driver, "read")).status, "done");
  await request(key, "DELETE", "/CRM-9", undefined, 404);

  const { invites } = await make("CRM-2");
  await role(invites.driver, "accept");
  await role(invites.driver, "step", { stage: 1 });
  const busy = await request(key, "DELETE", "/CRM-2", undefined, 409);
  assert.equal(busy.error, "in_progress");
  await role(invites.driver, "step", { stage: 2 });
  const { pickupCode } = await role(invites.passenger, "read");
  const { people } = await role(invites.driver, "read");
  await role(invites.driver, "step", {
    stage: 3,
    pickupCode,
    revision: people.driver.revision,
  });
  const { verifiedAt } = await request(key, "GET", "/CRM-2");
  assert.ok(verifiedAt);
  await role(invites.driver, "step", { stage: 4 });
  assert.deepEqual(await request(key, "GET", "/CRM-2"), {
    externalId: "CRM-2",
    transferId: invites.driver.slice(2).split(".")[0],
    status: "completed",
    verifiedAt,
  });
});

test("Weekly use keeps the desk and its key alive, an abandoned desk ends both", async (t) => {
  const { issue, request, call, ref, tick } = await setup(t);
  const key = await issue(false);
  for (let i = 0; i < 3; i++) {
    tick(5 * day);
    assert.ok((await call("dispatch", { items: [] })).desk);
    await request(key, "GET");
  }
  tick(7 * day + 1);
  await request(key, "GET", "", undefined, 401);
  await call("deskPair", ref, 403);
});

test("A dropped connection to the airport is retried and does not empty the board", async () => {
  let time = 0,
    outcomes = ["reset", "ok"],
    loads = 0;
  const board = createBoard(
    async () => {
      loads++;
      if ((outcomes.shift() ?? "reset") === "reset") throw Error("reset");
      return ["flight"];
    },
    () => time,
  );
  assert.deepEqual(await board(), { rows: ["flight"], checked: 0 });
  assert.equal(loads, 2);
  time = 120000;
  assert.equal((await board()).rows.length, 1);
  time += 14999;
  await board();
  assert.equal(loads, 4);
  time += 1;
  await board();
  assert.equal(loads, 6);
  time = 600000;
  assert.deepEqual(await board(), { rows: [], checked: null });
  outcomes = ["ok"];
  time += 15000;
  assert.equal((await board()).checked, time);
});
test("An unreadable board is reported as such, not as a missing flight", async (t) => {
  const { issue, request, board } = await setup(t);
  const key = await issue(true);
  const body = { ...row, flight: "XQ131" };
  board.checked = null;
  const { error } = await request(key, "POST", "", body, 503);
  assert.equal(error, "board");
  board.checked = Date.now();
  assert.equal((await request(key, "POST", "", body, 422)).error, "flight");
});
