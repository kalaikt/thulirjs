import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { loadConfig } from "../src/config.js";

function app(config: Record<string, unknown>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "thulirjs-config-"));
  mkdirSync(path.join(dir, "src"));
  writeFileSync(path.join(dir, "src/routes.ts"), "export const routes = [];\n");
  writeFileSync(path.join(dir, "config.json"), JSON.stringify({ routes: "./src/routes.ts", ...config }));
  return dir;
}

describe("config", () => {
  it("accepts csr, hybrid, and ssr", () => {
    for (const mode of ["csr", "hybrid", "ssr"] as const) {
      const config = loadConfig(app({ mode }));
      assert.equal(config.mode, mode);
      assert.equal(config.port, 4080);
      assert.equal(config.base, "/");
    }
  });

  it("rejects an unknown mode and a missing file", () => {
    assert.throws(() => loadConfig(app({ mode: "static" })), /mode must be csr, hybrid, or ssr/);
    assert.throws(() => loadConfig(tmpdir()), /Missing config.json/);
  });
});
