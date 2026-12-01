#!/usr/bin/env node
import { existsSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { buildApp, verifyDeploy } from "./build/build.js";
import { loadConfig } from "./config.js";
import { startStaticServer } from "./static-server.js";

const command = process.argv[2];

try {
  const config = loadConfig(process.cwd());
  if (command === "build") {
    await buildApp(config);
  } else if (command === "deploy") {
    await buildApp(config);
    verifyDeploy(config);
  } else if (command === "start") {
    await start(config);
  } else {
    console.error("Usage: thulirjs build | deploy | start");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

async function start(config: ReturnType<typeof loadConfig>): Promise<void> {
  if (config.mode === "csr") {
    const index = path.join(config.outDir, "index.html");
    if (!existsSync(index)) throw new Error("Missing dist. Run thulirjs build first.");
    startStaticServer(config.outDir, config.port, config.base);
    return;
  }
  const server = path.join(config.outDir, "server.js");
  if (!existsSync(server)) throw new Error("Missing dist. Run thulirjs build first.");
  const child = spawn(process.execPath, [server], { stdio: "inherit" });
  const code = await new Promise<number>((resolve) => {
    child.on("exit", (status) => resolve(status ?? 0));
  });
  process.exitCode = code;
}
