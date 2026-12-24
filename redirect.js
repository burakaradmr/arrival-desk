// Keeps an old plain HTTP address working by sending it to PUBLIC_URL.
// Browsers carry the #invite fragment over to the new address themselves.
import http from "node:http";
import { fileURLToPath } from "node:url";

export function redirect(target) {
  const { origin } = new URL(target);
  return http.createServer((req, res) => {
    // Concatenate so that "//other.example" stays a path on our own origin.
    res.writeHead(307, {
      Location: origin + (req.url.startsWith("/") ? req.url : "/"),
      "Cache-Control": "no-store",
    });
    res.end();
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  redirect(process.env.PUBLIC_URL).listen(
    Number(process.env.PORT || 8037),
    process.env.HOST || "127.0.0.1",
  );
