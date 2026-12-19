import { allRead, setRead } from './x-progress.mjs';

// Keep the complete static timeline usable when scripts or storage are unavailable.
(() => {
  const shell = document.querySelector('#shell[data-date]');
  if (!(shell instanceof HTMLElement)) return;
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
    (card) => card.dataset.reply !== 'true',
    () => true,
    (card) => card.dataset.long === 'true',
    (card) => !!card.querySelector('.thread'),
    (card) => card.dataset.reply === 'true',
  ];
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
  /** @param {HTMLElement} card */
  function record(card) {
    return {
      date,
      anchor: card.id,
      id: card.dataset.post || card.id,
      title: el('b', card).textContent + ' · ' + el('.text', card).textContent.slice(0, 90),
    };
  }
  /** @param {Bookmark} item */
  function destination(item) {
    return `/x/days/${item.date}/#x-card-${item.id}`;
  }
  /** @param {HTMLElement} card */
  function remember(card) {
    last = record(card);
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
  // The lead may change when a parent arrives. Match previously saved members
  // by post ID, but keep activity on different Toronto dates independent.
  /** @param {HTMLElement} card */
  function memberIds(card) {
    const ids = new Set([card.dataset.post || card.id]);
    for (const part of card.querySelectorAll('.thread [data-day]')) {
      if (part.getAttribute('data-day') === date) ids.add(part.id.slice('part-'.length));
    }
    return [...ids];
  }
  /** @param {HTMLElement} card */
  const isRead = (card) => allRead(read, memberIds(card));
  /** @param {HTMLElement} card */
  const savedIds = (card) => memberIds(card).filter((id) => saved.has(id));

  function update() {
    const bookmarks = mode === 'saved';
    get('timeline').hidden = bookmarks;
    get('bookmarks').hidden = !bookmarks;
    if (bookmarks) showBookmarks();
    source.hidden = get('authors').hidden = tabBar.hidden = bookmarks;
    el('h1').textContent = bookmarks ? '我的收藏' : date;
    el('.top small').hidden = bookmarks;
    modes.forEach((button) => select(button, button.dataset.mode === mode));
    el('small', modes[1]).textContent = String(cards.filter((c) => !isRead(c)).length);
    el('small', modes[2]).textContent = String(saved.size);
    for (const button of elements('#authors button'))
      if (button instanceof HTMLButtonElement) select(button, source.value === button.value);
    const base = cards.filter(
      (c) => (!source.value || source.value === c.dataset.author) && (mode !== 'unread' || !isRead(c)),
    );
    tabs.forEach((button, i) => {
      select(button, tab === i);
      el('small', button).textContent = String(base.filter(filters[i] ?? Boolean).length);
    });
    const visible = new Set(base.filter(filters[tab] ?? Boolean));
    for (const card of cards) {
      const bookmarked = savedIds(card).length > 0;
      card.hidden = !visible.has(card);
      const check = el('[data-read]', card);
      check.textContent = isRead(card) ? '✓' : '○';
      check.setAttribute('aria-label', isRead(card) ? '标为未读' : '标为已读');
      const star = el('[data-save]', card);
      star.setAttribute('aria-label', bookmarked ? '取消收藏' : '收藏');
      star.setAttribute('aria-pressed', String(bookmarked));
    }
    const count = bookmarks ? saved.size : visible.size;
    get('count').textContent = count ? `共 ${count} 条 · 已到末尾` : '暂无内容';
    get('finish').hidden = bookmarks || !visible.size;
    get('finish').onclick = () => {
      visible.forEach((card) => setRead(read, memberIds(card), true));
      const end = [...visible].at(-1);
      if (end) remember(end);
      update();
    };
    get('replies').hidden = bookmarks || tab !== 0 || !base.some((c) => c.dataset.reply === 'true');
  }

  /** @param {number} index */
  function choose(index) {
    tab = index;
    update();
    window.scrollTo(0, 0);
  }
  /** @param {string} value */
  function byAuthor(value) {
    source.value = value;
    choose(1);
  }
  for (const option of [...source.options].slice(1)) {
    const button = document.createElement('button');
    button.value = option.value;
    button.textContent = option.textContent;
    button.onclick = () => byAuthor(source.value === button.value ? '' : button.value);
    get('authors').append(button);
  }
  source.onchange = () => byAuthor(source.value);
  modes.forEach(
    (button) =>
      (button.onclick = () => {
        mode = button.dataset.mode || 'day';
        source.value = '';
        choose(mode === 'day' ? 0 : 1);
      }),
  );
  tabs.forEach((button, i) => (button.onclick = () => choose(i)));
  get('replies').onclick = () => choose(4);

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
    const id = card.dataset.post || card.id;
    const check = el('[data-read]', card);
    const star = el('[data-save]', card);
    check.hidden = star.hidden = false;
    check.onclick = () => {
      const markRead = !isRead(card);
      setRead(read, memberIds(card), markRead);
      if (markRead) remember(card);
      else persist();
      update();
    };
    star.onclick = () => {
      const matches = savedIds(card);
      if (matches.length > 1) {
        mode = 'saved';
        choose(1);
        notify('本串有多条收藏，请逐条管理');
        return;
      }
      if (matches[0]) saved.delete(matches[0]);
      else saved.set(id, record(card));
      persist();
      update();
    };
    card.classList.add('tone-' + (Number(card.dataset.author?.slice(-2)) % 4));
    const text = el('.x-original-text', card);
    if (text.textContent.length > 180 || text.textContent.split('\n').length > 5) {
      const button = el('.more', card);
      button.hidden = false;
      text.classList.add('preview');
      button.onclick = () => {
        const collapsed = text.classList.toggle('preview');
        button.setAttribute('aria-expanded', String(!collapsed));
        button.textContent = collapsed ? '展开全文 ↓' : '收起 ↑';
        if (collapsed) card.scrollIntoView();
        remember(card);
      };
    }
    const thread = card.querySelector('.thread');
    if (thread instanceof HTMLDetailsElement)
      el('summary', thread).onclick = () => {
        if (!thread.open) remember(card);
      };
  }

  function reveal() {
    const fragment = location.hash.slice(1);
    const post = /^x-card-(\d+)$/.exec(fragment)?.[1];
    const target =
      document.getElementById(fragment) || (post ? document.getElementById('part-' + post) : null);
    if (!target && post) notify('这一天已找不到该推文');
    const card = target?.closest('.x-entry');
    if (!(card instanceof HTMLElement) || !(target instanceof HTMLElement)) return;
    mode = 'day';
    tab = 1;
    source.value = '';
    update();
    const thread = target.closest('.thread') || card.querySelector('.thread');
    if (thread instanceof HTMLDetailsElement) thread.open = true;
    const more = el('.more', card);
    if (!thread && !more.hidden && more.getAttribute('aria-expanded') === 'false') more.click();
    target.scrollIntoView();
  }
  get('modes').hidden = false;
  source.value = '';
  showResume();
  update();
  reveal();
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
