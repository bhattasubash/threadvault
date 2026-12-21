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

  // Interactive 6-step Chrome installation screenshot switcher
  const stepBtns = Array.from(document.querySelectorAll('.install-step-btn'));
  const previewImg = document.getElementById('installPreviewImg');
  const previewCaption = document.getElementById('installPreviewCaption');
  const stageBadge = document.getElementById('installStageBadge');
  const prevBtn = document.getElementById('installPrevBtn');
  const nextBtn = document.getElementById('installNextBtn');

  if (stepBtns.length && previewImg && previewCaption && stageBadge) {
    let currentIdx = 0;

    function selectStep(idx) {
      currentIdx = (idx + stepBtns.length) % stepBtns.length;
      const btn = stepBtns[currentIdx];
      stepBtns.forEach((b, i) => {
        const active = i === currentIdx;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      previewImg.src = btn.dataset.img || '';
      previewImg.alt = btn.dataset.alt || '';
      previewCaption.textContent = btn.dataset.caption || '';
      stageBadge.textContent = `Step ${currentIdx + 1} of ${stepBtns.length}`;
    }

    stepBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => selectStep(idx));
    });

    if (prevBtn) prevBtn.addEventListener('click', () => selectStep(currentIdx - 1));
    if (nextBtn) nextBtn.addEventListener('click', () => selectStep(currentIdx + 1));
  }
})();
