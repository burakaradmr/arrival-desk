// Clinic accounts. There is no public registration: the operator adds them.
//   DESK_DB=.state/arrival-desk.sqlite node accounts.js add <login> "<name>" [file]
//   ... reset <login> [file] | disable <login> | list
import {
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const cost = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const window = 15 * 60000;
const loginPattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
export const validPassword = (v) =>
  typeof v === "string" && v.length >= 10 && v.length <= 200;

async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 32, cost);
  return salt.toString("hex") + "." + key.toString("hex");
}
async function matches(password, stored) {
  const [salt, key] = stored.split(".").map((v) => Buffer.from(v, "hex"));
  return timingSafeEqual(await scrypt(password, salt, 32, cost), key);
}
// Checked when the login is unknown, so both answers take the same time.
const decoy = hashPassword(randomBytes(16).toString("hex"));

// One household or attacker usually controls a whole IPv6 /64.
export const network = (ip) =>
  ip.includes(":") && !ip.includes(".")
    ? ip.split(":").slice(0, 4).join(":")
    : ip;

export class Accounts {
  constructor(db, now) {
    this.db = db;
    this.now = now;
    this.failures = new Map();
    this.running = 0;
    db.exec(
      "PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS accounts(login TEXT PRIMARY KEY, name TEXT NOT NULL, password TEXT NOT NULL, desk TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, disabled INTEGER NOT NULL DEFAULT 0)",
    );
    this.byDesk = db.prepare(
      "SELECT login,name,password FROM accounts WHERE desk=? AND disabled=0",
    );
  }
  sweep() {
    for (const [key, f] of this.failures)
      if (f.until <= this.now()) this.failures.delete(key);
  }
  // Returns the account, 403 for wrong details or 429 when guessing too fast.
  async check(login, password, ip) {
    login = typeof login === "string" ? login.trim().toLowerCase() : "";
    password = typeof password === "string" ? password.trim() : "";
    if (!loginPattern.test(login) || !password || password.length > 200)
      return 403;
    const limits = [
      ["ip " + network(ip), 10],
      ["login " + login, 50],
    ];
    const counted = limits.map(([key, max]) => {
      let f = this.failures.get(key);
      if (!f || f.until <= this.now())
        this.failures.set(key, (f = { count: 0, until: this.now() + window }));
      return [f, max];
    });
    if (this.running >= 3 || counted.some(([f, max]) => f.count >= max))
      return 429;
    // Count before the slow check, otherwise parallel guesses slip through.
    for (const [f] of counted) f.count++;
    this.running++;
    try {
      const row = this.db
        .prepare(
          "SELECT login,name,desk,password FROM accounts WHERE login=? AND disabled=0",
        )
        .get(login);
      const ok = await matches(password, row?.password ?? (await decoy));
      if (!row || !ok) return 403;
      for (const [f] of counted) f.count--;
      return row;
    } finally {
      this.running--;
    }
  }
  async setPassword(login, password) {
    const hash = await hashPassword(password.trim());
    return this.db
      .prepare("UPDATE accounts SET password=? WHERE login=?")
      .run(hash, login).changes;
  }
  async add(login, name, password) {
    if (!loginPattern.test(login)) throw Error("Geçersiz kullanıcı adı");
    if (!name?.trim() || name.length > 40) throw Error("Ad 1-40 karakter");
    this.db
      .prepare(
        "INSERT INTO accounts(login,name,password,desk,created) VALUES(?,?,?,?,?)",
      )
      .run(
        login,
        name.trim(),
        await hashPassword(password),
        randomBytes(32).toString("hex"),
        this.now(),
      );
  }
  // Signs every browser out. Disabling also stops the CRM key.
  signOut(login, disable = false) {
    const row = this.db
      .prepare("SELECT desk FROM accounts WHERE login=?")
      .get(login);
    if (!row) return false;
    for (const table of [
      "devices",
      "pairing",
      ...(disable ? ["crm_keys"] : []),
    ])
      this.db.prepare("DELETE FROM " + table + " WHERE desk=?").run(row.desk);
    if (disable)
      this.db
        .prepare("UPDATE accounts SET disabled=1 WHERE login=?")
        .run(login);
    return true;
  }
}
// 60 bits without characters that look alike when typed from a phone.
export function newPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join(
      "",
    ),
  ).join("-");
}
async function main([command, login, ...rest]) {
  if (!process.env.DESK_DB) throw Error("DESK_DB gerekli");
  const db = new DatabaseSync(process.env.DESK_DB, { open: true });
  const accounts = new Accounts(db, Date.now);
  const secret = (password, file) => {
    if (!file) return console.log("Şifre: " + password);
    writeFileSync(file, password + "\n", { mode: 0o600, flag: "wx" });
    console.log("Şifre dosyası: " + file);
  };
  if (command === "add") {
    const password = newPassword();
    await accounts.add(login, rest[0], password);
    secret(password, rest[1]);
  } else if (command === "reset") {
    const password = newPassword();
    if (!(await accounts.setPassword(login, password)))
      throw Error("Hesap bulunamadı");
    accounts.signOut(login);
    secret(password, rest[0]);
  } else if (command === "disable") {
    if (!accounts.signOut(login, true)) throw Error("Hesap bulunamadı");
    console.log(login + " kapatıldı");
  } else if (command === "list")
    console.table(
      db
        .prepare("SELECT login,name,disabled FROM accounts ORDER BY login")
        .all(),
    );
  else throw Error("Komutlar: add, reset, disable, list");
  db.close();
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
