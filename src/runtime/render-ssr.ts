import { runSetup, type Component } from "./component.js";

export function escapeHtml(value: unknown): string {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function escapeAttr(value: unknown): string {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

export function ssrTree(component: Component, data: unknown): string {
  const parts: string[] = [];
  const { ctx } = runSetup(component, { data }, false);
  component.template.ssr(ctx, parts, component.components);
  return parts.join("");
}
