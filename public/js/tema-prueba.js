/* ==========================================================================
   TEMA DE PRUEBA / AÑO NUEVO (solo frontend, reversible)
   - Año Nuevo (activo): /?tema=anio-nuevo   (también /?tema=anonuevo)
   - Tema rojo MSA:      /?tema=prueba
   - Tema original:      /?tema=normal
   Para eliminarlo por completo: borrar este archivo, css/themes/tema-prueba.css,
   css/themes/tema-anio-nuevo.css y las líneas que los cargan en index.html.
   ========================================================================== */
(function () {
  var KEY = 'msa-tema-prueba';
  var FIESTA_KEY = 'msa-tema-fiesta';
  var fiesta = null;

  try {
    var params = new URLSearchParams(window.location.search);
    var tema = params.get('tema');
    if (tema === 'anio-nuevo' || tema === 'anonuevo') {
      localStorage.setItem(KEY, '1');
      localStorage.setItem(FIESTA_KEY, 'anio-nuevo');
    }
    if (tema === 'prueba') {
      localStorage.setItem(KEY, '1');
      localStorage.setItem(FIESTA_KEY, 'none');
    }
    if (tema === 'normal') {
      localStorage.setItem(KEY, '0');
      localStorage.setItem(FIESTA_KEY, 'none');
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
    if (localStorage.getItem(KEY) === '1') {
      var savedFiesta = localStorage.getItem(FIESTA_KEY);
      if (savedFiesta === null || savedFiesta === 'navidad') {
        localStorage.setItem(FIESTA_KEY, 'anio-nuevo');
      }
    }
    if (localStorage.getItem(KEY) !== '1') return;
    fiesta = localStorage.getItem(FIESTA_KEY);
  } catch {
    return;
  }

  var root = document.documentElement;
  root.setAttribute('data-tema', 'prueba');

  if (fiesta === 'anio-nuevo') {
    var now = new Date();
    var nyYear = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
    root.setAttribute('data-fiesta', 'anio-nuevo');
    root.style.setProperty('--ny-greeting', "'¡Feliz Año Nuevo " + nyYear + "!'");
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', '#e30613');
    }
  } else {
    root.removeAttribute('data-fiesta');
  }
})();
