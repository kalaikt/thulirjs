import { defineComponent, html } from "thulirjs";

export const AboutPage = defineComponent({
  name: "About",
  template: html`
    <main>
      <h1>About ThulirJS</h1>
      <p>A refresh requests this document from the server and renders it again.</p>
      <p><a href="/">Back home</a></p>
    </main>
  `,
});
