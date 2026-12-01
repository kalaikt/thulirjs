# ThulirJS

ThulirJS is a TypeScript framework for small sites that should be fast for people and readable by search and AI crawlers. An app is a set of compiled components and a route table. `config.json` chooses how those routes are delivered: client-rendered, hybrid, or fully server-rendered.

Templates are compiled into create, hydrate, and server-render functions. There is no virtual DOM. A page update writes the text or attribute that changed.

Requires Node.js 22 or newer.

## Modes

Set `mode` in `config.json`.

| Mode | First visit and refresh | After the script loads | What `dist` contains |
| --- | --- | --- | --- |
| `csr` | The browser downloads one script and renders the URL, including after refresh. | Clicks stay in the page. Loaders run in the browser. | `index.html` with an empty `#app`, plus one hashed script. No `server.js`. |
| `hybrid` | The server renders the document. A refresh is server-rendered again. | The script hydrates the page. Later clicks stay in the page and load data from `/_data`. | `server.js`, `manifest.json`, and one hashed script. |
| `ssr` | The server renders the document. | The script hydrates so controls such as a counter work. It does not call `pushState`. Every click is a full document request. | The same server files as hybrid. |

In hybrid and SSR, a known crawler receives the HTML and no script. The crawler list is Googlebot, Bingbot, DuckDuckBot, GPTBot, ChatGPT-User, ClaudeBot, PerplexityBot, CCBot, Bytespider, Applebot-Extended, and Google-Extended.

Documents are sent with `Cache-Control: no-cache`. The hashed script is sent as `public, max-age=31536000, immutable`.

## Try the demo

The demo is a hybrid app with a home page, an about page, and `/items/:id`.

```bash
cd examples/demo
npm run build
npm start
```

Open `http://127.0.0.1:4080/`. A normal browser gets server HTML and one script. After that script loads, links to About and the item page stay in the page. Refreshing `/about` asks the server for that document again.

To build another mode, change `mode` in `examples/demo/config.json` to `csr` or `ssr`, then run `npm run build` again.

## Create an app

An app is a directory with `config.json` and a routes module.

```json
{
  "mode": "hybrid",
  "routes": "./src/routes.ts",
  "outDir": "dist",
  "port": 4080,
  "base": "/"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `mode` | yes | `csr`, `hybrid`, or `ssr`. |
| `routes` | yes | Path to the route module, relative to the app directory. |
| `outDir` | no | Build output. Defaults to `dist`. |
| `port` | no | Listen port for `thulirjs start`. Defaults to `4080`. |
| `base` | no | URL prefix. Must start with `/`. Defaults to `/`. |

A missing `config.json`, an unknown mode, a missing routes file, a port outside 1–65535, or a base that does not start with `/` fails the command.

From the app directory:

```bash
npx thulirjs build
npx thulirjs deploy
npx thulirjs start
```

`build` writes `dist`. `deploy` builds again and checks that the mode’s required files are present. It does not upload anywhere. The `dist` folder is the artifact you copy to a host. `start` serves that folder: a static file server with SPA fallback for CSR, or `node dist/server.js` for hybrid and SSR. The server listens on `127.0.0.1`.

`build` copies a normalized config to `dist/config.json` and bakes `mode`, `port`, and `base` into the bundles. A deployed `dist` does not need the source tree. Change the port or mode, then build again, before starting.

## Components

Import the public API from `thulirjs`:

```ts
import { defineComponent, html, onMount, signal } from "thulirjs";

export const Counter = defineComponent({
  name: "Counter",
  setup() {
    const count = signal(0);
    onMount(() => {
      console.log("mounted in the browser");
    });
    return {
      count,
      inc: () => count.set(count() + 1),
    };
  },
  template: html`
    <button @click="inc">Count: {{ count }}</button>
  `,
});
```

`setup` returns the values the template can read. A `signal` is a function: call it to read, and call `set` to write. Writing a signal updates the bound text or attribute.

`onMount` runs in the browser after create or hydrate. It does not run during server rendering.

A child component is a tag whose name starts with a capital letter. Register it on `components` and pass props as attributes. A component tag cannot contain children.

```ts
export const Greeting = defineComponent({
  name: "Greeting",
  template: html`<p>Hello {{ name }}</p>`,
});

export const Home = defineComponent({
  name: "Home",
  components: { Greeting },
  template: html`<Greeting :name="name" />`,
  setup() {
    return { name: "Ada" };
  },
});
```

## Templates

Write markup in an `html` tagged template. The build replaces that tag with the compiled create, hydrate, and server-render functions. The browser bundle does not parse or eval the template.

| Syntax | Effect |
| --- | --- |
| `{{ count }}` | Insert a property path. Text is escaped. |
| `:href="link.href"` | Bind an attribute to a property path. The value is escaped. |
| `href="/"` | Static attribute. |
| `@click="inc"` | DOM event. The value is the name of a function returned from `setup`. |
| `if="ready"` | Render the element only when the path is truthy. |
| `<template if="ready">...</template>` | Same condition, with no extra element. |
| `for="link in links"` | Repeat the element for each item. The item name is in scope inside that element. |

Paths are dotted identifiers, such as `data.name` or `link.href`. `if` and `:attr` take a path. `@event` takes a function name. `for` takes `item in list`.

A missing value renders as an empty string. A `for` list that is not an array renders nothing.

## Routes

The routes file exports `routes`, an array of route records. The build aliases that file as `thulirjs:routes` for both the client and the server.

```ts
import type { Route } from "thulirjs";
import { Home } from "./pages/home.js";

export const routes: Route[] = [
  {
    path: "/",
    component: Home,
    title: () => "Home",
    description: () => "A short summary for the document.",
  },
  {
    path: "/items/:id",
    component: Item,
    loader: ({ params }) => findItem(params.id) ?? null,
    title: (data) => (data as { name: string }).name,
  },
];
```

`path` is a static path or a pattern with `:param` segments. `title` and `description` receive the loader result and become the document title and meta description.

`loader` receives `{ params, path }` and may return a promise. No loader means the page data is `{}`. A loader that returns `null` or `undefined` is a 404. The same function runs in the browser for CSR and on the server for hybrid and SSR. Hybrid navigations call it through `GET /_data?path=`.

## What a build writes

Every mode writes one content-hashed script, `dist/assets/app.<hash>.js`, and `dist/manifest.json` with `{ "client", "mode" }`. `client` is the public URL of that script, including `base`.

CSR also writes `dist/index.html`. The `#app` element is empty, and the document contains exactly one module script. Refresh does not server-render the page.

Hybrid and SSR write `dist/server.js`. A document request renders the matched route. The page includes one module script and a JSON payload in `#__DATA__` so hydration can reuse the loader result. A crawler response omits the script. Unknown paths return a 404 document.

`thulirjs deploy` fails when a CSR dist contains `server.js`, or when a hybrid or SSR dist is missing `server.js`, the manifest, or the hashed script.

## Project layout

```text
src/index.ts              public exports
src/cli.ts                thulirjs build | deploy | start
src/config.ts             config.json
src/runtime/              signals, compiler, DOM, and SSR
src/client/entry.ts       csr, hybrid, and ssr boot
src/server/               document shell, bot check, and HTTP server
examples/demo/            sample app
test/                     node:test suites
```

Apps import `defineComponent`, `signal`, `html`, `onMount`, `matchRoute`, and the `Route` types from `thulirjs`. The template compiler injects helpers from `thulirjs/codegen`. That entry is for the build, not for application code.

## Develop this repository

```bash
npm install
npm test
npm run typecheck
npm run build
```

`npm test` runs the compiler, hydration, router, config, document-shell, and per-mode dist tests. `npm run build` compiles the package to `dist/package`, which is what the `thulirjs` bin and the `thulirjs` export point at. `dist` and `node_modules` are gitignored.

From the repository root, `npm start` starts the demo. Build the demo first.
