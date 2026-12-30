// The same 4,000 grains in every frame. Only their destinations change.
// The original drawings and seeds come from hero-variants.js.
(() => {
  'use strict';
  const mount = document.getElementById('hero-anim');
  const visual = mount.parentElement;
  const hero = mount.closest('.hero');
  const copy = hero.querySelector('.hero-content');
  const wide = matchMedia('(min-width: 601px)');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  const chosen = params.get('shape');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'hero-cloud';

  const { particles, endTargets } = createHeroCloud();
  const count = particles.length;
  const poses = createPointForms(endTargets, count);
  // Presentation order is independent of the seeds used to build each drawing.
  const order = ['ai', 'bell', 'sheet', 'km', 'helix', 'pedigree', 'brain', 'density', 'capsule'];
  const initial = order.includes(chosen) ? chosen : order[0];

  // The moving image is decorative. The controls are real, separate buttons so
  // entering a link, selecting text or tabbing through the page still works.
  const next = document.createElement('button');
  const pause = document.createElement('button');
  next.type = pause.type = 'button';
  next.className = 'hero-next';
  next.setAttribute('aria-label', 'Show next point cloud shape');
  pause.className = 'hero-pause';
  function labelPause() {
    const label = paused ? 'Play animation' : 'Pause animation';
    pause.setAttribute('aria-label', label);
    pause.title = label;
    pause.innerHTML =
      '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path fill="currentColor" d="' +
      (paused ? 'M4 2L14 8L4 14Z' : 'M4 3H6.5V13H4ZM9.5 3H12V13H9.5Z') +
      '"/></svg>';
  }

  // Coordinates are in CSS pixels. Keep snapshots in particle order, and
  // match indices into the moving destination separately on each change.
  const buffer = () => ({
    x: new Float32Array(count),
    y: new Float32Array(count),
    size: new Float32Array(count),
    ink: new Float32Array(count),
    green: new Float32Array(count),
  });
  const from = buffer(),
    to = buffer(),
    now = buffer();
  const ids = Uint16Array.from({ length: count }, (_, i) => i);
  const match = ids.slice(),
    left = ids.slice(),
    right = ids.slice();
  const rand = mulberry32(519);
  // Individual release times and trajectories are stable even on slow displays.
  const grains = particles.map(p => ({
    ...p,
    bend: rand() - 0.5,
    lift: rand() - 0.5,
    depth: rand(),
    accent: rand() < 0.1,
    lag: 0,
    duration: 0,
    vx: 0,
    vy: 0,
    carryX: 0,
    carryY: 0,
  }));
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const ease = t => t * t * (3 - 2 * t);
  const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
  let w = 0,
    h = 0,
    scale = 0,
    cx = 0,
    cy = 0,
    dpr = 1,
    safe;
  let time = 0,
    last = 0,
    raf = 0,
    visible = true,
    paused = reduce.matches;
  let current = '',
    previous = -1,
    start = 0,
    end = 0,
    pending = '';
  let initialised = false;
  let theme = '',
    dots = [],
    stampScale = 1;

  // One small atlas of round ink marks per theme. No paths, shadows or
  // filter allocations in the 4,000-iteration draw loop.
  function inks() {
    const mode = document.body.classList.contains('dark') ? 'dark' : 'light';
    if (theme === mode + dpr) return;
    theme = mode + dpr;
    // A sprite close to the painted size avoids aliasing as the dots move
    // fractions of a pixel on standard and high-resolution displays.
    const radius = Math.round(1.6 * dpr);
    const half = radius + 1;
    stampScale = half / radius;
    const style = getComputedStyle(document.body);
    const color = key =>
      style
        .getPropertyValue(key)
        .trim()
        .match(/[\da-f]{2}/gi)
        .map(s => parseInt(s, 16));
    const base = color('--hero-ink'),
      accent = color('--accent');
    dots = Array.from({ length: 9 }, (_, i) => {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 2 * half;
      const pen = sprite.getContext('2d');
      const mix = base.map((v, k) => Math.round(v + ((accent[k] - v) * i) / 8));
      pen.fillStyle = 'rgb(' + mix.join(',') + ')';
      pen.beginPath();
      pen.arc(half, half, radius, 0, 2 * Math.PI);
      pen.fill();
      return sprite;
    });
  }

  // Preserve the broad original scatter, including the nearly invisible
  // grains over the text. Two slow, intersecting currents disturb it.
  function scatter() {
    const dx = 0.045 * Math.min(1, 1250 / w);
    // When left alone, let the cloud hint at the distribution as it did
    // originally. Hover still brings the entire picture into sharp focus.
    const idle = ease(clamp((time - start - 1.5) / 6.7)) * (0.52 + 0.045 * Math.sin(time * 0.55));
    for (let i = 0; i < count; i++) {
      const p = grains[i];
      const a = p.noiseX * 6.2 + time * 0.12,
        b = p.noiseY * 5.7 - time * 0.11;
      const xx =
        p.noiseX + dx * Math.sin(time * p.driftSx + p.driftAx) + 0.018 * Math.sin(b + 0.82 * Math.cos(a));
      const yy =
        p.noiseY + 0.048 * Math.cos(time * p.driftSy + p.driftAy) + 0.032 * Math.cos(a + 0.96 * Math.sin(b));
      to.x[i] = w * (0.05 + 0.9 * xx);
      to.y[i] = h * (0.12 + 0.74 * yy);
      to.green[i] = p.accent ? 1 : 0;
      to.size[i] = 0.83 + 0.56 * p.depth;
      to.ink[i] = 0.28 + 0.12 * p.depth + 0.052 * Math.sin(p.phase + 0.9 * time);
      if (idle > 0.18) {
        const target = endTargets.bell[i];
        const readiness = p.eagerness * (1 - target.eagerBias) + target.eagerBias;
        const focus = smoother(clamp(2 * (idle - 0.18 - 0.32 * readiness)));
        to.x[i] += focus * (cx + scale * 2.43 * (target.x - 0.78) - to.x[i]);
        to.y[i] += focus * (cy + scale * (target.y - 0.558) - to.y[i]);
        to.ink[i] += 0.18 * focus;
        to.green[i] += focus * (Number(target.accent) - to.green[i]);
      }
    }
  }

  // Fixed perspective keeps the illustration still once the particles land.
  function put(i, x, y, z, r, ink, green) {
    const perspective = 1 / (1 - z * 0.29);
    to.x[i] = cx + scale * x * perspective;
    to.y[i] = cy + scale * y * perspective;
    to.size[i] = r * perspective;
    to.ink[i] = ink;
    to.green[i] = green;
  }
  function destinations() {
    if (!current) return scatter();
    const pose = poses[current];
    const duration = pose.duration || 0;
    const age = paused && time === start ? duration : Math.min(time - start, duration);
    pose.draw(age, put);
  }

  // Pair nearby patches by recursively bisecting both clouds into equal
  // populations. This keeps coherent currents without a quadratic search.
  // A few free travellers cross the patches so it still feels like a swarm.
  // Only the split matters. Quickselect avoids sorting each half again.
  function divide(indices, values, low, high, middle) {
    while (low < high) {
      let i = low,
        j = high;
      const pivot = values[indices[(i + j) >> 1]];
      while (i <= j) {
        while (values[indices[i]] < pivot) i++;
        while (values[indices[j]] > pivot) j--;
        if (i <= j) {
          const temp = indices[i];
          indices[i++] = indices[j];
          indices[j--] = temp;
        }
      }
      if (middle <= j) high = j;
      else if (middle >= i) low = i;
      else break;
    }
  }
  function pair(a, b, axis) {
    if (b - a <= 18) {
      for (let k = a; k < b; k++) match[left[k]] = right[k];
      return;
    }
    const mid = (a + b) >> 1;
    divide(left, axis ? now.y : now.x, a, b - 1, mid);
    divide(right, axis ? to.y : to.x, a, b - 1, mid);
    pair(a, mid, !axis);
    pair(mid, b, !axis);
  }
  function aim(key, instant = false) {
    if (!initialised) {
      pending = key;
      return;
    }
    if (current === key && !instant) return;
    const wasLoose = !current;
    current = key;
    if (key) previous = order.indexOf(key);
    mount.dataset.shape = key || 'cloud';
    start = time;
    destinations();
    if (!key || instant) match.set(ids);
    else {
      left.set(ids);
      right.set(ids);
      pair(0, count, false);
      for (let i = 0; i < count * (wasLoose ? 0.09 : 0.035); i++) {
        const j = (rand() * count) | 0,
          k = (rand() * count) | 0;
        const v = match[j];
        match[j] = match[k];
        match[k] = v;
      }
    }
    for (const k in from) from[k].set(now[k]);
    end = start;
    for (let i = 0; i < count; i++) {
      const p = grains[i],
        a = match[i];
      const sweep = clamp(0.5 + ((to.x[a] - cx) * 0.7) / scale + ((to.y[a] - cy) * 0.32) / scale);
      const bias = key && endTargets[key] ? endTargets[key][a].eagerBias : 0;
      p.lag = key ? 0.64 * p.eagerness + 0.2 * bias + 0.26 * sweep : 0.32 * (1 - p.eagerness);
      p.duration = key ? (wasLoose ? 2.12 : 1.82) + p.depth * 0.48 : 1.42 + p.depth * 0.48;
      end = Math.max(end, start + p.lag + p.duration);
      p.carryX = instant ? 0 : p.vx;
      p.carryY = instant ? 0 : p.vy;
    }
    if (instant) {
      end = start;
      for (const p of grains) p.vx = p.vy = 0;
    }
    mount.dispatchEvent(new CustomEvent('posechange', { detail: { name: key, index: previous } }));
    requestDraw();
  }
  function advance(step = 1) {
    let list = order,
      index = previous;
    if (preview) {
      // The comparison strip treats the new additions and the
      // existing drawings as separate groups. The homepage uses both groups.
      const name = current || pending || order[previous] || initial;
      list = order.filter(key => !!endTargets[key] === !!endTargets[name]);
      index = list.indexOf(name);
    }
    pending = '';
    aim(list[(index + step + list.length) % list.length], paused);
  }

  function animate(dt) {
    const age = time - start,
      moving = time < end;
    const unit = clamp(scale / 490, 0.65, 1.12);
    for (let i = 0; i < count; i++) {
      const p = grains[i],
        j = match[i];
      let x = to.x[j],
        y = to.y[j],
        r = to.size[j],
        alpha = to.ink[j],
        g = to.green[j];
      const raw = moving ? (age - p.lag) / p.duration : 1;
      if (raw < 1) {
        // A single glide to the drawing, with no intermediate pose or overshoot.
        // Preserve a little momentum if a visitor reverses direction mid-flight.
        const u = ease(clamp(raw)),
          v = 1 - u;
        const arch = 4 * u * v;
        const catchup = age * Math.exp(-age * 12) * v;
        x += (from.x[i] - x) * v + 18 * p.bend * arch * unit + catchup * p.carryX;
        y += (from.y[i] - y) * v + 26 * p.lift * arch * unit + catchup * p.carryY;
        alpha = (from.ink[i] * v + alpha * u) * (1 - 0.14 * arch);
        r = from.size[i] * v + r * u;
        g = from.green[i] * v + g * u;
      }
      if (dt > 0) {
        p.vx = clamp((x - now.x[i]) / dt, -1150, 1150);
        p.vy = clamp((y - now.y[i]) / dt, -1150, 1150);
      }
      now.x[i] = x;
      now.y[i] = y;
      now.size[i] = r;
      now.ink[i] = alpha;
      now.green[i] = g;
      // Feather continuously across the copy boundary, also during a morph.
      const distance = Math.max(x - safe.r, safe.l - x, safe.t - y, y - safe.b);
      const clear = ease(clamp((distance + 19) / 76));
      alpha *= 0.043 + 0.957 * clear;
      if (x < -5 || x > w + 5 || y < -5 || y > h + 5 || alpha < 0.012) continue;
      ctx.globalAlpha = clamp(alpha);
      const radius = r * stampScale * unit;
      ctx.drawImage(dots[Math.round(8 * clamp(g))], x - radius, y - radius, 2 * radius, 2 * radius);
    }
    ctx.globalAlpha = 1;
  }

  function draw(stamp) {
    raf = 0;
    if (!visible || document.hidden || !wide.matches || !w || !h) {
      last = 0;
      return;
    }
    if (!paused && last && stamp - last < 15) {
      requestDraw();
      return;
    }
    const dt = last && !paused ? Math.min(0.055, (stamp - last) / 1000) : 0;
    time += dt;
    last = stamp;
    inks();
    if (!paused && pending && time >= 0.34) {
      const key = pending;
      pending = '';
      aim(key);
    } else destinations();
    ctx.clearRect(0, 0, w, h);
    animate(dt);
    // Stop scheduling frames once both the reveal and the drawing are complete.
    const settled = current && time >= end && time - start >= (poses[current].duration || 0);
    if (!paused && !settled) requestDraw();
    else last = 0;
  }
  function requestDraw() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function layout() {
    visual.classList.toggle('is-mounted', wide.matches);
    if (!wide.matches) {
      last = 0;
      return;
    }
    const box = canvas.getBoundingClientRect(),
      tr = copy.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const oldW = w,
      oldH = h;
    w = box.width;
    h = box.height;
    safe = {
      l: tr.left - box.left,
      r: tr.right - box.left + 3,
      t: tr.top - box.top - 22,
      b: tr.bottom - box.top + 22,
    };
    const edge = Math.max(15, (w - 1400) * 0.5);
    const leftEdge = Math.min(safe.r + 8, w * 0.58);
    const available = w - leftEdge - edge;
    cx = (w - edge + leftEdge) / 2;
    cy = h * 0.5;
    scale = Math.min(h * 0.765, available * 0.885, 575);
    const offset = box.left - hero.getBoundingClientRect().left;
    next.style.cssText = 'left:' + (offset + leftEdge) + 'px;top:6%;width:' + available + 'px;height:85%;';
    dpr = clamp(devicePixelRatio || 1, 1, 2);
    const pixelsX = Math.round(w * dpr),
      pixelsY = Math.round(h * dpr);
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
      canvas.width = pixelsX;
      canvas.height = pixelsY;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (initialised && oldW && oldH && (oldW !== w || oldH !== h)) {
      for (const b of [now, from])
        for (let i = 0; i < count; i++) {
          b.x[i] *= w / oldW;
          b.y[i] *= h / oldH;
        }
    }
    if (!initialised) {
      scatter();
      for (const k in now) now[k].set(to[k]);
      initialised = true;
      if (paused) aim(initial, true);
      else pending = initial;
    }
    requestDraw();
  }

  function enter(e) {
    if (e.pointerType === 'touch' || paused || !wide.matches) return;
    if (!current && !pending && !preview) advance();
  }
  function leave(e) {
    if (paused || e.pointerType === 'touch' || preview) return;
    pending = '';
    aim('');
  }
  function setPaused(value) {
    paused = value;
    last = 0;
    if (value && reduce.matches && (pending || !current || time < end)) {
      const key = pending || current || order[Math.max(previous, 0)];
      pending = '';
      aim(key, true);
    }
    labelPause();
    requestDraw();
  }

  mount.appendChild(canvas);
  hero.append(next, pause);
  labelPause();
  layout();
  hero.addEventListener('pointerenter', enter);
  hero.addEventListener('pointerleave', leave);
  next.addEventListener('click', () => advance());
  pause.addEventListener('click', () => setPaused(!paused));
  reduce.addEventListener('change', () => setPaused(reduce.matches));
  wide.addEventListener('change', layout);
  const resize = new ResizeObserver(layout);
  resize.observe(hero);
  resize.observe(copy);
  window.addEventListener('resize', layout);
  document.fonts?.ready.then(layout);
  new MutationObserver(requestDraw).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    requestDraw();
  });
  observer.observe(hero);
  document.addEventListener('visibilitychange', () => {
    last = 0;
    requestDraw();
  });

  if (preview) {
    // Expose direct navigation only to the opt-in comparison strip.
    mount.preview = {
      order,
      show(key) {
        if (!order.includes(key)) return;
        pending = '';
        aim(key, paused);
      },
      step: advance,
      release() {
        pending = '';
        aim('', paused);
      },
      active: () => current || pending,
    };
  }
})();
