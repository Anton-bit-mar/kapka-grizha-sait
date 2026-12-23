// Плавно скролване с колелцето на мишката (Lenis). Телефоните и таблетите си имат собствено плавно скролване,
// което върви най-гладко, затова там не се пипа.
(function () {
  if (!window.Lenis || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var lenis = new Lenis({ autoRaf: true, lerp: 0.11, anchors: true, prevent: function (n) { return !!(n.closest && n.closest('.suggest, .nav.open, dialog, [data-lenis-prevent]')); } });
  // стрелката „най-горе“ минава през същото движение
  var up = document.querySelector('.to-top');
  if (up) up.addEventListener('click', function (e) { e.preventDefault(); e.stopImmediatePropagation(); lenis.scrollTo(0, { duration: 1.1 }); var t = document.querySelector('.skip'); if (t) t.focus({ preventScroll: true }); }, true);
})();
