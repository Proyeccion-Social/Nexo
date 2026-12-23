// Pone el modo claro u oscuro antes de la primera pintura. Es un archivo y no código en línea por la CSP (D043).
(function () {
  var saved = null;
  try { saved = localStorage.getItem('nexo.theme'); } catch (error) { /* sin almacenamiento: manda el sistema */ }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
