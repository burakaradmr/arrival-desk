import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { create } from "../server.js";
const minute = 60000;
async function setup(ctx) {
  let now = Date.parse("2026-12-24T11:00:00Z");
  const flight = {
    id: "test",
    number: "AY 202",
    terminal: "T2",
    eta: now,
    scheduled: now,
    status: "Landed",
  };
  const source = { rows: [flight], checked: now };
  const server = create(
    () => now,
    async () => source,
  ).listen(0, "127.0.0.1");
  await once(server, "listening");
  ctx.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port;
  async function call(action, body = {}) {
    const r = await fetch(url + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, action }),
    });
    assert.ok(r.ok, action + " " + r.status);
    return r.json();
  }
  const book = (driver, extra = {}) =>
    call("create", {
      terminal: "T2",
      pin: { lat: 36.90021, lng: 30.80166 },
      plate: "07 VIP",
      driver,
      ...extra,
    });
  return {
    url,
    book,
    call,
    source,
    flight,
    tick: (mins) => (now += mins * minute),
  };
}
test("Dispatch restricts each row to clinic, refreshes delayed flights and drops closed transfers", async (ctx) => {
  const { call, book, source, flight } = await setup(ctx);
  const item = await book("Ada", {
    flight: flight.id,
    phone: "905555555555",
    note: "private",
  });
  const { invites } = await call("approve", item);
  const read = async () =>
    (await call("dispatch", { items: [item, item] })).rows;
  const [row] = await read();
  assert.equal(row.pickup, flight.eta + 30 * minute);
  for (const name of ["key", "invites", "people", "phone", "pin", "note"])
    assert.ok(!(name in row));
  for (const key of Object.values(invites))
    assert.deepEqual(
      (await call("dispatch", { items: [{ ...item, key }] })).rows,
      [],
    );
  flight.eta += 15 * minute;
  assert.equal((await read())[0].pickup, row.pickup + 15 * minute);
  source.rows = [];
  assert.equal((await read())[0].priority, 0);
  assert.equal((await read())[0].pickup, null);
  await call("finish", item);
  assert.deepEqual(await read(), []);
});
test("Mobile clinic prioritises a waiting passenger, preserves filters and draft, and opens the right transfer", async (ctx) => {
  const { url, book, call, tick } = await setup(ctx);
  const a = await book("Ada"),
    b = await book("Deniz"),
    c = await book("Ece");
  const { invites } = await call("approve", a);
  await call("approve", b);
  await call("arrive", { ...a, key: invites.passenger, value: true });
  tick(4);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 320, height: 780 },
    hasTouch: true,
    isMobile: true,
  });
  p.setDefaultTimeout(6000);
  await p.goto(url);
  await p.evaluate(
    (items) => sessionStorage.setItem("transfers", JSON.stringify(items)),
    [b, c, a],
  );
  await p.reload();
  const rows = p.locator(".dispatchRow");
  await rows.first().waitFor();
  assert.equal(await rows.count(), 3);
  assert.match(await rows.first().innerText(), /Yolcu 4 dk bekledi/);
  await mkdir("tmp", { recursive: true });
  for (const width of [320, 390, 1366]) {
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(300);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: "tmp/dispatch" + width + ".png" });
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.fill("[name=driver]", "Taslak");
  await p.getByText("Öncelikli · 1").tap();
  tick(2);
  await p.evaluate(() => refreshBoard());
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /6 dk bekledi/);
  assert.equal(await p.inputValue("[name=driver]"), "Taslak");
  await rows.first().tap();
  await p.waitForSelector(".vehicle");
  assert.ok(p.url().includes(a.id));
});
test("Tracking demo works from an empty tab and stays accessible after reload", async (ctx) => {
  const { url } = await setup(ctx);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.getByText("Takip demosu").tap();
  await page.getByText("Öncelikli · 2").waitFor();
  await page.reload();
  await page.getByText("Çıkışa 2 dk").waitFor();
  assert.equal(await page.locator(".dispatchRow").count(), 3);
  assert.equal(await page.locator("#demoBoard").isVisible(), false);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await mkdir("tmp", { recursive: true });
  await page.screenshot({ path: "tmp/demo05.png" });
  await page.getByText("Onay · 1").tap();
  await page.locator(".dispatchRow").tap();
  await page.locator("[data-act=approve]").tap();
  await page.locator(".dot.driver").waitFor();
  await page.locator(".home").tap();
  await page.getByText("Onay · 0").waitFor();
});
test("A terminal change is urgent even when approval is outstanding and mixed batches exclude passenger keys", async (ctx) => {
  const { call, book, source, flight } = await setup(ctx);
  const item = await book("Ada", { flight: flight.id });
  const other = await book("Barış");
  const { invites } = await call("approve", other);
  source.rows = [{ ...flight, terminal: "T1" }];
  const result = await call("dispatch", {
    items: [item, { ...other, key: invites.passenger }],
  });
  assert.equal(result.rows.length, 1);
  const [row] = result.rows;
  assert.equal(row.label, "Terminal değişti");
  assert.equal(row.priority, 0);
  assert.equal(row.pending, true);
  assert.equal(row.pickup, null);
});
