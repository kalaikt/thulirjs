import type { Route } from "thulirjs";
import { getItem } from "./items.js";
import { AboutPage } from "./pages/about.js";
import { HomePage } from "./pages/home.js";
import { ItemPage } from "./pages/item.js";

function itemName(data: unknown): string {
  if (data && typeof data === "object" && "name" in data && typeof data.name === "string") return data.name;
  return "Item";
}

function itemSummary(data: unknown): string {
  if (data && typeof data === "object" && "summary" in data && typeof data.summary === "string") return data.summary;
  return "";
}

export const routes: Route[] = [
  {
    path: "/",
    component: HomePage,
    title: () => "ThulirJS",
    description: () => "Server rendered first, then one script runs the app as a SPA.",
  },
  {
    path: "/about",
    component: AboutPage,
    title: () => "About ThulirJS",
    description: () => "A refresh renders this page on the server.",
  },
  {
    path: "/items/:id",
    component: ItemPage,
    title: itemName,
    description: itemSummary,
    loader: ({ params }) => getItem(params.id) ?? null,
  },
];
