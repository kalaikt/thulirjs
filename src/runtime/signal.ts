export const SIGNAL: unique symbol = Symbol.for("thulirjs.signal");

export type Signal<T> = {
  (): T;
  set(next: T): void;
  [SIGNAL]: true;
};

type Dep = { subs: Set<Fx> };

type Scope = { effects: Fx[] };

type Fx = {
  deps: Set<Dep>;
  child: Scope;
  dead: boolean;
  fn: () => void;
  run: () => void;
  dispose: () => void;
};

const stack: Scope[] = [];
let active: Fx | null = null;

export function isSignal(value: unknown): value is Signal<unknown> {
  return typeof value === "function" && (value as Signal<unknown>)[SIGNAL] === true;
}

export function signal<T>(initial: T): Signal<T> {
  let value = initial;
  const subs = new Set<Fx>();
  const dep: Dep = { subs };
  const read = (() => {
    if (active && !active.dead) {
      subs.add(active);
      active.deps.add(dep);
    }
    return value;
  }) as Signal<T>;
  read[SIGNAL] = true;
  read.set = (next: T) => {
    if (Object.is(next, value)) return;
    value = next;
    for (const fx of [...subs]) fx.run();
  };
  return read;
}

function disposeScope(scope: Scope): void {
  const effects = scope.effects.splice(0);
  for (const fx of effects) fx.dispose();
}

function createFx(fn: () => void): Fx {
  const fx: Fx = {
    deps: new Set(),
    child: { effects: [] },
    dead: false,
    fn,
    run() {
      if (fx.dead) return;
      disposeScope(fx.child);
      for (const dep of fx.deps) dep.subs.delete(fx);
      fx.deps.clear();
      const prev = active;
      active = fx;
      stack.push(fx.child);
      try {
        fx.fn();
      } finally {
        stack.pop();
        active = prev;
      }
    },
    dispose() {
      if (fx.dead) return;
      fx.dead = true;
      disposeScope(fx.child);
      for (const dep of fx.deps) dep.subs.delete(fx);
      fx.deps.clear();
    },
  };
  return fx;
}

export function effect(fn: () => void): void {
  const fx = createFx(fn);
  stack.at(-1)?.effects.push(fx);
  fx.run();
}

export type PageScope = {
  stop(): void;
};

export function openScope(fn: () => void): PageScope {
  const scope: Scope = { effects: [] };
  stack.push(scope);
  try {
    fn();
  } finally {
    stack.pop();
  }
  return {
    stop() {
      disposeScope(scope);
    },
  };
}

export function untrack<T>(fn: () => T): T {
  const prev = active;
  active = null;
  try {
    return fn();
  } finally {
    active = prev;
  }
}
