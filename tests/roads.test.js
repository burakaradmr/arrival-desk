import { test } from "node:test";
import assert from "node:assert/strict";
import { route } from "../roads.js";
import { fixture } from "./fixture.js";
const T2 = { lat: 36.90021, lng: 30.80166 };
const kaleici = { lat: 36.8869, lng: 30.703 };

test("Travel time follows the roads and shrinks along the way", () => {
  const all = route(kaleici, T2);
  assert.ok(all.seconds > 14 * 60 && all.seconds < 30 * 60);
  assert.ok(all.meters > 9500 && all.meters < 19000);
  assert.deepEqual(all.path[0], [kaleici.lat, kaleici.lng]);
  let last = all.seconds;
  for (const part of [0.25, 0.5, 0.75, 0.95]) {
    const [lat, lng] = all.path[Math.floor(all.path.length * part)];
    const { seconds } = route({ lat, lng }, T2);
    assert.ok(seconds < last, part + " " + seconds);
    last = seconds;
  }
  assert.equal(route({ lat: 36.84, lng: 30.7 }, T2), null); // at sea
  assert.equal(route({ lat: 36.6, lng: 30.56 }, T2), null); // outside the map
});

test("A driver in the city gives live minutes and distance to the others", async (t) => {
  const { client, tick, restart } = await fixture(t);
  const call = client();
  const room = await call(
    "create",
    { terminal: "T2", pin: T2, driver: "Ece", plate: "07 TEST" },
    201,
  );
  const { invites } = await call("approve", room);
  const driver = { id: room.id, key: invites.driver };
  const passenger = { id: room.id, key: invites.passenger };
  await call("locate", { ...driver, ...kaleici, accuracy: 8 });
  await call("accept", driver);
  await call("step", { ...driver, stage: 1 });
  let seen = await call("read", passenger);
  const { road } = seen.people.driver;
  const minutes = Math.ceil(road.seconds / 60);
  assert.equal(seen.info.plan.drive, minutes);
  assert.equal(seen.info.plan.driverETA, road.time + minutes * 60000);
  assert.ok(seen.path.length > 20 && seen.path.length < 600);
  // The driver knows about traffic the road network does not.
  const { people } = await call("read", driver);
  await call("estimate", {
    ...driver,
    minutes: 45,
    stage: 1,
    revision: people.driver.revision,
  });
  assert.equal((await call("read", passenger)).info.plan.drive, 45);
  tick(6 * 60000);
  await call("locate", { ...driver, ...kaleici, accuracy: 8 });
  assert.equal((await call("read", passenger)).info.plan.drive, minutes);
  // No road nearby: the place is shared, a time is not invented.
  await call("locate", { ...driver, lat: 36.84, lng: 30.7, accuracy: 8 });
  seen = await call("read", passenger);
  assert.ok(seen.people.driver.pos);
  assert.equal(seen.people.driver.road, undefined);
  assert.equal(seen.path, undefined);
  await call("stop", driver);
  assert.equal((await call("read", passenger)).people.driver.pos, undefined);
  assert.ok(restart);
});

test("Example drivers leave the city and reach the meeting point", async (t) => {
  const { client, tick } = await fixture(t);
  const call = client();
  const { items } = await call("dispatchDemo", {}, 201);
  const { invites } = await call("read", items[1]);
  const driver = { id: items[1].id, key: invites.driver };
  await call("accept", driver);
  await call("step", { ...driver, stage: 1 });
  let last = Infinity;
  for (let i = 0; i < 4; i++) {
    tick(20000);
    const { road } = (await call("read", items[1])).people.driver;
    assert.ok(road.seconds < last);
    last = road.seconds;
  }
  tick(120000);
  const { people } = await call("read", items[1]);
  assert.equal(people.driver.road.seconds, 0);
  assert.ok(Math.abs(people.driver.pos.lat - T2.lat) < 0.0001);
  await call("step", { ...driver, stage: 2 });
});
