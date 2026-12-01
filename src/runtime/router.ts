export type RouteLike = { path: string };

export type Match<T extends RouteLike> = { route: T; params: Record<string, string> };

export function matchRoute<T extends RouteLike>(pathname: string, routes: readonly T[]): Match<T> | null {
  const path = normalize(pathname);
  for (const route of routes) {
    const params = matchPath(route.path, path);
    if (params) return { route, params };
  }
  return null;
}

function normalize(pathname: string): string {
  const query = pathname.indexOf("?");
  const bare = (query === -1 ? pathname : pathname.slice(0, query)).replace(/\/+$/, "");
  return bare === "" ? "/" : bare;
}

function matchPath(pattern: string, path: string): Record<string, string> | null {
  if (pattern === "/") return path === "/" ? {} : null;
  const keys = pattern.split("/").filter(Boolean);
  const parts = path.split("/").filter(Boolean);
  if (keys.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index];
    const part = parts[index];
    if (key.startsWith(":")) params[key.slice(1)] = decodeURIComponent(part);
    else if (key !== part) return null;
  }
  return params;
}
