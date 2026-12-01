import { loadRoute } from "../load-route.js";
import type { Route } from "../route.js";
import { matchRoute } from "../runtime/router.js";
import { ssrTree } from "../runtime/render-ssr.js";
import { isBot } from "./bots.js";
import { documentShell } from "./document.js";

export type PageResult = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

export function documentHeaders(): Record<string, string> {
  return {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-cache",
  };
}

export function scriptHeaders(): Record<string, string> {
  return {
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "public, max-age=31536000, immutable",
  };
}

export function jsonHeaders(): Record<string, string> {
  return {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-cache",
  };
}

export async function renderRequest(
  pathname: string,
  userAgent: string | undefined,
  clientSrc: string,
  routes: readonly Route[],
): Promise<PageResult> {
  const loaded = await loadRoute(pathname, routes);
  const bot = isBot(userAgent);
  if (!loaded) {
    return {
      status: 404,
      headers: documentHeaders(),
      body: documentShell({
        title: "Not found",
        description: "That page is not on this site.",
        body: "<main><h1>Not found</h1></main>",
        data: null,
        clientSrc: bot ? null : clientSrc,
      }),
    };
  }
  const matched = matchRoute(pathname, routes);
  if (!matched) throw new Error(`Route disappeared for ${pathname}`);
  const body = ssrTree(matched.route.component, loaded.data);
  return {
    status: 200,
    headers: documentHeaders(),
    body: documentShell({
      title: loaded.title,
      description: loaded.description,
      body,
      data: loaded.data,
      clientSrc: bot ? null : clientSrc,
    }),
  };
}
