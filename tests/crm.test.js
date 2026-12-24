import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { mkdir, readFile } from "node:fs/promises";
import { fixture } from "./fixture.js";
import { swipe } from "./swipe.js";
const row = {
  externalId: "A-17",
  driver: "Derya",
  plate: "07 TEST",
  terminal: "T2",
  lat: 36.90021,
  lng: 30.80166,
};
async function setup(t) {
  const f = await fixture(t);
  async function desk() {
    const call = f.client();
    await call("deskCreate", { name: "Pilot", items: [] });
    const { desk } = await call("dispatch", { items: [] });
    const ref = { deskId: desk.id };
    const { key } = await call("crmIssue", ref);
    return { call, ref, key };
  }
  async function request(key, body, status = 200, path = "") {
    const r = await fetch(f.origin() + "/api/v1/transfers" + path, {
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json; charset=utf-8",
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(r.status, status);
    return r.json();
  }
  return { ...f, desk, request };
}
test("CRM keys are scoped to one clinic, revoked on rotation, and never written in clear", async (t) => {
  const { desk, request, file, client } = await setup(t);
  const a = await desk(),
    b = await desk();
  await request(null, null, 401);
  await request(a.key, row, 201);
  assert.deepEqual((await request(b.key)).rows, []);
  await request(b.key, null, 404, "/A-17");
  const device = client();
  await device("deskJoin", await a.call("deskPair", a.ref));
  await device("crmIssue", a.ref, 403);
  await b.call("crmExport", a.ref, 403);
  const { key } = await a.call("crmIssue", a.ref);
  await request(a.key, null, 401);
  assert.ok(!(await readFile(file)).includes(key));
  await a.call("crmRevoke", a.ref);
  await request(key, null, 401);
});
test("Repeated API and CSV requests are idempotent. Batch validation prevents a partial import", async (t) => {
  const { desk, request, restart } = await setup(t);
  const { call, ref, key } = await desk();
  const bad = { ...row, externalId: "B-8", terminal: "T1" };
  await call("crmImport", { ...ref, rows: [row, bad] }, 422);
  assert.equal((await request(key)).rows.length, 0);
  await request(key, { ...row, patientName: "X" }, 422);
  const [first, second] = await Promise.all([
    request(key, row, 201),
    request(key, row),
  ]);
  assert.deepEqual(first, second);
  await request(key, { ...row, plate: "07 SOMETHING" }, 409);
  assert.equal(first.status, "pending");
  assert.deepEqual(await call("crmImport", { ...ref, rows: [row] }), {
    created: 0,
    skipped: 1,
  });
  await restart();
  assert.deepEqual(await request(key, row), first);
  const item = { id: first.transferId, key: "desk" };
  const { invites } = await call("read", item);
  const driver = { id: item.id, key: invites.driver };
  await call("accept", driver, 403);
  await call("approve", item);
  await call("accept", driver);
  assert.equal((await request(key, null, 200, "/A-17")).driver, "accepted");
  const state = await call("read", driver);
  assert.ok(!state.externalId && !state.info.externalId);
  await call("step", { ...driver, stage: 1, revision: 0 }, 409);
  await call("step", { ...driver, stage: 1 });
  const arrival = await call("step", { ...driver, stage: 2 });
  const { pickupCode } = await call("read", {
    id: item.id,
    key: invites.passenger,
  });
  await call("step", {
    ...driver,
    stage: 3,
    pickupCode,
    revision: arrival.people.driver.revision,
  });
  await restart();
  const verified = await request(key, null, 200, "/A-17");
  assert.equal(verified.driver, "met");
  assert.ok(verified.verifiedAt);
  assert.ok(!("pickupCode" in verified));
  await call("step", { ...driver, stage: 4 });
  await restart();
  assert.deepEqual(await request(key, row), {
    status: "completed",
    transferId: item.id,
    externalId: row.externalId,
    verifiedAt: verified.verifiedAt,
  });
});
test("CSV mapping leaves unmapped columns in the browser, mobile driver swipes and clinic downloads status", async (t) => {
  const { url } = await fixture(t);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  t.after(() => browser.close());
  const errors = [];
  const page = async (width) => {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(7500);
    p.on("pageerror", (e) => errors.push(e.message));
    return p;
  };
  const a = await page(390);
  const requests = [];
  a.on("request", (r) => {
    if (r.url().endsWith("/api")) requests.push(r.postData());
  });
  await a.goto(url);
  await a.tap("#deskButton");
  await a.fill("[name=name]", "Akdeniz Klinik");
  await a.tap("[data-desk=deskCreate]");
  await a.waitForSelector("#deskButton.connected");
  await a.tap("#deskButton");
  await a.tap("[data-mode=crm]");
  await a.tap("[data-crm=api]");
  await a.waitForSelector("#keyState:not(:empty)");
  await a.tap("[data-crm=issue]");
  await a.waitForSelector("#keyOnce input");
  await a.tap("[data-crm=csv]");
  const csv =
    "Transfer kodu;Şoför;Plaka;Terminal;Enlem;Boylam;Not\r\nR-7;Deniz;07 TEST;T2;36.90021;30.80166;ignore-this-column";
  await a.setInputFiles("#crmFile", {
    name: "transfer.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await a.tap("[data-crm=preview]");
  await a.waitForSelector("[data-crm=import]");
  assert.ok(!requests.some((r) => r?.includes("ignore-this-column")));
  await mkdir("tmp", { recursive: true });
  await a.screenshot({ path: "tmp/csv07.png" });
  await a.tap("[data-crm=import]");
  await a.locator(".dispatchRow").tap();
  await a.tap("[data-act=approve]");
  const guest = await page(390);
  await guest.goto(await a.locator(".invite a").first().getAttribute("href"));
  const d = await page(320);
  await d.goto(await a.locator(".invite a").last().getAttribute("href"));
  await d.waitForSelector(".swipe");
  await d.screenshot({ path: "tmp/driver07.png" });
  assert.ok(
    await d.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await swipe(d);
  await a.getByText("Kabul etti", { exact: false }).first().waitFor();
  for (const stage of [0, 1, 2, 3]) {
    await d.waitForSelector(
      '.swipe[data-stage="' + stage + '"][data-action=step]',
    );
    if (stage === 3) d.once("dialog", (e) => e.accept());
    await swipe(d);
    if (stage === 2) {
      const code = await guest.locator(".pickupCard output").innerText();
      await d.fill("#codeDialog input", code);
      await d.tap("#codeDialog [type=submit]");
      await a.getByText("Buluşma doğrulandı").waitFor();
    }
  }
  await d.getByText("Transfer kapandı").waitFor();
  await a.goto(url);
  await a.tap("#deskButton.connected");
  await a.tap("[data-mode=crm]");
  const download = a.waitForEvent("download");
  await a.tap("[data-crm=export]");
  assert.match(
    await readFile(await (await download).path(), "utf8"),
    /"R-7".*"completed"/,
  );
  assert.deepEqual(errors, []);
});
test("CSV without coordinates uses an explicitly selected map pin only for its own terminal", async (t) => {
  const { url } = await fixture(t);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  t.after(() => browser.close());
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  p.setDefaultTimeout(7500);
  await p.goto(url);
  await p.locator("#map").click({ position: { x: 220, y: 148 } });
  await p.click("#deskButton");
  await p.fill("[name=name]", "Örnek Klinik");
  await p.click("[data-desk=deskCreate]");
  await p.click("#deskButton.connected");
  await p.click("[data-mode=crm]");
  for (const terminal of ["T1", "T2"]) {
    const text = "ID,Driver,Plate,Terminal\nB-17,Deniz,07 TEST," + terminal;
    await p.setInputFiles("#crmFile", {
      name: terminal + ".csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
    await p.check("#usePin");
    await p.click("[data-crm=preview]");
    if (terminal === "T1")
      await p.getByText(/koordinatlarını kontrol/).waitFor();
  }
  await p.click("[data-crm=import]");
  await p.getByText("CRM · B-17").waitFor();
  const openapi = await (await fetch(url + "/openapi.json")).json();
  assert.equal(openapi.openapi, "3.0.3");
});
