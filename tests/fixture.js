import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { create } from "../server.js";
export async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "arrival-test-"));
  const file = join(dir, "test.sqlite");
  let time = Date.now(),
    server;
  async function close() {
    await new Promise((r) => {
      server.close(r);
      server.closeAllConnections();
    });
  }
  async function start() {
    server = create(
      () => time,
      async () => ({ rows: [] }),
      file,
    ).listen(0, "127.0.0.1");
    await once(server, "listening");
  }
  await start();
  t.after(async () => {
    await close();
    await rm(dir, { recursive: true, force: true });
  });
  const url = () => "http://127.0.0.1:" + server.address().port;
  const client = () => {
    let cookie = "";
    return async function call(action, fields = {}, status = 200) {
      if (["deskCreate", "deskJoin"].includes(action))
        await call("deskPrepare");
      const r = await fetch(url() + "/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, action }),
      });
      if (Array.isArray(status))
        assert.ok(status.includes(r.status), action + " " + r.status);
      else assert.equal(r.status, status, action);
      const header = r.headers.get("set-cookie");
      if (header) {
        assert.match(header, /HttpOnly; SameSite=Strict/);
        cookie = header.split(";")[0];
      }
      return r.json();
    };
  };
  return {
    file,
    client,
    url: url(),
    origin: url,
    restart: async () => {
      await close();
      await start();
    },
    tick: (ms) => (time += ms),
  };
}
