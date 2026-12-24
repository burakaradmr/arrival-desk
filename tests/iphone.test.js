import { test } from "node:test";
import { fixture } from "./fixture.js";
import { iphoneTransfer } from "./iphone.js";

test("iPhone sized WebKit completes a transfer and keeps sharing after losing GPS", async (t) => {
  const { url } = await fixture(t);
  await iphoneTransfer(url, "tmp/v10");
});
