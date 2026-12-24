import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";
import { fixture } from "./fixture.js";
import { create } from "../server.js";
import { swipe } from "./swipe.js";

const pin = { lat: 36.90021, lng: 30.80166 };
const booking = { driver: "Ali", plate: "07 TEST", terminal: "T2", pin };
const replacement = {
  driver: "Ece",
  plate: "07 YENİ",
  vehicleClass: "sedan",
  vehicle: "S-Class",
  travel: 15,
  status: "active",
  revision: 0,
};
test("Decline revokes access, flags dispatch and CRM, and preserves passenger progress across restarts", async (t) => {
  const { client, restart } = await fixture(t);
  const a = client(),
    b = client();
  await a("deskCreate", { name: "Pilot", items: [] });
  const { desk } = await a("dispatch", { items: [] });
  const ref = { deskId: desk.id };
  await b("deskJoin", await a("deskPair", ref));
  const rows = [
    {
      externalId: "A-8",
      terminal: "T2",
      driver: "Deniz",
      plate: "07 OLD",
      ...pin,
    },
  ];
  await a("crmImport", { ...ref, rows });
  const report = async () => (await a("crmExport", ref)).rows[0];
  const id = (await report()).transferId;
  const item = { id, key: "desk" };
  const { invites } = await a("approve", item);
  const driver = { id, key: invites.driver },
    passenger = { id, key: invites.passenger };
  await a("decline", { ...passenger, revision: 0 }, 403);
  await a("reassign", { ...driver, ...replacement }, 403);
  await a("step", { ...passenger, stage: 1 });
  await a("estimate", { ...passenger, stage: 1, revision: 1, minutes: 20 });
  await a("locate", { ...driver, ...pin, accuracy: 10 });
  await a("estimate", { ...driver, stage: 0, revision: 0, minutes: 30 });
  await a("decline", { ...driver, revision: 0 }, 409);
  assert.deepEqual(await a("decline", { ...driver, revision: 1 }), {
    role: "driver",
    status: "declined",
  });
  await a("read", driver, 404);
  await a("locate", { ...driver, ...pin, accuracy: 10 }, 404);
  assert.equal((await report()).driver, "declined");
  await restart();
  const [row] = (await b("dispatch", { items: [] })).rows;
  assert.equal(row.priority, 0);
  assert.equal(row.label, "Yeni şoför ata");
  assert.equal(row.pickup, null);
  assert.ok(row.passengerETA);
  const unassigned = await a("read", passenger);
  assert.equal(unassigned.info.plan.action, "unassigned");
  for (const data of ["Deniz", "07 OLD", "pos", 'minutes":30'])
    assert.ok(!JSON.stringify(unassigned).includes(data));
  assert.equal(unassigned.people.passenger.minutes, 20);
  assert.ok(!(await a("read", item)).invites.driver);
  const payload = { ...item, ...replacement, revision: 2 };
  await a("reassign", { ...payload, phone: "bad" }, 400);
  const responses = await Promise.all([
    a("reassign", payload, [200, 409]),
    b("reassign", { ...payload, driver: "Aslı" }, [200, 409]),
  ]);
  const winners = responses.filter((r) => r.invites);
  assert.equal(winners.length, 1);
  const updated = winners[0];
  assert.equal(updated.invites.passenger, invites.passenger);
  assert.notEqual(updated.invites.driver, driver.key);
  assert.equal(updated.info.plan.drive, 15);
  assert.equal(updated.people.passenger.stage, 1);
  assert.equal((await report()).driver, "assigned");
  assert.equal((await a("crmImport", { ...ref, rows })).skipped, 1);
  await restart();
  await a("read", driver, 404);
  const fresh = { id, key: updated.invites.driver };
  await a("accept", { ...fresh, revision: 3 });
  await a("decline", { ...fresh, revision: 4 }, 409);
  assert.equal((await report()).driver, "accepted");
  await a("step", { ...fresh, stage: 1, revision: 4 });
  await a("reassign", { ...payload, revision: 5 }, 409);
  assert.equal((await b("read", passenger)).info.driver, updated.info.driver);
});
test("A stale approval cannot approve a replacement. Reassigning clears prior acceptance, location and phone", async (t) => {
  const a = (await fixture(t)).client();
  const item = await a("create", booking, 201);
  const before = await a("read", item);
  const pending = await a("reassign", {
    ...item,
    ...replacement,
    phone: "+90 555 555 5555",
    status: "pending",
  });
  await a("read", { id: item.id, key: before.invites.driver }, 404);
  await a("approve", item, 409);
  await a("approve", { ...item, revision: pending.driverRevision });
  const old = { id: item.id, key: pending.invites.driver };
  await a("accept", old);
  await a("locate", { ...old, ...pin, accuracy: 5 });
  await a("reassign", { ...item, ...replacement, revision: 1 }, 409);
  const result = await a("reassign", {
    ...item,
    ...replacement,
    revision: 2,
    driver: "Ada",
  });
  assert.equal(result.info.phone, "");
  assert.deepEqual(result.people.driver, { stage: 0, revision: 3 });
  await a("accept", old, 404);
  await a("step", { ...item, key: result.invites.driver, stage: 1 }, 409);
});
test(
  "A flight refresh cannot return passenger data to a retired driver",
  { timeout: 5000 },
  async (t) => {
    const flight = {
      id: "X",
      number: "X",
      terminal: "T2",
      status: "Landed",
      scheduled: Date.now(),
      eta: Date.now(),
    };
    const waiting = Promise.withResolvers(),
      resume = Promise.withResolvers();
    let delay = false;
    const server = create(Date.now, async () => {
      if (delay) {
        waiting.resolve();
        await resume.promise;
      }
      return { rows: [flight], checked: Date.now() };
    }).listen(0, "127.0.0.1");
    t.after(() => {
      resume.resolve();
      server.closeAllConnections();
      server.close();
    });
    await once(server, "listening");
    const call = (action, body) =>
      fetch("http://127.0.0.1:" + server.address().port + "/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...body }),
      });
    const item = await (
      await call("create", { ...booking, flight: "X" })
    ).json();
    const { invites } = await (await call("approve", item)).json();
    delay = true;
    const slow = call("read", { id: item.id, key: invites.driver });
    await waiting.promise;
    assert.equal(
      (await call("reassign", { ...item, ...replacement })).status,
      200,
    );
    resume.resolve();
    assert.equal((await slow).status, 404);
  },
);
test("Mobile handover from refusal to a new swipe with a single passenger invitation", async (t) => {
  const { url } = await fixture(t);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  t.after(() => browser.close());
  await mkdir("tmp/v08", { recursive: true });
  const errors = [];
  async function open(path, width = 390) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(path);
    return p;
  }
  const c = await open(url, 320);
  await c.tap("[data-act=demo]");
  await c.tap("[data-act=approve]");
  const [guest, driver] = await c
    .locator(".invite a")
    .evaluateAll((as) => as.map((a) => a.href));
  const p = await open(guest),
    d = await open(driver);
  await p.tap("[data-act=advance]");
  await d.waitForSelector("[data-act=decline]");
  d.once("dialog", (e) => e.dismiss());
  await d.tap("[data-act=decline]");
  await d.waitForSelector(".swipe");
  d.once("dialog", (e) => e.accept());
  await d.tap("[data-act=decline]");
  await d.getByText("Görev reddedildi").waitFor();
  await c.getByText("Yeni şoför ata").waitFor();
  await p.getByText("The clinic is arranging another driver").waitFor();
  assert.equal(await p.locator(".vehicle,.dot.driver").count(), 0);
  await c.tap(".home");
  await c.locator(".dispatchRow.priority0").waitFor();
  await c.screenshot({ path: "tmp/v08/board.png" });
  await c.locator(".dispatchRow.priority0").tap();
  await c.tap("[data-act=reassign]");
  const modal = c.locator("#assignmentDialog");
  await modal.locator("[name=driver]").fill("Ece");
  await modal.locator("[name=plate]").fill("07 VIP 08");
  await modal.locator("[name=vehicleClass]").selectOption("sedan");
  await modal.locator("[name=vehicle]").fill("S-Class");
  await modal.locator("[name=travel]").fill("15");
  await modal.locator("[name=travel]").blur();
  await c.waitForTimeout(350);
  for (const width of [320, 390, 1366]) {
    await c.setViewportSize({ width, height: 844 });
    assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth));
    await c.screenshot({ path: "tmp/v08/assign" + width + ".png" });
  }
  await c.setViewportSize({ width: 390, height: 844 });
  await modal.locator("[type=submit]").tap();
  await modal.waitFor({ state: "hidden" });
  await c.locator("[data-act=driver]").waitFor();
  assert.equal(
    await c.locator(".invite a").first().getAttribute("href"),
    guest,
  );
  const next = await c.locator(".invite a").last().getAttribute("href");
  assert.notEqual(next, driver);
  await p.getByText("07 VIP 08").waitFor();
  assert.equal(await p.locator(".segments .filled").count(), 1);
  await p.screenshot({ path: "tmp/v08/passenger.png", fullPage: true });
  for (const code of ["de", "tr", "no", "da", "ru", "sv", "en"]) {
    await p.selectOption("#lang", code);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      code,
    );
  }
  await d.reload();
  await d.getByText("Bağlantı geçersiz veya süresi doldu.").waitFor();
  const fresh = await open(next);
  await fresh.waitForSelector(".swipe");
  await fresh.screenshot({ path: "tmp/v08/driver.png", fullPage: true });
  await swipe(fresh);
  await fresh.waitForSelector(".swipe[data-action=step]");
  await c.locator(".driver .phase").filter({ hasText: "Kabul etti" }).waitFor();
  assert.deepEqual(errors, []);
});
