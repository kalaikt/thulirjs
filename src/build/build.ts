import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { joinBase } from "../base.js";
import type { ThulirjsConfig } from "../config.js";
import { csrShell } from "../server/document.js";
import { thulirPlugin, thulirResolvePlugin } from "./esbuild-plugin.js";

export function packageDir(): string {
  return fileURLToPath(new URL("..", import.meta.url));
}

function entry(dir: string, name: string): string {
  const ts = path.join(dir, `${name}.ts`);
  return existsSync(ts) ? ts : path.join(dir, `${name}.js`);
}

function defines(config: ThulirjsConfig): Record<string, string> {
  return {
    __THULIRJS_MODE__: JSON.stringify(config.mode),
    __THULIRJS_PORT__: JSON.stringify(config.port),
    __THULIRJS_BASE__: JSON.stringify(config.base),
  };
}

export async function buildApp(config: ThulirjsConfig): Promise<{ client: string }> {
  const pkg = packageDir();
  rmSync(config.outDir, { recursive: true, force: true });
  mkdirSync(path.join(config.outDir, "assets"), { recursive: true });
  const plugins = [thulirResolvePlugin({ packageDir: pkg, routesFile: config.routesFile }), thulirPlugin];
  const define = defines(config);
  await esbuild.build({
    absWorkingDir: config.root,
    entryPoints: [entry(path.join(pkg, "client"), "entry")],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    outfile: path.join(config.outDir, "assets/app.js"),
    plugins,
    define,
    legalComments: "none",
  });
  const js = readFileSync(path.join(config.outDir, "assets/app.js"));
  const hash = createHash("sha256").update(js).digest("hex").slice(0, 10);
  const filename = `app.${hash}.js`;
  renameSync(path.join(config.outDir, "assets/app.js"), path.join(config.outDir, "assets", filename));
  const client = joinBase(config.base, `assets/${filename}`);
  writeFileSync(path.join(config.outDir, "manifest.json"), JSON.stringify({ client, mode: config.mode }));
  writeFileSync(
    path.join(config.outDir, "config.json"),
    `${JSON.stringify({ mode: config.mode, routes: config.routes, outDir: path.relative(config.root, config.outDir) || ".", port: config.port, base: config.base }, null, 2)}\n`,
  );
  if (config.mode === "csr") {
    writeFileSync(path.join(config.outDir, "index.html"), csrShell(client));
    console.log(`built ${client}`);
    return { client };
  }
  await esbuild.build({
    absWorkingDir: config.root,
    entryPoints: [entry(path.join(pkg, "server"), "index")],
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node22",
    outfile: path.join(config.outDir, "server.js"),
    plugins,
    define,
    legalComments: "none",
  });
  console.log(`built ${client}`);
  return { client };
}

export function verifyDeploy(config: ThulirjsConfig): void {
  const serverPath = path.join(config.outDir, "server.js");
  if (config.mode === "csr") {
    const index = path.join(config.outDir, "index.html");
    if (!existsSync(index)) throw new Error("CSR dist is missing index.html");
    if (existsSync(serverPath)) throw new Error("CSR dist must not include server.js");
    const html = readFileSync(index, "utf8");
    if (!html.includes('<div id="app"></div>')) throw new Error("CSR shell is missing an empty #app");
    if ((html.match(/<script src=/g) ?? []).length !== 1) throw new Error("CSR shell must include one script");
  } else {
    if (!existsSync(serverPath)) throw new Error("dist is missing server.js");
    const manifestPath = path.join(config.outDir, "manifest.json");
    if (!existsSync(manifestPath)) throw new Error("dist is missing manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { client: string };
    const asset = path.join(config.outDir, "assets", path.basename(manifest.client));
    if (!existsSync(asset)) throw new Error(`dist is missing ${path.basename(manifest.client)}`);
  }
  console.log(`Deployed ${config.mode} app to ${config.outDir}`);
  console.log("Start it with: thulirjs start");
}
