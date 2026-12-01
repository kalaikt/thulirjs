import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const THULIRJS_MODES = ["csr", "hybrid", "ssr"] as const;

export type ThulirjsMode = (typeof THULIRJS_MODES)[number];

export type ThulirjsConfig = {
  mode: ThulirjsMode;
  routes: string;
  routesFile: string;
  outDir: string;
  port: number;
  base: string;
  root: string;
};

export function loadConfig(cwd: string): ThulirjsConfig {
  const file = path.join(cwd, "config.json");
  if (!existsSync(file)) throw new Error(`Missing config.json in ${cwd}`);
  const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  if (typeof raw.mode !== "string" || !THULIRJS_MODES.includes(raw.mode as ThulirjsMode)) {
    throw new Error("mode must be csr, hybrid, or ssr");
  }
  if (typeof raw.routes !== "string" || raw.routes.length === 0) throw new Error("routes must be a file path");
  const routesFile = path.resolve(cwd, raw.routes);
  if (!existsSync(routesFile)) throw new Error(`routes not found: ${raw.routes}`);
  const outDir = path.resolve(cwd, typeof raw.outDir === "string" && raw.outDir.length > 0 ? raw.outDir : "dist");
  const port = raw.port === undefined ? 4080 : raw.port;
  if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("port must be an integer from 1 to 65535");
  }
  const baseInput = raw.base === undefined ? "/" : raw.base;
  if (typeof baseInput !== "string" || !baseInput.startsWith("/")) throw new Error("base must start with /");
  const base = baseInput.endsWith("/") ? baseInput : `${baseInput}/`;
  return {
    mode: raw.mode as ThulirjsMode,
    routes: raw.routes,
    routesFile,
    outDir,
    port,
    base,
    root: cwd,
  };
}
