/* Filtering and clipboard actions progressively enhance static research pages. */
(() => {
  'use strict';
  const filters = document.querySelector('.research-filters');
  if (filters) {
    filters.hidden = false;
    const buttons = filters.querySelectorAll('button');
    const entries = document.querySelectorAll('.research-entry');
    for (const button of buttons) button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      for (const entry of entries) {
        entry.hidden = button.dataset.filter !== 'All' && entry.dataset.group !== button.dataset.filter;
      }
    });
  }

  const toc = document.querySelector('.toc-inline');
  toc?.addEventListener('click', event => {
    if (event.target.closest('a')) toc.open = false;
  });

  if (!navigator.clipboard?.writeText) return;
  const ko = document.documentElement.lang === 'ko';
  for (const button of document.querySelectorAll('button[data-copy]')) {
    button.hidden = false;
    const original = button.textContent;
    button.setAttribute('aria-live', 'polite');
    let reset;
    button.addEventListener('click', async () => {
      const key = button.dataset.copy;
      let value;
      if (key === 'code') value = button.closest('.code-block').querySelector('code').textContent;
      else if (key === 'link') value = document.querySelector('link[rel="canonical"]').href;
      else value = document.getElementById(key).textContent;
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = ko ? '복사 완료' : 'Copied';
      } catch {
        button.textContent = ko ? '복사 실패' : 'Copy failed';
      }
      clearTimeout(reset);
      reset = setTimeout(() => { button.textContent = original; }, 2000);
    });
  }
})();
