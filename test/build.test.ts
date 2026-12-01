import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { buildApp, verifyDeploy } from "../src/build/build.js";
import { loadConfig, type ThulirjsConfig, type ThulirjsMode } from "../src/config.js";

const demo = path.resolve("examples/demo");

function configFor(mode: ThulirjsMode): ThulirjsConfig {
  const config = loadConfig(demo);
  return { ...config, mode, outDir: mkdtempSync(path.join(tmpdir(), `thulirjs-${mode}-`)) };
}

describe("build", () => {
  for (const mode of ["csr", "hybrid", "ssr"] as const) {
    it(`writes a ${mode} dist`, async () => {
      const config = configFor(mode);
      try {
        await buildApp(config);
        verifyDeploy(config);
        const asset = readFileSync(path.join(config.outDir, "manifest.json"), "utf8");
        const client = JSON.parse(asset).client as string;
        const source = readFileSync(path.join(config.outDir, "assets", path.basename(client)), "utf8");
        if (mode === "csr") {
          assert.equal(exists(config, "server.js"), false);
          assert.match(readFileSync(path.join(config.outDir, "index.html"), "utf8"), /<div id="app"><\/div>/);
          assert.match(source, /pushState/);
          assert.doesNotMatch(source, /\/_data/);
        } else {
          assert.equal(exists(config, "server.js"), true);
          assert.equal(exists(config, "index.html"), false);
        }
        if (mode === "hybrid") {
          assert.match(source, /pushState/);
          assert.match(source, /"_data"/);
        }
        if (mode === "ssr") assert.doesNotMatch(source, /pushState/);
      } finally {
        rmSync(config.outDir, { recursive: true, force: true });
      }
    });
  }
});

function exists(config: ThulirjsConfig, name: string): boolean {
  try {
    readFileSync(path.join(config.outDir, name));
    return true;
  } catch {
    return false;
  }
}
