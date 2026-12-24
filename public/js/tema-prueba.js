/* ==========================================================================
   TEMA DE PRUEBA (solo frontend, reversible)
   - Tema rojo:       http://localhost:3000/?tema=prueba
   - Tema navideño:   http://localhost:3000/?tema=navidad
   - Desactivar:      http://localhost:3000/?tema=normal
   Para eliminarlo por completo: borrar este archivo, css/themes/tema-prueba.css,
   css/themes/tema-navidad.css y las líneas que los cargan en index.html.
   ========================================================================== */
(function () {
  var KEY = 'msa-tema-prueba';
  var FIESTA_KEY = 'msa-tema-fiesta';
  var fiesta = null;

  try {
    var params = new URLSearchParams(window.location.search);
    var tema = params.get('tema');
    if (tema === 'prueba') {
      localStorage.setItem(KEY, '1');
      localStorage.removeItem(FIESTA_KEY);
    }
    if (tema === 'navidad') {
      localStorage.setItem(KEY, '1');
      localStorage.setItem(FIESTA_KEY, 'navidad');
    }
    if (tema === 'normal') {
      localStorage.setItem(KEY, '0');
      localStorage.removeItem(FIESTA_KEY);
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
      localStorage.setItem(FIESTA_KEY, 'navidad');
    }
    if (localStorage.getItem(KEY) !== '1') return;
    fiesta = localStorage.getItem(FIESTA_KEY);
  } catch (error) {
    return;
  }

  var root = document.documentElement;
  root.setAttribute('data-tema', 'prueba');
  if (fiesta) root.setAttribute('data-fiesta', fiesta);

  function createSnow() {
    var reduceMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return null;

    var layer = document.createElement('div');
    layer.className = 'navidad-snow';
    layer.setAttribute('aria-hidden', 'true');
    var total = window.innerWidth < 700 ? 26 : 44;

    for (var i = 0; i < total; i++) {
      var flake = document.createElement('span');
      var size = 3 + Math.random() * 5;
      flake.style.left = Math.random() * 100 + '%';
      flake.style.width = size + 'px';
      flake.style.height = size + 'px';
      flake.style.opacity = (0.55 + Math.random() * 0.45).toFixed(2);
      flake.style.setProperty('--drift', (Math.random() * 80 - 40).toFixed(0) + 'px');
      flake.style.animationDuration = (9 + Math.random() * 9).toFixed(1) + 's';
      flake.style.animationDelay = (-Math.random() * 18).toFixed(1) + 's';
      layer.appendChild(flake);
    }
    document.body.appendChild(layer);
    return layer;
  }

  var santaTimer = null;

  function showSantaCelebration(detailText) {
    var existing = document.getElementById('navidad-santa-toast');
    if (existing) existing.remove();
    if (santaTimer) window.clearTimeout(santaTimer);

    var wrap = document.createElement('div');
    wrap.id = 'navidad-santa-toast';
    wrap.className = 'navidad-santa-toast';
    wrap.setAttribute('role', 'status');
    wrap.setAttribute('aria-live', 'polite');

    var subtitle = detailText || 'Asistencia registrada correctamente';

    wrap.innerHTML =
      '<div class="santa-sparkles" aria-hidden="true">' +
      '<span></span><span></span><span></span><span></span>' +
      '</div>' +
      '<div class="santa-figure" aria-hidden="true">' +
      '<svg viewBox="0 0 140 130" width="96" height="90" xmlns="http://www.w3.org/2000/svg">' +
      '<g class="santa-hand">' +
      '<path d="M104 88 C118 82 126 70 124 58" fill="none" stroke="#e30613" stroke-width="14" stroke-linecap="round"/>' +
      '<circle cx="124" cy="54" r="8.5" fill="#111111"/>' +
      '<circle cx="118" cy="52" r="4" fill="#111111"/>' +
      '<rect x="115" y="60" width="14" height="6" rx="3" fill="#ffffff" transform="rotate(-18 122 63)"/>' +
      '</g>' +
      '<path d="M30 130 C30 92 48 80 70 80 C92 80 110 92 110 130 Z" fill="#e30613"/>' +
      '<rect x="65" y="84" width="10" height="46" fill="#ffffff"/>' +
      '<rect x="33" y="108" width="74" height="10" rx="2" fill="#111111"/>' +
      '<rect x="61" y="106" width="18" height="14" rx="3" fill="none" stroke="#ffd24a" stroke-width="3"/>' +
      '<circle cx="70" cy="56" r="24" fill="#fde2c8"/>' +
      '<circle cx="57" cy="60" r="4.5" fill="#fca5a5" opacity="0.7"/>' +
      '<circle cx="83" cy="60" r="4.5" fill="#fca5a5" opacity="0.7"/>' +
      '<circle cx="61" cy="53" r="2.7" fill="#111111"/>' +
      '<circle cx="79" cy="53" r="2.7" fill="#111111"/>' +
      '<circle cx="62" cy="52" r="0.9" fill="#ffffff"/>' +
      '<circle cx="80" cy="52" r="0.9" fill="#ffffff"/>' +
      '<path d="M46 60 C44 82 55 96 70 96 C85 96 96 82 94 60 C87 65 80 65 70 65 C60 65 53 65 46 60 Z" fill="#ffffff"/>' +
      '<path d="M70 62 C63 62 56 64 52 69 C58 72 65 71 70 67 C75 71 82 72 88 69 C84 64 77 62 70 62 Z" fill="#f3f4f6"/>' +
      '<circle cx="70" cy="60" r="4" fill="#ef4444"/>' +
      '<path d="M45 45 C47 22 62 12 82 14 C94 15 102 24 103 34 C94 28 87 28 84 36 L45 45 Z" fill="#e30613"/>' +
      '<circle cx="104" cy="36" r="7" fill="#ffffff" stroke="#e5e7eb" stroke-width="1"/>' +
      '<rect x="42" y="38" width="56" height="12" rx="6" fill="#ffffff" stroke="#e5e7eb" stroke-width="1"/>' +
      '</svg>' +
      '</div>' +
      '<div class="santa-bubble">' +
      '<span class="santa-kicker">¡Felices fiestas!</span>' +
      '<strong class="santa-title">Registro confirmado</strong>' +
      '<small class="santa-detail"></small>' +
      '</div>';

    wrap.querySelector('.santa-detail').textContent = subtitle;

    wrap.addEventListener('click', function () {
      wrap.classList.remove('visible');
      window.setTimeout(function () {
        wrap.remove();
      }, 320);
    });

    document.body.appendChild(wrap);
    window.requestAnimationFrame(function () {
      wrap.classList.add('visible');
    });

    santaTimer = window.setTimeout(function () {
      wrap.classList.remove('visible');
      window.setTimeout(function () {
        wrap.remove();
      }, 360);
    }, 4500);
  }

  function watchAttendanceToast() {
    var toast = document.getElementById('toast');
    if (!toast || typeof MutationObserver === 'undefined') return;

    var lastShownText = '';
    var lastShownAt = 0;

    var check = function () {
      if (toast.hidden) return;
      var text = (toast.textContent || '').trim();
      if (!/registrada a las|asistencia quedó en cola/i.test(text)) return;
      var now = Date.now();
      if (text === lastShownText && now - lastShownAt < 2500) return;
      lastShownText = text;
      lastShownAt = now;
      showSantaCelebration(text);
    };

    var observer = new MutationObserver(check);
    observer.observe(toast, {
      attributes: true,
      attributeFilter: ['hidden'],
      childList: true,
      characterData: true,
      subtree: true
    });
  }

  window.probarPapaNoel = function (msg) {
    showSantaCelebration(msg || 'Entrada registrada a las 08:00:00');
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (fiesta === 'navidad') {
      createSnow();
      watchAttendanceToast();
    }
  });
})();

