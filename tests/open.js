import { create as createServer } from "../server.js";
// Most tests cover transfers, not accounts, and run without signing in.
export const create = (now, source, file) =>
  createServer(now, source, file, { open: true });
