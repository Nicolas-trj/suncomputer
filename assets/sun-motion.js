'use strict';
/* SUN COMPUTER — animaciones (no afecta site.js)
   v3: se quitaron los fundidos al hacer scroll, el brillo que seguía
   al cursor y la inclinación 3D. Queda solo la vitrina giratoria del
   hero. Respeta "reducir movimiento" del sistema. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Vitrina giratoria del hero */
  const show = document.querySelector('.showcase');
  if (show) {
    const items = [...show.querySelectorAll('.item')];
    const dots = [...show.querySelectorAll('.showcase-dots button')];
    const label = show.querySelector('.showcase-label');
    const labelText = label && label.querySelector('span');
    const DUR = 4000;
    show.style.setProperty('--dur', DUR + 'ms');
    let current = 0, timer = 0;
    const place = i => {
      current = (i + items.length) % items.length;
      items.forEach((el, k) => {
        const rel = (k - current + items.length) % items.length;
        el.dataset.pos = rel === 0 ? 'center' : rel === 1 ? 'right' : rel === items.length - 1 ? 'left' : 'back';
        el.setAttribute('aria-hidden', String(rel !== 0));
      });
      dots.forEach((d, k) => {
        d.setAttribute('aria-pressed', String(k === current));
        // reinicia la barra de progreso
        d.style.animation = 'none'; void d.offsetWidth; d.style.animation = '';
      });
      if (labelText) {
        label.classList.add('swap');
        setTimeout(() => { labelText.textContent = items[current].dataset.label; label.classList.remove('swap'); }, 350);
      }
    };
    const play = () => { if (reduce) return; clearInterval(timer); timer = setInterval(() => place(current + 1), DUR); };
    const stop = () => clearInterval(timer);
    dots.forEach((d, k) => d.addEventListener('click', () => { place(k); play(); }));
    show.addEventListener('mouseenter', () => { stop(); show.classList.add('paused'); });
    show.addEventListener('mouseleave', () => { show.classList.remove('paused'); place(current); play(); });
    document.addEventListener('visibilitychange', () => document.hidden ? stop() : play());
    if (reduce) show.classList.add('paused');
    place(0); play();
  }

})();
