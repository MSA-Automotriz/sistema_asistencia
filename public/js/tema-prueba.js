/* ==========================================================================
   TEMA DE PRUEBA (solo frontend, reversible)
   - Tema rojo:       http://localhost:3000/?tema=prueba
   - Desactivar:      http://localhost:3000/?tema=normal
   Para eliminarlo por completo: borrar este archivo, css/themes/tema-prueba.css
   y las líneas que los cargan en index.html.
   ========================================================================== */
(function () {
  var KEY = 'msa-tema-prueba';
  var FIESTA_KEY = 'msa-tema-fiesta';

  try {
    // Limpiar cualquier residuo del tema navideño guardado previamente
    localStorage.removeItem(FIESTA_KEY);
    document.documentElement.removeAttribute('data-fiesta');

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
  } catch (error) {
    return;
  }

  document.documentElement.setAttribute('data-tema', 'prueba');
})();
