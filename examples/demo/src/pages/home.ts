import { defineComponent, signal, html } from "thulirjs";

export const HomePage = defineComponent({
  name: "Home",
  setup() {
    const count = signal(0);
    return {
      count,
      inc: () => count.set(count() + 1),
      ready: true,
      links: [
        { href: "/about", label: "About" },
        { href: "/items/1", label: "Northwind Lamp" },
      ],
    };
  },
  template: html`
    <main>
      <h1>ThulirJS</h1>
      <p>This page was server rendered. After one script loads, navigation stays in the app.</p>
      <button @click="inc">Count: {{ count }}</button>
      <template if="ready">
        <ul>
          <li for="link in links"><a :href="link.href">{{ link.label }}</a></li>
        </ul>
      </template>
    </main>
  `,
});
