import { isSignal, signal, untrack } from "./signal.js";

export { signal };

export type Cursor = { node: ChildNode | null };

export type CompiledTemplate = {
  ssr(ctx: object, parts: string[], components: Record<string, Component>): void;
  create(
    ctx: object,
    doc: Document,
    components: Record<string, Component>,
    parent: Node,
    anchor: Node | null,
  ): void;
  hydrate(ctx: object, cursor: Cursor, components: Record<string, Component>): void;
};

export type Component = {
  name: string;
  components: Record<string, Component>;
  setup?: (props: Record<string, unknown>) => Record<string, unknown> | void;
  template: CompiledTemplate;
};

export function defineComponent(def: {
  name: string;
  components?: Record<string, Component>;
  setup?: (props: Record<string, unknown>) => Record<string, unknown> | void;
  template: CompiledTemplate;
}): Component {
  return {
    name: def.name,
    components: def.components ?? {},
    setup: def.setup,
    template: def.template,
  };
}

let mounts: Array<() => void> | null = null;

export function onMount(fn: () => void): void {
  mounts?.push(fn);
}

export function readPath(ctx: unknown, path: readonly string[]): unknown {
  let current: unknown = ctx;
  for (const key of path) {
    if (current == null || (typeof current !== "object" && typeof current !== "function")) return "";
    current = (current as Record<string, unknown>)[key];
    if (isSignal(current)) current = current();
  }
  return current == null ? "" : current;
}

export function childCtx(parent: object, name: string, value: unknown): object {
  return new Proxy(parent, {
    get(target, key, receiver) {
      if (key === name) return value;
      return Reflect.get(target, key, receiver);
    },
    has(target, key) {
      return key === name || Reflect.has(target, key);
    },
  });
}

export function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function truthy(value: unknown): boolean {
  return Boolean(value);
}

function bindCtx(state: Record<string, unknown>, props: object): object {
  return new Proxy(props, {
    get(target, key, receiver) {
      if (typeof key === "string" && Object.prototype.hasOwnProperty.call(state, key)) return state[key];
      return Reflect.get(target, key, receiver);
    },
    has(target, key) {
      if (typeof key === "string" && Object.prototype.hasOwnProperty.call(state, key)) return true;
      return Reflect.has(target, key);
    },
  });
}

export function runSetup(
  component: Component,
  props: object,
  collectMount: boolean,
): { ctx: object; hooks: Array<() => void> } {
  const hooks: Array<() => void> = [];
  const previous = mounts;
  mounts = collectMount ? hooks : null;
  try {
    const state = untrack(() => component.setup?.(props as Record<string, unknown>) ?? {});
    return { ctx: bindCtx(state, props), hooks };
  } finally {
    mounts = previous;
  }
}

export type PropSpec = { name: string; value?: unknown; path?: string[] };

export type RenderHost = {
  mode: "ssr" | "create" | "hydrate";
  parts?: string[];
  doc?: Document;
  parent?: Node;
  anchor?: Node | null;
  cursor?: Cursor;
};

export function renderChild(component: Component | undefined, specs: PropSpec[], parentCtx: object, host: RenderHost): void {
  if (!component) throw new Error("Unknown child component");
  const props: Record<string, unknown> = {};
  for (const spec of specs) {
    if (spec.path) {
      const path = spec.path;
      Object.defineProperty(props, spec.name, {
        enumerable: true,
        get() {
          return readPath(parentCtx, path);
        },
      });
    } else {
      props[spec.name] = spec.value;
    }
  }
  const { ctx, hooks } = runSetup(component, props, host.mode !== "ssr");
  if (host.mode === "ssr") {
    component.template.ssr(ctx, host.parts ?? [], component.components);
    return;
  }
  if (host.mode === "create") {
    if (!host.doc || !host.parent) throw new Error("create host is incomplete");
    component.template.create(ctx, host.doc, component.components, host.parent, host.anchor ?? null);
    for (const hook of hooks) hook();
    return;
  }
  if (!host.cursor) throw new Error("hydrate host is incomplete");
  component.template.hydrate(ctx, host.cursor, component.components);
  for (const hook of hooks) hook();
}
