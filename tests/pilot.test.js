import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { create } from "./open.js";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
test("Onay, GPS, varış ve kapatma", async (ctx) => {
  let time = Date.now();
  const server = create(
    () => time,
    async () => ({ rows: [] }),
  ).listen(0, "127.0.0.1");
  ctx.after(() => server.close());
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const errors = [];
  async function open(url, w = 390) {
    const page = await browser.newPage({
      viewport: { width: w, height: 844 },
      permissions: ["geolocation"],
      geolocation: { latitude: 36.9159817, longitude: 30.8031636, accuracy: 7 },
    });
    page.setDefaultTimeout(7500);
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await page.goto(url);
    return page;
  }
  const c = await open(origin, 1280);
  await mkdir("tmp", { recursive: true });
  await c.waitForSelector(".pin");
  await c.waitForTimeout(300);
  await c.screenshot({ path: "tmp/clinic.png" });
  await c.locator("#map").click({ position: { x: 210, y: 145 } });
  await c.locator(".choice").nth(1).click();
  await c.fill("[name=driver]", "Ali");
  await c.fill("[name=plate]", "07 VIP");
  await c.selectOption("[name=terminal]", "T1");
  await c.locator("#map").click({ position: { x: 210, y: 145 } });
  await c.fill("textarea", "T1 arrivals");
  await c.click("[data-act=create]");
  await c.waitForSelector(".invite a", { state: "attached" });
  const [p, d] = await Promise.all(
    (
      await c.locator(".invite a").evaluateAll((as) => as.map((a) => a.href))
    ).map((u) => open(u)),
  );
  const [id, key] = p.url().split("#")[1].split(".");
  const call = (action, body = {}) =>
    fetch(origin + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, key, action, ...body }),
    });
  assert.equal((await call("approve")).status, 403);
  assert.equal((await call("locate")).status, 403);
  assert.equal((await (await call("read")).json()).info, undefined);
  await p.getByText("Waiting for clinic approval").waitFor();
  await c.click("[data-act=approve]");
  await p.click("[data-act=gps]");
  await d
    .context()
    .setGeolocation({ latitude: 36.9149, longitude: 30.80394, accuracy: 8 });
  await d.click("[data-act=gps]");
  await c.waitForSelector(".dot.driver");
  await c.waitForSelector(".dot.passenger");
  await p.waitForSelector(".dot.driver");
  await p.waitForSelector(".vehicle .sedan");
  assert.equal(
    await d.locator(".vehicle small").first().textContent(),
    "First Class",
  );
  await p.screenshot({ path: "tmp/passenger.png", fullPage: true });
  await p.click("[data-act=arrive]");
  await d.waitForSelector(".passenger em");
  await p.click("[data-act=gps]");
  await c.waitForSelector(".dot.passenger", { state: "detached" });
  // The driver's last place stays for ten minutes, like a paused live location.
  time += 61000;
  assert.ok((await (await call("read")).json()).people.driver.pos);
  time += 540000;
  assert.equal(
    (await (await call("read")).json()).people.driver.pos,
    undefined,
  );
  c.on("dialog", (dialog) => dialog.accept());
  await c.click("[data-act=finish]");
  await p.getByText("Transfer closed").waitFor();
  assert.equal((await (await call("read")).json()).people, undefined);
  assert.equal((await call("locate")).status, 403);
  assert.deepEqual(errors, []);
});
test("Demo daveti iki rolde GPS olmadan çalışır", async (ctx) => {
  const server = create(Date.now, async () => ({ rows: [] })).listen(
    0,
    "127.0.0.1",
  );
  ctx.after(() => server.close());
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const c = await browser.newPage({ viewport: { width: 360, height: 800 } });
  c.setDefaultTimeout(5000);
  await c.goto(origin);
  await c.click("[data-act=demo]");
  await c.click("[data-act=approve]");
  await c.waitForSelector(".dot.passenger");
  await c.waitForTimeout(300);
  await c.screenshot({ path: "tmp/demo.png", fullPage: true });
  const p = await browser.newPage({ viewport: { width: 320, height: 740 } });
  await p.goto(await c.locator(".invite a").first().getAttribute("href"));
  await p.click("[data-act=arrive]");
  await c.waitForSelector(".passenger em");
  assert.equal(await p.locator("[data-act=gps]").count(), 0);
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
});
test("T2 yolcu daveti İngilizce açılır ve dil seçimi korunur", async (ctx) => {
  const s = create(Date.now, async () => ({ rows: [] })).listen(0, "127.0.0.1");
  ctx.after(() => s.close());
  await once(s, "listening");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const c = await browser.newPage();
  await c.goto("http://127.0.0.1:" + s.address().port);
  await c.click("[data-act=demo]");
  const p = await browser.newPage({
    locale: "tr-TR",
    viewport: { width: 320, height: 740 },
  });
  p.setDefaultTimeout(5000);
  await p.goto(await c.locator(".invite a").first().getAttribute("href"));
  await p.getByText("Waiting for clinic approval").waitFor();
  await p.selectOption("#lang", "ru");
  await p.getByText("Ждём подтверждения клиники").waitFor();
  await c.click("[data-act=approve]");
  await p.getByText("Ваше место встречи").waitFor();
  for (const [code, title] of Object.entries({
    tr: "Dış hatlar",
    en: "International arrivals",
    de: "Internationale Ankünfte",
    ru: "Международные прилёты",
    sv: "Utrikes ankomster",
    no: "Utland ankomst",
    da: "International ankomst",
  })) {
    await p.selectOption("#lang", code);
    await p.getByText("T2 · " + title).waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      code,
    );
  }
  await p.reload();
  await p.getByText("Dit mødested").waitFor();
});
