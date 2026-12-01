import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import type { Plugin } from "esbuild";
import { compileTemplateToObjectSource } from "../runtime/compile.js";

const HELPERS = [
  "escapeHtml as __ds_escapeHtml",
  "escapeAttr as __ds_escapeAttr",
  "readPath as __ds_readPath",
  "effect as __ds_effect",
  "truthy as __ds_truthy",
  "listOf as __ds_listOf",
  "childCtx as __ds_childCtx",
  "renderChild as __ds_renderChild",
  "claimElement as __ds_claimElement",
  "claimText as __ds_claimText",
  "claimAnyText as __ds_claimAnyText",
  "claimComment as __ds_claimComment",
  "childCursor as __ds_childCursor",
  "endCursor as __ds_endCursor",
  "clearBetween as __ds_clearBetween",
];

export function transformModule(source: string, helperSpecifier: string): string {
  if (!source.includes("html`")) return source;
  const replaced = source.replace(/html`([\s\S]*?)`/g, (_match, template: string) => {
    return `(${compileTemplateToObjectSource(template)})`;
  });
  const withoutHtml = removeImportedName(replaced, "html");
  return `import {\n  ${HELPERS.join(",\n  ")}\n} from ${JSON.stringify(helperSpecifier)};\n${withoutHtml}`;
}

function removeImportedName(source: string, name: string): string {
  return source.replace(/import\s*\{([\s\S]*?)\}\s*from\s*(['"][^'"]+['"])\s*;?/g, (full, inner: string, from: string) => {
    const parts = inner.split(",").map((part) => part.trim()).filter(Boolean);
    if (!parts.includes(name)) return full;
    const kept = parts.filter((part) => part !== name);
    if (kept.length === 0) return "";
    return `import { ${kept.join(", ")} } from ${from};`;
  });
}

export function thulirResolvePlugin(options: { packageDir: string; routesFile: string }): Plugin {
  return {
    name: "thulirjs-resolve",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path === "thulirjs:routes") return { path: options.routesFile };
        if (args.path === "thulirjs" || args.path === "thulirjs/codegen") {
          const file = args.path === "thulirjs" ? "index" : path.join("runtime", "codegen");
          const ts = path.join(options.packageDir, `${file}.ts`);
          const js = path.join(options.packageDir, `${file}.js`);
          return { path: existsSync(ts) ? ts : js };
        }
        if (!args.path.endsWith(".js") || !args.importer) return null;
        const candidate = path.resolve(path.dirname(args.importer), args.path.replace(/\.js$/, ".ts"));
        if (existsSync(candidate)) return { path: candidate };
        return null;
      });
    },
  };
}

export const thulirPlugin: Plugin = {
  name: "thulirjs-html",
  setup(build) {
    build.onLoad({ filter: /\.ts$/ }, async (args) => {
      if (args.path.includes(`${path.sep}node_modules${path.sep}`)) return null;
      const source = await fs.readFile(args.path, "utf8");
      if (!source.includes("html`")) return null;
      return { contents: transformModule(source, "thulirjs/codegen"), loader: "ts" };
    });
  },
};
