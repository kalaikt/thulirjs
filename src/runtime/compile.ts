import { childCtx, listOf, readPath, renderChild, truthy, type CompiledTemplate } from "./component.js";
import {
  childCursor,
  claimAnyText,
  claimComment,
  claimElement,
  claimText,
  clearBetween,
  endCursor,
} from "./render-dom.js";
import { escapeAttr, escapeHtml } from "./render-ssr.js";
import { effect } from "./signal.js";

type Attr = { name: string; text?: string; path?: string[] };
type EventBind = { name: string; handler: string };
type Prop = { name: string; value?: string; path?: string[] };

type AstNode =
  | { kind: "text"; value: string }
  | { kind: "interp"; path: string[] }
  | { kind: "if"; path: string[]; children: AstNode[] }
  | { kind: "for"; item: string; list: string[]; child: AstNode }
  | { kind: "element"; tag: string; attrs: Attr[]; events: EventBind[]; children: AstNode[]; void: boolean }
  | { kind: "component"; name: string; props: Prop[] };

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const PATH = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FOR = /^([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([A-Za-z_][A-Za-z0-9_.]*)$/;

class Parser {
  private index = 0;
  private readonly source: string;

  constructor(source: string) {
    this.source = source;
  }

  parse(): AstNode[] {
    const nodes = this.parseNodes(null);
    this.skipWhitespace();
    if (!this.eof()) throw new Error(`Unexpected template input near ${this.rest()}`);
    if (nodes.length === 0) throw new Error("Template is empty");
    return nodes;
  }

  private eof(): boolean {
    return this.index >= this.source.length;
  }

  private rest(): string {
    return JSON.stringify(this.source.slice(this.index, this.index + 40));
  }

  private starts(value: string): boolean {
    return this.source.startsWith(value, this.index);
  }

  private expect(value: string): void {
    if (!this.starts(value)) throw new Error(`Expected ${JSON.stringify(value)} near ${this.rest()}`);
    this.index += value.length;
  }

  private skipWhitespace(): void {
    while (!this.eof() && /\s/.test(this.source[this.index] ?? "")) this.index += 1;
  }

  private parseNodes(stop: string | null): AstNode[] {
    const nodes: AstNode[] = [];
    while (!this.eof()) {
      if (stop && this.starts(`</${stop}`)) break;
      if (this.starts("</")) throw new Error(`Unexpected close tag near ${this.rest()}`);
      if (this.starts("{{")) {
        nodes.push({ kind: "interp", path: this.parseMustache() });
        continue;
      }
      if (this.starts("<")) {
        nodes.push(this.parseTag());
        continue;
      }
      const text = this.parseText();
      if (text) nodes.push(text);
    }
    return nodes;
  }

  private parseText(): AstNode | null {
    const start = this.index;
    while (!this.eof() && !this.starts("<") && !this.starts("{{")) this.index += 1;
    return normalizeText(this.source.slice(start, this.index));
  }

  private parseMustache(): string[] {
    this.expect("{{");
    this.skipWhitespace();
    const start = this.index;
    while (!this.eof() && !this.starts("}}")) this.index += 1;
    const raw = this.source.slice(start, this.index).trim();
    this.expect("}}");
    return parsePath(raw);
  }

  private parseTag(): AstNode {
    this.expect("<");
    const name = this.readName();
    const { attrs, events, selfClosing } = this.parseAttrs();
    const loop = takeFor(attrs);
    const condition = takeIf(attrs);
    let node: AstNode;
    if (name === "template") {
      if (!condition) throw new Error("<template> requires if=\"path\"");
      if (loop) throw new Error("<template> cannot use for");
      const children = selfClosing ? [] : this.parseChildren(name);
      node = { kind: "if", path: condition, children };
      return node;
    }
    if (/^[A-Z]/.test(name)) {
      if (!selfClosing) {
        const children = this.parseChildren(name);
        if (children.length > 0) throw new Error(`Component <${name}> cannot contain children`);
      }
      node = { kind: "component", name, props: attrs.map(toProp) };
    } else {
      const isVoid = VOID.has(name);
      const children = selfClosing || isVoid ? [] : this.parseChildren(name);
      node = { kind: "element", tag: name, attrs, events, children, void: isVoid || selfClosing };
    }
    if (loop) node = { kind: "for", item: loop.item, list: loop.list, child: node };
    if (condition) node = { kind: "if", path: condition, children: [node] };
    return node;
  }

  private parseChildren(name: string): AstNode[] {
    const nodes = this.parseNodes(name);
    this.expect(`</${name}>`);
    return nodes;
  }

  private parseAttrs(): { attrs: Attr[]; events: EventBind[]; selfClosing: boolean } {
    const attrs: Attr[] = [];
    const events: EventBind[] = [];
    while (!this.eof()) {
      this.skipWhitespace();
      if (this.starts("/>")) {
        this.index += 2;
        return { attrs, events, selfClosing: true };
      }
      if (this.starts(">")) {
        this.index += 1;
        return { attrs, events, selfClosing: false };
      }
      let dynamic = false;
      let event = false;
      if (this.starts("@")) {
        event = true;
        this.index += 1;
      } else if (this.starts(":")) {
        dynamic = true;
        this.index += 1;
      }
      const attrName = this.readName();
      this.skipWhitespace();
      this.expect("=");
      this.skipWhitespace();
      const raw = this.readQuoted();
      if (event) {
        if (!IDENT.test(raw)) throw new Error(`Event handler must be a name, got ${JSON.stringify(raw)}`);
        events.push({ name: attrName, handler: raw });
      } else if (attrName === "for" && !dynamic && FOR.test(raw)) {
        attrs.push({ name: attrName, text: raw });
      } else if (dynamic || attrName === "if") {
        attrs.push({ name: attrName, path: parsePath(raw) });
      } else {
        attrs.push({ name: attrName, text: raw });
      }
    }
    throw new Error("Unclosed tag");
  }

  private readName(): string {
    const match = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(this.source.slice(this.index));
    if (!match) throw new Error(`Expected a name near ${this.rest()}`);
    this.index += match[0].length;
    return match[0];
  }

  private readQuoted(): string {
    const quote = this.source[this.index];
    if (quote !== '"' && quote !== "'") throw new Error(`Expected a quoted value near ${this.rest()}`);
    this.index += 1;
    const end = this.source.indexOf(quote, this.index);
    if (end === -1) throw new Error("Unclosed attribute value");
    const value = this.source.slice(this.index, end);
    this.index = end + 1;
    return value;
  }
}

function normalizeText(value: string): AstNode | null {
  const text = value.includes("\n") ? value.trim() : value;
  if (!text) return null;
  return { kind: "text", value: text };
}

function parsePath(raw: string): string[] {
  if (!PATH.test(raw)) throw new Error(`Expected a property path, got ${JSON.stringify(raw)}`);
  return raw.split(".");
}

function takeFor(attrs: Attr[]): { item: string; list: string[] } | null {
  const index = attrs.findIndex((attr) => attr.name === "for" && attr.text && FOR.test(attr.text));
  if (index === -1) return null;
  const [attr] = attrs.splice(index, 1);
  const match = FOR.exec(attr.text ?? "");
  if (!match) return null;
  return { item: match[1], list: match[2].split(".") };
}

function takeIf(attrs: Attr[]): string[] | null {
  const index = attrs.findIndex((attr) => attr.name === "if");
  if (index === -1) return null;
  const [attr] = attrs.splice(index, 1);
  if (!attr.path) throw new Error('if="" must be a property path');
  return attr.path;
}

function toProp(attr: Attr): Prop {
  if (attr.path) return { name: attr.name, path: attr.path };
  return { name: attr.name, value: attr.text ?? "" };
}

class Gen {
  private nextId = 0;

  private id(prefix: string): string {
    this.nextId += 1;
    return `${prefix}${this.nextId}`;
  }

  source(nodes: AstNode[]): string {
    const ssr = this.emitSsr(nodes, "ctx");
    const create = this.emitCreate(nodes, "ctx", "doc", "parent", "anchor");
    const hydrate = this.emitHydrate(nodes, "ctx", "cursor");
    return `{
      ssr(ctx, parts, components) { ${ssr} },
      create(ctx, doc, components, parent, anchor) { ${create} },
      hydrate(ctx, cursor, components) { ${hydrate} }
    }`;
  }

  private emitSsr(nodes: AstNode[], ctx: string): string {
    return nodes.map((node) => this.ssrNode(node, ctx)).join("\n");
  }

  private emitCreate(nodes: AstNode[], ctx: string, doc: string, parent: string, anchor: string): string {
    return nodes.map((node) => this.createNode(node, ctx, doc, parent, anchor)).join("\n");
  }

  private emitHydrate(nodes: AstNode[], ctx: string, cursor: string): string {
    return nodes.map((node) => this.hydrateNode(node, ctx, cursor)).join("\n");
  }

  private ssrNode(node: AstNode, ctx: string): string {
    switch (node.kind) {
      case "text":
        return `parts.push(${JSON.stringify(escapeHtml(node.value))});`;
      case "interp":
        return `parts.push("<!--{-->"); parts.push(__ds_escapeHtml(__ds_readPath(${ctx}, ${json(node.path)}))); parts.push("<!--}-->");`;
      case "element": {
        const open: string[] = [`parts.push(${JSON.stringify(`<${node.tag}${staticAttrs(node.attrs)}`)});`];
        for (const attr of node.attrs) {
          if (!attr.path) continue;
          open.push(
            `parts.push(${JSON.stringify(` ${attr.name}="`)}); parts.push(__ds_escapeAttr(__ds_readPath(${ctx}, ${json(attr.path)}))); parts.push("\\"");`,
          );
        }
        open.push(`parts.push(">");`);
        const children = node.void ? "" : this.emitSsr(node.children, ctx);
        const close = node.void ? "" : `parts.push(${JSON.stringify(`</${node.tag}>`)});`;
        return [...open, children, close].filter(Boolean).join("\n");
      }
      case "if":
        return `parts.push("<!--if-->"); if (__ds_truthy(__ds_readPath(${ctx}, ${json(node.path)}))) { ${this.emitSsr(node.children, ctx)} } parts.push("<!--/if-->");`;
      case "for": {
        const item = this.id("__item");
        const childCtxName = this.id("__ctx");
        return `parts.push("<!--for-->"); for (const ${item} of __ds_listOf(__ds_readPath(${ctx}, ${json(node.list)}))) { const ${childCtxName} = __ds_childCtx(${ctx}, ${JSON.stringify(node.item)}, ${item}); ${this.ssrNode(node.child, childCtxName)} } parts.push("<!--/for-->");`;
      }
      case "component":
        return `__ds_renderChild(components[${JSON.stringify(node.name)}], ${json(node.props)}, ${ctx}, { mode: "ssr", parts });`;
      default:
        return "";
    }
  }

  private createNode(node: AstNode, ctx: string, doc: string, parent: string, anchor: string): string {
    switch (node.kind) {
      case "text":
        return `${parent}.insertBefore(${doc}.createTextNode(${JSON.stringify(node.value)}), ${anchor});`;
      case "interp": {
        const text = this.id("__t");
        return `${parent}.insertBefore(${doc}.createComment("{"), ${anchor}); const ${text} = ${doc}.createTextNode(""); ${parent}.insertBefore(${text}, ${anchor}); ${parent}.insertBefore(${doc}.createComment("}"), ${anchor}); __ds_effect(() => { ${text}.data = String(__ds_readPath(${ctx}, ${json(node.path)}) ?? ""); });`;
      }
      case "element": {
        const el = this.id("__el");
        const lines = [`const ${el} = ${doc}.createElement(${JSON.stringify(node.tag)});`];
        for (const attr of node.attrs) {
          if (attr.text !== undefined && !attr.path) {
            lines.push(`${el}.setAttribute(${JSON.stringify(attr.name)}, ${JSON.stringify(attr.text)});`);
          }
        }
        for (const attr of node.attrs) {
          if (!attr.path) continue;
          lines.push(
            `__ds_effect(() => { ${el}.setAttribute(${JSON.stringify(attr.name)}, String(__ds_readPath(${ctx}, ${json(attr.path)}) ?? "")); });`,
          );
        }
        for (const event of node.events) {
          lines.push(
            `${el}.addEventListener(${JSON.stringify(event.name)}, (event) => { const fn = ${ctx}[${JSON.stringify(event.handler)}]; if (typeof fn === "function") fn(event); });`,
          );
        }
        lines.push(`${parent}.insertBefore(${el}, ${anchor});`);
        if (!node.void) lines.push(this.emitCreate(node.children, ctx, doc, el, "null"));
        return lines.filter(Boolean).join("\n");
      }
      case "if": {
        const start = this.id("__start");
        const end = this.id("__end");
        return `const ${start} = ${doc}.createComment("if"); ${parent}.insertBefore(${start}, ${anchor}); const ${end} = ${doc}.createComment("/if"); ${parent}.insertBefore(${end}, ${anchor}); __ds_effect(() => { __ds_clearBetween(${start}, ${end}); if (__ds_truthy(__ds_readPath(${ctx}, ${json(node.path)}))) { ${this.emitCreate(node.children, ctx, doc, parent, end)} } });`;
      }
      case "for": {
        const start = this.id("__start");
        const end = this.id("__end");
        const item = this.id("__item");
        const childCtxName = this.id("__ctx");
        return `const ${start} = ${doc}.createComment("for"); ${parent}.insertBefore(${start}, ${anchor}); const ${end} = ${doc}.createComment("/for"); ${parent}.insertBefore(${end}, ${anchor}); __ds_effect(() => { __ds_clearBetween(${start}, ${end}); for (const ${item} of __ds_listOf(__ds_readPath(${ctx}, ${json(node.list)}))) { const ${childCtxName} = __ds_childCtx(${ctx}, ${JSON.stringify(node.item)}, ${item}); ${this.createNode(node.child, childCtxName, doc, parent, end)} } });`;
      }
      case "component":
        return `__ds_renderChild(components[${JSON.stringify(node.name)}], ${json(node.props)}, ${ctx}, { mode: "create", doc: ${doc}, parent: ${parent}, anchor: ${anchor} });`;
      default:
        return "";
    }
  }

  private hydrateNode(node: AstNode, ctx: string, cursor: string): string {
    switch (node.kind) {
      case "text":
        return `__ds_claimText(${cursor}, ${JSON.stringify(node.value)});`;
      case "interp": {
        const text = this.id("__t");
        return `__ds_claimComment(${cursor}, "{"); const ${text} = __ds_claimAnyText(${cursor}); __ds_claimComment(${cursor}, "}"); __ds_effect(() => { ${text}.data = String(__ds_readPath(${ctx}, ${json(node.path)}) ?? ""); });`;
      }
      case "element": {
        const el = this.id("__el");
        const child = this.id("__cur");
        const lines = [`const ${el} = __ds_claimElement(${cursor}, ${JSON.stringify(node.tag)});`];
        for (const attr of node.attrs) {
          if (!attr.path) continue;
          lines.push(
            `__ds_effect(() => { ${el}.setAttribute(${JSON.stringify(attr.name)}, String(__ds_readPath(${ctx}, ${json(attr.path)}) ?? "")); });`,
          );
        }
        for (const event of node.events) {
          lines.push(
            `${el}.addEventListener(${JSON.stringify(event.name)}, (event) => { const fn = ${ctx}[${JSON.stringify(event.handler)}]; if (typeof fn === "function") fn(event); });`,
          );
        }
        if (!node.void) {
          lines.push(`const ${child} = __ds_childCursor(${el});`);
          lines.push(this.emitHydrate(node.children, ctx, child));
          lines.push(`__ds_endCursor(${child});`);
        }
        return lines.filter(Boolean).join("\n");
      }
      case "if":
        return this.blockHydrate(
          "if",
          "/if",
          cursor,
          (inner) => `if (__ds_truthy(__ds_readPath(${ctx}, ${json(node.path)}))) { ${this.emitHydrate(node.children, ctx, inner)} }`,
          (doc, parent, anchor) =>
            `if (__ds_truthy(__ds_readPath(${ctx}, ${json(node.path)}))) { ${this.emitCreate(node.children, ctx, doc, parent, anchor)} }`,
          `__ds_truthy(__ds_readPath(${ctx}, ${json(node.path)}))`,
        );
      case "for": {
        const item = this.id("__item");
        const childCtxName = this.id("__ctx");
        return this.blockHydrate(
          "for",
          "/for",
          cursor,
          (inner) =>
            `for (const ${item} of __ds_listOf(__ds_readPath(${ctx}, ${json(node.list)}))) { const ${childCtxName} = __ds_childCtx(${ctx}, ${JSON.stringify(node.item)}, ${item}); ${this.hydrateNode(node.child, childCtxName, inner)} }`,
          (doc, parent, anchor) => {
            const nextItem = this.id("__item");
            const nextCtx = this.id("__ctx");
            return `for (const ${nextItem} of __ds_listOf(__ds_readPath(${ctx}, ${json(node.list)}))) { const ${nextCtx} = __ds_childCtx(${ctx}, ${JSON.stringify(node.item)}, ${nextItem}); ${this.createNode(node.child, nextCtx, doc, parent, anchor)} }`;
          },
          `__ds_listOf(__ds_readPath(${ctx}, ${json(node.list)}))`,
        );
      }
      case "component":
        return `__ds_renderChild(components[${JSON.stringify(node.name)}], ${json(node.props)}, ${ctx}, { mode: "hydrate", cursor: ${cursor} });`;
      default:
        return "";
    }
  }

  private blockHydrate(
    open: string,
    close: string,
    cursor: string,
    first: (inner: string) => string,
    next: (doc: string, parent: string, anchor: string) => string,
    track: string,
  ): string {
    const start = this.id("__start");
    const end = this.id("__end");
    const inner = this.id("__cur");
    const doc = this.id("__doc");
    const parent = this.id("__parent");
    const firstPass = this.id("__first");
    return `const ${start} = __ds_claimComment(${cursor}, ${JSON.stringify(open)}); let ${end} = null; let ${firstPass} = true; __ds_effect(() => { const __track = ${track}; if (${firstPass}) { ${firstPass} = false; const ${inner} = { node: ${start}.nextSibling }; ${first(inner)} if (!${inner}.node || ${inner}.node.nodeType !== 8 || ${inner}.node.nodeValue !== ${JSON.stringify(close)}) throw new Error(${JSON.stringify(`hydrate expected <!--${close}-->`)}); ${end} = ${inner}.node; ${cursor}.node = ${end}.nextSibling; return; } const ${doc} = ${start}.ownerDocument; const ${parent} = ${start}.parentNode; __ds_clearBetween(${start}, ${end}); ${next(doc, parent, end)} void __track; });`;
  }
}

function staticAttrs(attrs: Attr[]): string {
  let html = "";
  for (const attr of attrs) {
    if (attr.path || attr.text === undefined) continue;
    html += ` ${attr.name}="${escapeAttr(attr.text)}"`;
  }
  return html;
}

function json(value: unknown): string {
  return JSON.stringify(value);
}

export function compileTemplateToObjectSource(source: string): string {
  const nodes = new Parser(source).parse();
  return new Gen().source(nodes);
}

const HELPERS = [
  escapeHtml,
  escapeAttr,
  readPath,
  effect,
  truthy,
  listOf,
  childCtx,
  renderChild,
  claimElement,
  claimText,
  claimAnyText,
  claimComment,
  childCursor,
  endCursor,
  clearBetween,
];

export function instantiateTemplate(source: string): CompiledTemplate {
  const body = compileTemplateToObjectSource(source);
  const factory = new Function(
    "__ds_escapeHtml",
    "__ds_escapeAttr",
    "__ds_readPath",
    "__ds_effect",
    "__ds_truthy",
    "__ds_listOf",
    "__ds_childCtx",
    "__ds_renderChild",
    "__ds_claimElement",
    "__ds_claimText",
    "__ds_claimAnyText",
    "__ds_claimComment",
    "__ds_childCursor",
    "__ds_endCursor",
    "__ds_clearBetween",
    `"use strict"; return (${body});`,
  ) as (...args: unknown[]) => CompiledTemplate;
  return factory(...HELPERS);
}
