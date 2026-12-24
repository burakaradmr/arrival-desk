import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { fixture } from "./fixture.js";
const booking = {
  pin: { lat: 36.90021, lng: 30.80166 },
  plate: "07 TEST",
  driver: "Derya",
  terminal: "T2",
};
test("After restart, transferred roles and ETA survive, live positions do not; finishing deletes the record", async (t) => {
  const { client, restart, file } = await fixture(t);
  const owner = client(),
    guest = client(),
    stranger = client();
  const item = await owner("create", booking, 201);
  const { invites } = await owner("approve", item);
  const person = { id: item.id, key: invites.passenger };
  const link = { id: item.id, key: "desk" };
  await owner("deskCreate", { name: "Masa", items: [item] });
  await stranger("read", item, 404);
  await stranger("read", { id: item.id }, 404);
  await stranger("read", link, 404);
  await guest("locate", {
    ...person,
    lat: 36.90641234,
    lng: 30.801,
    accuracy: 4,
  });
  await guest("estimate", { ...person, minutes: 12, stage: 0, revision: 0 });
  assert.equal((await owner("read", link)).people.passenger.pos.accuracy, 4);
  assert.ok(!(await readFile(file)).includes("36.90641234"));
  await restart();
  const { rows, desk } = await owner("dispatch", { items: [] });
  assert.equal(rows[0].id, item.id);
  assert.equal(desk.name, "Masa");
  const state = await guest("read", person);
  assert.equal(state.people.passenger.minutes, 12);
  assert.equal(state.people.passenger.pos, undefined);
  await owner("finish", link);
  assert.ok(!(await readFile(file)).includes(booking.driver));
  await restart();
  await guest("read", person, 404);
  assert.equal((await owner("dispatch", { items: [] })).rows.length, 0);
});
test("Pairing codes expire and are single use. Device sessions are isolated and revocable", async (t) => {
  const { client, tick, restart } = await fixture(t);
  const owner = client(),
    join = client(),
    third = client(),
    another = client();
  await owner("deskCreate", { name: "A", items: [] });
  await another("deskCreate", { name: "A", items: [] });
  const { desk } = await owner("dispatch", { items: [] });
  const ref = { deskId: desk.id };
  const old = await owner("deskPair", ref);
  tick(300001);
  await join("deskJoin", old, 403);
  const code = await owner("deskPair", ref);
  await join("deskJoin", code);
  await third("deskJoin", code, 403);
  await join("deskPair", ref, 403);
  await join("deskRevoke", ref, 403);
  const r = await join("create", { ...booking, ...ref }, 201);
  assert.equal(r.key, "desk");
  await another("read", r, 404);
  await another("create", { ...booking, ...ref }, 409);
  await owner("approve", r);
  await restart();
  assert.equal((await join("read", r)).status, "active");
  assert.equal((await owner("dispatch", { items: [] })).desk.count, 2);
  await owner("deskRevoke", ref);
  await join("read", r, 404);
  await join("create", { ...booking, ...ref }, 409);
  tick(4 * 3600000 + 1);
  await owner("read", r, 404);
  tick(7 * 86400000);
  assert.equal((await owner("dispatch", { items: [] })).desk, null);
});
test("Independent clinic browsers share the board and revoke an open detail page", async (t) => {
  const { url } = await fixture(t);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const errors = [];
  t.after(() => browser.close());
  async function page(width) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: width < 600,
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(9500);
    await p.goto(url);
    return p;
  }
  const a = await page(390),
    b = await page(320);
  await a.tap("#demoBoard");
  await a.waitForSelector(".dispatchRow");
  await a.tap("#deskButton");
  await a.fill("#deskForm [name=name]", "Antalya Klinik");
  await a.tap('[data-desk="deskCreate"]');
  await a.waitForSelector("#deskButton.connected");
  await a.reload();
  await a.waitForSelector("#deskButton.connected");
  await a.tap("#deskButton");
  await a.tap('[data-desk="deskPair"]');
  const code = await a.locator("#pairing b").innerText();
  await b.tap("#deskButton");
  await b.tap("[data-mode=join]");
  await mkdir("tmp", { recursive: true });
  await b.screenshot({ path: "tmp/join06.png" });
  await b.fill("[name=code]", code);
  await b.tap('[data-desk="deskJoin"]');
  await b.waitForSelector(".dispatchRow");
  assert.equal(await b.locator(".dispatchRow").count(), 3);
  await b.locator(".dispatchRow").last().tap();
  await b.tap("[data-act=approve]");
  await b.waitForSelector(".dot.driver");
  await a.getByText("Onay · 0").waitFor({ state: "attached" });
  await a.getByText("2 cihaz").waitFor();
  await a.tap("[data-mode=close]");
  await a.tap("#deskButton");
  await a.screenshot({ path: "tmp/desk06.png" });
  a.on("dialog", (d) => d.accept());
  await a.tap('[data-desk="deskRevoke"]');
  await b.waitForSelector("#demoBoard");
  assert.equal(await b.locator(".dispatchRow,.invite,.vehicle").count(), 0);
  assert.deepEqual(errors, []);
});
test("Blocked cookies keep old links working and leave pairing code unused", async (t) => {
  const { client, url } = await fixture(t);
  const anon = client(),
    owner = client();
  const item = await anon("create", booking, 201);
  const noCookie = async (body) => {
    const res = await fetch(url + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 412);
  };
  await noCookie({ action: "deskCreate", name: "Test", items: [item] });
  assert.equal((await anon("read", item)).role, "clinic");
  await owner("deskCreate", { name: "Masa", items: [] });
  const { desk } = await owner("dispatch", { items: [] });
  const { code } = await owner("deskPair", { deskId: desk.id });
  await noCookie({ action: "deskJoin", code });
  await anon("deskJoin", { code });
});
