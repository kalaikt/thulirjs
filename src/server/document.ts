import { escapeAttr, escapeHtml } from "../runtime/render-ssr.js";

const STYLE =
  "body{font:16px/1.5 system-ui,sans-serif;margin:2rem;color:#17202a}a{margin-right:1rem}button{font:inherit;padding:.4rem .7rem}nav,ul{padding:0}li{list-style:none}";

export function documentShell(options: {
  title: string;
  description: string;
  body: string;
  data: unknown;
  clientSrc: string | null;
  dataScript?: boolean;
}): string {
  const json = JSON.stringify(options.data).replace(/</g, "\\u003c");
  const dataScript = options.clientSrc && options.dataScript !== false
    ? `<script type="application/json" id="__DATA__">${json}</script>`
    : "";
  const scripts = options.clientSrc
    ? `${dataScript}<script src="${escapeAttr(options.clientSrc)}" type="module"></script>`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(options.title)}</title><meta name="description" content="${escapeAttr(options.description)}"><style>${STYLE}</style></head><body><div id="app">${options.body}</div>${scripts}</body></html>`;
}

export function csrShell(clientSrc: string): string {
  return documentShell({
    title: "App",
    description: "",
    body: "",
    data: null,
    clientSrc,
    dataScript: false,
  });
}
