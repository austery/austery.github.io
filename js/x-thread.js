// Return to the actual card, even after following several in-page branches.
if (document.referrer) {
  const from = new URL(document.referrer);
  const original = from.pathname.startsWith('/content/clippings/x/');
  const list = from.pathname.startsWith('/x/') && !from.pathname.startsWith('/x/threads/');
  const root = document.querySelector('.x-thread .x-entry');
  if (from.origin === location.origin && (original || list) && root) {
    const selected = /^#x-post-\d+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
    from.hash = original ? (selected || root).id : root.id.replace('x-post-', 'x-card-');
    document.querySelectorAll('[data-thread-return]').forEach(link => {
      if (link instanceof HTMLAnchorElement) {
        link.href = from.href;
        link.textContent = original ? '返回原文' : '返回列表';
      }
    });
  }
}
