/* ==========================================================================
   TEMA DE PRUEBA (solo frontend, reversible)
   - Tema rojo MSA:      /?tema=prueba
   - Tema original:      /?tema=normal
   Para eliminarlo por completo: borrar este archivo, css/themes/tema-prueba.css
   y las líneas que los cargan en index.html.
   ========================================================================== */
(function () {
  var KEY = 'msa-tema-prueba';
  var FIESTA_KEY = 'msa-tema-fiesta';
  var root = document.documentElement;

  try {
    // Limpiar cualquier residuo de temas festivos (Navidad / Año Nuevo)
    localStorage.removeItem(FIESTA_KEY);
    root.removeAttribute('data-fiesta');
    root.style.removeProperty('--ny-greeting');

    var params = new URLSearchParams(window.location.search);
    var tema = params.get('tema');
    if (tema === 'prueba') {
      localStorage.setItem(KEY, '1');
    }
    if (tema === 'normal') {
      localStorage.setItem(KEY, '0');
    }
    if (tema) {
      params.delete('tema');
      var rest = params.toString();
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (rest ? '?' + rest : '') + window.location.hash
      );
    }
    if (localStorage.getItem(KEY) === null) {
      localStorage.setItem(KEY, '1');
    }
    if (localStorage.getItem(KEY) !== '1') return;
  } catch {
    return;
  }

  root.setAttribute('data-tema', 'prueba');
})();
