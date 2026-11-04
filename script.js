/* Progressive mobile navigation. All links remain visible without JavaScript. */
(function () {
  'use strict';
  const header = document.querySelector('.company-home .site-header');
  if (!header) return;
  const button = header.querySelector('.nav-toggle');
  const navigation = header.querySelector('.site-nav');
  if (!button || !navigation) return;
  const mobile = window.matchMedia('(max-width: 640px)');

  function setOpen(open) {
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? 'Close' : 'Menu';
    navigation.hidden = mobile.matches && !open;
  }

  function syncViewport() {
    button.hidden = !mobile.matches;
    setOpen(false);
  }

  button.addEventListener('click', function () {
    setOpen(button.getAttribute('aria-expanded') !== 'true');
  });
  navigation.addEventListener('click', function (event) {
    const link = event.target.closest('a');
    if (!link) return;
    setOpen(false);
    // Move keyboard focus to the destination before hiding the mobile link.
    const target = document.querySelector(link.hash);
    if (mobile.matches && target) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  });
  header.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      button.focus();
    }
  });
  document.addEventListener('click', function (event) {
    if (!header.contains(event.target)) setOpen(false);
  });
  mobile.addEventListener('change', syncViewport);
  syncViewport();
})();
