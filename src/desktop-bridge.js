(function () {
  if (!window.__TAURI__ || !window.__TAURI__.core || typeof window.__TAURI__.core.invoke !== 'function') return;
  const invoke = window.__TAURI__.core.invoke;
  const nativeFetch = window.fetch.bind(window);
  window.__PROMPT_FORGE_DESKTOP__ = true;
  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (!/^https?:\/\//i.test(url)) return nativeFetch(input, init);
    const headers = {};
    try { new Headers((init && init.headers) || (input && input.headers) || {}).forEach((v, k) => { headers[k] = v; }); } catch (e) {}
    let body = null;
    if (init && init.body != null) body = typeof init.body === 'string' ? init.body : null;
    const res = await invoke('proxy_request', { method, url, headers, body });
    const outHeaders = new Headers();
    if (res && res.headers) Object.keys(res.headers).forEach(k => outHeaders.set(k, res.headers[k]));
    return new Response((res && res.body) || '', { status: (res && res.status) || 500, statusText: (res && res.status_text) || '', headers: outHeaders });
  };
})();
