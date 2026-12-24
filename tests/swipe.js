import assert from "node:assert/strict";
export async function swipe(page, ratio = 1, cancel = false) {
  const el = page.locator(".swipe");
  await el.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await el.boundingBox();
  const start = x + 32,
    cy = y + height / 2;
  const c = await page.context().newCDPSession(page);
  const touch = (type, x) =>
    c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y: cy }],
    });
  await touch("touchStart", start);
  for (let i = 1; i <= 6; i++)
    await touch("touchMove", start + ((width - 64) * ratio * i) / 6);
  assert.ok(await page.locator(".swipe.dragging").count());
  await touch(cancel ? "touchCancel" : "touchEnd");
  await c.detach();
  if (cancel || ratio < 0.86) await page.waitForTimeout(250);
}
