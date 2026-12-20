(() => {
  const header = document.querySelector('.site-header');
  const inner = document.querySelector('.header-inner');
  const menu = document.getElementById('site-menu');
  const menuBtn = document.querySelector('.menu-button');

  // Lightweight fallback if Popover API is absent
  if (menu && !Object.hasOwn(HTMLElement.prototype, 'popover') && menuBtn) {
    menu.hidden = true;
    menuBtn.addEventListener('click', () => {
      menu.hidden = !menu.hidden;
    });
  }

  function syncNavLayout() {
    if (!header || !inner || !menu) return;
    header.classList.add('is-wide');
    const fits = inner.scrollWidth <= inner.clientWidth;
    header.classList.toggle('is-wide', fits);
    if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
      if (fits) {
        menu.removeAttribute('popover');
      } else {
        menu.setAttribute('popover', 'auto');
      }
    }
  }

  if (header && inner) {
    const ro = new ResizeObserver(() => syncNavLayout());
    ro.observe(header);
    syncNavLayout();
  }
})();
