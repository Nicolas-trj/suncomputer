'use strict';
/* SUN COMPUTER — vitrina en onda del hero (no afecta site.js)

   Los 4 equipos se repiten en 12 copias puestas en fila. La del centro queda
   adelante y grande; las demás se alejan siguiendo una onda. Se mueve con:
   arrastre o deslizamiento, rueda horizontal del trackpad, flechas del teclado,
   botones Anterior / Siguiente, los 4 puntos y clic en un equipo vecino.
   Avanza sola cada 4 s; Pausar congela todo (también la entrada) y Repetir
   vuelve a empezar sin recargar la página.

   Mecánica (adaptada de un carrusel 3D de latas a fotos planas en CSS 3D):
   - la posición se acerca al objetivo con amortiguación 1 - e^(-10·dt), dt ≤ 0,05 s;
   - sin arrastre, el objetivo se ajusta al múltiplo de 3,5 más cercano;
   - entrada de 4,5 s: la cámara se aleja de 25 a 29 y la fila se cierra
     (separación de 10 a 1) y toma la onda con la curva power4Out;
   - el ratón inclina un poco el equipo del centro.
   Respeta "reducir movimiento" en vivo: sin entrada, sin avance automático
   y la selección se aplica de inmediato. Se detiene si la pestaña está oculta
   o el carrusel no está en pantalla. */
(() => {
  const show = document.querySelector('.showcase');
  if (!show) return;
  const stage = show.querySelector('.stage');
  const originals = [...stage.querySelectorAll('.item')];
  const N = originals.length;
  if (!N) return;

  /* ---- Parámetros ---- */
  const S = 3.5;                 // separación entre equipos (unidades de escena)
  const COPIES = 12;             // 4 equipos x 3
  const HALF = COPIES * S / 2;   // envolver x en [-21, 21]
  const OPEN = 4.5;              // duración de la entrada (s)
  const AUTO = 4;                // avance automático (s)
  const ANG = 0.35;              // las fotos son planas: ángulos al 35 % de los de una lata
  const PI = Math.PI;

  /* ---- Copias ---- */
  const items = [];
  for (let i = 0; i < COPIES; i++) {
    const src = originals[i % N];
    const el = i < N ? src : src.cloneNode(true);
    if (i >= N) { el.setAttribute('aria-hidden', 'true'); el.querySelector('img').alt = ''; stage.append(el); }
    items.push({ el, i, x: 0 });
  }

  const label = show.querySelector('.showcase-label span');
  const dots = [...show.querySelectorAll('.showcase-dots button')];
  const btnPrev = show.querySelector('[data-prev]');
  const btnNext = show.querySelector('[data-next]');
  const btnPause = show.querySelector('[data-pause]');
  const btnReplay = show.querySelector('[data-replay]');

  /* ---- Utilidades ---- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const p4 = p => 1 - Math.pow(1 - clamp(p, 0, 1), 5);          // power4Out
  const wrap = (v, min, max) => { const r = max - min; return ((((v - min) % r) + r) % r) + min; };
  const mod = (n, m) => ((n % m) + m) % m;

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = mq.matches;

  /* ---- Estado ---- */
  let position = 0, target = 0;
  let elapsed = 0, autoClock = 0;
  let paused = false, visible = true, onScreen = true, started = false;
  let raf = 0, last = 0;
  let mouseX = 0, mouseY = 0, smoothX = 0, smoothY = 0;
  let current = -1;
  let unit = 1, ratio = 1;

  const measure = () => {
    const w = stage.clientWidth || 1;
    unit = w / 5.8;                                   // 1 unidad de escena en px (equipos bien separados)
    ratio = clamp(1440 / (show.closest('section')?.clientWidth || 1440), 1, 2.4);
    stage.style.perspective = (29 * unit) + 'px';    // cámara en z = 29
  };

  const selectedIndex = () => mod(Math.round(position / S), N);

  const announce = () => {
    const idx = selectedIndex();
    if (idx === current) return;
    current = idx;
    if (label) label.textContent = originals[idx].dataset.label;
    dots.forEach((d, k) => d.setAttribute('aria-pressed', String(k === idx)));
  };

  /* ---- Dibujo de un cuadro ---- */
  const render = () => {
    const opening = reduce ? 1 : 0;
    const q = reduce ? 1 : p4((elapsed - 2) / 2.5);
    const spacing = lerp(10, 1, q), wave = q;
    const camZ = reduce ? 29 : lerp(25, 29, p4((elapsed - 1) / 2.5));
    const zoom = 29 / camZ;                          // la cámara se aleja → todo se achica un poco
    let light = reduce ? 50 : 30 * p4(elapsed / 2.5);
    if (!reduce && elapsed >= 2) light = lerp(light, 50, q);
    stage.style.opacity = String(clamp(light / 50, 0, 1));

    for (const it of items) {
      const x = wrap(it.i * S - position, -HALF, HALF);
      it.x = x;
      const canX = x * spacing;
      const y = Math.sin(canX * 0.25 * ratio * wave);
      const z = (-Math.abs(x) - 0.2) * wave;
      const influence = clamp(1 - Math.abs(x) / S, 0, 1);
      const spin = PI / 9 * (1 - q) * influence * (opening ? 0 : 1);
      const pitch = (-PI / 9 * wave + smoothY / 1280 * 0.2 * influence) * ANG;
      const yaw = ((canX * 0.5 - PI / 9) * wave + smoothX / 1280 * 0.2 * influence + spin) * ANG;
      const roll = (PI / 16 * wave) * ANG;
      const tx = canX * unit * zoom;
      const ty = -y * unit * 0.45 * zoom;
      const tz = z * unit * zoom;
      const sc = 1.2 * zoom * (0.62 + 0.38 * influence);   // los de atrás, más pequeños
      it.el.style.transform =
        `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) ` +
        `rotateX(${pitch.toFixed(4)}rad) rotateY(${yaw.toFixed(4)}rad) rotateZ(${roll.toFixed(4)}rad) scale(${sc.toFixed(3)})`;
      it.el.style.opacity = Math.abs(canX) > 9 ? '0' : String((0.3 + 0.7 * influence).toFixed(3));
      it.el.style.zIndex = String(100 - Math.round(Math.abs(x) * 10));
    }
    announce();
  };

  /* ---- Bucle ---- */
  const tick = now => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (!paused) {
      if (!reduce) elapsed = Math.min(OPEN, elapsed + dt);
      if (!dragging) target = Math.round(target / S) * S;
      const k = 1 - Math.exp(-10 * dt);
      position = reduce ? target : position + (target - position) * k;
      smoothX += (mouseX - smoothX) * k;
      smoothY += (mouseY - smoothY) * k;
      if (!reduce && !dragging && elapsed >= OPEN) {
        autoClock += dt;
        if (autoClock >= AUTO) { autoClock = 0; target += S; }
      }
      render();
    }
    schedule();
  };
  const schedule = () => {
    if (!raf && started && !paused && visible && onScreen) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };
  const halt = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

  /* ---- Movimiento por el usuario ---- */
  const step = dir => { target = Math.round(target / S) * S + dir * S; autoClock = 0; if (reduce || paused) { position = reduce ? target : position; render(); } schedule(); };
  const goTo = idx => {
    const cur = mod(Math.round(target / S), N);
    let d = idx - cur;
    if (d > N / 2) d -= N; if (d < -N / 2) d += N;   // ruta más corta
    step(0); target += d * S; autoClock = 0;
    if (reduce) { position = target; render(); }
    schedule();
  };

  btnPrev.addEventListener('click', () => step(-1));
  btnNext.addEventListener('click', () => step(1));
  dots.forEach((d, k) => d.addEventListener('click', () => goTo(k)));
  show.addEventListener('keydown', e => {
    if (e.target.closest('a')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  });

  /* Rueda: solo el gesto horizontal del trackpad; la rueda vertical sigue
     bajando la página y Ctrl + rueda (zoom con pellizco) no se toca. */
  let wheelAt = 0;
  stage.addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 4) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelAt < 280) return;
    wheelAt = now; step(e.deltaX > 0 ? 1 : -1);
  }, { passive: false });

  /* Arrastre y deslizamiento */
  let dragging = false, pid = null, sx = 0, sy = 0, lx = 0, lastDelta = 0, lastMoveAt = 0, decided = false, moved = false;
  stage.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    pid = e.pointerId; sx = lx = e.clientX; sy = e.clientY; decided = false; moved = false; lastDelta = 0;
  });
  stage.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
      const r = show.getBoundingClientRect();
      mouseX = e.clientX - (r.left + r.width / 2);
      mouseY = e.clientY - (r.top + r.height / 2);
    }
    if (e.pointerId !== pid) return;
    if (!decided) {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) < 8) return;
      decided = true;
      if (Math.abs(dx) <= Math.abs(dy)) { pid = null; return; }   // gesto vertical: deja bajar la página
      dragging = true; moved = true; stage.classList.add('dragging');
      try { stage.setPointerCapture(pid); } catch {}
    }
    if (!dragging) return;
    const delta = e.clientX - lx; lx = e.clientX;
    target -= delta * 0.02; lastDelta = delta; lastMoveAt = performance.now(); autoClock = 0;
    if (reduce) { position = target; render(); }
    schedule();
  });
  const release = () => {
    if (dragging) {
      if (performance.now() - lastMoveAt < 100) target += -lastDelta * 0.16;   // lanzamiento
      dragging = false; stage.classList.remove('dragging');
      target = Math.round(target / S) * S;
      if (reduce) { position = target; render(); }
      schedule();
    }
    pid = null;
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { mouseX = 0; mouseY = 0; schedule(); } });

  /* Clic en un equipo: el vecino da un paso; el del centro lleva a Productos */
  stage.addEventListener('click', e => {
    if (moved) { moved = false; return; }
    const fig = e.target.closest('.item');
    const it = fig && items.find(o => o.el === fig);
    if (!it) return;
    if (Math.abs(it.x) < S / 2) { window.location.href = show.querySelector('.showcase-label').getAttribute('href'); return; }
    step(it.x < 0 ? -1 : 1);
  });

  /* Pausar y repetir */
  const setPaused = v => {
    paused = v;
    btnPause.setAttribute('aria-pressed', String(v));
    btnPause.textContent = v ? 'Reanudar' : 'Pausar';
    if (v) halt(); else schedule();
  };
  btnPause.addEventListener('click', () => setPaused(!paused));
  btnReplay.addEventListener('click', () => {
    elapsed = reduce ? OPEN : 0; autoClock = 0;
    position = target = 0; mouseX = mouseY = smoothX = smoothY = 0;
    current = -1; setPaused(false); render(); schedule();
  });

  /* Movimiento reducido en vivo */
  const onReduce = () => {
    reduce = mq.matches;
    if (reduce) { elapsed = OPEN; target = Math.round(target / S) * S; position = target; }
    render(); schedule();
  };
  mq.addEventListener ? mq.addEventListener('change', onReduce) : mq.addListener(onReduce);

  /* Pausa automática fuera de pantalla o con la pestaña oculta */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(en => {
    onScreen = en[0].isIntersecting; onScreen ? schedule() : halt();
  }) : null;
  io && io.observe(show);
  const onVis = () => { visible = !document.hidden; visible ? schedule() : halt(); };
  document.addEventListener('visibilitychange', onVis);
  const onResize = () => { measure(); render(); };
  window.addEventListener('resize', onResize);

  /* Arranque: espera las fotos y las fuentes */
  const ready = Promise.all([
    ...originals.map(f => { const img = f.querySelector('img'); return img.decode ? img.decode().catch(() => {}) : Promise.resolve(); }),
    document.fonts ? document.fonts.ready : Promise.resolve(),
  ]);
  ready.then(() => {
    measure();
    if (reduce) elapsed = OPEN;
    show.classList.add('sc-ready');
    started = true;
    render(); schedule();
  });

  /* Limpieza (por si la página se reutiliza sin recargar) */
  window.addEventListener('pagehide', () => {
    halt(); io && io.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('resize', onResize);
  });
})();
