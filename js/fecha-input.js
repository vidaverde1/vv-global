/* Mantiene los input[type=date] nativos (con calendario desplegable),
   fuerza locale es-AR y completa con la fecha de hoy los campos vacíos. */
(function () {
  function hoyIso() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function preparar(input) {
    if (input.dataset.fechaNativa) return;
    input.dataset.fechaNativa = "1";
    input.type = "date";
    input.lang = "es-AR";
    input.setAttribute("lang", "es-AR");
    if (!input.value && input.dataset.noDefault !== "1") input.value = hoyIso();
  }

  function scan(root) {
    (root.querySelectorAll ? root.querySelectorAll('input[type="date"]') : []).forEach(preparar);
    if (root.nodeType === 1 && root.matches && root.matches('input[type="date"]')) preparar(root);
  }

  function init() {
    scan(document);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes.forEach(function (n) { if (n.nodeType === 1) scan(n); });
      });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
