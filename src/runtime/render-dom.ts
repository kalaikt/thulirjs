import { openScope, type PageScope } from "./signal.js";
import { runSetup, type Component, type Cursor } from "./component.js";

export type { Cursor };

function describe(node: Node | null): string {
  if (!node) return "nothing";
  if (node.nodeType === 1) return `<${(node as Element).localName}>`;
  if (node.nodeType === 3) return `text ${JSON.stringify(node.nodeValue)}`;
  if (node.nodeType === 8) return `comment ${JSON.stringify(node.nodeValue)}`;
  return `node ${node.nodeType}`;
}

export function claimElement(cursor: Cursor, tag: string): HTMLElement {
  const node = cursor.node;
  if (!node || node.nodeType !== 1 || (node as Element).localName !== tag) {
    throw new Error(`hydrate expected <${tag}> but found ${describe(node)}`);
  }
  cursor.node = node.nextSibling;
  return node as HTMLElement;
}

export function claimText(cursor: Cursor, value: string): Text {
  const node = cursor.node;
  if (!node || node.nodeType !== 3 || node.nodeValue !== value) {
    throw new Error(`hydrate expected text ${JSON.stringify(value)} but found ${describe(node)}`);
  }
  cursor.node = node.nextSibling;
  return node as Text;
}

export function claimAnyText(cursor: Cursor): Text {
  const node = cursor.node;
  if (!node || node.nodeType !== 3) {
    throw new Error(`hydrate expected a text node but found ${describe(node)}`);
  }
  cursor.node = node.nextSibling;
  return node as Text;
}

export function claimComment(cursor: Cursor, value: string): Comment {
  const node = cursor.node;
  if (!node || node.nodeType !== 8 || node.nodeValue !== value) {
    throw new Error(`hydrate expected <!--${value}--> but found ${describe(node)}`);
  }
  cursor.node = node.nextSibling;
  return node as Comment;
}

export function childCursor(element: Node): Cursor {
  return { node: element.firstChild };
}

export function endCursor(cursor: Cursor): void {
  if (cursor.node) throw new Error(`hydrate left leftover ${describe(cursor.node)}`);
}

export function clearBetween(start: Node, end: Node): void {
  let node = start.nextSibling;
  while (node && node !== end) {
    const next = node.nextSibling;
    node.parentNode?.removeChild(node);
    node = next;
  }
}

export function createTree(component: Component, data: unknown, root: HTMLElement): PageScope {
  return openScope(() => {
    const { ctx, hooks } = runSetup(component, { data }, true);
    root.replaceChildren();
    component.template.create(ctx, root.ownerDocument, component.components, root, null);
    for (const hook of hooks) hook();
  });
}

export function hydrateTree(component: Component, data: unknown, root: HTMLElement): PageScope {
  return openScope(() => {
    const { ctx, hooks } = runSetup(component, { data }, true);
    const cursor: Cursor = { node: root.firstChild };
    component.template.hydrate(ctx, cursor, component.components);
    endCursor(cursor);
    for (const hook of hooks) hook();
  });
}
