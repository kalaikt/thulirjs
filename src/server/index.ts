import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import { stripBase } from "../base.js";
import { loadRoute } from "../load-route.js";
import { routes } from "thulirjs:routes";
import { documentHeaders, jsonHeaders, renderRequest, scriptHeaders } from "./render.js";

const manifest = JSON.parse(readFileSync(new URL("./manifest.json", import.meta.url), "utf8")) as { client: string };
const port = __THULIRJS_PORT__;
const base = __THULIRJS_BASE__;

function send(res: ServerResponse, status: number, headers: Record<string, string>, body: string | Uint8Array): void {
  res.writeHead(status, headers);
  res.end(body);
}

export function startServer(): void {
  const server = createServer((req, res) => {
    void handle(req, res).catch((error: unknown) => {
      console.error(error);
      if (!res.headersSent) send(res, 500, { "content-type": "text/plain; charset=utf-8" }, "Internal error");
    });
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`thulirjs http://127.0.0.1:${port}${base}`);
  });
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, { allow: "GET, HEAD", "content-type": "text/plain; charset=utf-8" }, "Method not allowed");
    return;
  }
  if (url.pathname === "/favicon.ico") {
    send(res, 204, { "cache-control": "no-cache" }, "");
    return;
  }
  if (url.pathname === manifest.client) {
    const file = readFileSync(new URL(`./assets/${path.basename(manifest.client)}`, import.meta.url));
    send(res, 200, scriptHeaders(), req.method === "HEAD" ? "" : file);
    return;
  }
  const pathname = stripBase(base, url.pathname);
  if (pathname === "/_data") {
    const payload = await loadRoute(url.searchParams.get("path") ?? "/", routes);
    if (!payload) {
      send(res, 404, jsonHeaders(), JSON.stringify({ ok: false }));
      return;
    }
    send(res, 200, jsonHeaders(), JSON.stringify(payload));
    return;
  }
  const page = await renderRequest(pathname, req.headers["user-agent"], manifest.client, routes);
  send(res, page.status, page.headers["content-type"] ? page.headers : documentHeaders(), page.body);
}

startServer();
