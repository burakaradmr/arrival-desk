import { randomInt } from "node:crypto";

// Private to the running server. Never attach digits to serializable room data.
// A driver object survives a move into a clinic desk, but not a reassignment.
export function pickupCodes(now) {
  const entries = new WeakMap();
  function issue(driver) {
    const time = now();
    const entry = entries.get(driver) ?? { failures: 0 };
    if (entry.revision !== driver.revision || !(entry.expires > time)) {
      let code;
      do {
        code = String(randomInt(10000)).padStart(4, "0");
      } while (code === entry.code);
      Object.assign(entry, {
        code,
        revision: driver.revision,
        expires: time + 600000,
      });
      entries.set(driver, entry);
    }
    return entry.code;
  }
  function verify(driver, code) {
    const entry = entries.get(driver);
    const time = now();
    if (!entry || entry.revision !== driver.revision || entry.expires <= time)
      return 410;
    if (entry.retryAt > time) return 429;
    if (typeof code !== "string" || !/^\d{4}$/.test(code)) return 422;
    if (code !== entry.code) {
      // Changing arrival status must not reset the attempt limit.
      if (++entry.failures < 5) return 422;
      entry.retryAt = time + 60000;
      entry.failures = 0;
      return 429;
    }
    entries.delete(driver);
    return 200;
  }
  return { issue, verify };
}
