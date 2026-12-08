/**
 * Hash router (works on any static host and offline): #/play, #/setup/ai …
 * Each route is (root, params) => unmount().
 */
const routes = [];
let unmount = null;
let rootEl = null;

export function route(pattern, mount) {
  const keys = [];
  const re = new RegExp(
    '^' +
      pattern.replace(/:(\w+)/g, (_, k) => {
        keys.push(k);
        return '([^/]+)';
      }) +
      '$',
  );
  routes.push({ re, keys, mount });
}

export function navigate(path) {
  const target = `#/${path}`;
  if (location.hash === target) render();
  else location.hash = target;
}

export function currentPath() {
  return location.hash.replace(/^#\/?/, '');
}

function render() {
  const path = currentPath();
  for (const r of routes) {
    const m = path.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    unmount?.();
    rootEl.replaceChildren();
    window.scrollTo(0, 0);
    unmount = r.mount(rootEl, params) || null;
    document.body.dataset.route = path.split('/')[0] || 'home';
    return;
  }
  navigate('');
}

export function startRouter(root) {
  rootEl = root;
  window.addEventListener('hashchange', render);
  render();
}
