import { test } from "node:test";
import assert from "node:assert/strict";
import { create } from "../server.js";
import { once } from "node:events";
import { parseBoard, schedule } from "../flights.js";
const flight = parseBoard(
  '<tr class="status_TD">' +
    Object.entries({
      flightnum: "PC/PGT 123",
      date: "24.12.2026",
      "time scheduled": "23:50",
      "time estimated": "00:10",
      terminal: "T2",
      belt: "204",
      status: "Landed",
    })
      .map(
        ([k, v]) => '<td class="' + k + ' withbg"><span>' + v + "</span></td>",
      )
      .join("") +
    "</tr>",
)[0];
test("Midnight rollover, pickup and departure", () => {
  assert.equal(flight.number, "PC123");
  assert.equal(flight.eta - flight.scheduled, 20 * 60000);
  assert.equal(
    schedule(flight, 30, 10).depart,
    Date.parse("2026-12-25T00:30:00+03:00"),
  );
  assert.equal(schedule({ ...flight, status: "Cancelled" }, 30, 10), null);
  assert.equal(parseBoard("offline").length, 0);
});
test("Flight changes, roles, steps, driver handover and deletion", async (ctx) => {
  let rows = [flight];
  const server = create(
    () => flight.scheduled,
    async () => ({
      rows,
      checked: Date.now(),
    }),
  ).listen(0, "127.0.0.1");
  ctx.after(() => server.close());
  await once(server, "listening");
  async function call(action, data, expected = 200) {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...data }),
      },
    );
    assert.equal(r.status, expected, action);
    return r.json();
  }
  const c = await call(
    "create",
    {
      terminal: "T2",
      flight: flight.id,
      pin: { lat: 36.9, lng: 30.802 },
      driver: "Deniz",
      plate: "07",
    },
    201,
  );
  const { invites, info } = await call("read", c);
  const d = { id: c.id, key: invites.driver },
    p = { id: c.id, key: invites.passenger };
  await call("step", { ...p, stage: 1 }, 403);
  rows = [{ ...flight, terminal: "T1" }];
  await call("approve", c, 409);
  rows = [{ ...flight, eta: flight.eta + 600000 }];
  const a = await call("approve", c);
  assert.equal(a.info.plan.depart - info.plan.depart, 600000);
  rows = [];
  assert.equal((await call("read", d)).info.plan, null);
  rows = [flight];
  await call("step", { ...d, stage: 3 }, 409);
  await call("step", { ...c, stage: 1 }, 403);
  for (let stage = 1; stage <= 6; stage++) await call("step", { ...p, stage });
  assert.equal((await call("read", d)).people.passenger.arrived, true);
  await call("step", { ...d, stage: 1 }, 409);
  await call("accept", p, 403);
  await call("accept", d);
  await call("accept", d, 409);
  await call("step", { ...d, stage: 1 });
  const arrival = await call("step", { ...d, stage: 2 });
  const { pickupCode } = await call("read", p);
  await call("step", {
    ...d,
    stage: 3,
    pickupCode,
    revision: arrival.people.driver.revision,
  });
  await call("step", { ...d, stage: 4 });
  const end = await call("read", p);
  assert.equal(end.status, "done");
  assert.equal(end.info, undefined);
  assert.equal(end.people, undefined);
});
test("GPS proximity needs a fresh, precise real reading at arrival", async () => {
  const { recordArrival } = await import("../server.js");
  const pin = { lat: 36.9, lng: 30.8 };
  for (const extra of [
    { demo: true },
    { accuracy: 80 },
    { lat: 36.91 },
    { time: 0 },
    {},
  ]) {
    const p = {
      arrived: true,
      pos: { ...pin, time: 30000, accuracy: 10, ...extra },
    };
    recordArrival(p, pin, 30100);
    assert.equal(!!p.near, Object.keys(extra).length === 0);
    recordArrival(p, pin, 30200);
    assert.equal(p.arrivalTime, 30100);
    p.arrived = false;
    recordArrival(p, pin, 30300);
    assert.equal(p.near, undefined);
  }
});
