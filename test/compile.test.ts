import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseHTML } from "linkedom";
import { HomePage } from "../examples/demo/src/pages/home.js";
import { defineComponent, onMount, signal } from "../src/runtime/component.js";
import { html } from "../src/runtime/html.js";
import { createTree, hydrateTree } from "../src/runtime/render-dom.js";
import { ssrTree } from "../src/runtime/render-ssr.js";

function page(body: string): HTMLElement {
  const { document } = parseHTML(`<!doctype html><html><body><div id="app">${body}</div></body></html>`);
  const root = document.getElementById("app");
  if (!root) throw new Error("missing app");
  return root;
}

describe("templates", () => {
  it("renders text, bindings, branches, and lists to HTML", () => {
    const html = ssrTree(HomePage, {});
    assert.match(html, /<h1>ThulirJS<\/h1>/);
    assert.match(html, /<button>Count: <!--\{-->0<!--\}--><\/button>/);
    assert.match(html, /<!--if--><ul><!--for--><li><a href="\/about"><!--\{-->About<!--\}--><\/a><\/li>/);
    assert.match(html, /href="\/items\/1"/);
    assert.match(html, /Northwind Lamp/);
  });

  it("escapes interpolated text and attributes", () => {
    const view = defineComponent({
      name: "Escape",
      setup: () => ({ name: "<b>", href: `"/ok` }),
      template: html`<a :href="href">{{ name }}</a>`,
    });
    assert.equal(ssrTree(view, {}), `<a href="&quot;/ok"><!--{-->&lt;b&gt;<!--}--></a>`);
  });

  it("omits a false branch and repeats a list", () => {
    const view = defineComponent({
      name: "List",
      setup: () => ({
        show: false,
        items: [{ name: "One" }, { name: "Two" }],
      }),
      template: html`<div><template if="show"><p>Hidden</p></template><span for="item in items">{{ item.name }}</span></div>`,
    });
    assert.equal(
      ssrTree(view, {}),
      `<div><!--if--><!--/if--><!--for--><span><!--{-->One<!--}--></span><span><!--{-->Two<!--}--></span><!--/for--></div>`,
    );
  });

  it("renders a child component", () => {
    const card = defineComponent({
      name: "Card",
      template: html`<p>{{ title }}</p>`,
    });
    const view = defineComponent({
      name: "Page",
      components: { Card: card },
      template: html`<section><Card title="Lamp" /></section>`,
    });
    assert.equal(ssrTree(view, {}), "<section><p><!--{-->Lamp<!--}--></p></section>");
  });

  it("does not run onMount during SSR", () => {
    let mounted = 0;
    const view = defineComponent({
      name: "Mount",
      setup() {
        onMount(() => {
          mounted += 1;
        });
        return {};
      },
      template: html`<p>Hi</p>`,
    });
    assert.equal(ssrTree(view, {}), "<p>Hi</p>");
    assert.equal(mounted, 0);
  });

  it("hydrates server HTML and updates only the bound text", () => {
    const count = signal(0);
    const view = defineComponent({
      name: "Counter",
      setup: () => ({ count, inc: () => count.set(count() + 1) }),
      template: html`<button @click="inc">Count: {{ count }}</button>`,
    });
    const root = page(ssrTree(view, {}));
    const scope = hydrateTree(view, {}, root);
    const button = root.querySelector("button");
    assert.ok(button);
    assert.equal(button.textContent, "Count: 0");
    button.dispatchEvent(new root.ownerDocument.defaultView!.Event("click"));
    assert.equal(button.textContent, "Count: 1");
    scope.stop();
    count.set(5);
    assert.equal(button.textContent, "Count: 1");
  });

  it("hydrates branches and lists from the server document", () => {
    const root = page(ssrTree(HomePage, {}));
    hydrateTree(HomePage, {}, root);
    const links = Array.from(root.querySelectorAll("a"));
    assert.deepEqual(links.map((link) => link.getAttribute("href")), ["/about", "/items/1"]);
    const button = root.querySelector("button");
    assert.ok(button);
    button.dispatchEvent(new root.ownerDocument.defaultView!.Event("click"));
    assert.equal(button.textContent, "Count: 1");
  });

  it("creates a fresh tree for a client navigation", () => {
    const root = page("");
    const scope = createTree(HomePage, {}, root);
    assert.match(root.textContent ?? "", /ThulirJS/);
    assert.match(root.textContent ?? "", /Count: 0/);
    assert.equal(root.querySelectorAll("a").length, 2);
    scope.stop();
  });
});
