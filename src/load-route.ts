import type { Route } from "./route.js";
import { matchRoute } from "./runtime/router.js";

export type RouteData = {
  data: unknown;
  title: string;
  description: string;
};

export async function loadRoute(pathname: string, routes: readonly Route[]): Promise<RouteData | null> {
  const matched = matchRoute(pathname, routes);
  if (!matched) return null;
  let data: unknown = {};
  if (matched.route.loader) {
    data = await matched.route.loader({ params: matched.params, path: pathname });
    if (data == null) return null;
  }
  return {
    data,
    title: matched.route.title?.(data) ?? "App",
    description: matched.route.description?.(data) ?? "",
  };
}
