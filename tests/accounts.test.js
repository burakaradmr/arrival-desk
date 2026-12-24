import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat } from "node:fs/promises";
import { join, dirname } from "node:path";
import { chromium, webkit, devices } from "playwright-core";
import { fixture } from "./fixture.js";

const closed = (t) => fixture(t, undefined, { open: false });
const booking = {
  pin: { lat: 36.90021, lng: 30.80166 },
  plate: "07 TEST",
  driver: "Derya",
  terminal: "T2",
};
const password = "kapi-mavi-valiz";

test("Without an account only invitations work", async (t) => {
  const { client, admin } = await closed(t);
  await admin((a) => a.add("klinik", "Klinik", password));
  const guest = client(),
    clinic = client();
  for (const action of ["flights", "dispatch", "dispatchDemo"])
    await guest(action, { items: [] }, 401);
  await guest("create", booking, 401);
  await guest("deskCreate", { name: "Masa", items: [] }, 403);
  await guest("crmIssue", {}, 403);
  await clinic("login", { login: " Klinik ", password });
  const { desk } = await clinic("dispatch", { items: [] });
  assert.deepEqual([desk.name, desk.account], ["Klinik", true]);
  const room = await clinic("create", { ...booking, deskId: desk.id }, 201);
  const { invites } = await clinic("approve", room);
  await guest("read", room, 404);
  const passenger = { id: room.id, key: invites.passenger };
  assert.equal((await guest("read", passenger)).role, "passenger");
  await guest("step", { ...passenger, stage: 1 });
});

test("Clinics are separate and every browser of one clinic shares its desk", async (t) => {
  const { client, admin, restart, tick } = await closed(t);
  await admin(async (a) => {
    await a.add("bir", "Bir", password);
    await a.add("iki", "İki", password + "2");
    await assert.rejects(a.add("bir", "Tekrar", password));
    await assert.rejects(a.add("Büyük Harf", "x", password));
  });
  const [phone, desktop, other] = [client(), client(), client()];
  await phone("login", { login: "bir", password });
  await desktop("login", { login: "bir", password });
  await other("login", { login: "iki", password: password + "2" });
  const { desk } = await phone("dispatch", { items: [] });
  const room = await phone("create", { ...booking, deskId: desk.id }, 201);
  assert.equal((await desktop("dispatch", { items: [] })).rows.length, 1);
  assert.equal((await other("dispatch", { items: [] })).rows.length, 0);
  await other("read", room, 404);
  // Unlike a desk without an account, nothing is lost when every session ends.
  const { key } = await phone("crmIssue", { deskId: desk.id });
  await phone("deskLeave", { deskId: desk.id });
  await phone("dispatch", { items: [] }, 401);
  await restart();
  await desktop("read", room);
  tick(30 * 86400000);
  await desktop("dispatch", { items: [] }, 401);
  await desktop("login", { login: "bir", password });
  const again = await desktop("dispatch", { items: [] });
  assert.equal(again.desk.id, desk.id);
  assert.equal(
    (await desktop("crmStatus", { deskId: desk.id })).enabled,
    true,
    key,
  );
});

test("Guessing is limited per address and unknown names look the same", async (t) => {
  const { url, admin, tick, file } = await closed(t);
  await admin((a) => a.add("klinik", "Klinik", password));
  assert.ok(!(await readFile(file)).includes(password));
  process.env.TRUST_PROXY = "1";
  t.after(() => delete process.env.TRUST_PROXY);
  const attempt = async (ip, login, value) =>
    (
      await fetch(url + "/api", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
        body: JSON.stringify({ action: "login", login, password: value }),
      })
    ).status;
  const net = "2001:db8:1:2";
  assert.equal(await attempt("198.51.100.7", "yok", password), 403);
  // Parallel guesses count too, and a /64 is one address.
  const burst = await Promise.all(
    Array.from({ length: 3 }, () => attempt(net + "::1", "klinik", "yanlis")),
  );
  assert.ok(burst.every((s) => s === 403));
  for (let i = 3; i < 10; i++)
    assert.equal(await attempt(net + "::" + i, "klinik", "yanlis"), 403);
  assert.equal(await attempt(net + "::99", "klinik", password), 429);
  assert.equal(await attempt("198.51.100.7", "klinik", password), 200);
  tick(15 * 60000 + 1);
  assert.equal(await attempt(net + "::99", "klinik", password), 200);
});

test("Changing, resetting and disabling end the other sessions", async (t) => {
  const { client, admin, file } = await closed(t);
  await admin((a) => a.add("klinik", "Klinik", password));
  const [a, b] = [client(), client()];
  await a("login", { login: "klinik", password });
  await b("login", { login: "klinik", password });
  const { desk } = await a("dispatch", { items: [] });
  const ref = { deskId: desk.id };
  await a(
    "password",
    { ...ref, password: "yanlis-sifre", next: "x".repeat(12) },
    403,
  );
  await a("password", { ...ref, password, next: "kisa" }, 422);
  await a("password", { ...ref, password, next: "yeni-uzun-sifre" });
  await a("dispatch", { items: [] });
  await b("dispatch", { items: [] }, 401);
  await b("login", { login: "klinik", password }, 403);

  const secret = join(dirname(file), "sifre.txt");
  const cli = (...args) =>
    execFileSync(process.execPath, ["accounts.js", ...args], {
      env: { ...process.env, DESK_DB: file },
      encoding: "utf8",
    });
  const printed = cli("reset", "klinik", secret);
  assert.equal((await stat(secret)).mode & 0o777, 0o600);
  await a("dispatch", { items: [] }, 401);
  const fresh = (await readFile(secret, "utf8")).trim();
  assert.match(fresh, /^(\w{4}-){2}\w{4}$/);
  assert.ok(!printed.includes(fresh));
  await a("login", { login: "klinik", password: fresh });
  await a("crmIssue", ref);
  cli("disable", "klinik");
  await a("dispatch", { items: [] }, 401);
  await a("login", { login: "klinik", password: fresh }, 403);
});

test("Signing in on a phone and a computer, a wrong password and signing out", async (t) => {
  const { url, admin } = await closed(t);
  await admin((a) => a.add("klinik", "Dr. Deneme", password));
  const [cb, wb] = await Promise.all([
    chromium.launch({ args: ["--no-sandbox"] }),
    webkit.launch(),
  ]);
  t.after(() => Promise.all([cb.close(), wb.close()]));
  await mkdir("tmp/v12", { recursive: true });
  const errors = [];
  const open = async (browser, options, name) => {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    await page.getByRole("heading", { name: "Klinik girişi" }).waitFor();
    assert.equal(await page.locator("[name=driver],.pin").count(), 0);
    assert.ok(await page.locator("#deskButton").isHidden());
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: "tmp/v12/" + name + ".png" });
    return page;
  };
  const [pc, phone] = await Promise.all([
    open(cb, { viewport: { width: 1366, height: 844 } }, "login-pc"),
    open(wb, devices["iPhone 15"], "login-phone"),
  ]);
  await phone.fill("[name=login]", "klinik");
  await phone.fill("[name=password]", "yanlis-sifre");
  await phone.tap("#loginForm [type=submit]");
  await phone.getByText("Kullanıcı adı veya şifre hatalı.").waitFor();
  for (const page of [pc, phone]) {
    await page.fill("[name=login]", "klinik");
    await page.fill("[name=password]", password);
    await page.press("[name=password]", "Enter");
    await page.getByRole("heading", { name: "Karşılama planla" }).waitFor();
  }
  await pc.click("#demoBoard");
  await phone.waitForSelector(".dispatchRow");
  await phone.reload();
  await phone.waitForSelector(".dispatchRow");
  await pc.screenshot({ path: "tmp/v12/board.png" });
  await pc.click("#deskButton");
  assert.equal(await pc.locator("#deskTitle").innerText(), "Dr. Deneme");
  await pc.screenshot({ path: "tmp/v12/desk.png" });
  await pc.click("[data-mode=password]");
  await pc.fill("[name=password]", password);
  await pc.fill("[name=next]", "yeni-uzun-sifre");
  await pc.click('[data-desk="password"]');
  await pc.getByText("Şifre değiştirildi.").waitFor();
  await phone.getByText("Oturum sona erdi").waitFor();
  pc.on("dialog", (d) => d.accept());
  await pc.click("#deskButton");
  await pc.click('[data-desk="deskLeave"]');
  await pc.getByRole("heading", { name: "Klinik girişi" }).waitFor();
  assert.equal(await pc.locator(".dispatchRow").count(), 0);
  assert.deepEqual(errors, []);
});

test("Guests try transfers in their own tab, with limits and without a desk", async (t) => {
  const { client, admin, url } = await fixture(t, undefined, {
    open: false,
    guests: true,
  });
  await admin((a) => a.add("klinik", "Klinik", password));
  const [a, b, clinic] = [client(), client(), client()];
  const { items } = await a("dispatchDemo", {}, 201);
  assert.equal((await a("dispatch", { items })).rows.length, 3);
  assert.equal((await b("dispatch", { items: [] })).rows.length, 0);
  await a("deskCreate", { name: "Masa", items: [] }, 403);
  await a("crmIssue", {}, 403);
  await clinic("login", { login: "klinik", password });
  const board = await clinic("dispatch", { items: [] });
  assert.deepEqual([board.rows.length, board.guest], [0, false]);
  // Reopening the demo closes the oldest examples of that address.
  for (let i = 0; i < 8; i++) await b("dispatchDemo", {}, 201);
  assert.equal((await a("dispatch", { items })).rows.length, 0);
  // Planned transfers are never closed to make room.
  await b("create", booking, 429);
  const own = [];
  for (let i = 0; i < 8; i++) {
    await b("finish", (await b("dispatchDemo", {}, 201)).items[0]);
    own.push(await b("create", booking, 201));
  }
  await b("dispatchDemo", {}, 201);
  assert.equal((await b("dispatch", { items: own })).rows.length, 8);
  await clinic("create", { ...booking, deskId: board.desk.id }, 201);

  const browser = await webkit.launch();
  t.after(() => browser.close());
  const errors = [];
  const page = await browser.newPage(devices["iPhone 15"]);
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector("#demoBoard");
  await page.tap("#deskButton");
  await page.getByRole("heading", { name: "Klinik girişi" }).waitFor();
  await page.tap("#loginForm [type=button]");
  await page.getByRole("heading", { name: "Karşılama planla" }).waitFor();
  assert.deepEqual(errors, []);
});

test("The introduction page opens three roles of one transfer outside the app", async (t) => {
  const { url } = await fixture(t, undefined, { open: false, guests: true });
  const browser = await webkit.launch();
  t.after(() => browser.close());
  const errors = [];
  const context = await browser.newContext(devices["iPhone 17 Pro Max"]);
  context.setDefaultTimeout(9000);
  context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const page = await context.newPage();
  await page.goto(url + "/#demo");
  await page.waitForURL(url + "/sunum");
  await page.goto(url + "/sunum?fbclid=x");
  const open = async (role) => {
    const link = page.locator(`[data-role=${role}][href]`);
    const [tab] = await Promise.all([page.waitForEvent("popup"), link.tap()]);
    return tab;
  };
  const patient = await open("passenger");
  await patient.getByText("Klinik onayı bekleniyor").waitFor();
  const clinic = await open("clinic");
  await clinic.locator("[data-act=approve]").waitFor();
  assert.ok(
    await clinic.evaluate(
      () =>
        document.querySelector("[data-act=approve]").getBoundingClientRect()
          .bottom < innerHeight,
    ),
  );
  assert.equal(await clinic.locator(".invite").count(), 0);
  await clinic.screenshot({ path: "tmp/v14/onay.png" });
  await clinic.tap("[data-act=approve]");
  // The passenger starts close by, with the walk to the meeting point.
  await patient.getByText("Yürüyerek").waitFor();
  await patient.waitForTimeout(600);
  assert.ok((await patient.evaluate(() => map.getZoom())) >= 16);
  await patient.screenshot({ path: "tmp/v14/hasta.png" });
  await patient.tap("#trip");
  await patient.waitForTimeout(600);
  assert.ok((await patient.evaluate(() => map.getZoom())) <= 13);
  await patient.screenshot({ path: "tmp/v14/hasta-rota.png" });
  await patient.tap("#trip");
  await patient.waitForTimeout(600);
  assert.ok((await patient.evaluate(() => map.getZoom())) >= 16);
  await patient.getByRole("button", { name: "İndim" }).tap();
  await clinic.getByText("Yolcu · İndim").first().waitFor();
  await clinic.screenshot({ path: "tmp/v14/klinik.png" });
  await clinic.getByText("Transferler").first().tap();
  await clinic.locator(".dispatchRow").nth(2).waitFor();
  const driver = await open("driver");
  await driver.waitForSelector(".swipe");
  // A reload keeps the same transfer.
  const href = () =>
    page.locator("[data-role=driver][href]").getAttribute("href");
  const before = await href();
  await page.reload();
  assert.equal(await href(), before);
  await page.tap("#again");
  await page.getByText("yeni karşılama onay bekliyor").waitFor();
  assert.notEqual(await href(), before);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
});
