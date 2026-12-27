// Colours long code beside the page: see colorAside in renderers.js.
import hljs from '../../node_modules/@highlightjs/cdn-assets/es/highlight.min.js';

self.onmessage = ({ data: { id, text, language } }) => {
  // Themes leave punctuation as it is, and in JSON it's most of the tags.
  const html = hljs.getLanguage(language) ? hljs.highlight(text, { language, ignoreIllegals: true }).value.replace(/<span class="hljs-punctuation">([^<]*)<\/span>/g, '$1') : null;
  self.postMessage({ id, html });
};
