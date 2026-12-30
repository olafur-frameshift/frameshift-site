// Optional local comparison strip. Only requested with ?preview.
(() => {
  const mount = document.getElementById('hero-anim');
  const api = mount.preview;
  if (!api && !mount.closest('.hero--original')) return;
  const shapes = ['ai', 'helix', 'brain', 'density', 'capsule'];
  const titles = {
    ai: 'AI',
    helix: 'Helix',
    brain: 'Cortex',
    density: 'Density',
    capsule: 'Capsule',
    bell: 'Bell curve',
    sheet: 'Spreadsheet',
    km: 'Survival',
    pedigree: 'Pedigree',
  };
  const bar = document.createElement('nav');
  bar.className = 'cloud-preview';
  bar.setAttribute('aria-label', 'Point cloud preview');
  const styles = document.createElement('style');
  styles.textContent = `
    .cloud-preview {
      display:flex; gap:3px; align-items:center; justify-content:center;
      padding:14px 8px; border-bottom:1px solid var(--border);
      background:var(--bg);
      font: 600 15px/1.2 'EB Garamond', Georgia, serif; white-space:nowrap;
    }
    @media(min-width:601px) {
      #home {
        padding-top:min(clamp(var(--space-12), 7vw, var(--space-24)), calc(var(--preview-room, 200px) * .57));
        padding-bottom:min(clamp(var(--space-8), 5vw, var(--space-16)), calc(var(--preview-room, 200px) * .43));
      }
    }
    .cloud-preview :is(button,a,select) {
      display:inline-flex; gap:7px; align-items:center; border:none; margin:0;
      color:var(--ink-2); background:transparent; cursor:pointer; font:inherit;
      height:36px; border-radius:6px; padding:0 12px;
    }
    .cloud-preview :is(button,a,select):hover {background:var(--tint); text-decoration:none;}
    .cloud-preview button[aria-pressed="true"],.cloud-preview select.chosen {background:var(--accent);color:var(--bg);}
    .cloud-preview kbd {font:500 11px/1 system-ui,sans-serif; opacity:.62;}
    .cloud-preview a {color:var(--accent);}
    .cloud-preview .divide {width:1px;height:20px;background:var(--border);margin:0 5px;}
    .cloud-preview select {padding:0 4px;max-width:115px;}
    .cloud-preview strong {padding:0 12px;}
    @media(max-width:890px){.cloud-preview :is(button,a){padding:0 7px}.cloud-preview kbd{display:none}}
    @media(max-width:740px){.cloud-preview {font-size:14px;gap:1px} .cloud-preview :is(button,a){padding:0 6px}}
    @media(max-width:600px){.cloud-preview {display:none}}
  `;
  document.head.appendChild(styles);
  if (!api) {
    bar.innerHTML =
      '<strong>Original point cloud</strong><span class="divide"></span><a href="?preview">See new shapes →</a>';
  } else {
    const earlier = api.order.filter(key => !shapes.includes(key));
    bar.innerHTML =
      shapes
        .map(
          (key, i) =>
            '<button type="button" data-shape="' +
            key +
            '" aria-keyshortcuts="' +
            (i + 1) +
            '"><kbd>' +
            (i + 1) +
            '</kbd>' +
            titles[key] +
            '</button>',
        )
        .join('') +
      '<span class="divide"></span>' +
      '<select aria-label="Original drawings"><option disabled value="">Original four</option>' +
      earlier.map(key => '<option value="' + key + '">' + titles[key] + '</option>').join('') +
      '</select><span class="divide"></span><a href="?">Hover mode</a><a href="?hero=original&amp;preview">Before</a>';
    const buttons = bar.querySelectorAll('button');
    const menu = bar.querySelector('select');
    function mark(key) {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.shape === key));
      menu.value = earlier.includes(key) ? key : '';
      menu.classList.toggle('chosen', !!menu.value);
    }
    mark(api.active());
    mount.addEventListener('posechange', e => mark(e.detail.name));
    for (const b of buttons) b.addEventListener('click', () => api.show(b.dataset.shape));
    menu.addEventListener('change', () => api.show(menu.value));
    document.addEventListener('keydown', e => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest('input,textarea,select,[contenteditable]') ||
        !bar.offsetWidth ||
        mount.getBoundingClientRect().bottom < 0
      )
        return;
      if (e.key >= '1' && e.key <= String(shapes.length) && e.key.length === 1) api.show(shapes[Number(e.key) - 1]);
      else if (e.key === 'Escape') api.release();
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        api.step(e.key === 'ArrowLeft' ? -1 : 1);
      }
    });
  }
  // Keep the comparison controls out of the hero and away from the CTAs.
  // Only trim excess vertical padding if this window cannot fit both.
  const hero = mount.closest('.hero');
  const header = document.querySelector('.site-header');
  const copy = hero.querySelector('.hero-content');
  hero.after(bar);
  function fit() {
    const room = innerHeight - header.offsetHeight - copy.offsetHeight - bar.offsetHeight - 3;
    hero.style.setProperty('--preview-room', Math.max(44, room) + 'px');
  }
  const resize = new ResizeObserver(fit);
  [header, copy, bar].forEach(el => resize.observe(el));
  window.addEventListener('resize', fit);
  fit();
})();
