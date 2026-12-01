import type { Component } from "./runtime/component.js";

export type RouteContext = {
  params: Record<string, string>;
  path: string;
};

export type Route = {
  path: string;
  component: Component;
  title?: (data: unknown) => string;
  description?: (data: unknown) => string;
  loader?: (ctx: RouteContext) => unknown | Promise<unknown>;
};
