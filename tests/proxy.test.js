import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { fixture } from "./fixture.js";
import { redirect } from "../redirect.js";

function caller(url, headers) {
  return async (action, fields = {}, cookie = "") => {
    const r = await fetch(url + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie, ...headers },
      body: JSON.stringify({ action, ...fields }),
    });
    return { status: r.status, cookie: r.headers.get("set-cookie") };
  };
}
test("Forwarded headers count only behind a trusted local proxy", async (t) => {
  const { url } = await fixture(t);
  t.after(() => delete process.env.TRUST_PROXY);
  const https = { "X-Forwarded-Proto": "https" };
  assert.doesNotMatch(
    (await caller(url, https)("deskPrepare")).cookie,
    /Secure/,
  );
  process.env.TRUST_PROXY = "1";
  assert.match((await caller(url, https)("deskPrepare")).cookie, /; Secure$/);
  assert.doesNotMatch((await caller(url)("deskPrepare")).cookie, /Secure/);
});
test("One phone guessing pairing codes does not lock out another", async (t) => {
  const { url } = await fixture(t);
  process.env.TRUST_PROXY = "1";
  t.after(() => delete process.env.TRUST_PROXY);
  async function guess(ip) {
    const call = caller(url, { "X-Forwarded-For": ip });
    const { cookie } = await call("deskPrepare");
    return (await call("deskJoin", { code: "0" }, cookie.split(";")[0])).status;
  }
  for (let i = 0; i < 8; i++) assert.equal(await guess("100.64.0.1"), 403);
  assert.equal(await guess("100.64.0.1"), 429);
  assert.equal(await guess("100.64.0.2"), 403);
});
test("The old address redirects without leaving our origin", async (t) => {
  const server = redirect("https://desk.example:10443/").listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const old = "http://127.0.0.1:" + server.address().port;
  for (const path of ["/", "//other.example/x", "/api/v1/transfers?a=1"]) {
    const r = await fetch(old + path, { redirect: "manual" });
    assert.equal(r.status, 307);
    assert.equal(
      r.headers.get("location"),
      "https://desk.example:10443" + path,
    );
  }
});
