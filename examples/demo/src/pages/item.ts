import { defineComponent, html } from "thulirjs";

export const ItemPage = defineComponent({
  name: "Item",
  template: html`
    <main>
      <h1>{{ data.name }}</h1>
      <p>{{ data.summary }}</p>
      <p><a href="/">Back home</a></p>
    </main>
  `,
});
