export type Item = {
  id: string;
  name: string;
  summary: string;
};

const ITEMS: Record<string, Item> = {
  "1": {
    id: "1",
    name: "Northwind Lamp",
    summary: "A brass lamp for the reading desk.",
  },
  "2": {
    id: "2",
    name: "Cedar Notebook",
    summary: "A pocket notebook with a cedar cover.",
  },
};

export function getItem(id: string): Item | undefined {
  return ITEMS[id];
}
