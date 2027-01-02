// @ts-check
/** @typedef {{id: string, timeLabel: string, body: string}} Post */

/** Match only the author's words, never text in an attached quote.
 * @param {Post[]} posts
 * @param {string} query
 */
export function matchPosts(posts, query) {
  const term = query.trim().toLowerCase();
  return term ? posts.filter(post => post.body.toLowerCase().includes(term)) : [];
}

/** Keep the site's author-filtered Pagefind search as the fallback.
 * @param {HTMLFormElement} form
 * @param {HTMLElement} panel
 */
export function setupAuthorSearch(form, panel) {
  const input = /** @type {HTMLInputElement} */ (form.elements.namedItem('q'));
  const author = /** @type {HTMLInputElement} */ (form.elements.namedItem('author'));
  const status = /** @type {HTMLElement} */ (panel.querySelector('small'));
  const list = /** @type {HTMLElement} */ (panel.querySelector('div'));
  const fallback = /** @type {HTMLAnchorElement} */ (panel.querySelector('a'));
  /** @type {Promise<Post[]> | undefined} */
  let pending;
  let revision = 0;

  /** @param {Post[]} posts */
  function show(posts) {
    const term = input.value.trim().toLowerCase();
    const matches = matchPosts(posts, term);
    status.textContent = matches.length ? `找到 ${matches.length} 条有日期的原文` : '该作者有日期的原文中没有匹配';
    for (const post of matches) {
      const link = document.createElement('a');
      const time = document.createElement('time');
      const excerpt = document.createElement('span');
      const offset = post.body.toLowerCase().indexOf(term);
      time.textContent = post.timeLabel;
      excerpt.textContent = post.body.slice(Math.max(0, offset - 8), offset + 40);
      const path = '/x/days/' + post.timeLabel.slice(0, 10) + '/';
      link.href = path + location.search + '#x-post-' + post.id;
      link.onclick = () => {
        link.search = location.search;
        panel.hidden = true;
        input.value = '';
      };
      link.append(time, excerpt);
      list.append(link);
    }
  }

  async function search(focus = false) {
    const request = ++revision;
    list.replaceChildren();
    panel.hidden = !input.value.trim();
    if (panel.hidden) return;
    fallback.href = form.action + '?' + new URLSearchParams({author:author.value, q:input.value});
    status.textContent = '查找中…';
    const lookup = pending ??= fetch('/x/authors/' + author.value + '/posts.json').then(response => {
      if (!response.ok) throw new Error('Author index unavailable');
      return response.json();
    });
    try {
      const posts = await lookup;
      if (request !== revision) return;
      show(posts);
      if (focus) list.querySelector('a')?.focus();
    } catch {
      // A cleared query must not cache a failure or evict the next author's request.
      if (pending === lookup) pending = undefined;
      if (request !== revision) return;
      list.replaceChildren();
      status.textContent = '暂时无法读取作者原文，可重试或使用站内搜索';
    }
  }

  input.oninput = () => void search();
  form.onsubmit = event => {
    event.preventDefault();
    void search(true);
  };
  return (/** @type {string} */ id) => {
    if (author.value === id) return;
    author.value = id;
    input.value = '';
    pending = undefined;
    revision++;
    panel.hidden = true;
    list.replaceChildren();
  };
}
