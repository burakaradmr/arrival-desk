import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { fixture } from "./fixture.js";
import { swipe } from "./swipe.js";

const pin = { lat: 36.90021, lng: 30.80166 };
const booking = {
  driver: "Deniz",
  vehicle: "V-Class",
  plate: "07 VIP 08",
  terminal: "T2",
  pin,
};
const wrong = (code) => (code === "0000" ? "0001" : "0000");

async function setup(t) {
  const f = await fixture(t);
  const call = f.client();
  await call("deskCreate", { name: "Pilot", items: [] });
  const { desk } = await call("dispatch", { items: [] });
  const c = await call("create", { ...booking, deskId: desk.id }, 201);
  const { invites } = await call("approve", c);
  const p = { id: c.id, key: invites.passenger },
    d = { id: c.id, key: invites.driver };
  await call("accept", d);
  await call("step", { ...d, stage: 1 });
  assert.equal((await call("read", p)).pickupCode, undefined);
  await call("step", { ...d, stage: 2 });
  const attempt = (pickupCode, status = 200, revision = 3) =>
    call("step", { ...d, stage: 3, pickupCode, revision }, status);
  return { ...f, call, c, d, p, attempt };
}

test("Pickup codes are passenger-only, scoped to one arrival, expiring and rate limited", async (t) => {
  const { call, c, d, p, tick, attempt } = await setup(t);
  await attempt("0000", 410);
  const { pickupCode: first } = await call("read", p);
  assert.match(first, /^\d{4}$/);
  for (const role of [c, d])
    assert.equal((await call("read", role)).pickupCode, undefined);
  assert.ok(
    !JSON.stringify(await call("dispatch", { items: [] })).includes(
      "pickupCode",
    ),
  );
  assert.equal((await call("read", p)).pickupCode, first);
  await attempt(first, 409, 2);
  await attempt(undefined, 422);
  await attempt(Number(first), 422);
  await attempt("12345", 422);
  tick(600000);
  await attempt(first, 410);
  const { pickupCode: second } = await call("read", p);
  assert.notEqual(first, second);
  for (let n = 0; n < 4; n++) await attempt(first, 422);
  await attempt(first, 429);
  await attempt(second, 429);
  await call("step", { ...d, stage: 1 });
  assert.equal((await call("read", p)).pickupCode, undefined);
  await call("step", { ...d, stage: 2 });
  const { pickupCode: third } = await call("read", p);
  assert.notEqual(second, third);
  await attempt(third, 429, 5);
  tick(60001);
  await attempt(second, 422, 5);
  await attempt(third, 200, 5);
});
test("A single confirmation clears GPS, survives a restart and prevents late updates or reversal", async (t) => {
  const { call, c, d, p, restart, attempt } = await setup(t);
  const { pickupCode } = await call("read", p);
  await restart();
  await attempt(pickupCode, 410);
  for (const who of [p, d])
    await call("locate", { ...who, ...pin, accuracy: 2 });
  const fresh = (await call("read", p)).pickupCode;
  const results = await Promise.all([
    attempt(fresh, [200, 409]),
    attempt(fresh, [200, 409]),
  ]);
  assert.equal(results.filter((r) => r.people).length, 1);
  const verified = await call("read", p);
  assert.equal(verified.pickupCode, undefined);
  assert.equal(verified.people.passenger.stage, 0);
  assert.ok(verified.people.driver.verifiedAt);
  for (const who of [p, d])
    await call("locate", { ...who, ...pin, accuracy: 2 }, 409);
  await call("step", { ...d, stage: 2 }, 409);
  await call("arrive", { ...p, value: true }, 409);
  await call("estimate", { ...p, minutes: 20, stage: 0, revision: 0 }, 409);
  for (const who of [p, c, d]) {
    const data = await call("read", who);
    assert.ok(!data.people.driver.pos && !data.people.passenger.pos);
    assert.equal(data.people.driver.stage, 3);
  }
  await restart();
  const [row] = (await call("dispatch", { items: [] })).rows;
  assert.equal(row.verifiedAt, verified.people.driver.verifiedAt);
  await call("step", { ...d, stage: 4 });
  assert.equal((await call("read", c)).status, "done");
});
test("Mobile pickup, incorrect code, correction, seven languages and live GPS stop", async (t) => {
  const { url, client } = await fixture(t);
  const call = client();
  const c = await call("create", booking, 201);
  const { invites } = await call("approve", c);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  t.after(() => browser.close());
  const errors = [];
  await mkdir("tmp/v09", { recursive: true });
  async function open(key, role, width) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: true,
      permissions: ["geolocation"],
      geolocation: { latitude: pin.lat, longitude: pin.lng, accuracy: 5 },
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url + "/#" + c.id + "." + key + "." + role);
    return page;
  }
  const [p, d, a] = await Promise.all([
    open(invites.passenger, "passenger", 390),
    open(invites.driver, "driver", 320),
    open(c.key, "clinic", 1366),
  ]);
  await p.tap("[data-act=gps]");
  await d.tap("[data-act=gps]");
  await p.waitForSelector(".dot.driver");
  for (const stage of ["accept", "step"]) {
    await d.waitForSelector(
      '.swipe[data-stage="0"][data-action="' + stage + '"]',
    );
    await swipe(d);
  }
  await d.waitForSelector('.swipe[data-stage="1"]');
  await swipe(d);
  await d.waitForSelector('.swipe[data-stage="2"]');
  const code = await p.locator(".pickupCard output").innerText();
  assert.match(code, /^\d{4}$/);
  for (const lang of ["tr", "de", "ru", "no", "sv", "da", "en"]) {
    await p.selectOption("#lang", lang);
    assert.equal(await p.locator(".pickupCard output").innerText(), code);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: "tmp/v09/passenger.png" });
  await swipe(d);
  const field = d.locator("#codeDialog input");
  // Exercise an immediate tap after the slide, before any artificial wait.
  await field.fill(wrong(code));
  await d.tap("#codeDialog [type=submit]");
  await d.getByText("Kod eşleşmedi. Tekrar dene.").waitFor();
  await field.pressSequentially(code, { delay: 100 });
  assert.equal(await d.locator("#codeError").innerText(), "");
  await d.waitForTimeout(2600);
  assert.equal(await field.inputValue(), code);
  await d.screenshot({ path: "tmp/v09/driver.png" });
  await d.tap("#codeDialog [type=submit]");
  await d.getByText("Buluşma doğrulandı").waitFor();
  await p.getByText("Pickup confirmed").waitFor();
  await a.getByText("Buluşma doğrulandı").waitFor();
  assert.equal(
    await a.locator(".pickupSummary").getByText("Yolcu varış bildirdi").count(),
    0,
  );
  for (const page of [a, p, d]) {
    assert.equal(
      await page
        .locator(".dot,.pickupCard,[data-act=gps],[data-act=back]")
        .count(),
      0,
    );
    assert.equal(await page.evaluate(() => watch), null);
  }
  await p.screenshot({ path: "tmp/v09/confirmed.png" });
  await a.screenshot({ path: "tmp/v09/desk.png" });
  d.once("dialog", (e) => e.accept());
  await swipe(d);
  await p.getByText("Transfer closed").waitFor();
  assert.deepEqual(errors, []);
});
