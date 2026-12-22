// The iframe page: read the address, fetch the model, call mount(). Nothing else lives here.
// ?model=<url, same origin>&view=system|role|part&layout=ring|graph|layers&role=&part=&still=1
import { mount } from '../src/index.js';

const q = new URLSearchParams(location.search);
const main = document.querySelector('main');
try {
  const url = new URL(q.get('model') || 'model.json', location.href);
  if (url.origin !== location.origin) throw new Error('the model must come from the same origin');
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url.pathname}: ${response.status}`);
  const options = Object.fromEntries(['view', 'layout', 'role', 'part'].filter((k) => q.has(k)).map((k) => [k, q.get(k)]));
  mount(main, await response.json(), { ...options, still: q.has('still') });
  document.documentElement.dataset.ready = '1';
} catch (err) {
  main.textContent = `Cannot draw this model: ${err.message}`;
}
