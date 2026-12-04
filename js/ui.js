// VV Global — interfaz compartida (toasts, confirmaciones, offline, a11y, SW)
(function(root) {
  "use strict";
  var doc = root.document;
  if (!doc) {
    if (typeof module !== "undefined" && module.exports) module.exports = {};
    return;
  }

  var UI = {};

  function make(tag, cls, html) {
    var el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (html != null) el.innerHTML = html;
    return el;
  }

  function toastStack() {
    var stack = doc.getElementById("vv-toast-stack");
    if (!stack) {
      stack = make("div", "vv-toast-stack");
      stack.id = "vv-toast-stack";
      stack.setAttribute("aria-live", "polite");
      doc.body.appendChild(stack);
    }
    return stack;
  }

  UI.toast = function(msg, tipo, ms) {
    if (!msg) return;
    var stack = toastStack();
    var el = make("div", "vv-toast " + (tipo || "info"));
    el.textContent = String(msg);
    stack.appendChild(el);
    requestAnimationFrame(function() { el.classList.add("show"); });
    setTimeout(function() {
      el.classList.remove("show");
      setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
    }, ms || 3800);
  };

  function activeOverlay() {
    var list = doc.querySelectorAll(
      ".admin-modal-overlay:not(.hidden), .modal-overlay:not(.hidden), .obj-modal:not(.hidden), #pantalla-clave:not(.hidden)"
    );
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].offsetParent !== null) return list[i];
    }
    return list.length ? list[list.length - 1] : null;
  }

  function focusables(container) {
    return Array.prototype.slice.call(container.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(function(el) { return el.offsetParent !== null; });
  }

  UI.confirm = function(message, opts) {
    opts = opts || {};
    return new Promise(function(resolve) {
      var overlay = make("div", "vv-modal-overlay");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.innerHTML =
        '<div class="vv-modal-card">' +
          '<div class="vv-modal-title">' + (opts.title || "Confirmar") + '</div>' +
          '<p class="vv-modal-msg"></p>' +
          '<div class="vv-modal-actions">' +
            '<button type="button" class="vv-btn vv-btn-cancel">Cancelar</button>' +
            '<button type="button" class="vv-btn vv-btn-ok">' + (opts.okLabel || "Aceptar") + '</button>' +
          '</div>' +
        '</div>';
      overlay.querySelector(".vv-modal-msg").textContent = String(message || "");
      var okBtn = overlay.querySelector(".vv-btn-ok");
      var cancelBtn = overlay.querySelector(".vv-btn-cancel");

      function close(result) {
        doc.removeEventListener("keydown", onKey, true);
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        resolve(result);
      }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); close(false); }
        else if (e.key === "Enter" && doc.activeElement !== cancelBtn) { e.preventDefault(); close(true); }
        else if (e.key === "Tab") {
          var items = focusables(overlay);
          if (!items.length) return;
          var first = items[0], last = items[items.length - 1];
          if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      okBtn.addEventListener("click", function() { close(true); });
      cancelBtn.addEventListener("click", function() { close(false); });
      overlay.addEventListener("click", function(e) { if (e.target === overlay) close(false); });
      doc.addEventListener("keydown", onKey, true);
      doc.body.appendChild(overlay);
      setTimeout(function() { (opts.danger ? cancelBtn : okBtn).focus(); }, 30);
    });
  };

  function visibleModal() {
    return doc.querySelector(".admin-modal-overlay:not(.hidden), .modal-overlay:not(.hidden), .obj-modal:not(.hidden)");
  }

  function onGlobalKey(e) {
    var modal = visibleModal();
    if (!modal) return;
    if (e.key === "Tab") {
      var items = focusables(modal);
      if (!items.length) return;
      var first = items[0], last = items[items.length - 1];
      if (!modal.contains(doc.activeElement)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    } else if (e.key === "Escape") {
      var cancel = modal.querySelector(".admin-modal-cancel, .modal-btn-cancel, #btn-cancel-obj");
      if (cancel) { e.preventDefault(); cancel.click(); }
    }
  }

  function initA11y() {
    doc.addEventListener("keydown", onGlobalKey, true);
    var observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(m) {
        var el = m.target;
        if (!el.classList) return;
        if (el.matches(".admin-modal-overlay, .modal-overlay, .obj-modal, .db-login-screen")) {
          var hidden = el.classList.contains("hidden") || el.classList.contains("db-login-screen") && el.classList.contains("hidden");
          if (!el.hasAttribute("role")) el.setAttribute("role", "dialog");
          if (!el.hasAttribute("aria-modal")) el.setAttribute("aria-modal", "true");
          el.setAttribute("aria-hidden", hidden ? "true" : "false");
        }
      });
    });
    doc.querySelectorAll(".admin-modal-overlay, .modal-overlay, .obj-modal, .db-login-screen").forEach(function(el) {
      observer.observe(el, { attributes: true, attributeFilter: ["class"] });
      if (!el.hasAttribute("role")) el.setAttribute("role", "dialog");
      if (!el.hasAttribute("aria-modal")) el.setAttribute("aria-modal", "true");
    });
  }

  function initConnectivity() {
    var banner = doc.getElementById("vv-offline-banner");
    if (!banner) {
      banner = make("div", "vv-offline-banner");
      banner.id = "vv-offline-banner";
      banner.setAttribute("role", "status");
      banner.textContent = "Sin conexión — los cambios se sincronizarán al reconectar.";
      doc.body.appendChild(banner);
    }

    var fueOffline  = !root.navigator.onLine;
    var timer       = null;
    var fbConectado = false;

    // navigator.onLine no siempre refleja la conectividad real; si Firebase
    // logra conectarse, sabemos con certeza que hay conexión.
    function hayConexion() {
      return root.navigator.onLine || fbConectado;
    }

    function sync(notificar) {
      var online = hayConexion();
      banner.classList.toggle("show", !online);
      if (!online) {
        fueOffline = true;
      } else if (fueOffline) {
        fueOffline = false;
        if (notificar) UI.toast("Conexión restablecida.", "ok", 2500);
      }
    }

    function onOnline()  { sync(true); }
    function onOffline() { sync(false); }
    function revisar()   { sync(true); }

    root.addEventListener("online", onOnline);
    root.addEventListener("offline", onOffline);
    doc.addEventListener("visibilitychange", function() {
      if (!doc.hidden) revisar();
    });

    // Auto-recuperación: si el navegador no dispara los eventos de red,
    // reevaluamos periódicamente para que el banner no quede fijo.
    timer = root.setInterval(revisar, 15000);
    root.addEventListener("pagehide", function() {
      if (timer) root.clearInterval(timer);
      timer = null;
    });
    root.addEventListener("pageshow", function() {
      if (!timer) timer = root.setInterval(revisar, 15000);
      revisar();
    });

    try {
      if (root.firebase && typeof root.firebase.database === "function") {
        root.firebase.database().ref(".info/connected").on("value", function(snap) {
          var conectado = snap.val() === true;
          if (conectado === fbConectado) return;
          fbConectado = conectado;
          sync(conectado);
        });
      }
    } catch (e) {}

    sync(false);
  }

  UI.downloadCSV = function(filename, rows) {
    var csv = typeof rows === "string" ? rows : (root.VVCore ? root.VVCore.toCSV(rows) : "");
    var blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = make("a");
    a.href = url;
    a.download = filename;
    doc.body.appendChild(a);
    a.click();
    setTimeout(function() { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 100);
  };

  UI.registerSW = function(url) {
    if (!("serviceWorker" in root.navigator)) return;
    root.navigator.serviceWorker.register(url).then(function(reg) {
      function promptReload(worker) {
        UI.confirm("Hay una nueva versión disponible. ¿Recargar ahora?", { title: "Actualización", okLabel: "Recargar" })
          .then(function(ok) {
            if (!ok) return;
            try { worker.postMessage({ type: "SKIP_WAITING" }); } catch (e) {}
            root.location.reload();
          });
      }
      if (reg.waiting && root.navigator.serviceWorker.controller) promptReload(reg.waiting);
      reg.addEventListener("updatefound", function() {
        var worker = reg.installing;
        if (!worker) return;
        worker.addEventListener("statechange", function() {
          if (worker.state === "installed" && root.navigator.serviceWorker.controller) promptReload(worker);
        });
      });
    }).catch(function(err) { console.warn("Service worker no registrado:", err); });
  };

  UI.init = function() {
    try { root.alert = function(msg) { UI.toast(String(msg), "error"); }; } catch (e) {}
    initA11y();
    initConnectivity();
    root.addEventListener("error", function(e) {
      if (e && e.message) UI.toast("Ocurrió un error inesperado.", "error");
    });
    root.addEventListener("unhandledrejection", function() {
      UI.toast("No se pudo completar la operación. Intentá de nuevo.", "error");
    });
  };

  root.UI = UI;
  doc.addEventListener("DOMContentLoaded", UI.init);
  if (typeof module !== "undefined" && module.exports) module.exports = UI;
})(typeof window !== "undefined" ? window : globalThis);
