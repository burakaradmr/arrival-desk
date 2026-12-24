import { swipe } from "./swipe.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { timing } from "../timing.js";
import { create } from "./open.js";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
const m = 60000,
  base = Date.parse("2026-12-24T11:00:00Z");
const info = {
  flight: { eta: base, terminal: "T2", status: "Landed" },
  terminal: "T2",
  buffer: 30,
  travel: 10,
  walk: 4,
};
function plan(minutes, passenger = {}, driver = {}, options = {}) {
  return timing(
    { ...info, ...options },
    { passenger: { stage: 0, ...passenger }, driver: { stage: 0, ...driver } },
    base + minutes * m,
  );
}
test("Flight baseline and early or delayed progress", () => {
  assert.equal(plan(0).depart, base + 20 * m);
  assert.equal(plan(5, { stage: 4, changed: base + 5 * m }).action, "go");
  assert.equal(
    plan(5, { stage: 4, changed: base + 5 * m }).pickup,
    base + 15 * m,
  );
  const bags = { stage: 3, changed: base + 25 * m };
  assert.equal(plan(25, bags).shift, 7);
  assert.equal(plan(25, bags).action, "prepare");
  assert.equal(plan(27, bags).action, "go");
  assert.equal(plan(40, bags).action, "verify");
  assert.equal(plan(40, bags).depart, null);
});
test("Overrides work without a flight. No second departure after the driver starts", () => {
  const p = { reported: base, minutes: 20 };
  assert.equal(plan(0, {}, {}, { flight: null }).action, "waiting");
  assert.equal(plan(1, p, { minutes: 5 }, { flight: null }).left, 14);
  const d = { stage: 1, changed: base + 12 * m };
  assert.equal(plan(14, p, d).depart, null);
  assert.equal(plan(14, p, d).pickup, base + 22 * m);
  assert.equal(
    plan(14, p, { ...d, reported: base + 13 * m, minutes: 15 }).pickup,
    base + 28 * m,
  );
  assert.equal(
    plan(14, p, { stage: 2, arrived: true, arrivalTime: base + 13 * m }).action,
    "arrived",
  );
  assert.equal(plan(14, p, d, { stale: true }), null);
});
test("Clinic, passenger and driver see the same changes on mobile", async (ctx) => {
  let now = base;
  const server = create(
    () => now,
    async () => ({ rows: [] }),
  ).listen(0, "127.0.0.1");
  ctx.after(() => server.close());
  await once(server, "listening");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const errors = [];
  async function page(url) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(7500);
    await p.goto(url);
    return p;
  }
  const c = await page("http://127.0.0.1:" + server.address().port);
  await c.tap("[data-act=demo]");
  await c.tap("[data-act=approve]");
  await c.waitForSelector(".dispatch.hold");
  const urls = await c
    .locator(".invite a")
    .evaluateAll((as) => as.map((a) => a.href));
  const [p, d] = await Promise.all(urls.map(page));
  await d.tap("[data-act=eta-10]");
  await p.tap("[data-act=eta-20]");
  await d.getByText("Bekle · 10 dk").waitFor();
  await d.tap("[data-act=eta-15]");
  await c.getByText("Bekle · 5 dk").waitFor();
  now += 3 * m;
  await d.getByText("Hazırlan · 2 dk").waitFor();
  await p.tap("[data-act=eta-5]");
  await d.waitForSelector(".dispatch.go");
  await c.waitForSelector(".dispatch.go");
  await d.getByText("≈ 10 dk").waitFor();
  await mkdir("tmp", { recursive: true });
  await d.screenshot({ path: "tmp/driver03.png", fullPage: true });
  await d.tap(".grip");
  await swipe(d, 0.42);
  await swipe(d, 1, true);
  await d.waitForSelector(".swipe[data-action=accept]");
  await d.screenshot({ path: "tmp/swipe07.png" });
  await swipe(d);
  await d.waitForSelector(".swipe[data-action=step]");
  await swipe(d);
  await c.waitForSelector(".dispatch.driving");
  await p.tap("[data-act=advance]");
  await p.waitForSelector(".dispatch.driving");
  assert.equal(await p.locator("[aria-pressed=true]").count(), 0);
  assert.deepEqual(errors, []);
});
test("Wait follows the earlier party and is measured separately from driver staging", () => {
  const p = { minutes: 5, reported: base };
  const immediate = plan(0, p, { minutes: 15 });
  assert.equal(immediate.waitingRole, "passenger");
  assert.equal(immediate.wait, 10);
  const early = plan(0, p, { stage: 1, changed: base, minutes: 3 });
  assert.equal(early.waitingRole, "driver");
  assert.equal(early.wait, 2);
  assert.equal(plan(0).wait, 0);
  assert.equal(plan(9, p).waitingRole, null);
});
