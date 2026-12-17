// ===================== CONSTANTES =====================
var SUCURSALES = ["NAZCA", "OLAZABAL", "CUENCA", "BEIRO", "GOYENA"];

var RUBROS_VENTAS = [
  { id: "efectivo",      label: "Efectivo" },
  { id: "debito",        label: "Débito" },
  { id: "credito",       label: "Crédito" },
  { id: "prepaga",       label: "Prepaga" },
  { id: "mercadopago",   label: "QR" },
  { id: "transferencia", label: "Transferencia" },
  { id: "linkpago",      label: "Link de Pago" }
];

var MEDIOS_COLORS_SUC = {
  efectivo: "#00C853", debito: "#3B82F6", credito: "#8B5CF6", prepaga: "#F59E0B",
  mercadopago: "#06B6D4", transferencia: "#14B8A6", linkpago: "#EC4899"
};

var CATS_EG = {
  proveedores: "Proveedores",
  servicios:   "Servicios",
  alquiler:    "Alquiler",
  insumos:     "Insumos",
  retiro:      "Retiro",
  otros:       "Otros"
};

var MOTIVOS_MERMA = {
  vencimiento: "Vencimiento",
  deterioro:   "Deterioro",
  rotura:      "Rotura",
  robo:        "Faltante",
  otros:       "Otros"
};

var STORAGE_KEY       = "vvglobal_sucursal";
var AUTH_SUC_KEY      = "vvglobal_suc_auth";
var AUTH_SUC_DURACION = 8 * 60 * 60 * 1000; // 8 horas

function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function(c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

function readStorage(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw === null ? fallback : raw;
  } catch (e) {
    console.warn("Storage no disponible:", e);
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (e) {
    console.warn("No se pudo guardar en storage:", e);
    return false;
  }
}

var MENSAJE_ERROR_FIREBASE = "⚠️ No se pudo conectar con Firebase. Revisá la conexión a internet.";

function firebaseReadyForUi() {
  return !!(window.firebase && typeof window.firebase.database === "function");
}

function mostrarErrorFirebase(mensaje) {
  var errorEl = document.getElementById("firebase-error");
  if (!errorEl) return;
  errorEl.textContent = mensaje || MENSAJE_ERROR_FIREBASE;
  errorEl.style.display = "block";
}

function ocultarErrorFirebase() {
  var errorEl = document.getElementById("firebase-error");
  if (errorEl) errorEl.style.display = "none";
}

function cancelarAvisoErrorFirebase() {
  if (connErrorTimer) {
    clearTimeout(connErrorTimer);
    connErrorTimer = null;
  }
}

function ensureFirebaseReady(contextLabel) {
  if (!firebaseReadyForUi()) {
    var label = contextLabel || "la app";
    console.error("[VV Global] Firebase no inicializado para " + label + ". Revisá config.js.");
    mostrarErrorFirebase("No se pudo inicializar Firebase. Revisá la configuración del proyecto.");
    return false;
  }
  return true;
}

// ===================== ESTADO =====================
var sucursalActual    = readStorage(STORAGE_KEY, null);
var registrosHoy      = [];
var registrosHist     = {}; // { "YYYY-MM-DD": [regs] } para el historial
var movimientosTemp   = [];
var mermaTemp         = [];
var tipoMovActual     = "egreso";
var diasHistorialVista = 7;
var diasGraficoVista   = 30;
var diasInsightsVista  = 30;
var rangoInsightsModo  = "days"; // days | month | prev-month
var chartVentasSuc     = null;
var dbRef             = null;
var saldoRef          = null;
var cierreRef         = null;  // cierre de hoy (para mostrar done-card)
var cierresAllRef     = null;  // todos los cierres — para encontrar el último
var connRef           = null;
var connErrorTimer    = null;
var saldoSistema      = 0;
var saldoCierreUltimo = 0;     // contado del último cierre registrado
var saldoCierreFecha  = "";    // fecha del último cierre usado como base
var lastSnapTotal     = null;  // cache del último snap de registros para re-renders

// ===================== AUTH =====================
function sucAuthValida(nombre) {
  try {
    var raw  = readStorage(AUTH_SUC_KEY, null);
    if (!raw) return false;
    var data = JSON.parse(raw);
    return data.sucursal === nombre && (Date.now() - data.ts) < AUTH_SUC_DURACION;
  } catch(e) { return false; }
}

function guardarSucAuth(nombre) {
  writeStorage(AUTH_SUC_KEY, JSON.stringify({ sucursal: nombre, ts: Date.now() }));
}

// ===================== HELPERS =====================
function fmt(n) {
  if (!n && n !== 0) return "$0";
  return "$" + Number(n).toLocaleString("es-AR");
}

function fmtObj(n) {
  if (!n && n !== 0) return "$0";
  if (Math.abs(n) >= 1000000) return "$" + (n / 1000000).toFixed(2) + "M";
  if (Math.abs(n) >= 1000)    return "$" + (n / 1000).toFixed(0) + "K";
  return "$" + Number(n).toLocaleString("es-AR");
}

// Antes de las 9:00 se considera que aún es el día anterior
function fechaOperativa() {
  var ahora = new Date();
  var h = ahora.getHours();
  var d = h < 9 ? new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1)
                : new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}

function showToast(msg, tipo) {
  var t = document.getElementById("toast");
  t.textContent = msg;
  t.className   = "toast show " + (tipo || "ok");
  setTimeout(function() { t.classList.remove("show"); }, 3500);
}

function setBtn(id, disabled, label) {
  var b = document.getElementById(id);
  if (!b) return;
  b.disabled    = disabled;
  b.textContent = label;
}

// ===================== PANTALLA SELECCIÓN =====================
function renderSucursales() {
  var grid = document.getElementById("sucGrid");
  grid.innerHTML = "";
  SUCURSALES.forEach(function(s) {
    var btn = document.createElement("button");
    btn.className   = "suc-btn";
    btn.textContent = s;
    btn.onclick = function() { elegirSucursal(s); };
    grid.appendChild(btn);
  });
}

function elegirSucursal(nombre) {
  if (!ensureFirebaseReady("sucursal")) return;

  if (sucAuthValida(nombre)) {
    writeStorage(STORAGE_KEY, nombre);
    sucursalActual = nombre;
    mostrarCarga(nombre);
    return;
  }

  firebase.database().ref("config/claves/" + nombre).once("value")
    .then(function(snap) {
      if (!snap.exists()) {
        guardarSucAuth(nombre);
        writeStorage(STORAGE_KEY, nombre);
        sucursalActual = nombre;
        mostrarCarga(nombre);
      } else {
        mostrarPantallaClave(nombre, snap.val());
      }
    })
    .catch(function() {
      writeStorage(STORAGE_KEY, nombre);
      sucursalActual = nombre;
      mostrarCarga(nombre);
    });
}

function mostrarPantallaClave(nombre, claveCorrecta) {
  document.getElementById("pantalla-seleccion").classList.add("hidden");
  document.getElementById("pantalla-clave").classList.remove("hidden");
  document.getElementById("clave-suc-nombre").textContent = nombre;
  document.getElementById("clave-error").classList.add("hidden");

  // Clonar input Y botones para eliminar listeners acumulados
  var inputViejo     = document.getElementById("clave-input");
  var btnOk          = document.getElementById("btn-clave-ok");
  var btnVolver      = document.getElementById("btn-clave-volver");
  var inputNuevo     = inputViejo.cloneNode(true);
  var btnOkNuevo     = btnOk.cloneNode(true);
  var btnVolverNuevo = btnVolver.cloneNode(true);

  inputViejo.parentNode.replaceChild(inputNuevo, inputViejo);
  btnOk.parentNode.replaceChild(btnOkNuevo, btnOk);
  btnVolver.parentNode.replaceChild(btnVolverNuevo, btnVolver);
  inputNuevo.value = "";

  function verificar() {
    var ingresada = inputNuevo.value.trim();
    if (!ingresada) return;
    if (ingresada === String(claveCorrecta).trim()) {
      guardarSucAuth(nombre);
      writeStorage(STORAGE_KEY, nombre);
      sucursalActual = nombre;
      document.getElementById("pantalla-clave").classList.add("hidden");
      mostrarCarga(nombre);
    } else {
      document.getElementById("clave-error").classList.remove("hidden");
      inputNuevo.value = "";
      inputNuevo.focus();
    }
  }

  btnOkNuevo.addEventListener("click", verificar);
  inputNuevo.addEventListener("keyup", function(e) { if (e.key === "Enter") verificar(); });
  btnVolverNuevo.addEventListener("click", function() {
    document.getElementById("pantalla-clave").classList.add("hidden");
    document.getElementById("pantalla-seleccion").classList.remove("hidden");
  });
  setTimeout(function() { inputNuevo.focus(); }, 100);
}

function mostrarCarga(nombre) {
  if (!ensureFirebaseReady("sucursal")) return;

  document.getElementById("pantalla-seleccion").classList.add("hidden");
  document.getElementById("pantalla-clave").classList.add("hidden");
  document.getElementById("pantalla-carga").classList.remove("hidden");
  document.getElementById("suc-badge").textContent = nombre;
  document.getElementById("fecha-hoy").textContent = fechaOperativa().split("-").reverse().join("/");

  // Poblar select de sucursal origen en movimientos
  var sel = document.getElementById("inter-origen");
  sel.innerHTML = '<option value="">— Seleccioná —</option>';
  SUCURSALES.filter(function(s) { return s !== nombre; }).forEach(function(s) {
    var opt = document.createElement("option");
    opt.value = s; opt.textContent = s;
    sel.appendChild(opt);
  });

  limpiarTodo();
  buildVentasForm();
  conectarFirebase(nombre);
}

function limpiarTodo() {
  RUBROS_VENTAS.forEach(function(r) {
    var el = document.getElementById("v-" + r.id);
    if (el) el.value = "";
  });
  var notaV = document.getElementById("nota-ventas");
  if (notaV) notaV.value = "";

  movimientosTemp = [];
  renderMovLista();
  document.getElementById("eg-categoria").value = "";
  document.getElementById("inter-origen").value  = "";
  document.getElementById("mov-monto").value     = "";
  document.getElementById("mov-detalle").value   = "";

  mermaTemp = [];
  renderMermaLista();
  document.getElementById("merma-producto").value = "";
  document.getElementById("merma-cantidad").value = "";
  document.getElementById("merma-precio").value   = "";
  document.getElementById("merma-detalle").value  = "";
  document.getElementById("merma-total-val").textContent = "$0";

  var contado = document.getElementById("cierre-contado");
  if (contado) contado.value = "";
  var notaC = document.getElementById("cierre-nota");
  if (notaC) notaC.value = "";
  var difVal = document.getElementById("cierre-diferencia-val");
  if (difVal) difVal.textContent = "—";
}

function cambiarSucursal() {
  UI.confirm("¿Seguro que querés cambiar la sucursal?\nEsto borrará la configuración guardada.", { danger: true }).then(function(ok) {
    if (ok) cambiarSucursalConfirmado();
  });
}

function cambiarSucursalConfirmado() {
  if (dbRef)         { dbRef.off();         dbRef         = null; }
  if (saldoRef)      { saldoRef.off();      saldoRef      = null; }
  if (cierreRef)     { cierreRef.off();     cierreRef     = null; }
  if (cierresAllRef) { cierresAllRef.off(); cierresAllRef = null; }
  if (connRef)       { connRef.off();       connRef       = null; }
  cancelarAvisoErrorFirebase();
  ocultarErrorFirebase();

  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  try { localStorage.removeItem(AUTH_SUC_KEY); } catch (e) {}
  sucursalActual  = null;
  movimientosTemp = [];
  mermaTemp       = [];
  registrosHist   = {};
  saldoSistema    = 0;
  lastSnapTotal   = null;
  if (chartVentasSuc) { chartVentasSuc.destroy(); chartVentasSuc = null; }
  renderInsightsSucursal(null);

  document.getElementById("pantalla-carga").classList.add("hidden");
  document.getElementById("pantalla-seleccion").classList.remove("hidden");
  renderSucursales();
}

// ===================== TABS =====================
function initTabs() {
  document.querySelectorAll(".tab").forEach(function(tab) {
    tab.addEventListener("click", function() {
      var target = tab.getAttribute("data-tab");
      document.querySelectorAll(".tab").forEach(function(t) { t.classList.remove("active"); });
      document.querySelectorAll(".tab-panel").forEach(function(p) {
        p.classList.remove("active");
        p.classList.add("hidden");
      });
      tab.classList.add("active");
      var panel = document.getElementById("tab-" + target);
      panel.classList.remove("hidden");
      panel.classList.add("active");
    });
  });
}

// ===================== TAB: VENTAS =====================
function buildVentasForm() {
  var cont = document.getElementById("fields-ventas");
  cont.innerHTML = "";
  RUBROS_VENTAS.forEach(function(r) {
    var row = document.createElement("div");
    row.className = "field-row";
    row.innerHTML =
      '<label for="v-' + r.id + '">' + r.label + '</label>' +
      '<div class="input-wrap">' +
        '<span class="prefix">$</span>' +
        '<input type="number" id="v-' + r.id + '" min="0" step="1" placeholder="0">' +
      '</div>';
    cont.appendChild(row);
  });
}

function guardarVentas() {
  var ventas = {};
  var errorMonto = "";
  RUBROS_VENTAS.forEach(function(r) {
    var raw = document.getElementById("v-" + r.id).value;
    if (!raw || !String(raw).trim()) return; // casilla vacía = sin monto, no es error
    var parsed = window.VVCore ? VVCore.parseAmount(raw) : { ok: true, value: parseFloat(raw) || 0, error: "" };
    if (!parsed.ok) { errorMonto = parsed.error; return; }
    if (parsed.value > 0) ventas[r.id] = parsed.value;
  });
  if (errorMonto) { showToast(errorMonto, "error"); return; }
  var total = window.VVCore ? VVCore.roundMoney(Object.values(ventas).reduce(function(a, b) { return a + b; }, 0))
                            : Object.values(ventas).reduce(function(a, b) { return a + b; }, 0);
  if (!total) { showToast("Ingresá al menos un monto de venta.", "error"); return; }

  setBtn("btn-guardar-ventas", true, "Guardando...");
  firebase.database()
    .ref("registros/" + fechaOperativa() + "/" + sucursalActual)
    .push({
      tipo:        "ventas",
      sucursal:    sucursalActual,
      fecha:       fechaOperativa(),
      timestamp:   Date.now(),
      ventas:      ventas,
      totalVentas: total,
      nota:        document.getElementById("nota-ventas").value.trim()
    })
    .then(function() {
      if (window.VVCore) VVCore.audit("ventas.crear", sucursalActual + " · " + fmt(total));
      showToast("¡Ventas guardadas!", "ok");
      RUBROS_VENTAS.forEach(function(r) { document.getElementById("v-" + r.id).value = ""; });
      document.getElementById("nota-ventas").value = "";
    })
    .catch(function(e) { showToast("Error al guardar.", "error"); console.error(e); })
    .finally(function() { setBtn("btn-guardar-ventas", false, "Guardar Ventas"); });
}

// ===================== TAB: MOVIMIENTOS =====================
function initMovimientos() {
  document.querySelectorAll(".mov-tipo-btn").forEach(function(btn) {
    btn.addEventListener("click", function() {
      document.querySelectorAll(".mov-tipo-btn").forEach(function(b) { b.classList.remove("active"); });
      btn.classList.add("active");
      tipoMovActual = btn.getAttribute("data-tipo");

      if (tipoMovActual === "egreso") {
        document.getElementById("mov-campos-egreso").classList.remove("hidden");
        document.getElementById("mov-campos-inter").classList.add("hidden");
        btn.style.background  = "var(--red-bg)";
        btn.style.borderColor = "var(--red)";
        btn.style.color       = "var(--red)";
      } else {
        document.getElementById("mov-campos-egreso").classList.add("hidden");
        document.getElementById("mov-campos-inter").classList.remove("hidden");
        btn.style.background  = "var(--blue-bg)";
        btn.style.borderColor = "var(--blue)";
        btn.style.color       = "var(--blue)";
      }
      document.querySelectorAll(".mov-tipo-btn").forEach(function(b) {
        if (!b.classList.contains("active")) {
          b.style.background  = "";
          b.style.borderColor = "";
          b.style.color       = "";
        }
      });
    });
  });

  document.getElementById("btn-add-mov").addEventListener("click", addMovimiento);
  document.getElementById("mov-detalle").addEventListener("keydown", function(e) {
    if (e.key === "Enter") addMovimiento();
  });
}

function addMovimiento() {
  var parsedMonto = window.VVCore ? VVCore.parseAmount(document.getElementById("mov-monto").value) : { ok: true, value: parseFloat(document.getElementById("mov-monto").value) || 0, error: "" };
  var monto   = parsedMonto.value;
  var detalle = document.getElementById("mov-detalle").value.trim();
  if (!parsedMonto.ok || !monto || monto <= 0) { showToast(parsedMonto.error || "Ingresá un monto mayor a cero.", "error"); return; }

  if (tipoMovActual === "egreso") {
    var cat = document.getElementById("eg-categoria").value;
    if (!cat) { showToast("Seleccioná una categoría.", "error"); return; }
    movimientosTemp.push({ tipo: "egreso", cat: cat, monto: monto, detalle: detalle });
  } else {
    var origen = document.getElementById("inter-origen").value;
    if (!origen) { showToast("Seleccioná la sucursal de origen.", "error"); return; }
    movimientosTemp.push({
      tipo: "ingreso-inter", origen: origen, monto: monto, detalle: detalle,
      dobleEntrada: document.getElementById("inter-doble-entrada").checked
    });
  }

  document.getElementById("eg-categoria").value = "";
  document.getElementById("inter-origen").value  = "";
  document.getElementById("inter-doble-entrada").checked = false;
  document.getElementById("mov-monto").value     = "";
  document.getElementById("mov-detalle").value   = "";
  renderMovLista();
}

function removeMovimiento(idx) {
  movimientosTemp.splice(idx, 1);
  renderMovLista();
}

function renderMovLista() {
  var lista = document.getElementById("mov-lista");
  var empty = document.getElementById("mov-empty");
  lista.querySelectorAll(".item-chip").forEach(function(el) { el.remove(); });

  if (!movimientosTemp.length) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  movimientosTemp.forEach(function(m, idx) {
    var chip    = document.createElement("div");
    var isInter = m.tipo === "ingreso-inter";
    chip.className = "item-chip " + (isInter ? "ingreso" : "egreso");
    chip.innerHTML =
      '<span class="chip-badge">' + (isInter ? "↑ " + m.origen + (m.dobleEntrada ? " · doble entrada" : "") : (CATS_EG[m.cat] || m.cat)) + '</span>' +
      '<span class="chip-det">'   + esc(m.detalle || "—") + '</span>' +
      '<span class="chip-val">'   + fmt(m.monto) + '</span>' +
      '<button class="chip-del" data-idx="' + idx + '">✕</button>';
    lista.appendChild(chip);
  });

  lista.querySelectorAll(".chip-del").forEach(function(btn) {
    btn.addEventListener("click", function() {
      removeMovimiento(parseInt(btn.getAttribute("data-idx")));
    });
  });
}

function guardarMovimientos() {
  if (!movimientosTemp.length) { showToast("No hay movimientos en la lista.", "error"); return; }
  setBtn("btn-guardar-mov", true, "Guardando...");

  var egresos        = {};
  var egresosDetalle = [];
  var ingresosInter  = [];
  var totalEgresos   = 0;
  var totalIngInter  = 0;
  var promesas       = [];

  movimientosTemp.forEach(function(m) {
    if (m.tipo === "egreso") {
      egresos[m.cat]  = (egresos[m.cat] || 0) + m.monto;
      totalEgresos   += m.monto;
      egresosDetalle.push({ cat: m.cat, monto: m.monto, detalle: m.detalle });
    } else {
      ingresosInter.push({ origen: m.origen, monto: m.monto, detalle: m.detalle, dobleEntrada: !!m.dobleEntrada });
      totalIngInter += m.monto;
    }
  });

  promesas.push(
    firebase.database()
      .ref("registros/" + fechaOperativa() + "/" + sucursalActual)
      .push({
        tipo:           "movimientos",
        sucursal:       sucursalActual,
        fecha:          fechaOperativa(),
        timestamp:      Date.now(),
        egresos:        egresos,
        egresosDetalle: egresosDetalle,
        ingresosInter:  ingresosInter,
        totalEgresos:   totalEgresos,
        totalIngInter:  totalIngInter
      })
  );

  ingresosInter.filter(function(inter) { return inter.dobleEntrada; }).forEach(function(inter) {
    promesas.push(
      firebase.database()
        .ref("registros/" + fechaOperativa() + "/" + inter.origen)
        .push({
          tipo:           "movimientos",
          sucursal:       inter.origen,
          fecha:          fechaOperativa(),
          timestamp:      Date.now(),
          egresos:        { "transferencia-inter": inter.monto },
          egresosDetalle: [{ cat: "transferencia-inter", monto: inter.monto, detalle: "Transferido a " + sucursalActual + (inter.detalle ? " · " + inter.detalle : "") }],
          ingresosInter:  [],
          totalEgresos:   inter.monto,
          totalIngInter:  0,
          esEspejoInter:  true,
          afectaCaja:    true
        })
    );
  });

  Promise.all(promesas)
    .then(function() {
      if (window.VVCore) VVCore.audit("movimientos.crear", sucursalActual + " · " + fmt(totalEgresos + totalIngInter));
      showToast("¡Movimientos guardados!", "ok");
      movimientosTemp = [];
      renderMovLista();
    })
    .catch(function(e) { showToast("Error al guardar.", "error"); console.error(e); })
    .finally(function() { setBtn("btn-guardar-mov", false, "Guardar Movimientos"); });
}

// ===================== TAB: MERMA =====================
function initMerma() {
  function calcTotal() {
    var cant   = parseFloat(document.getElementById("merma-cantidad").value) || 0;
    var precio = parseFloat(document.getElementById("merma-precio").value)   || 0;
    document.getElementById("merma-total-val").textContent = fmt(cant * precio);
  }
  document.getElementById("merma-cantidad").addEventListener("input", calcTotal);
  document.getElementById("merma-precio").addEventListener("input", calcTotal);
  document.getElementById("btn-add-merma").addEventListener("click", addMerma);
  document.getElementById("merma-detalle").addEventListener("keydown", function(e) {
    if (e.key === "Enter") addMerma();
  });
}

function addMerma() {
  var producto = document.getElementById("merma-producto").value.trim();
  var parsedCant = window.VVCore ? VVCore.parseAmount(document.getElementById("merma-cantidad").value) : { ok: true, value: parseFloat(document.getElementById("merma-cantidad").value) || 0, error: "" };
  var parsedPrecio = window.VVCore ? VVCore.parseAmount(document.getElementById("merma-precio").value) : { ok: true, value: parseFloat(document.getElementById("merma-precio").value) || 0, error: "" };
  var cantidad = parsedCant.value;
  var precio   = parsedPrecio.value;
  var motivo   = document.getElementById("merma-motivo").value;
  var detalle  = document.getElementById("merma-detalle").value.trim();

  if (!producto)                  { showToast("Ingresá el nombre del producto.", "error"); return; }
  if (!parsedCant.ok || !cantidad || cantidad <= 0) { showToast(parsedCant.error || "Ingresá una cantidad válida.", "error"); return; }
  if (!parsedPrecio.ok || !precio || precio <= 0) { showToast(parsedPrecio.error || "Ingresá el precio unitario.", "error"); return; }

  var totalMermaItem = window.VVCore ? VVCore.roundMoney(cantidad * precio) : cantidad * precio;
  mermaTemp.push({ producto: producto, cantidad: cantidad, precio: precio, total: totalMermaItem, motivo: motivo, detalle: detalle });

  document.getElementById("merma-producto").value = "";
  document.getElementById("merma-cantidad").value = "";
  document.getElementById("merma-precio").value   = "";
  document.getElementById("merma-detalle").value  = "";
  document.getElementById("merma-total-val").textContent = "$0";
  renderMermaLista();
}

function removeMerma(idx) {
  mermaTemp.splice(idx, 1);
  renderMermaLista();
}

function renderMermaLista() {
  var lista = document.getElementById("merma-lista");
  var empty = document.getElementById("merma-empty");
  lista.querySelectorAll(".item-chip").forEach(function(el) { el.remove(); });

  if (!mermaTemp.length) { empty.style.display = "block"; return; }
  empty.style.display = "none";

  mermaTemp.forEach(function(m, idx) {
    var chip = document.createElement("div");
    chip.className = "item-chip merma";
    chip.innerHTML =
      '<span class="chip-badge">' + esc(MOTIVOS_MERMA[m.motivo] || m.motivo) + '</span>' +
      '<span class="chip-det">'   + m.cantidad + " × " + esc(m.producto) + (m.detalle ? " · " + esc(m.detalle) : "") + '</span>' +
      '<span class="chip-val">'   + fmt(m.total) + '</span>' +
      '<button class="chip-del" data-idx="' + idx + '">✕</button>';
    lista.appendChild(chip);
  });

  lista.querySelectorAll(".chip-del").forEach(function(btn) {
    btn.addEventListener("click", function() {
      removeMerma(parseInt(btn.getAttribute("data-idx")));
    });
  });
}

function guardarMerma() {
  if (!mermaTemp.length) { showToast("No hay ítems de merma en la lista.", "error"); return; }
  setBtn("btn-guardar-merma", true, "Guardando...");

  var totalMerma = mermaTemp.reduce(function(a, m) { return a + m.total; }, 0);
  firebase.database()
    .ref("registros/" + fechaOperativa() + "/" + sucursalActual)
    .push({
      tipo:       "merma",
      sucursal:   sucursalActual,
      fecha:      fechaOperativa(),
      timestamp:  Date.now(),
      items:      mermaTemp.slice(),
      totalMerma: totalMerma
    })
    .then(function() {
      if (window.VVCore) VVCore.audit("merma.crear", sucursalActual + " · " + fmt(totalMerma));
      showToast("¡Merma registrada!", "warn");
      mermaTemp = [];
      renderMermaLista();
    })
    .catch(function(e) { showToast("Error al guardar.", "error"); console.error(e); })
    .finally(function() { setBtn("btn-guardar-merma", false, "Guardar Merma"); });
}

// ===================== TAB: CIERRE DE CAJA =====================
function initCierre() {
  document.getElementById("cierre-contado").addEventListener("input", function() {
    var contado = parseFloat(this.value) || 0;
    var dif     = contado - saldoSistema;
    var el      = document.getElementById("cierre-diferencia-val");
    el.textContent = (dif >= 0 ? "+" : "") + fmt(dif);
    el.style.color = dif >= 0 ? "var(--green)" : "var(--red)";
  });
  document.getElementById("btn-guardar-cierre").addEventListener("click", guardarCierre);
}

function guardarCierre() {
  var contadoEl = document.getElementById("cierre-contado");
  if (!contadoEl.value) { showToast("Ingresá el monto contado.", "error"); return; }

  var parsedContado = window.VVCore ? VVCore.parseAmount(contadoEl.value) : { ok: true, value: parseFloat(contadoEl.value) || 0, error: "" };
  if (!parsedContado.ok) { showToast(parsedContado.error || "Monto inválido.", "error"); return; }
  var contado    = parsedContado.value;
  var diferencia = window.VVCore ? VVCore.roundMoney(contado - saldoSistema) : (contado - saldoSistema);
  var nota       = document.getElementById("cierre-nota").value.trim();

  setBtn("btn-guardar-cierre", true, "Guardando...");
  var cierrePath = "cierres/" + fechaOperativa() + "/" + sucursalActual;
  firebase.database().ref(cierrePath).transaction(function(actual) {
    if (actual) return; // ya existe: abortar
    return {
      sucursal:     sucursalActual,
      fecha:        fechaOperativa(),
      timestamp:    Date.now(),
      contado:      contado,
      saldoSistema: saldoSistema,
      diferencia:   diferencia,
      nota:         nota
    };
  })
    .then(function(result) {
      if (!result || !result.committed) { showToast("Ya hay un cierre registrado para hoy.", "error"); return; }
      if (window.VVCore) VVCore.audit("cierre.crear", sucursalActual + " · " + fmt(contado));
      showToast("¡Cierre guardado!", "ok");
      contadoEl.value = "";
      document.getElementById("cierre-nota").value = "";
    })
    .catch(function(e) { showToast("Error al guardar el cierre.", "error"); console.error(e); })
    .finally(function() { setBtn("btn-guardar-cierre", false, "🔒 Cerrar Caja"); });
}

function renderCierre(cierreSnap) {
  var yaHecho  = document.getElementById("cierre-ya-hecho");
  var formEl   = document.getElementById("cierre-form");
  var doneData = document.getElementById("cierre-done-data");

  if (cierreSnap && cierreSnap.exists()) {
    var d       = cierreSnap.val();
    var difSign = d.diferencia >= 0 ? "+" : "";
    var difColor = d.diferencia >= 0 ? "var(--green)" : "var(--red)";
    yaHecho.classList.remove("hidden");
    formEl.classList.add("hidden");
    doneData.innerHTML =
      '<div>Contado: <strong>'   + fmt(d.contado)      + '</strong></div>' +
      '<div>Sistema: <strong>'   + fmt(d.saldoSistema) + '</strong></div>' +
      '<div>Diferencia: <strong style="color:' + difColor + '">' + difSign + fmt(d.diferencia) + '</strong></div>' +
      (d.nota ? '<div style="margin-top:6px;font-style:italic;opacity:.7">' + esc(d.nota) + '</div>' : '');
  } else {
    yaHecho.classList.add("hidden");
    formEl.classList.remove("hidden");
    document.getElementById("cierre-saldo-sistema").textContent = fmt(saldoSistema);
    var contadoEl = document.getElementById("cierre-contado");
    if (contadoEl.value) {
      var dif   = (parseFloat(contadoEl.value) || 0) - saldoSistema;
      var difEl = document.getElementById("cierre-diferencia-val");
      difEl.textContent = (dif >= 0 ? "+" : "") + fmt(dif);
      difEl.style.color = dif >= 0 ? "var(--green)" : "var(--red)";
    }
  }
}

// ===================== SALDO DE EFECTIVO =====================

// Movimientos de caja desde una fecha (exclusiva) hasta hoy (inclusiva).
// Base = último cierre registrado; si no hay cierres, se acumula desde el inicio.
function calcularSaldoDesdeSnap(snapTotal, desdeFechaExcl) {
  var hoy = fechaOperativa();
  var saldo = 0;
  if (!snapTotal || !snapTotal.exists()) return saldo;
  snapTotal.forEach(function(daySnap) {
    var fecha = daySnap.key;
    if (fecha > hoy) return;
    if (desdeFechaExcl && fecha <= desdeFechaExcl) return;
    var sucSnap = daySnap.child(sucursalActual);
    if (!sucSnap.exists()) return;
    sucSnap.forEach(function(regSnap) {
      var r = regSnap.val();
      if (r.esEspejoInter && !r.afectaCaja) return;
      if (r.tipo === "ventas") {
        saldo += (r.ventas && r.ventas.efectivo) ? r.ventas.efectivo : 0;
      } else if (r.tipo === "movimientos") {
        saldo += r.totalIngInter || 0;
        saldo -= r.totalEgresos  || 0;
      }
    });
  });
  return saldo;
}

// Reusa el último snapshot completo de registros; solo descarga si aún no llegó.
function conSnapTotal(cb) {
  if (lastSnapTotal) { cb(lastSnapTotal); return; }
  firebase.database().ref("registros").once("value").then(cb);
}

function actualizarSaldoBanner(saldo) {
  var banner  = document.getElementById("saldo-efectivo");
  var valEl   = document.getElementById("saldo-efectivo-val");
  var signoEl = document.getElementById("saldo-signo");
  valEl.textContent   = fmt(Math.abs(saldo));
  signoEl.textContent = saldo >= 0 ? "+" : "−";
  banner.className    = "saldo-banner " + (saldo >= 0 ? "saldo-ok" : "saldo-neg");
}

// ===================== GRÁFICO DE VENTAS =====================
function diasMesSucursal(offsetMes) {
  var d = new Date(fechaOperativa() + "T12:00:00");
  d.setDate(1);
  d.setMonth(d.getMonth() + (offsetMes || 0));
  var y = d.getFullYear();
  var m = d.getMonth();
  var last = new Date(y, m + 1, 0).getDate();
  var dias = [];
  for (var i = 1; i <= last; i++) {
    dias.push(y + "-" + String(m + 1).padStart(2, "0") + "-" + String(i).padStart(2, "0"));
  }
  return dias;
}

function diasGraficoVentasSucursal() {
  if (rangoInsightsModo === "month") return diasMesSucursal(0);
  if (rangoInsightsModo === "prev-month") return diasMesSucursal(-1);
  var dias = [];
  var d = new Date(fechaOperativa() + "T12:00:00");
  for (var i = 0; i < diasGraficoVista; i++) {
    dias.unshift(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"));
    d.setDate(d.getDate() - 1);
  }
  return dias; // más antiguo primero
}

function totalVentasDiaSucursal(snapTotal, fecha) {
  var total = 0;
  if (!snapTotal || !snapTotal.exists()) return total;
  var sucSnap = snapTotal.child(fecha).child(sucursalActual);
  if (!sucSnap.exists()) return total;
  sucSnap.forEach(function(regSnap) {
    var r = regSnap.val();
    if (r.tipo === "ventas") total += Number(r.totalVentas) || 0;
    if (!r.tipo)             total += Number(r.totalIngresos) || 0;
  });
  return total;
}

function renderGraficoSucursal(snapTotal) {
  if (!sucursalActual || !window.Chart) return;

  var dias   = diasGraficoVentasSucursal();
  var labels = dias.map(function(f) { return f.slice(8, 10) + "/" + f.slice(5, 7); });
  var data   = dias.map(function(f) { return totalVentasDiaSucursal(snapTotal, f); });
  var total  = data.reduce(function(a, b) { return a + b; }, 0);
  var mobile = window.innerWidth < 768;

  if (chartVentasSuc) { chartVentasSuc.destroy(); chartVentasSuc = null; }

  chartVentasSuc = new Chart(document.getElementById("chart-ventas-suc"), {
    type: "bar",
    data: {
      labels: labels,
      datasets: [{
        label: "Ventas",
        data: data,
        backgroundColor: "rgba(0,200,83,.75)",
        hoverBackgroundColor: "#009c40",
        borderRadius: 4,
        maxBarThickness: 26
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#0a0a0a",
          titleFont: { family: "Space Grotesk", size: 11 },
          bodyFont: { family: "JetBrains Mono", size: 11 },
          padding: 8,
          callbacks: {
            label: function(ctx) { return fmt(ctx.raw); }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: "#888880",
            autoSkip: true,
            maxTicksLimit: mobile ? 6 : 12,
            maxRotation: 0,
            font: { family: "Space Grotesk", size: mobile ? 8 : 10 }
          }
        },
        y: {
          beginAtZero: true,
          grid: { color: "#f0f0ed" },
          border: { display: false },
          ticks: {
            color: "#888880",
            maxTicksLimit: mobile ? 5 : 7,
            font: { family: "JetBrains Mono", size: mobile ? 8 : 10 },
            callback: function(v) { return fmtObj(v); }
          }
        }
      }
    }
  });
}

// ===================== ESTADÍSTICAS DE VENTAS =====================
function sumarDiasSuc(fecha, delta) {
  if (window.VVCore) return VVCore.addDays(fecha, delta);
  var d = new Date(fecha + "T12:00:00");
  d.setDate(d.getDate() + delta);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function fechaCortaSuc(f) {
  return f ? f.slice(8, 10) + "/" + f.slice(5, 7) : "—";
}

function mapaVentasSucursal(snap, hoy, dias) {
  var mapa = {};
  for (var i = 0; i < dias; i++) {
    var f = sumarDiasSuc(hoy, -i);
    mapa[f] = totalVentasDiaSucursal(snap, f);
  }
  return mapa;
}

function mediosVentasSucursal(snap, fechas) {
  var totales = {};
  RUBROS_VENTAS.forEach(function(r) { totales[r.id] = 0; });
  fechas.forEach(function(f) {
    var sucSnap = snap.child(f).child(sucursalActual);
    if (!sucSnap.exists()) return;
    sucSnap.forEach(function(regSnap) {
      var r = regSnap.val();
      var fuente = r.tipo === "ventas" ? r.ventas : (!r.tipo ? r.ingresos : null);
      if (!fuente) return;
      RUBROS_VENTAS.forEach(function(rub) { totales[rub.id] += Number(fuente[rub.id]) || 0; });
    });
  });
  return RUBROS_VENTAS.map(function(r) { return { id: r.id, label: r.label, total: totales[r.id] || 0 }; });
}

function renderInsightsSucursal(snapTotal) {
  var msgEl    = document.getElementById("insights-msg");
  var subEl    = document.getElementById("insights-sub");
  var kpisEl   = document.getElementById("insights-kpis");
  var mediosEl = document.getElementById("insights-medios");
  var goalPct  = document.getElementById("goal-pct");
  var goalFill = document.getElementById("goal-fill");
  var goalFoot = document.getElementById("goal-foot");
  if (!msgEl || !kpisEl) return;

  if (!sucursalActual || !snapTotal) {
    msgEl.textContent = "Esperando los datos de tu sucursal...";
    subEl.textContent = "Comparado con tu propio historial, no con otras sucursales.";
    kpisEl.innerHTML = "";
    if (mediosEl) mediosEl.innerHTML = "";
    if (goalPct) goalPct.textContent = "—";
    if (goalFill) { goalFill.style.width = "0%"; goalFill.classList.remove("done"); }
    if (goalFoot) goalFoot.textContent = "Calculando meta...";
    return;
  }

  var hoy = fechaOperativa();
  var n = diasInsightsVista;
  var rango = null;
  if (rangoInsightsModo === "month" || rangoInsightsModo === "prev-month") {
    var fechasR = diasGraficoVentasSucursal();
    var serieR = fechasR.map(function(f) { return { fecha: f, total: totalVentasDiaSucursal(snapTotal, f) }; });
    var totalR = serieR.reduce(function(a, d) { return a + d.total; }, 0);
    var activosR = serieR.filter(function(d) { return d.total > 0; }).length;
    var mejorR = { fecha: "", total: -1 };
    serieR.forEach(function(d) { if (d.total > mejorR.total) mejorR = d; });
    var prevR = (rangoInsightsModo === "month" ? diasMesSucursal(-1) : diasMesSucursal(-2)).map(function(f) { return totalVentasDiaSucursal(snapTotal, f); });
    var prevTotalR = prevR.reduce(function(a, b) { return a + b; }, 0);
    rango = {
      days: fechasR.length,
      total: totalR,
      average: serieR.length ? Math.round(totalR / serieR.length) : 0,
      activeDays: activosR,
      best: mejorR.total > 0 ? mejorR : { fecha: "", total: 0 },
      todayTotal: totalVentasDiaSucursal(snapTotal, hoy),
      previousTotal: prevTotalR,
      delta: prevTotalR > 0 ? ((totalR - prevTotalR) / prevTotalR) * 100 : (totalR > 0 ? 100 : null),
      series: serieR,
      meta: (function(){ var base = prevR.slice(-30).filter(function(v){ return v > 0; }); if (!base.length) return 0; return Math.round(base.reduce(function(a,b){return a+b;},0)/base.length); })(),
      label: rangoInsightsModo === "month" ? "Este mes" : "Mes anterior"
    };
  }
  var mapa = mapaVentasSucursal(snapTotal, hoy, Math.max(n * 2, 120));
  var ins = rango || (window.VVCore && VVCore.salesInsights
    ? VVCore.salesInsights(mapa, { days: n, hoy: hoy })
    : null);
  if (!ins) {
    msgEl.textContent = "No se pudieron calcular las estadísticas.";
    kpisEl.innerHTML = "";
    if (mediosEl) mediosEl.innerHTML = "";
    return;
  }

  var total      = ins.total;
  var prom       = ins.average;
  var activos    = ins.activeDays;
  var mejor      = ins.best;
  var ventasHoy  = ins.todayTotal;
  var prevTotal  = ins.previousTotal;
  var delta      = ins.delta;
  var meta       = ins.meta;
  var mejorHoy   = mejor.total > 0 && mejor.fecha === hoy;

  subEl.textContent = (ins.label ? ins.label : ("Últimos " + ins.days + " días")) + " · Total " + fmtObj(total) + (delta === null ? "" : " · " + (delta >= 0 ? "+" : "") + delta.toFixed(1).replace(".", ",") + "% vs. anterior");

  var mensaje;
  if (ventasHoy <= 0) {
    mensaje = meta
      ? "Hoy arranca de cero: la meta sugerida es " + fmtObj(meta) + ". Cada venta suma."
      : "Registrá tus ventas para empezar a construir tu historial.";
  } else if (mejorHoy && activos > 1) {
    mensaje = "Hoy es tu mejor día del período. ¡Excelente trabajo!";
  } else if (meta && ventasHoy >= meta) {
    mensaje = "Meta sugerida cumplida. Vas " + fmtObj(ventasHoy - meta) + " por encima.";
  } else if (meta) {
    var falta = meta - ventasHoy;
    if (ventasHoy >= meta * 0.8) mensaje = "Estás muy cerca: faltan " + fmtObj(falta) + " para la meta sugerida.";
    else if (prom > 0 && ventasHoy >= prom) mensaje = "Vas por encima de tu promedio diario. ¡Sostenelo!";
    else mensaje = "Faltan " + fmtObj(falta) + " para la meta sugerida. Una venta más acerca al objetivo.";
  } else {
    mensaje = "Buen ritmo: ya superaste tu promedio diario.";
  }
  msgEl.textContent = mensaje;

  if (meta > 0) {
    var pct = Math.min(100, Math.round((ventasHoy / meta) * 100));
    goalPct.textContent = pct + "%";
    goalFill.style.width = pct + "%";
    goalFill.classList.toggle("done", ventasHoy >= meta);
    goalFoot.textContent = ventasHoy >= meta
      ? "Meta sugerida superada por " + fmtObj(ventasHoy - meta)
      : "Faltan " + fmtObj(meta - ventasHoy) + " · base: promedio de 30 días";
  } else {
    goalPct.textContent = "—";
    goalFill.style.width = "0%";
    goalFill.classList.remove("done");
    goalFoot.textContent = "Se activa cuando haya ventas en los últimos 30 días.";
  }

  kpisEl.innerHTML =
    '<div class="insight-kpi"><div class="ik-label">Ventas de hoy</div><div class="ik-value green">' + fmtObj(ventasHoy) + '</div><div class="ik-sub">' + (meta ? "Meta " + fmtObj(meta) : "Sin meta aún") + '</div></div>' +
    '<div class="insight-kpi"><div class="ik-label">Total del período</div><div class="ik-value">' + fmtObj(total) + '</div><div class="ik-sub">' + ins.days + ' días</div></div>' +
    '<div class="insight-kpi"><div class="ik-label">Promedio diario</div><div class="ik-value">' + fmtObj(prom) + '</div><div class="ik-sub">' + activos + ' días con ventas</div></div>' +
    '<div class="insight-kpi"><div class="ik-label">Mejor día</div><div class="ik-value">' + (mejor.total > 0 ? fmtObj(mejor.total) : "—") + '</div><div class="ik-sub">' + (mejor.total > 0 ? fechaCortaSuc(mejor.fecha) : "Sin ventas aún") + '</div></div>';

  if (mediosEl) {
    var fechasMedios = ins.series.map(function(d) { return d.fecha; });
    var medios = mediosVentasSucursal(snapTotal, fechasMedios).filter(function(m) { return m.total > 0; });
    medios.sort(function(a, b) { return b.total - a.total; });
    var totalMedios = medios.reduce(function(a, m) { return a + m.total; }, 0);
    if (!medios.length) {
      mediosEl.innerHTML = '<div class="medios-head"><span>Ventas por medio de pago</span></div><div class="medios-empty">Sin ventas registradas en el período.</div>';
    } else {
      mediosEl.innerHTML =
        '<div class="medios-head"><span>Ventas por medio de pago</span><span>' + fmtObj(totalMedios) + '</span></div>' +
        medios.map(function(m) {
          var pct = totalMedios > 0 ? (m.total / totalMedios) * 100 : 0;
          var color = MEDIOS_COLORS_SUC[m.id] || "#9CA3AF";
          return '<div class="medio-row">' +
            '<span class="medio-name">' + esc(m.label) + '</span>' +
            '<div class="medio-track"><div class="medio-fill" style="width:' + Math.round(pct) + '%;background:' + color + '"></div></div>' +
            '<span class="medio-data">' + fmtObj(m.total) + ' · ' + pct.toFixed(0) + '%</span>' +
          '</div>';
        }).join("");
    }
  }
}

// ===================== RESUMEN DEL DÍA =====================
function renderResumen() {
  var lista = document.getElementById("resumen-lista");
  var elIng = document.getElementById("total-ing");
  var elEg  = document.getElementById("total-eg");
  var elNet = document.getElementById("total-net");

  if (!registrosHoy.length) {
    lista.innerHTML = '<div class="empty-state">Aún no hay registros para hoy.</div>';
    elIng.textContent = "$0";
    elEg.textContent  = "$0";
    elNet.textContent = "$0";
    return;
  }

  var sumVentas = 0, sumEgresos = 0, sumIngInter = 0;
  lista.innerHTML = "";

  registrosHoy.slice().reverse().forEach(function(reg) {
    var card = document.createElement("div");
    var hora = new Date(reg.timestamp).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
    var acciones =
      '<div class="reg-acciones">' +
        '<button class="reg-btn-edit" data-id="' + reg.id + '">✎</button>' +
        '<button class="reg-btn-del"  data-id="' + reg.id + '">✕</button>' +
      '</div>';

    if (reg.tipo === "ventas") {
      sumVentas += reg.totalVentas || 0;
      card.className = "reg-card";
      var chips = Object.entries(reg.ventas || {}).map(function(e) {
        var rub = RUBROS_VENTAS.find(function(r) { return r.id === e[0]; });
        return '<span class="det-item ing">' + (rub ? rub.label : e[0]) + ': ' + fmt(e[1]) + '</span>';
      }).join("");
      card.innerHTML =
        '<div class="reg-header">' +
          '<span class="reg-hora">' + hora + '</span>' +
          '<span class="reg-tipo-badge ventas">Ventas</span>' +
          (reg.nota ? '<span class="reg-nota">' + esc(reg.nota) + '</span>' : '') +
          acciones +
        '</div>' +
        '<div class="reg-detalles">' + chips + '</div>' +
        '<div class="reg-totales"><span class="ing-tot">+' + fmt(reg.totalVentas) + '</span></div>';

    } else if (reg.tipo === "movimientos") {
      sumEgresos  += reg.totalEgresos  || 0;
      sumIngInter += reg.totalIngInter || 0;
      card.className = "reg-card mov-card";
      var egChips = (reg.egresosDetalle || []).map(function(eg) {
        var lbl = eg.cat === "transferencia-inter" ? "→ Transferencia" : (CATS_EG[eg.cat] || eg.cat);
        return '<span class="det-item eg">' + lbl + (eg.detalle ? " · " + esc(eg.detalle) : "") + ': ' + fmt(eg.monto) + '</span>';
      }).join("");
      var intChips = (reg.ingresosInter || []).map(function(inter) {
        return '<span class="det-item inter">↑ ' + inter.origen + (inter.detalle ? " · " + esc(inter.detalle) : "") + ': ' + fmt(inter.monto) + '</span>';
      }).join("");
      var tots = "";
      if (reg.totalEgresos)  tots += '<span class="eg-tot">-'  + fmt(reg.totalEgresos)  + '</span>';
      if (reg.totalIngInter) tots += '<span class="ing-tot">+' + fmt(reg.totalIngInter) + ' (inter)</span>';
      card.innerHTML =
        '<div class="reg-header">' +
          '<span class="reg-hora">' + hora + '</span>' +
          '<span class="reg-tipo-badge movimientos">Movimientos</span>' +
          acciones +
        '</div>' +
        '<div class="reg-detalles">' + egChips + intChips + '</div>' +
        '<div class="reg-totales">' + tots + '</div>';

    } else if (reg.tipo === "merma") {
      card.className = "reg-card merma-card";
      var mChips = (reg.items || []).map(function(m) {
        return '<span class="det-item merm">' + m.cantidad + '× ' + esc(m.producto) + ': ' + fmt(m.total) + '</span>';
      }).join("");
      card.innerHTML =
        '<div class="reg-header">' +
          '<span class="reg-hora">' + hora + '</span>' +
          '<span class="reg-tipo-badge merma">Merma</span>' +
          acciones +
        '</div>' +
        '<div class="reg-detalles">' + mChips + '</div>' +
        '<div class="reg-totales"><span class="merm-tot">' + fmt(reg.totalMerma) + '</span></div>';

    } else {
      card.className = "reg-card";
      card.innerHTML = '<div class="reg-header"><span class="reg-hora">' + hora + '</span>' + acciones + '</div>';
    }

    lista.appendChild(card);
  });

  // Listeners eliminar / editar
  lista.querySelectorAll(".reg-btn-del").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var id = btn.getAttribute("data-id");
      eliminarRegistro(id);
    });
  });
  lista.querySelectorAll(".reg-btn-edit").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var id  = btn.getAttribute("data-id");
      var reg = registrosHoy.find(function(r) { return r.id === id; });
      if (reg) abrirModalEditar(reg);
    });
  });

  var neto = sumVentas + sumIngInter - sumEgresos;
  elIng.textContent = fmt(sumVentas);
  elEg.textContent  = fmt(sumEgresos);
  elNet.textContent = fmt(Math.abs(neto));
  elNet.style.color = neto >= 0 ? "var(--green-dk)" : "var(--red)";
  document.getElementById("neto-label").textContent = neto >= 0 ? "Neto +" : "Neto −";
}

// ===================== ELIMINAR / EDITAR REGISTRO =====================
function eliminarRegistro(id) {
  UI.confirm("¿Eliminar este registro? Esta acción no se puede deshacer.", { danger: true }).then(function(ok) {
    if (!ok) return;
    firebase.database()
      .ref("registros/" + fechaOperativa() + "/" + sucursalActual + "/" + id)
      .remove()
      .then(function() {
        if (window.VVCore) VVCore.audit("registro.eliminar", sucursalActual + " · " + id);
        showToast("Registro eliminado.", "warn");
      })
      .catch(function(e) { showToast("Error al eliminar.", "error"); console.error(e); });
  });
}

function abrirModalEditar(reg) {
  var overlay = document.getElementById("editar-modal");
  var titulo  = document.getElementById("editar-modal-titulo");
  var cuerpo  = document.getElementById("editar-modal-cuerpo");
  var btnOk   = document.getElementById("editar-modal-btn");
  var btnCan  = document.getElementById("editar-modal-cancel");

  // Limpiar estado anterior
  cuerpo.innerHTML   = "";
  btnOk.style.display = "";
  btnOk.onclick      = null;
  btnCan.onclick     = null;

  function cerrar() {
    overlay.classList.add("hidden");
    btnOk.onclick  = null;
    btnCan.onclick = null;
  }
  btnCan.onclick = cerrar;

  titulo.textContent = reg.tipo === "ventas"       ? "Editar ventas"
    : reg.tipo === "movimientos" ? "Editar movimientos"
    : reg.tipo === "merma"       ? "Editar merma"
    : "Editar registro";

  if (reg.tipo === "ventas") {
    // Campos de fecha y hora
    var fechaActual = new Date(reg.timestamp);
    var fechaStr = fechaActual.toISOString().slice(0, 10);
    var horaStr  = fechaActual.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false }).replace(".", ":");

    var fechaRow = document.createElement("div");
    fechaRow.className = "field-row";
    fechaRow.style.marginBottom = "8px";
    fechaRow.innerHTML =
      '<label>Fecha</label>' +
      '<input type="date" id="edit-fecha" lang="es-AR" value="' + fechaStr + '" style="flex:1;background:var(--surface2);border:1.5px solid var(--border);border-radius:7px;padding:7px 9px;font-family:inherit;font-size:.85rem;color:var(--text);outline:none">';
    cuerpo.appendChild(fechaRow);

    var horaRow = document.createElement("div");
    horaRow.className = "field-row";
    horaRow.style.marginBottom = "14px";
    horaRow.innerHTML =
      '<label>Hora</label>' +
      '<input type="time" id="edit-hora" value="' + horaStr + '" style="flex:1;background:var(--surface2);border:1.5px solid var(--border);border-radius:7px;padding:7px 9px;font-family:inherit;font-size:.85rem;color:var(--text);outline:none">';
    cuerpo.appendChild(horaRow);

    RUBROS_VENTAS.forEach(function(r) {
      var val = (reg.ventas && reg.ventas[r.id]) ? reg.ventas[r.id] : "";
      var row = document.createElement("div");
      row.className = "field-row";
      row.innerHTML =
        '<label>' + r.label + '</label>' +
        '<div class="input-wrap"><span class="prefix">$</span>' +
        '<input type="number" id="edit-v-' + r.id + '" min="0" step="1" value="' + esc(val) + '" placeholder="0"></div>';
      cuerpo.appendChild(row);
    });
    var notaRow = document.createElement("div");
    notaRow.className = "nota-wrap";
    notaRow.innerHTML = '<label>Nota (opcional)</label><textarea id="edit-nota">' + esc(reg.nota || "") + '</textarea>';
    cuerpo.appendChild(notaRow);

    btnOk.onclick = function() {
      var ventas = {};
      var errorEdit = "";
      RUBROS_VENTAS.forEach(function(r) {
        var raw = document.getElementById("edit-v-" + r.id).value;
        if (!raw || !String(raw).trim()) return; // casilla vacía = sin monto, no es error
        var parsed = window.VVCore ? VVCore.parseAmount(raw) : { ok: true, value: parseFloat(raw) || 0, error: "" };
        if (!parsed.ok) { errorEdit = parsed.error; return; }
        if (parsed.value > 0) ventas[r.id] = parsed.value;
      });
      if (errorEdit) { showToast(errorEdit, "error"); return; }
      var total = window.VVCore ? VVCore.roundMoney(Object.values(ventas).reduce(function(a, b) { return a + b; }, 0))
                                : Object.values(ventas).reduce(function(a, b) { return a + b; }, 0);
      if (!total) { showToast("Ingresá al menos un monto.", "error"); return; }

      // Reconstruir timestamp desde fecha + hora editadas
      var fechaEdit = document.getElementById("edit-fecha").value;
      var horaEdit  = document.getElementById("edit-hora").value;
      var nuevoTs   = new Date(fechaEdit + "T" + horaEdit + ":00").getTime();
      if (isNaN(nuevoTs)) nuevoTs = reg.timestamp; // fallback si hay error

      // La fecha del registro puede haber cambiado — eliminar el nodo viejo y crear uno nuevo si cambió
      var fechaOriginal = reg.fecha || fechaOperativa();
      if (fechaEdit !== fechaOriginal) {
        // Crear en la nueva fecha y eliminar el original
        firebase.database()
          .ref("registros/" + fechaEdit + "/" + sucursalActual)
          .push(Object.assign({}, reg, {
            ventas: ventas, totalVentas: total,
            nota: document.getElementById("edit-nota").value.trim(),
            fecha: fechaEdit, timestamp: nuevoTs
          }))
          .then(function() {
            return firebase.database()
              .ref("registros/" + fechaOriginal + "/" + sucursalActual + "/" + reg.id)
              .remove();
          })
          .then(function() {
            if (window.VVCore) VVCore.audit("registro.editar", sucursalActual + " · " + reg.id);
            showToast("Registro actualizado.", "ok");
            cerrar();
          })
          .catch(function(e) { showToast("Error al guardar.", "error"); console.error(e); });
      } else {
        firebase.database()
          .ref("registros/" + fechaOperativa() + "/" + sucursalActual + "/" + reg.id)
          .update({ ventas: ventas, totalVentas: total,
                    nota: document.getElementById("edit-nota").value.trim(),
                    timestamp: nuevoTs })
          .then(function() {
            if (window.VVCore) VVCore.audit("registro.editar", sucursalActual + " · " + reg.id);
            showToast("Registro actualizado.", "ok");
            cerrar();
          })
          .catch(function(e) { showToast("Error al guardar.", "error"); console.error(e); });
      }
    };

  } else {
    // Merma y movimientos: solo se pueden eliminar y recargar
    var msg = document.createElement("div");
    msg.className = "section-desc";
    msg.style.marginBottom = "12px";
    msg.textContent = reg.tipo === "merma"
      ? "Para editar la merma, eliminá este registro y cargá uno nuevo."
      : "Para editar movimientos, eliminá este registro y cargá uno nuevo.";
    cuerpo.appendChild(msg);
    btnOk.style.display = "none";
  }

  overlay.classList.remove("hidden");
}

// ===================== INDICADOR DE CONEXIÓN =====================
function initConexion() {
  var dot   = document.getElementById("conn-dot");
  var label = document.getElementById("conn-label");
  if (!dot || !label) return;
  if (connRef) { connRef.off(); connRef = null; }
  cancelarAvisoErrorFirebase();
  connRef = firebase.database().ref(".info/connected");
  connRef.on("value", function(snap) {
    var online    = snap.val() === true;
    dot.className = "conn-dot " + (online ? "conn-online" : "conn-offline");
    label.textContent = online ? "en línea" : "sin conexión";
    label.className   = "conn-label " + (online ? "conn-label-online" : "conn-label-offline");

    // El aviso de error se oculta apenas vuelve la conexión. Solo se muestra
    // si hay internet pero Firebase sigue desconectado por unos segundos,
    // para evitar parpadeos durante la reconexión inicial.
    if (online) {
      cancelarAvisoErrorFirebase();
      ocultarErrorFirebase();
    } else if (navigator.onLine && !connErrorTimer) {
      connErrorTimer = setTimeout(function() {
        connErrorTimer = null;
        if (navigator.onLine) mostrarErrorFirebase();
      }, 4000);
    }
  });
}

// ===================== HISTORIAL (ÚLTIMOS 7/15/30 DÍAS) =====================
function ultimosDiasCalendarioSucursal() {
  var dias = [];
  var d = new Date(fechaOperativa() + "T12:00:00");
  while (dias.length < diasHistorialVista) {
    d.setDate(d.getDate() - 1);
    dias.push(d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"));
  }
  return dias; // más reciente primero
}

function renderHistorialSucursal() {
  var cont = document.getElementById("historial-lista");
  if (!cont) return;
  cont.innerHTML = "";

  var dias = ultimosDiasCalendarioSucursal();
  var hayAlgo = false;

  dias.forEach(function(fecha) {
    var regs = (registrosHist[fecha] || []).filter(function(r) { return !r.esEspejoInter || r.afectaCaja; });
    if (!regs.length) return;
    hayAlgo = true;

    var secTitle = document.createElement("div");
    secTitle.className = "hist-fecha-titulo";
    secTitle.textContent = fecha.split("-").reverse().join("/");
    cont.appendChild(secTitle);

    regs.slice().reverse().forEach(function(reg) {
      var card = document.createElement("div");
      var hora = new Date(reg.timestamp).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });

      if (reg.tipo === "ventas") {
        card.className = "reg-card";
        var chips = Object.entries(reg.ventas || {}).map(function(e) {
          var rub = RUBROS_VENTAS.find(function(r) { return r.id === e[0]; });
          return '<span class="det-item ing">' + (rub ? rub.label : e[0]) + ': ' + fmt(e[1]) + '</span>';
        }).join("");
        card.innerHTML =
          '<div class="reg-header"><span class="reg-hora">' + hora + '</span><span class="reg-tipo-badge ventas">Ventas</span>' + (reg.nota ? '<span class="reg-nota">' + esc(reg.nota) + '</span>' : '') + '</div>' +
          '<div class="reg-detalles">' + chips + '</div>' +
          '<div class="reg-totales"><span class="ing-tot">+' + fmt(reg.totalVentas) + '</span></div>';

      } else if (reg.tipo === "movimientos") {
        card.className = "reg-card mov-card";
        var egChips = (reg.egresosDetalle || []).map(function(eg) {
          var lbl = eg.cat === "transferencia-inter" ? "→ Transferencia" : (CATS_EG[eg.cat] || eg.cat);
          return '<span class="det-item eg">' + lbl + (eg.detalle ? " · " + esc(eg.detalle) : "") + ': ' + fmt(eg.monto) + '</span>';
        }).join("");
        var intChips = (reg.ingresosInter || []).map(function(inter) {
          return '<span class="det-item inter">↑ ' + inter.origen + (inter.detalle ? " · " + esc(inter.detalle) : "") + ': ' + fmt(inter.monto) + '</span>';
        }).join("");
        var tots = "";
        if (reg.totalEgresos)  tots += '<span class="eg-tot">-'  + fmt(reg.totalEgresos)  + '</span>';
        if (reg.totalIngInter) tots += '<span class="ing-tot">+' + fmt(reg.totalIngInter) + ' (inter)</span>';
        card.innerHTML =
          '<div class="reg-header"><span class="reg-hora">' + hora + '</span><span class="reg-tipo-badge movimientos">Movimientos</span></div>' +
          '<div class="reg-detalles">' + egChips + intChips + '</div>' +
          '<div class="reg-totales">' + tots + '</div>';

      } else if (reg.tipo === "merma") {
        card.className = "reg-card merma-card";
        var mChips = (reg.items || []).map(function(m) {
          return '<span class="det-item merm">' + m.cantidad + '× ' + esc(m.producto) + ': ' + fmt(m.total) + '</span>';
        }).join("");
        card.innerHTML =
          '<div class="reg-header"><span class="reg-hora">' + hora + '</span><span class="reg-tipo-badge merma">Merma</span></div>' +
          '<div class="reg-detalles">' + mChips + '</div>' +
          '<div class="reg-totales"><span class="merm-tot">' + fmt(reg.totalMerma) + '</span></div>';
      }

      cont.appendChild(card);
    });
  });

  if (!hayAlgo) {
    cont.innerHTML = '<div class="empty-state">Sin registros en el período seleccionado.</div>';
  }
}

// ===================== FIREBASE =====================
function conectarFirebase(sucursal) {
  if (dbRef)         { dbRef.off();         dbRef         = null; }
  if (saldoRef)      { saldoRef.off();      saldoRef      = null; }
  if (cierreRef)     { cierreRef.off();     cierreRef     = null; }
  if (cierresAllRef) { cierresAllRef.off(); cierresAllRef = null; }
  if (connRef)       { connRef.off();       connRef       = null; }
  saldoCierreUltimo = 0;
  saldoCierreFecha = "";
  saldoSistema = 0;
  cancelarAvisoErrorFirebase();
  ocultarErrorFirebase();

  try {
    // Registros de hoy — resumen del día
    dbRef = firebase.database().ref("registros/" + fechaOperativa() + "/" + sucursal);
    dbRef.on("value", function(snap) {
      registrosHoy = [];
      if (snap.exists()) {
        snap.forEach(function(child) {
          registrosHoy.push(Object.assign({ id: child.key }, child.val()));
        });
      }
      registrosHoy = registrosHoy.filter(function(r) { return !r.esEspejoInter || r.afectaCaja; });
      ocultarErrorFirebase();
      renderResumen();
    }, function(err) {
      console.error("Firebase error:", err);
      mostrarErrorFirebase();
      document.getElementById("resumen-lista").innerHTML = '<div class="empty-state">Sin conexión a Firebase.</div>';
    });

    // Registros históricos + saldo del día
    saldoRef = firebase.database().ref("registros");
    saldoRef.on("value", function(snapTotal) {
      lastSnapTotal = snapTotal; // cachear para re-renders

      // Historial: últimos 7/15/30 días
      var diasHist = ultimosDiasCalendarioSucursal();
      registrosHist = {};
      diasHist.forEach(function(fecha) {
        var regs = [];
        var sucSnap = snapTotal.child(fecha).child(sucursal);
        if (sucSnap.exists()) {
          sucSnap.forEach(function(child) {
            regs.push(Object.assign({ id: child.key }, child.val()));
          });
        }
        registrosHist[fecha] = regs;
      });
      if (document.getElementById("historial-lista")) {
        renderHistorialSucursal();
      }

      // Saldo = último cierre + movimientos desde ese cierre hasta hoy (incluye días sin cierre)
      saldoSistema = saldoCierreUltimo + calcularSaldoDesdeSnap(snapTotal, saldoCierreFecha || null);
      actualizarSaldoBanner(saldoSistema);
      var sistemaEl = document.getElementById("cierre-saldo-sistema");
      if (sistemaEl) sistemaEl.textContent = fmt(saldoSistema);
      renderGraficoSucursal(snapTotal);
      renderInsightsSucursal(snapTotal);
    });

    // Todos los cierres de esta sucursal — usa el ÚLTIMO cierre como base
    // y suma movimientos DESDE ese día (inclusive días sin cierre) hasta hoy.
    cierresAllRef = firebase.database().ref("cierres");
    cierresAllRef.on("value", function(snap) {
      var ultimoContado  = null;
      var ultimaFecha    = "";
      var hoy            = fechaOperativa();

      if (snap.exists()) {
        snap.forEach(function(daySnap) {
          var fecha = daySnap.key;
          if (fecha >= hoy) return; // solo cierres anteriores
          var sucSnap = daySnap.child(sucursal);
          if (sucSnap.exists() && sucSnap.val().contado != null) {
            if (fecha > ultimaFecha) {
              ultimaFecha   = fecha;
              ultimoContado = sucSnap.val().contado;
            }
          }
        });
      }

      conSnapTotal(function(snapTotal) {
        saldoCierreUltimo = (ultimoContado !== null) ? ultimoContado : 0;
        saldoCierreFecha  = ultimaFecha || "";
        // si hubo cierre: acumular desde esa fecha (exclusiva); si no, desde el inicio
        saldoSistema = saldoCierreUltimo + calcularSaldoDesdeSnap(snapTotal, saldoCierreFecha || null);
        actualizarSaldoBanner(saldoSistema);
        var sistemaEl = document.getElementById("cierre-saldo-sistema");
        if (sistemaEl) sistemaEl.textContent = fmt(saldoSistema);
      });
    });

    // Cierre de hoy — solo para mostrar done-card al empleado
    cierreRef = firebase.database().ref("cierres/" + fechaOperativa() + "/" + sucursal);
    cierreRef.on("value", function(snap) { renderCierre(snap); });

    // Indicador de conexión
    initConexion();

  } catch(e) {
    console.error(e);
    mostrarErrorFirebase();
  }
}

// ===================== INIT =====================
document.addEventListener("DOMContentLoaded", function() {
  if (!ensureFirebaseReady("sucursal")) return;

  document.getElementById("btn-cambiar").addEventListener("click", cambiarSucursal);
  document.getElementById("btn-guardar-ventas").addEventListener("click", guardarVentas);
  document.getElementById("btn-guardar-mov").addEventListener("click", guardarMovimientos);
  document.getElementById("btn-guardar-merma").addEventListener("click", guardarMerma);

  var insightsRangeEl = document.getElementById("insights-range");
  if (insightsRangeEl) insightsRangeEl.addEventListener("click", function(e) {
    var button = e.target.closest("button[data-days], button[data-range]");
    if (!button) return;
    var range = button.getAttribute("data-range");
    if (range) {
      rangoInsightsModo = range;
    } else {
      rangoInsightsModo = "days";
      var dias = parseInt(button.getAttribute("data-days"), 10);
      diasInsightsVista = dias;
      diasGraficoVista = dias;
    }
    document.querySelectorAll("#insights-range button").forEach(function(item) { item.classList.toggle("active", item === button); });
    if (lastSnapTotal) renderGraficoSucursal(lastSnapTotal);
    renderInsightsSucursal(lastSnapTotal);
  });

  document.getElementById("historial-range").addEventListener("click", function(e) {
    var button = e.target.closest("button[data-days]");
    if (!button) return;
    diasHistorialVista = parseInt(button.getAttribute("data-days"), 10);
    document.querySelectorAll("#historial-range button").forEach(function(item) { item.classList.toggle("active", item === button); });
    if (lastSnapTotal) {
      var dias = ultimosDiasCalendarioSucursal();
      registrosHist = {};
      dias.forEach(function(fecha) {
        var regs = [];
        var sucSnap = lastSnapTotal.child(fecha).child(sucursalActual);
        if (sucSnap.exists()) sucSnap.forEach(function(child) { regs.push(Object.assign({ id: child.key }, child.val())); });
        registrosHist[fecha] = regs;
      });
      renderHistorialSucursal();
    }
  });

  initTabs();
  initMovimientos();
  initMerma();
  initCierre();

  if (sucursalActual) {
    elegirSucursal(sucursalActual);
  } else {
    renderSucursales();
  }
});