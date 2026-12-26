document.addEventListener('DOMContentLoaded', () => {
  const originals = Array.from(document.querySelectorAll('details[data-original]'));
  const toggle = document.getElementById('toggleAllDetailsBtn');
  if (toggle && originals.length) {
    toggle.hidden = false;
    const originalLabel = toggle.dataset.label || '原文';
    const update = () => {
      const label = toggle.querySelector('.btn-text');
      if (label) label.textContent = originals.every(d => d.hasAttribute('open')) ? `收起全部${originalLabel}` : `展开全部${originalLabel}`;
    };
    toggle.addEventListener('click', () => {
      const open = !originals.every(d => d.hasAttribute('open'));
      originals.forEach(d => d.toggleAttribute('open', open));
      update();
    });
    originals.forEach(d => d.addEventListener('toggle', update));
    update();
  }
});
