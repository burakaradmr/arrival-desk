// Runs one transfer with two iPhone sized Safari engine (WebKit) sessions.
// Against a running server, with a clinic account:
//   DESK_LOGIN=... DESK_PASSWORD=... node tests/iphone.js https://address
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { webkit, devices } from "playwright-core";

const pin = { lat: 36.90021, lng: 30.80166 };
export async function iphoneTransfer(url, shots, account) {
  await mkdir(shots, { recursive: true });
  let cookie = "";
  const call = async (action, fields) => {
    const r = await fetch(url + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ ...fields, action }),
    });
    assert.ok(r.ok, action + " " + r.status);
    cookie = r.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return r.json();
  };
  let deskId;
  if (account) {
    await call("login", account);
    deskId = (await call("dispatch", { items: [] })).desk.id;
  }
  const room = await call("create", {
    deskId,
    terminal: "T2",
    pin,
    driver: "Test",
    plate: "07 TEST",
    vehicle: "V-Class",
  });
  const browser = await webkit.launch();
  const errors = [];
  let done = false;
  try {
    const { invites } = await call("approve", room);
    const open = async (role, device) => {
      const context = await browser.newContext({
        ...devices[device],
        permissions: ["geolocation"],
        geolocation: { latitude: pin.lat, longitude: pin.lng, accuracy: 5 },
      });
      await context.addInitScript(() => {
        const original = navigator.geolocation.watchPosition;
        navigator.geolocation.watchPosition = function (ok, fail, options) {
          window.gpsError = fail;
          return original.call(this, ok, fail, options);
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      page.on("pageerror", (e) => errors.push(role + ": " + e.message));
      await page.goto(url + "/#" + [room.id, invites[role], role].join("."));
      return page;
    };
    const [p, d] = await Promise.all([
      open("passenger", "iPhone 15"),
      open("driver", "iPhone SE"),
    ]);
    assert.ok(await p.evaluate(() => isSecureContext));
    await Promise.all([p.tap("[data-act=gps]"), d.tap("[data-act=gps]")]);
    await p.waitForSelector(".dot.driver");
    await d.waitForSelector(".dot.passenger");
    // WebKit once squeezed the question into the first column of this grid.
    assert.equal(
      await p.evaluate(
        () =>
          new Set(
            [...document.querySelectorAll(".dispatch fieldset button")].map(
              (e) => e.offsetTop,
            ),
          ).size,
      ),
      1,
    );
    const icon = await fetch(url + "/arrow-right.svg");
    assert.match(icon.headers.get("cache-control"), /max-age=[1-9]/);
    // Losing the fix indoors must not end sharing. Denying access must.
    const fail = (code) =>
      p.evaluate((code) => {
        gpsError({ code, PERMISSION_DENIED: 1 });
        return { sharing: watch !== null, notice: notice.textContent };
      }, code);
    for (const code of [2, 3]) {
      const after = await fail(code);
      assert.equal(after.sharing, true);
      assert.match(after.notice, /Finding your location/);
    }
    assert.equal((await fail(1)).sharing, false);
    await d.waitForSelector(".dot.passenger", { state: "detached" });
    await p.tap("[data-act=gps]");
    await d.waitForSelector(".dot.passenger");

    const slide = async (stage) => {
      await d.waitForSelector(`.swipe[data-stage="${stage}"]:not([disabled])`);
      const button = d.locator(".swipe");
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      const y = box.y + box.height / 2;
      await d.mouse.move(box.x + 32, y);
      await d.mouse.down();
      await d.mouse.move(box.x + box.width - 8, y, { steps: 8 });
      await d.mouse.up();
    };
    await slide(0);
    await d.waitForSelector('.swipe[data-stage="0"][data-action="step"]');
    await slide(0);
    await slide(1);
    const code = await p.locator(".pickupCard output").innerText();
    await p.screenshot({ path: shots + "/passenger.png" });
    await slide(2);
    const field = d.locator("#codeDialog input");
    await field.pressSequentially(code, { delay: 60 });
    // Safari zooms into fields smaller than 16px and leaves the page zoomed.
    for (const page of [p, d])
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("input,select,textarea")].every(
              (e) => parseFloat(getComputedStyle(e).fontSize) >= 16,
            ),
        ),
      );
    await d.screenshot({ path: shots + "/driver.png" });
    await d.tap("#codeDialog [type=submit]");
    await p.getByText("Pickup confirmed").waitFor();
    await d.getByText("Buluşma doğrulandı").waitFor();
    d.once("dialog", (dialog) => dialog.accept());
    await slide(3);
    await p.getByText("Transfer closed").waitFor();
    done = true;
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    if (!done) await call("finish", room);
    if (account) await call("deskLeave", { deskId });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await iphoneTransfer(new URL(process.argv[2]).origin, "tmp/live", {
    login: process.env.DESK_LOGIN,
    password: process.env.DESK_PASSWORD,
  });
  console.log("iPhone boyutunda WebKit ile transfer tamamlandı.");
}
