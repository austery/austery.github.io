// Choose how a Chinese article and its English originals show. The build marks
// both languages; without this script the originals stay folded.
(() => {
  const modes = ['folded', 'zh', 'both', 'en'];
  const body = /** @type {HTMLElement | null} */ (document.querySelector('.article-body'));
  const group = /** @type {HTMLElement | null} */ (document.querySelector('.reading-mode'));
  if (!body || !group) return;
  const buttons = Array.from(group.querySelectorAll('button'));
  const select = /** @type {HTMLSelectElement | null} */ (document.querySelector('.toc-mode select'));
  const originals = /** @type {NodeListOf<HTMLDetailsElement>} */ (body.querySelectorAll(':scope > details[data-reading]'));

  const stored = () => {
    try {
      const value = localStorage.getItem('reading-mode');
      return value && modes.includes(value) ? value : 'folded';
    } catch { return 'folded'; }
  };
  const apply = (/** @type {string} */ mode) => {
    body.dataset.mode = mode;
    originals.forEach(original => { original.open = mode === 'both' || mode === 'en'; });
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.value === mode)));
    if (select) select.value = mode;
  };

  // The passage under the sticky bars, so a switch keeps the reader's place.
  const readingLine = () => {
    const bars = [document.querySelector('.site-header'), document.querySelector('.toc-toggle'), group];
    return Math.max(0, ...bars.map(bar => bar?.getBoundingClientRect().bottom || 0).filter(bottom => bottom < innerHeight / 2));
  };
  const visible = (/** @type {Element} */ element) => element.getClientRects().length > 0;
  const isClosed = (/** @type {Element} */ element) => element instanceof HTMLDetailsElement && !element.open;
  // The two languages of the passage that holds a block, or the block alone.
  const passageAt = (/** @type {Element[]} */ blocks, /** @type {number} */ index) => {
    const block = /** @type {Element} */ (blocks[index]);
    if (!block.matches('[data-translation], [data-reading="paired"]')) return {own: [block], other: []};
    let first = index, last = index;
    while (last < blocks.length && !blocks[last]?.matches('details')) last++;
    // The build leaves a code block between the paragraphs of a passage unmarked.
    while (blocks[first - 1]?.matches('[data-translation], pre')) first--;
    while (!blocks[first]?.matches('[data-translation], details')) first++;
    const chinese = blocks.slice(first, last), english = blocks.slice(last, last + 1);
    return index === last ? {own: english, other: chinese} : {own: chinese, other: english};
  };
  const extent = (/** @type {Element[]} */ side) => {
    const top = side[0]?.getBoundingClientRect().top || 0;
    return {top, height: (side.at(-1)?.getBoundingClientRect().bottom || 0) - top};
  };
  // The place of the last switch, for a second switch before the reader moves on:
  // the first may have closed the passage, or stopped at the end of a short page.
  /** @type {{reading: number, share: number, gap: number, wasLabel: boolean, y: number} | null} */
  let place = null;
  const choose = (/** @type {string} */ mode) => {
    const blocks = Array.from(body.children), line = readingLine();
    const kept = place && Math.abs(scrollY - place.y) < 2 ? place : null;
    const reading = kept ? kept.reading : body.getBoundingClientRect().top < line
      ? blocks.findIndex(block => visible(block) && block.getBoundingClientRect().bottom > line + 1) : -1;
    if (reading < 0) apply(mode);
    else {
      // Languages and modes differ in length, so keep the share already read.
      const {own, other} = passageAt(blocks, reading), before = extent(own);
      const wasLabel = kept ? kept.wasLabel : own.some(isClosed), gap = kept ? kept.gap : Math.max(0, before.top - line);
      const share = kept ? kept.share : Math.max(0, Math.min(1, (line - before.top) / Math.max(1, before.height)));
      apply(mode);
      const stays = own.every(visible) && !own.some(isClosed);
      const side = stays || !other.length ? own : other, after = extent(side);
      // A closed original is one line between the languages, with nothing read in it.
      const read = side.some(isClosed) ? 0 : wasLabel ? (side === own ? 0 : 1) : share;
      scrollBy({top: after.top + read * after.height - line - gap, behavior: 'instant'});
      place = {reading, share, gap, wasLabel, y: scrollY};
    }
    try { localStorage.setItem('reading-mode', mode); } catch { /* Keep the choice for this page. */ }
  };

  buttons.forEach(button => button.addEventListener('click', () => choose(button.value)));
  select?.addEventListener('change', () => choose(select.value));
  group.hidden = false;
  const compact = /** @type {HTMLElement | null} */ (document.querySelector('.toc-mode'));
  if (compact) compact.hidden = false;
  apply(stored());
})();
