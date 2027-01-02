import { allRead, hasUnreadAddition, setRead } from './x-progress.mjs';
import { setupAuthorSearch } from './x-author-search.mjs';

// Keep the complete static timeline usable when scripts or storage are unavailable.
(() => {
  const reader = document.querySelector('#shell[data-date]');
  if (!(reader instanceof HTMLElement)) return;
  const shell = reader;
  /** @typedef {{date:string,anchor:string,id:string,title:string}} Bookmark */
  /** @param {string} selector @param {ParentNode} [root] */
  function el(selector, root = document) {
    const node = root.querySelector(selector);
    if (!(node instanceof HTMLElement)) throw new Error('Missing X Reader element: ' + selector);
    return node;
  }
  /** @param {string} selector */
  const elements = (selector) =>
    [...shell.querySelectorAll(selector)].filter((node) => node instanceof HTMLElement);
  /** @param {string} id */
  const get = (id) => el('#' + id);
  const date = shell.dataset.date || '';
  const cards = elements('#timeline article');
  const tabBar = el('nav', shell);
  const tabs = elements('nav button');
  const modes = elements('[data-mode]');
  const source = /** @type {HTMLSelectElement} */ (get('x-source-filter'));
  /** @type {Array<(card:HTMLElement)=>boolean>} */
  const filters = [
    () => true, // Reading groups originals, later additions and isolated replies.
    () => true, // All retains reverse activity order.
    (card) => card.dataset.long === 'true',
    (card) => !!card.querySelector('.thread'),
    (card) => card.dataset.reply === 'true',
  ];
  const parts = elements('#timeline [data-id]');
  let solo = false;
  let activeQuery = '';
  let mode = 'day';
  let tab = 0;
  /** @type {number | undefined} */ let timer;
  /** @param {string} message */
  function notify(message) {
    clearTimeout(timer);
    get('msg').textContent = message;
    timer = window.setTimeout(() => (get('msg').textContent = ''), 3000);
  }

  const key = 'x-reader:v1';
  /** @param {Bookmark} item */
  const valid = (item) =>
    item &&
    /^\d{4}-\d\d-\d\d$/.test(item.date) &&
    /^x-card-\d+$/.test(item.anchor) &&
    /^\d+$/.test(item.id) &&
    typeof item.title === 'string';
  /** @type {Bookmark | undefined} */ let last;
  /** @type {Map<string, Bookmark>} */ const saved = new Map();
  /** @type {Set<string>} */ const read = new Set();
  function loadProgress() {
    try {
      const state = JSON.parse(localStorage.getItem(key) || '{}');
      last = valid(state.last) ? state.last : undefined;
      saved.clear();
      read.clear();
      for (const item of state.saved || []) if (valid(item)) saved.set(item.id, item);
      for (const id of state.read || []) if (typeof id === 'string') read.add(id);
    } catch {
      notify('无法读取进度，仍可浏览');
    }
  }
  loadProgress();

  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({ last, saved: [...saved.values()], read: [...read] }));
    } catch {
      notify('无法保存，本页关闭后更改将丢失');
    }
  }
  /** @param {HTMLElement} part */
  function record(part) {
    const id = part.dataset.id || '';
    const card = part.closest('article');
    if (!card) throw new Error('Missing X Reader article');
    return {
      date: part.dataset.day || date,
      anchor: 'x-card-' + id,
      id,
      title: el('.by b', card).textContent + ' · ' + el('.x-original-text', part).textContent.slice(0, 90),
    };
  }
  /** @param {Bookmark} item */
  function destination(item) {
    return `/x/days/${item.date}/${solo ? '?view=solo' : ''}#x-card-${item.id}`;
  }
  /** @param {HTMLElement} part */
  function remember(part) {
    last = record(part);
    persist();
    showResume();
  }
  function showResume() {
    get('resume').hidden = !last;
    if (!last) return;
    get('resume').setAttribute('href', destination(last));
  }

  function showBookmarks() {
    const list = get('bookmarks');
    list.replaceChildren();
    for (const item of [...saved.values()].reverse()) {
      const row = document.createElement('article');
      const link = document.createElement('a');
      link.href = destination(item);
      link.textContent = item.date + ' · ' + item.title;
      const remove = document.createElement('button');
      remove.textContent = '取消收藏';
      remove.onclick = () => {
        saved.delete(item.id);
        persist();
        update();
      };
      row.append(link, remove);
      list.append(row);
    }
  }
  /** @param {HTMLElement} button @param {boolean} active */
  function select(button, active) {
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  // Keep the original activity order for "All". Reading puts isolated replies last.
  const replies = cards.filter(card => card.dataset.reply === 'true');
  const heading = get('reply-heading');
  const timeline = get('timeline');
  const profile = get('profile');
  const contextModes = elements('[data-context-mode]');
  const days = elements('.dates a');
  const authorSearch = /** @type {HTMLFormElement} */ (get('author-search'));
  const searchAuthor = setupAuthorSearch(authorSearch, get('author-results'));
  const members = new Map(cards.map(card => [
    card, [...card.querySelectorAll('section[data-id]')].filter(part => part instanceof HTMLElement),
  ]));
  /** @param {HTMLElement} card */
  const dayParts = (card) => (members.get(card) || []).filter(part => part.dataset.day === date);
  /** @param {HTMLElement} card */
  const isRead = (card) => allRead(read, dayParts(card).map(part => part.dataset.id || ''));

  /** @param {string} author */
  function readerQuery(author) {
    const params = new URLSearchParams();
    if (author) params.set('author', author);
    if (solo) params.set('view', 'solo');
    return params.size ? '?' + params : '';
  }

  function navigation() {
    const author = source.value;
    const option = source.selectedOptions[0];
    const dates = author ? option?.dataset.dates?.trim().split(' ') || [] : days.map(a => a.textContent);
    const allowed = new Set(dates);
    const index = dates.indexOf(date);
    const query = readerQuery(author);
    activeQuery = query;
    if (location.search !== query) history.replaceState(null, '', location.pathname + query + location.hash);
    showResume();
    shell.classList.toggle('solo', solo);
    shell.classList.toggle('focused', !!author);
    for (const button of contextModes) select(button, (button.dataset.contextMode === 'solo') === solo);
    for (const day of days) {
      day.hidden = !allowed.has(day.textContent);
      day.setAttribute('href', '/x/days/' + day.textContent + '/' + query);
    }
    for (const link of elements('[data-step]')) {
      const target = dates[index + Number(link.dataset.step)];
      link.hidden = !target;
      if (target) link.setAttribute('href', '/x/days/' + target + '/' + query);
    }
    for (const list of elements('[data-calendar]')) {
      list.hidden = list.dataset.calendar !== author;
      if (!list.hidden) for (const link of list.querySelectorAll('a')) link.search = query;
    }
    searchAuthor(author);
    if (author) {
      const card = cards.find(c => c.dataset.author === author);
      if (!card) return;
      el('.avatar', profile).textContent = el('.avatar', card).textContent;
      const name = el('a', profile);
      name.textContent = option?.dataset.name || author;
      name.setAttribute('href', '/x/authors/' + author + '/');
      el('small', profile).textContent = card.querySelector('.handle')?.textContent || '';
    }
  }

  function arrange() {
    if (tab === 0) {
      const additions = cards.filter(card => card.id !== 'x-card-' + card.dataset.post);
      timeline.append(...additions, heading, ...replies);
    }
    else timeline.append(...cards);
  }

  function update() {
    const bookmarks = mode === 'saved';
    get('timeline').hidden = bookmarks;
    get('bookmarks').hidden = !bookmarks;
    if (bookmarks) showBookmarks();
    source.hidden = get('authors').hidden = tabBar.hidden = bookmarks;
    el('[role=group]', shell).hidden = bookmarks;
    authorSearch.hidden = profile.hidden = bookmarks || !source.value;
    el('h1', shell).textContent = bookmarks ? '我的收藏' : date;
    el('.top small').hidden = bookmarks;
    modes.forEach((button) => select(button, button.dataset.mode === mode));
    const scoped = cards.filter(c => !source.value || source.value === c.dataset.author);
    el('small', modes[0]).textContent = '共 ' + scoped.length;
    el('small', modes[1]).textContent = String(scoped.filter(c => !isRead(c)).length);
    el('small', modes[2]).textContent = String(saved.size);
    for (const button of elements('#authors button'))
      if (button instanceof HTMLButtonElement) select(button, source.value === button.value);
    const base = scoped.filter(c => mode !== 'unread' || !isRead(c));
    tabs.forEach((button, i) => {
      select(button, tab === i);
      el('small', button).textContent = String(base.filter(filters[i] ?? Boolean).length);
    });
    const visible = new Set(base.filter(filters[tab] ?? Boolean));
    heading.hidden = tab !== 0 || !replies.some(card => visible.has(card));
    for (const card of cards) {
      card.hidden = !visible.has(card);
      const badge = card.querySelector('[data-unread-addition]');
      if (badge instanceof HTMLElement) {
        const ids = (members.get(card) || []).map(part => part.dataset.id || '');
        badge.hidden = !hasUnreadAddition(read, ids);
      }
    }
    for (const part of parts) {
      const id = part.dataset.id || '';
      const check = el('[data-read]', part);
      check.textContent = read.has(id) ? '✓ 已读' : '标为已读';
      check.setAttribute('aria-label', read.has(id) ? '标为未读' : '标为已读');
      const star = el('[data-save]', part);
      star.setAttribute('aria-label', saved.has(id) ? '取消收藏' : '收藏');
      star.setAttribute('aria-pressed', String(saved.has(id)));
    }
    const count = bookmarks ? saved.size : visible.size;
    get('count').textContent = count ? `共 ${count} 条 · 已到末尾` : '暂无内容';
    get('finish').hidden = bookmarks || !visible.size;
    get('finish').onclick = () => {
      const selected = elements('#timeline article:not([hidden])').flatMap(dayParts);
      setRead(read, selected.map(part => part.dataset.id || ''), true);
      const end = selected.at(-1);
      if (end) remember(end);
      update();
    };
  }

  /** @param {number} index */
  function choose(index) {
    tab = index;
    arrange();
    update();
    window.scrollTo(0, 0);
  }
  /** @param {string} value */
  function byAuthor(value) {
    source.value = value;
    const latest = source.selectedOptions[0]?.dataset.latest;
    if (latest) {
      // Restore the prior selection before leaving, including for back/forward cache.
      source.value = new URLSearchParams(location.search).get('author') || '';
      location.assign('/x/days/' + latest + '/' + readerQuery(value));
      return;
    }
    mode = 'day';
    history.replaceState(null, '', location.pathname + location.search);
    navigation();
    choose(0);
  }
  for (const option of [...source.options].slice(1)) {
    const button = document.createElement('button');
    button.value = option.value;
    button.textContent = option.textContent;
    button.title = option.textContent;
    button.onclick = () => byAuthor(source.value === button.value ? '' : button.value);
    get('authors').append(button);
  }
  source.onchange = () => byAuthor(source.value);
  modes.forEach(
    (button) =>
      (button.onclick = () => {
        mode = button.dataset.mode || 'day';
        if (mode === 'saved') {
          source.value = '';
          navigation();
        }
        choose(0);
      }),
  );
  tabs.forEach((button, i) => (button.onclick = () => choose(i)));
  el('button', profile).onclick = () => byAuthor('');
  for (const button of contextModes) button.onclick = () => {
    const edge = el('.toolbar', shell).getBoundingClientRect().bottom;
    const anchor = elements('#timeline [data-id]').find(part => part.getBoundingClientRect().bottom > edge);
    const before = anchor?.getBoundingClientRect().top;
    solo = button.dataset.contextMode === 'solo';
    navigation();
    if (anchor && before !== undefined) {
      const after = anchor.getBoundingClientRect();
      if (before + after.height <= edge) anchor.scrollIntoView();
      else window.scrollBy(0, after.top - before);
    }
  };

  // Only turn literal X short URLs into anchors. Never interpret post markup.
  for (const text of elements('.text')) {
    const parts = text.textContent.split(/(https:\/\/t\.co\/[a-zA-Z0-9]+)/);
    if (parts.length === 1) continue;
    text.replaceChildren(
      ...parts.map((value, index) => {
        if (index % 2 === 0) return value;
        const a = document.createElement('a');
        a.href = a.textContent = value;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
      }),
    );
  }
  for (const card of cards) {
    const focus = el('[data-focus-author]', card);
    focus.hidden = false;
    focus.onclick = () => byAuthor(card.dataset.author || '');
  }
  for (const part of parts) {
    const id = part.dataset.id || '';
    const check = el('[data-read]', part);
    const star = el('[data-save]', part);
    check.hidden = star.hidden = false;
    check.onclick = () => {
      if (read.delete(id)) persist();
      else {
        read.add(id);
        remember(part);
      }
      update();
    };
    star.onclick = () => {
      if (!saved.delete(id)) saved.set(id, record(part));
      persist();
      update();
    };
  }

  function reveal() {
    const fragment = location.hash.slice(1);
    const post = /^(?:x-card-|x-post-|part-)(\d+)$/.exec(fragment)?.[1];
    if (!post) return;
    const target = document.getElementById('part-' + post);
    const card = target?.closest('.x-entry');
    if (!(card instanceof HTMLElement) || !target) {
      notify('这一天已找不到该推文');
      return;
    }
    if (mode === 'saved' || card.hidden) {
      mode = 'day';
      tab = 0;
      if (source.value && card.dataset.author !== source.value) source.value = '';
      navigation();
      arrange();
      update();
    }
    target.focus({preventScroll:true});
    target.scrollIntoView();
  }
  function restoreView() {
    const params = new URLSearchParams(location.search);
    solo = params.get('view') === 'solo';
    source.value = params.get('author') || '';
    if (source.selectedIndex < 0) source.value = '';
    const latest = source.selectedOptions[0]?.dataset.latest;
    if (latest && latest !== date) {
      // A bookmarked /x/ can advance to a day without this author.
      location.replace('/x/days/' + latest + '/' + readerQuery(source.value) + location.hash);
      return false;
    }
    mode = 'day';
    tab = 0;
    navigation();
    arrange();
    update();
    return true;
  }
  if (!restoreView()) return;
  get('modes').hidden = false;
  reveal();
  // Back can change the author and mode without changing the fragment.
  window.addEventListener('popstate', () => {
    if (location.search !== activeQuery) restoreView();
  });
  window.addEventListener('hashchange', reveal);
  // A repeated fragment does not cause hashchange (including from the saved list).
  shell.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a');
    if (link?.hash && link.href === location.href) reveal();
  });
  function refreshProgress() {
    loadProgress();
    showResume();
    update();
  }
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) refreshProgress();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) refreshProgress();
  });
})();
