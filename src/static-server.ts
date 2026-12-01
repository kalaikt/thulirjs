import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { stripBase } from "./base.js";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

export function startStaticServer(root: string, port: number, base: string): void {
  const server = createServer((req, res) => {
    void serve(root, base, req, res);
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`thulirjs http://127.0.0.1:${port}${base}`);
  });
}

function serve(root: string, base: string, req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const pathname = stripBase(base, decodeURIComponent(url.pathname));
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
  const file = safeFile(root, relative);
  const target = file ?? path.join(root, "index.html");
  const type = TYPES[path.extname(target)] ?? "application/octet-stream";
  const cache = path.extname(target) === ".js" ? "public, max-age=31536000, immutable" : "no-cache";
  res.writeHead(200, { "content-type": type, "cache-control": cache });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  createReadStream(target).pipe(res);
}

function safeFile(root: string, relative: string): string | null {
  const file = path.normalize(path.join(root, relative));
  if (file !== root && !file.startsWith(`${root}${path.sep}`)) return null;
  if (!existsSync(file) || !statSync(file).isFile()) return null;
  return file;
}
