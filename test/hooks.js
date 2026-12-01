import { sep } from "node:path";
import { fileURLToPath } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "thulirjs") {
    return { url: new URL("../src/index.ts", import.meta.url).href, shortCircuit: true };
  }
  if (specifier === "thulirjs/codegen") {
    return { url: new URL("../src/runtime/codegen.ts", import.meta.url).href, shortCircuit: true };
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && specifier.endsWith(".js")) {
    try {
      const resolved = await nextResolve(`${specifier.slice(0, -3)}.ts`, context);
      const file = fileURLToPath(resolved.url);
      if (!file.includes(`${sep}node_modules${sep}`)) return resolved;
    } catch {
      // The JavaScript file is the real module.
    }
  }
  return nextResolve(specifier, context);
}
