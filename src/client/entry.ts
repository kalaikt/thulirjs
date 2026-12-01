import { joinBase, stripBase } from "../base.js";
import { routes } from "thulirjs:routes";
import { loadRoute, type RouteData } from "../load-route.js";
import { createTree, hydrateTree } from "../runtime/render-dom.js";
import { matchRoute } from "../runtime/router.js";
import type { PageScope } from "../runtime/signal.js";

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app");
const app = root;
const base = __THULIRJS_BASE__;
let scope: PageScope | null = null;

function currentPath(): string {
  return stripBase(base, `${location.pathname}${location.search}`);
}

function paint(pathname: string, payload: RouteData, mode: "hydrate" | "create"): void {
  const matched = matchRoute(pathname, routes);
  scope?.stop();
  if (!matched) {
    scope = null;
    app.textContent = "Not found";
    return;
  }
  scope = mode === "hydrate"
    ? hydrateTree(matched.route.component, payload.data, app)
    : createTree(matched.route.component, payload.data, app);
  document.title = payload.title;
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute("content", payload.description);
}

function installRouter(navigate: (pathname: string, push: boolean) => Promise<void>): void {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest("a");
    if (!anchor || (anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return;
    const url = new URL(anchor.href, location.origin);
    if (url.origin !== location.origin) return;
    const next = stripBase(base, url.pathname + url.search);
    if (next === currentPath()) return;
    event.preventDefault();
    void navigate(next, true);
  });
  window.addEventListener("popstate", () => {
    void navigate(currentPath(), false);
  });
}

if (__THULIRJS_MODE__ === "csr") {
  void bootClient();
} else if (__THULIRJS_MODE__ === "hybrid") {
  bootHybrid();
} else {
  bootSsr();
}

async function bootClient(): Promise<void> {
  const pathname = currentPath();
  const payload = await loadRoute(pathname, routes);
  if (!payload) app.textContent = "Not found";
  else paint(pathname, payload, "create");
  installRouter(async (next, push) => {
    const loaded = await loadRoute(next, routes);
    if (!loaded) {
      location.assign(joinBase(base, next));
      return;
    }
    if (push) history.pushState({ thulirjs: true }, "", joinBase(base, next));
    paint(next, loaded, "create");
  });
}

function bootHybrid(): void {
  const pathname = currentPath();
  paint(pathname, readData(pathname), "hydrate");
  installRouter(async (next, push) => {
    const response = await fetch(`${joinBase(base, "_data")}?path=${encodeURIComponent(next)}`);
    if (!response.ok) {
      location.assign(joinBase(base, next));
      return;
    }
    const payload = (await response.json()) as RouteData;
    if (push) history.pushState({ thulirjs: true }, "", joinBase(base, next));
    paint(next, payload, "create");
  });
}

function bootSsr(): void {
  paint(currentPath(), readData(currentPath()), "hydrate");
}

function readData(pathname: string): RouteData {
  const el = document.getElementById("__DATA__");
  const data: unknown = el?.textContent ? JSON.parse(el.textContent) : null;
  const matched = matchRoute(pathname, routes);
  return {
    data,
    title: matched?.route.title?.(data) ?? document.title,
    description: matched?.route.description?.(data) ?? "",
  };
}
