import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { create } from "../server.js";

test("Clinic, driver and Cyrillic passenger text use the same local font", async (ctx) => {
  const server = create(Date.now, async () => ({ rows: [] })).listen(
    0,
    "127.0.0.1",
  );
  ctx.after(() => server.close());
  await once(server, "listening");
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  ctx.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  page.setDefaultTimeout(7500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");

  async function checkText(selectors) {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    // Computed font-family alone cannot detect missing glyphs or an unavailable font file.
    const { root } = await cdp.send("DOM.getDocument");
    for (const selector of selectors) {
      const { nodeId } = await cdp.send("DOM.querySelector", {
        nodeId: root.nodeId,
        selector,
      });
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", {
        nodeId,
      });
      assert.ok(
        fonts.length &&
          fonts.every(
            (f) => f.isCustomFont && f.familyName === "Inter Variable",
          ),
        selector,
      );
    }
    const weights = await page.evaluate(() => [
      ...new Set(
        [...document.querySelectorAll("body *")]
          .filter((el) => el.offsetWidth && el.offsetHeight)
          .map((el) => getComputedStyle(el).fontWeight),
      ),
    ]);
    assert.deepEqual(weights.sort(), ["400", "500", "600"]);
  }
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.waitForSelector(".pin");
  await checkText([".brand", "h1", ".caption", ".leaflet-control-zoom a"]);
  async function checkSingleLine(selector) {
    for (const item of await page.locator(selector).all()) {
      assert.ok(
        await item.evaluate((el) => {
          const style = getComputedStyle(el);
          const height =
            el.clientHeight -
            parseFloat(style.paddingTop) -
            parseFloat(style.paddingBottom);
          return (
            height <= Math.ceil(parseFloat(style.lineHeight)) &&
            el.scrollWidth <= el.clientWidth
          );
        }),
        selector,
      );
    }
  }
  for (const width of [900, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await checkSingleLine(".caption");
  }
  await page.click("[data-act=demo]");
  await page.click("[data-act=approve]");
  const [guest, driver] = await page
    .locator(".invite a")
    .evaluateAll((links) => links.map((a) => a.href));
  await page.goto(driver);
  await page.waitForSelector(".swipe");
  await checkText([".swipeText", ".ticket small", "h1"]);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto(guest);
  await page.selectOption("#lang", "ru");
  await page.getByText("Ваше место встречи").waitFor();
  await checkText(["h1", ".eyebrow", ".activity p"]);
  await checkSingleLine(".vehicle b");
});
