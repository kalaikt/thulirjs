import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routes } from "../examples/demo/src/routes.js";
import { csrShell } from "../src/server/document.js";
import { transformModule } from "../src/build/esbuild-plugin.js";
import { isBot } from "../src/server/bots.js";
import { renderRequest, scriptHeaders } from "../src/server/render.js";
import { loadRoute } from "../src/load-route.js";

const CLIENT = "/assets/app.test.js";

describe("document shell", () => {
  it("recognizes search and AI crawlers", () => {
    assert.equal(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
    assert.equal(isBot("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.0"), true);
    assert.equal(isBot("Mozilla/5.0 (compatible; ClaudeBot/1.0)"), true);
    assert.equal(isBot("Mozilla/5.0 (compatible; PerplexityBot/1.0)"), true);
    assert.equal(isBot("Mozilla/5.0"), false);
    assert.equal(isBot(undefined), false);
  });

  it("server renders a browser document with one script", async () => {
    const page = await renderRequest("/items/1", "Mozilla/5.0", CLIENT, routes);
    assert.equal(page.status, 200);
    assert.equal(page.headers["cache-control"], "no-cache");
    assert.match(page.body, /<title>Northwind Lamp<\/title>/);
    assert.match(page.body, /A brass lamp for the reading desk\./);
    assert.match(page.body, /id="__DATA__"/);
    assert.match(page.body, /Northwind Lamp/);
    assert.equal(page.body.match(/<script src=/g)?.length, 1);
    assert.match(page.body, /src="\/assets\/app\.test\.js"/);
  });

  it("omits the script for a crawler and still returns the item text", async () => {
    const page = await renderRequest(
      "/items/1",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      CLIENT,
      routes,
    );
    assert.equal(page.status, 200);
    assert.match(page.body, /Northwind Lamp/);
    assert.match(page.body, /A brass lamp for the reading desk\./);
    assert.doesNotMatch(page.body, /<script src/);
    assert.doesNotMatch(page.body, /id="__DATA__"/);
  });

  it("renders the about document for a refresh", async () => {
    const page = await renderRequest("/about", "Mozilla/5.0", CLIENT, routes);
    assert.match(page.body, /<h1>About ThulirJS<\/h1>/);
    assert.match(page.body, /A refresh requests this document from the server/);
    assert.equal(page.body.match(/<script src=/g)?.length, 1);
  });

  it("loads client navigation data without a second document", async () => {
    const payload = await loadRoute("/items/2", routes);
    assert.equal(payload?.title, "Cedar Notebook");
    assert.equal((payload?.data as { summary: string }).summary, "A pocket notebook with a cedar cover.");
  });

  it("renders an empty CSR shell with one script", () => {
    const html = csrShell("/assets/app.test.js");
    assert.match(html, /<div id="app"><\/div>/);
    assert.equal(html.match(/<script src=/g)?.length, 1);
    assert.doesNotMatch(html, /id="__DATA__"/);
  });

  it("caches the script as immutable", () => {
    assert.equal(scriptHeaders()["cache-control"], "public, max-age=31536000, immutable");
  });

  it("compiles html tags into specialized functions", () => {
    const source = transformModule(
      `import { html } from "thulirjs";\nexport const view = html\`<p>{{ name }}</p>\`;\n`,
      "thulirjs/codegen",
    );
    assert.doesNotMatch(source, /html`/);
    assert.match(source, /ssr\(ctx, parts, components\)/);
    assert.match(source, /create\(ctx, doc, components, parent, anchor\)/);
    assert.match(source, /hydrate\(ctx, cursor, components\)/);
    assert.match(source, /from "thulirjs\/codegen"/);
  });
});
