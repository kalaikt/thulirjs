import type { CompiledTemplate } from "./component.js";
import { instantiateTemplate } from "./compile.js";

export function html(strings: TemplateStringsArray): CompiledTemplate {
  if (strings.length !== 1) {
    throw new Error("html templates cannot use ${} placeholders. Use {{ path }} inside the template.");
  }
  return instantiateTemplate(strings[0]);
}
