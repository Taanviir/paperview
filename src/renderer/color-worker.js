// Colours long code beside the page: see colorAside in renderers.js.
import hljs from '../../node_modules/@highlightjs/cdn-assets/es/highlight.min.js';

self.onmessage = ({ data: { id, text, language } }) => {
  let html = null;
  try {
    // Themes leave punctuation as it is, and in JSON it's most of the tags.
    if (hljs.getLanguage(language)) html = hljs.highlight(text, { language, ignoreIllegals: true }).value.replace(/<span class="hljs-punctuation">([^<]*)<\/span>/g, '$1');
  } catch {}
  self.postMessage({ id, html });
};
