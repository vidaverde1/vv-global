// ===================== CONSTANTES =====================
var SUCURSALES = ["NAZCA", "OLAZABAL", "CUENCA", "BEIRO", "GOYENA"];

var COLORS = {
  NAZCA:    "#f0a500",
  OLAZABAL: "#4da6ff",
  CUENCA:   "#00e676",
  BEIRO:    "#ff6b6b",
  GOYENA:   "#c084fc"
};

var RUBROS_ING = [
  { id: "efectivo",      label: "Efectivo" },
  { id: "debito",        label: "Débito" },
  { id: "credito",       label: "Crédito" },
  { id: "prepaga",       label: "Prepaga" },
  { id: "mercadopago",   label: "QR" },
  { id: "transferencia", label: "Transferencia" },
  { id: "linkpago",      label: "Link de Pago" }
];

var MEDIOS_COLORS = ["#00e676", "#4da6ff", "#f0a500", "#c084fc", "#ff6b6b", "#2dd4bf", "#f472b6"];

var RUBROS_EG = [
  { id: "proveedores",        label: "Proveedores" },
  { id: "insumos",            label: "Insumos" },
  { id: "alquiler",           label: "Alquiler" },
  { id: "servicios",          label: "Servicios" },
  { id: "retiro",             label: "Retiro" },
  { id: "transferencia-inter",label: "Transf. inter-sucursal" },
  { id: "otros",              label: "Otros" }
];

var MOTIVOS_MERMA = {
  vencimiento: "Vencimiento",
  deterioro:   "Deterioro",
  rotura:      "Rotura",
  robo:        "Robo / faltante",
  otros:       "Otros"
};

var CATS_DEUDA = {
  banco:           "Banco",
  cuenta_corriente:"Cuenta Corriente",
  cheques:         "Cheques",
  tarjetas:        "Tarjetas",
  proveedores:     "Proveedores",
  sueldos:         "Sueldos",
  cargas_sociales: "Cargas Sociales",
  servicios:       "Servicios",
  alquileres:      "Alquileres",
  impuestos:       "Impuestos"
};

// Objetivos default (se sobreescriben con localStorage)
var OBJETIVOS_DEFAULT = {
  NAZCA: 36000000, OLAZABAL: 29000000, CUENCA: 30000000,
  BEIRO: 23000000, GOYENA:   26000000
};

function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function(c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

// ===================== ESTADO =====================
var allData           = {};
var allFacturas       = [];
var allDeudas         = [];
var allEmpleados      = [];
var sueldosRef        = null;
var empleadosAnalyticsRef = null;
var allProveedores    = [];
var provRef           = null;
var charts            = {};
var sectionActual     = "home";
var periodEgresos     = "7";
var periodMerma       = "mes";
var periodHist        = "semana";
var periodSemanal     = "mes";
var semanalDesde      = "";
var semanalHasta      = "";
var semanalCache      = null;
var viewParticipacion = "donut"; // "donut" | "bar"
var facturasMesViendo  = null;    // se inicializa en initFacturas()
var objetivosMesViendo = null;    // se inicializa en initObjetivosModal()
var objetivosView      = "cards";
var periodHome         = "hoy";
var periodHomeDesde    = "";
var periodHomeHasta    = "";
var lineasOcultas      = {}; // { SUCURSAL: true } — visibilidad de líneas del gráfico de ingresos
var todosObjetivos     = {}; // { "YYYY-MM": { SUCURSAL: monto } }
var sueldosSortCol     = "nombre";
var sueldosSortDir     = "asc";
var sueldosInitedOnce  = false;
var historialMesViendo = null;

// ===================== AUTH DASHBOARD =====================
var AUTH_KEY      = "vvglobal_dash_auth";
var AUTH_DURATION = 8 * 60 * 60 * 1000; // 8 horas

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

function firebaseReadyForUi() {
  return !!(window.firebase && typeof window.firebase.database === "function");
}

function ensureFirebaseReady(contextLabel) {
  if (!firebaseReadyForUi()) {
    var label = contextLabel || "la app";
    console.error("[VV Global] Firebase no inicializado para " + label + ". Revisá config.js.");
    var errorEl = document.getElementById("db-config-error");
    if (errorEl) {
      errorEl.textContent = "No se pudo inicializar Firebase. Revisá la configuración del proyecto.";
      errorEl.classList.remove("hidden");
    }
    return false;
  }
  return true;
}

function dashAuthValida() {
  try {
    var raw = readStorage(AUTH_KEY, null);
    if (!raw) return false;
    var data = JSON.parse(raw);
    return (Date.now() - data.ts) < AUTH_DURATION;
  } catch(e) { return false; }
}

function guardarDashAuth() {
  writeStorage(AUTH_KEY, JSON.stringify({ ts: Date.now() }));
}

function initDashLogin() {
  if (!ensureFirebaseReady("dashboard")) return false;

  var pantalla = document.getElementById("pantalla-login");
  var input    = document.getElementById("db-login-input");
  var btn      = document.getElementById("db-login-btn");
  var errEl    = document.getElementById("db-login-error");

  if (dashAuthValida()) {
    pantalla.classList.add("hidden");
    return true;
  }

  pantalla.classList.remove("hidden");

  function intentarLogin() {
    var clave = input.value.trim();
    if (!clave) return;
    btn.disabled    = true;
    btn.textContent = "Verificando...";
    errEl.classList.add("hidden");

    firebase.database().ref("config/claves/dashboard").once("value")
      .then(function(snap) {
        var ok = !snap.exists() || clave === String(snap.val()).trim();
        if (ok) {
          guardarDashAuth();
          pantalla.classList.add("hidden");
          initApp();
        } else {
          errEl.classList.remove("hidden");
          input.value = "";
          input.focus();
        }
      })
      .catch(function() {
        errEl.textContent = "Error de conexión. Intentá de nuevo.";
        errEl.classList.remove("hidden");
      })
      .finally(function() {
        btn.disabled    = false;
        btn.textContent = "Ingresar";
      });
  }

  btn.addEventListener("click", intentarLogin);
  input.addEventListener("keyup", function(e) {
    if (e.key === "Enter") intentarLogin();
  });
  input.focus();
  return false;
}

// ===================== AUTH ADMIN =====================
var ADMIN_KEY      = "vvglobal_admin_auth";
var ADMIN_DURATION = 60 * 60 * 1000; // 1 hora

function adminAuthValida() {
  try {
    var raw = readStorage(ADMIN_KEY, null);
    if (!raw) return false;
    var data = JSON.parse(raw);
    return (Date.now() - data.ts) < ADMIN_DURATION;
  } catch(e) { return false; }
}

function guardarAdminAuth() {
  writeStorage(ADMIN_KEY, JSON.stringify({ ts: Date.now() }));
}

// Modal en página — devuelve Promise<boolean>
function pedirClaveAdmin() {
  if (adminAuthValida()) return Promise.resolve(true);

  return new Promise(function(resolve) {
    var overlay   = document.getElementById("admin-modal");
    var input     = document.getElementById("admin-modal-input");
    var btn       = document.getElementById("admin-modal-btn");
    var cancelBtn = document.getElementById("admin-modal-cancel");
    var errEl     = document.getElementById("admin-modal-error");

    input.value     = "";
    btn.disabled    = false;
    btn.textContent = "Confirmar";
    errEl.classList.add("hidden");
    overlay.classList.remove("hidden");
    setTimeout(function() { input.focus(); }, 80);

    function cerrar(resultado) {
      overlay.classList.add("hidden");
      btn.removeEventListener("click", intentar);
      cancelBtn.removeEventListener("click", cancelar);
      input.removeEventListener("keyup", onKey);
      resolve(resultado);
    }

    function intentar() {
      var clave = input.value.trim();
      if (!clave) return;
      btn.disabled    = true;
      btn.textContent = "Verificando...";
      errEl.classList.add("hidden");

      firebase.database().ref("config/claves/admin").once("value")
        .then(function(snap) {
          var ok = !snap.exists() || clave === String(snap.val()).trim();
          if (ok) {
            guardarAdminAuth();
            cerrar(true);
          } else {
            errEl.classList.remove("hidden");
            input.value     = "";
            btn.disabled    = false;
            btn.textContent = "Confirmar";
            input.focus();
          }
        })
        .catch(function() {
          errEl.textContent = "Error de conexión. Intentá de nuevo.";
          errEl.classList.remove("hidden");
          btn.disabled    = false;
          btn.textContent = "Confirmar";
        });
    }

    function cancelar() { cerrar(false); }
    function onKey(e)   { if (e.key === "Enter") intentar(); }

    btn.addEventListener("click", intentar);
    cancelBtn.addEventListener("click", cancelar);
    input.addEventListener("keyup", onKey);
  });
}

// ===================== HELPERS =====================
function today() {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
function mesActual() {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0");
}
// Suma/resta meses de forma segura con fecha local (evita bugs de UTC en timezones negativos)
function sumarMes(mesStr, delta) {
  var anio = parseInt(mesStr.slice(0,4));
  var mes  = parseInt(mesStr.slice(5,7)) - 1 + delta;
  var d    = new Date(anio, mes, 1);
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0");
}

// Fecha operativa: antes de las 9:00 se considera que aún es el día anterior.
// Usa fecha LOCAL para evitar bugs de UTC en timezone Argentina (UTC-3).
function fechaOperativa() {
  var ahora = new Date();
  var h = ahora.getHours();
  var d = h < 9 ? new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1)
                : new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}

function mesOperativo() {
  return fechaOperativa().slice(0, 7);
}

function mesAnterior() {
  return sumarMes(mesActual(), -1);
}

function fmtM(n) {
  if (!n && n !== 0) return "—";
  n = Number(n);
  n = window.VVCore ? VVCore.roundMoney(n) : n;
  if (Math.abs(n) >= 1000000) return "$" + (n / 1000000).toFixed(2) + "M";
  if (Math.abs(n) >= 1000)    return "$" + (n / 1000).toFixed(0) + "K";
  return "$" + Number(n).toLocaleString("es-AR");
}

function fmtFull(n) {
  if (!n && n !== 0) return "—";
  n = Number(n);
  n = window.VVCore ? VVCore.roundMoney(n) : n;
  return "$" + Number(n).toLocaleString("es-AR");
}

// ===================== HELPERS FIREBASE =====================

// Ingresos de un registro (soporta formato nuevo y viejo)
function regIngresos(r) {
  if (r.tipo === "ventas")      return Number(r.totalVentas)   || 0;
  if (r.tipo === "movimientos") return Number(r.totalIngInter)  || 0;
  if (r.tipo === "merma")       return 0;
  return Number(r.totalIngresos) || 0; // formato viejo
}

// Egresos de un registro
function regEgresos(r) {
  if (r.tipo === "ventas")      return 0;
  if (r.tipo === "merma")       return 0;
  if (r.tipo === "movimientos") return Number(r.totalEgresos) || 0;
  return Number(r.totalEgresos) || 0; // formato viejo
}

function getRegs(fecha, suc) {
  return (allData[fecha] && allData[fecha][suc]) ? allData[fecha][suc] : [];
}

var aggCache = { field: {}, rubro: {} };
function clearAggCache() { aggCache = { field: {}, rubro: {} }; }

function sumField(fecha, suc, campo) {
  var key = fecha + "|" + suc + "|" + campo;
  if (key in aggCache.field) return aggCache.field[key];
  var total = getRegs(fecha, suc).reduce(function(a, r) {
    if (campo === "totalIngresos") return a + regIngresos(r);
    if (campo === "totalEgresos")  return a + regEgresos(r);
    return a + (Number(r[campo]) || 0);
  }, 0);
  total = window.VVCore ? VVCore.roundMoney(total) : total;
  aggCache.field[key] = total;
  return total;
}

function sumRubro(fecha, suc, tipo, rubroId) {
  var key = fecha + "|" + suc + "|" + tipo + "|" + rubroId;
  if (key in aggCache.rubro) return aggCache.rubro[key];
  var total = getRegs(fecha, suc).reduce(function(a, r) {
    if (tipo === "ingresos") {
      if (r.tipo === "ventas"  && r.ventas   && r.ventas[rubroId])   return a + (Number(r.ventas[rubroId]) || 0);
      if (!r.tipo              && r.ingresos && r.ingresos[rubroId]) return a + (Number(r.ingresos[rubroId]) || 0);
      return a;
    }
    if (tipo === "egresos") {
      if (r.tipo === "movimientos" && r.egresos && r.egresos[rubroId]) return a + (Number(r.egresos[rubroId]) || 0);
      if (!r.tipo                  && r.egresos && r.egresos[rubroId]) return a + (Number(r.egresos[rubroId]) || 0);
      return a;
    }
    return a + (Number(r[tipo] && r[tipo][rubroId]) || 0);
  }, 0);
  total = window.VVCore ? VVCore.roundMoney(total) : total;
  aggCache.rubro[key] = total;
  return total;
}

function diasDeMes(mes) {
  return Object.keys(allData).filter(function(f) { return f.slice(0, 7) === mes; }).sort();
}

function ultimosDias(n) {
  var days = [];
  var base = new Date(fechaOperativa() + "T12:00:00");
  for (var i = n - 1; i >= 0; i--) {
    var d = new Date(base);
    d.setDate(d.getDate() - i);
    days.push(localDateStr(d));
  }
  return days;
}

function fechasDePeriodo(period, desde, hasta) {
  if (period === "hoy") return [fechaOperativa()];
  if (period === "7" || period === "semana") return ultimosDias(7);
  if (period === "15" || period === "30") return ultimosDias(parseInt(period, 10));
  if (period === "mes") return diasDeMes(mesOperativo()).filter(function(f) { return f <= fechaOperativa(); });
  if (period === "anterior") return diasDeMes(mesAnterior());
  if (period === "custom" && desde && hasta && desde <= hasta) {
    var fechas = [];
    var cursor = new Date(desde + "T12:00:00");
    var fin = new Date(hasta + "T12:00:00");
    while (cursor <= fin && fechas.length < 367) {
      fechas.push(localDateStr(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    return fechas;
  }
  return [];
}

function initReportFilter(containerId, prefix, initialPeriod, render) {
  var container = document.getElementById(containerId);
  if (!container) return;
  var activePeriod = initialPeriod;
  container.querySelectorAll("[data-period]").forEach(function(btn) {
    btn.addEventListener("click", function() {
      container.querySelectorAll("[data-period]").forEach(function(item) { item.classList.remove("active"); });
      btn.classList.add("active");
      activePeriod = btn.getAttribute("data-period");
      var custom = activePeriod === "custom";
      document.getElementById(prefix + "-custom-range").classList.toggle("hidden", !custom);
      render(activePeriod);
    });
  });
  ["desde", "hasta"].forEach(function(suffix) {
    var input = document.getElementById(prefix + "-" + suffix);
    if (input) input.addEventListener("change", function() {
      activePeriod = "custom";
      container.querySelectorAll("[data-period]").forEach(function(item) { item.classList.toggle("active", item.getAttribute("data-period") === "custom"); });
      document.getElementById(prefix + "-custom-range").classList.remove("hidden");
      render(activePeriod);
    });
  });
  var sucursal = document.getElementById(prefix + "-sucursal");
  if (sucursal) sucursal.addEventListener("change", function() { render(activePeriod); });
}

function getMermaRegs(fecha, suc) {
  return getRegs(fecha, suc).filter(function(r) { return r.tipo === "merma"; });
}

// Local-timezone date string — avoids toISOString() UTC offset bugs in negative timezones
function localDateStr(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// ===================== NAVEGACIÓN =====================
function initNav() {
  var hamburger = document.getElementById("hamburger");
  var sidebar   = document.getElementById("sidebar");
  var overlay   = document.getElementById("nav-overlay");
  var closeBtn  = document.getElementById("sidebar-close");
  var mobileLayout = window.innerWidth <= 900;

  function setSidebarCollapsed(collapsed) {
    sidebar.classList.toggle("collapsed", collapsed);
    sidebar.classList.toggle("open", !collapsed);
    document.body.classList.toggle("sidebar-collapsed", collapsed);

    if (window.innerWidth <= 900) {
      overlay.classList.toggle("show", !collapsed);
    } else {
      overlay.classList.remove("show");
    }
  }

  hamburger.addEventListener("click", function() {
    setSidebarCollapsed(!sidebar.classList.contains("collapsed"));
  });

  window.addEventListener("resize", function() {
    var nextMobileLayout = window.innerWidth <= 900;
    if (nextMobileLayout && !mobileLayout) setSidebarCollapsed(true);
    mobileLayout = nextMobileLayout;
  });

  function closeSidebar() {
    setSidebarCollapsed(true);
  }

  overlay.addEventListener("click", closeSidebar);
  closeBtn.addEventListener("click", closeSidebar);

  document.querySelectorAll(".menu-item").forEach(function(item) {
    item.addEventListener("click", function() {
      goToSection(item.getAttribute("data-section"));
      if (window.innerWidth <= 900) closeSidebar();
    });
  });

  setSidebarCollapsed(window.innerWidth <= 900);

  var initial = (window.location.hash || "").replace(/^#/, "");
  if (initial && document.getElementById("section-" + initial)) goToSection(initial);
}

function goToSection(sec) {
  // Desconectar listener de sueldos al salir de esa sección
  if (sectionActual === "sueldos" && sec !== "sueldos" && sueldosRef) {
    sueldosRef.off();
    sueldosRef = null;
  }

  document.querySelectorAll(".section").forEach(function(s)  { s.classList.remove("active"); });
  document.querySelectorAll(".menu-item").forEach(function(m) { m.classList.remove("active"); });
  document.getElementById("section-" + sec).classList.add("active");
  document.querySelector("[data-section='" + sec + "']").classList.add("active");
  sectionActual = sec;

  var titles = {
    home:"Dashboard", objetivos:"Objetivos", facturas:"Facturas",
    egresos:"Egresos", merma:"Merma", historial:"Historial", deudas:"Deudas",
    sueldos:"Sueldos", proveedores:"Proveedores"
  };
  document.getElementById("section-title").textContent = titles[sec] || sec;

  if (sec === "objetivos")   renderObjetivos();
  if (sec === "facturas")    renderFacturas();
  if (sec === "egresos")     renderEgresos(periodEgresos);
  if (sec === "merma")       renderMerma();
  if (sec === "historial")   renderHistorial(periodHist);
  if (sec === "deudas")      renderDeudas();
  if (sec === "sueldos")     initSueldos();
  if (sec === "proveedores") renderProveedores();
  try { history.replaceState(null, "", "#" + sec); } catch (e) {}
}

// ===================== SECCIÓN: HOME =====================
function getFechasHome() {
  if (periodHome === "7dias") return ultimosDias(7);
  if (periodHome === "mes")   return diasDeMes(mesOperativo());
  if (periodHome === "periodo") {
    if (!periodHomeDesde || !periodHomeHasta) return [fechaOperativa()];
    return Object.keys(allData).filter(function(f) {
      return f >= periodHomeDesde && f <= periodHomeHasta;
    }).sort();
  }
  return [fechaOperativa()];
}

function renderSucGrid(fechas) {
  var totalIng = 0, totalEg = 0;
  var grid = document.getElementById("suc-grid-home");
  grid.innerHTML = "";

  SUCURSALES.forEach(function(suc) {
    var ing         = fechas.reduce(function(a, f) { return a + sumField(f, suc, "totalIngresos"); }, 0);
    var eg          = fechas.reduce(function(a, f) { return a + sumField(f, suc, "totalEgresos");  }, 0);
    var neto        = ing - eg;
    var totalCargas = fechas.reduce(function(a, f) { return a + getRegs(f, suc).length; }, 0);
    totalIng += ing;
    totalEg  += eg;

    var oculta = !!lineasOcultas[suc];
    var card = document.createElement("div");
    card.className = "suc-card" + (oculta ? " suc-card-off" : "");
    card.setAttribute("data-suc", suc);
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-pressed", oculta ? "false" : "true");
    card.title = oculta ? "Mostrar " + suc + " en el gráfico" : "Ocultar " + suc + " del gráfico";
    card.innerHTML =
      '<div class="suc-name">' + suc + '</div>' +
      '<div class="suc-row"><span class="sr-label">Ingresos</span><span class="sr-val ing">' + fmtM(ing) + '</span></div>' +
      '<div class="suc-row"><span class="sr-label">Egresos</span><span class="sr-val eg">'   + fmtM(eg)  + '</span></div>' +
      '<div class="suc-row"><span class="sr-label">Neto</span><span class="sr-val" style="color:' + (neto >= 0 ? "var(--green)" : "var(--red)") + '">' + fmtM(neto) + '</span></div>' +
      '<div class="sr-regs">' + totalCargas + (totalCargas === 1 ? " carga" : " cargas") + '</div>';
    grid.appendChild(card);
  });

  grid.onclick = function(e) {
    var card = e.target.closest(".suc-card");
    if (!card) return;
    toggleSucursalLinea(card.getAttribute("data-suc"));
  };
  grid.onkeydown = function(e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var card = e.target.closest(".suc-card");
    if (!card) return;
    e.preventDefault();
    toggleSucursalLinea(card.getAttribute("data-suc"));
  };

  document.getElementById("global-ing").textContent = fmtM(totalIng);
  document.getElementById("global-eg").textContent  = fmtM(totalEg);
  var neto  = totalIng - totalEg;
  var elNet = document.getElementById("global-net");
  elNet.textContent = fmtM(neto);
  elNet.style.color = neto >= 0 ? "var(--green)" : "var(--red)";
}

function renderHome() {
  var fechas = getFechasHome();
  renderSucGrid(fechas);
  renderFeed();
  renderChartsHome(fechas);
  renderSemanal();
}

function initToggleHome() {
  var periodoDiv = document.getElementById("home-periodo-filtro");
  var inputDesde = document.getElementById("home-desde");
  var inputHasta = document.getElementById("home-hasta");

  var hoy = fechaOperativa();
  periodHomeDesde  = hoy;
  periodHomeHasta  = hoy;
  inputDesde.value = hoy;
  inputHasta.value = hoy;

  function applyPeriodHome() {
    var fechas = getFechasHome();
    renderSucGrid(fechas);
    renderChartsHome(fechas);
  }

  document.getElementById("toggle-suc").addEventListener("click", function(e) {
    var btn = e.target.closest(".toggle-btn");
    if (!btn) return;
    document.querySelectorAll("#toggle-suc .toggle-btn").forEach(function(b) { b.classList.remove("active"); });
    btn.classList.add("active");
    periodHome = btn.getAttribute("data-val");
    periodoDiv.style.display = periodHome === "periodo" ? "flex" : "none";
    applyPeriodHome();
  });

  inputDesde.addEventListener("change", function() {
    periodHomeDesde = inputDesde.value;
    applyPeriodHome();
  });
  inputHasta.addEventListener("change", function() {
    periodHomeHasta = inputHasta.value;
    applyPeriodHome();
  });
}

function renderFeed() {
  var container  = document.getElementById("feed-home");
  var filtroTipo = ((document.getElementById("feed-filtro-tipo") || {}).value) || "";
  var filtroSuc  = ((document.getElementById("feed-filtro-suc")  || {}).value) || "";
  var filtroPeriodo = ((document.getElementById("feed-filtro-periodo") || {}).value) || "7";
  var todos      = [];

  Object.keys(allData).forEach(function(fecha) {
    Object.keys(allData[fecha]).forEach(function(suc) {
      allData[fecha][suc].forEach(function(r) {
        todos.push(Object.assign({}, r, { _fecha: fecha, sucursal: r.sucursal || suc }));
      });
    });
  });

  // Include cierres from cache
  if (cierresSnapCache && cierresSnapCache.exists()) {
    cierresSnapCache.forEach(function(daySnap) {
      var fecha = daySnap.key;
      daySnap.forEach(function(sucSnap) {
        var suc = sucSnap.key;
        var d   = sucSnap.val();
        if (d && d.timestamp) {
          todos.push({
            tipo: "cierre", sucursal: suc, _fecha: fecha,
            timestamp: d.timestamp, contado: d.contado,
            diferencia: d.diferencia, nota: d.nota
          });
        }
      });
    });
  }

  todos.sort(function(a, b) { return (b.timestamp || 0) - (a.timestamp || 0); });

  if (filtroPeriodo !== "todo") {
    var fechasPermitidas = fechasDePeriodo(filtroPeriodo);
    todos = todos.filter(function(r) { return fechasPermitidas.indexOf(r._fecha) !== -1; });
  }
  if (filtroTipo) todos = todos.filter(function(r) { return r.tipo === filtroTipo; });
  if (filtroSuc)  todos = todos.filter(function(r) { return (r.sucursal || "") === filtroSuc; });

  var ultimos = todos.slice(0, 30);
  if (!ultimos.length) {
    container.innerHTML = '<div class="empty-st">Sin registros' + (filtroTipo || filtroSuc ? ' para los filtros aplicados.' : ' todavía.') + '</div>';
    return;
  }

  container.innerHTML = "";
  ultimos.forEach(function(r) {
    var ts   = new Date(r.timestamp);
    var hora = ts.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
    var fdia = fechaDDMMAAAA(r._fecha);
    var suc  = r.sucursal || "";
    var c    = COLORS[suc] || "#888";
    var div  = document.createElement("div");
    div.className = "feed-item";

    var numsHtml;
    if (r.tipo === "merma") {
      numsHtml = '<span class="feed-badge-tipo feed-merma">📦 Merma · ' + fmtM(r.totalMerma || 0) + '</span>';
    } else if (r.tipo === "cierre") {
      var dif      = r.diferencia || 0;
      var difColor = dif >= 0 ? "var(--green)" : "var(--red)";
      var difStr   = (dif >= 0 ? "+" : "−") + fmtM(Math.abs(dif));
      numsHtml = '<span class="feed-badge-tipo feed-cierre">🔒 Cierre · ' + fmtM(r.contado || 0) +
        (r.diferencia != null ? ' <span style="color:' + difColor + ';font-size:.75rem">(' + difStr + ')</span>' : '') + '</span>';
    } else {
      var ing = regIngresos(r);
      var eg  = regEgresos(r);
      numsHtml =
        '<div class="feed-nums">' +
        (ing ? '<span class="feed-ing">+' + fmtM(ing) + '</span>' : '') +
        (eg  ? '<span class="feed-eg">-'  + fmtM(eg)  + '</span>' : '') +
        '</div>';
    }

    div.innerHTML =
      '<div class="feed-suc" style="background:' + c + '20;color:' + c + '">' + suc + '</div>' +
      '<div class="feed-info">' +
        '<span class="feed-time">' + fdia + ' ' + hora + '</span>' +
        (r.nota ? '<span class="feed-nota">' + esc(r.nota) + '</span>' : '') +
      '</div>' +
      numsHtml;
    container.appendChild(div);
  });
}

function initFeedFilters() {
  var tipSel  = document.getElementById("feed-filtro-tipo");
  var sucSel  = document.getElementById("feed-filtro-suc");
  var periodoSel = document.getElementById("feed-filtro-periodo");
  var clearBtn = document.getElementById("feed-filtro-clear");
  if (tipSel)  tipSel.addEventListener("change", renderFeed);
  if (sucSel)  sucSel.addEventListener("change", renderFeed);
  if (periodoSel) periodoSel.addEventListener("change", renderFeed);
  if (clearBtn) clearBtn.addEventListener("click", function() {
    if (tipSel) tipSel.value = "";
    if (sucSel) sucSel.value = "";
    if (periodoSel) periodoSel.value = "7";
    renderFeed();
  });
}

// ===================== SECCIÓN: CHARTS HOME =====================
function chartLegendPosition(desktopPosition) {
  return window.innerWidth < 768 ? "bottom" : (desktopPosition || "top");
}

function hexToRgba(hex, alpha) {
  var n = parseInt(String(hex).replace("#", ""), 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + alpha + ")";
}

function distanciaASegmento(px, py, x1, y1, x2, y2) {
  var dx = x2 - x1, dy = y2 - y1;
  if (!dx && !dy) return Math.sqrt(Math.pow(px - x1, 2) + Math.pow(py - y1, 2));
  var t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t));
  var cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.sqrt(Math.pow(px - cx, 2) + Math.pow(py - cy, 2));
}

function gradienteAreaSucursal(chart, color, alpha) {
  var area = chart.chartArea;
  if (!area) return hexToRgba(color, alpha);
  var g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
  g.addColorStop(0, hexToRgba(color, alpha));
  g.addColorStop(1, hexToRgba(color, 0));
  return g;
}

function actualizarEstadoSucCards() {
  var grid = document.getElementById("suc-grid-home");
  if (!grid) return;
  grid.querySelectorAll(".suc-card").forEach(function(card) {
    var suc   = card.getAttribute("data-suc");
    var oculta = !!lineasOcultas[suc];
    card.classList.toggle("suc-card-off", oculta);
    card.setAttribute("aria-pressed", oculta ? "false" : "true");
    card.title = oculta ? "Mostrar " + suc + " en el gráfico" : "Ocultar " + suc + " del gráfico";
  });
}

function toggleSucursalLinea(suc) {
  if (!suc) return;
  lineasOcultas[suc] = !lineasOcultas[suc];
  actualizarEstadoSucCards();
  if (charts.linea) {
    var idx = SUCURSALES.indexOf(suc);
    if (idx >= 0) {
      charts.linea.setDatasetVisibility(idx, !lineasOcultas[suc]);
      charts.linea.update();
    }
  }
}

function renderChartsHome(fechas) {
  if (!fechas) fechas = getFechasHome();

  var periodLabel;
  if (periodHome === "hoy")       periodLabel = "Hoy";
  else if (periodHome === "7dias") periodLabel = "Últimos 7 días";
  else if (periodHome === "mes")  periodLabel = new Date().toLocaleDateString("es-AR", { month: "long", year: "numeric" }).toUpperCase();
  else if (periodHomeDesde && periodHomeHasta)
    periodLabel = periodHomeDesde.split("-").reverse().join("/") + " → " + periodHomeHasta.split("-").reverse().join("/");
  else periodLabel = "Período";

  var subtitleLinea = document.querySelector("#section-home .chart-subtitle");
  if (subtitleLinea) subtitleLinea.textContent = "Ingresos — " + periodLabel;

  var tickSize = window.innerWidth < 768 ? 9 : 10;
  var scalesBase  = {
    x: { ticks: { color: "#555", autoSkip: true, maxTicksLimit: window.innerWidth < 768 ? 7 : 12, font: { size: tickSize } }, grid: { color: "#1f1f1f" } },
    y: { ticks: { color: "#555", font: { size: tickSize }, callback: function(v) { return fmtM(v); } }, grid: { color: "#1f1f1f" } }
  };

  if (!fechas.length) return;

  // Sucursal enfocada al hacer hover sobre una línea o sobre la leyenda
  var focusIdx = null;
  function focusActivo(chart) {
    return focusIdx !== null && chart.isDatasetVisible(focusIdx) ? focusIdx : null;
  }
  function colorLinea(chart, idx) {
    var f = focusActivo(chart);
    return (f === null || f === idx) ? COLORS[SUCURSALES[idx]] : hexToRgba(COLORS[SUCURSALES[idx]], 0.15);
  }

  var labels   = fechas.map(function(d) { return d.slice(5); });
  var datasets = SUCURSALES.map(function(suc, idx) {
    return {
      label: suc,
      data:  fechas.map(function(f) { return sumField(f, suc, "totalIngresos"); }),
      borderColor: function(ctx) { return colorLinea(ctx.chart, idx); },
      backgroundColor: function(ctx) {
        var f = focusActivo(ctx.chart);
        var alpha = f === null ? 0.2 : (f === idx ? 0.3 : 0.03);
        return gradienteAreaSucursal(ctx.chart, COLORS[suc], alpha);
      },
      borderWidth: function(ctx) { return focusActivo(ctx.chart) === idx ? 3 : 2.5; },
      pointRadius: 2.5,
      pointHoverRadius: 5,
      pointBackgroundColor: function(ctx) { return colorLinea(ctx.chart, idx); },
      pointBorderColor: "#0a0a0a",
      pointBorderWidth: 1.5,
      fill: true,
      cubicInterpolationMode: "monotone",
      tension: 0.35,
      hidden: !!lineasOcultas[suc]
    };
  });

  var tooltipBase = {
    backgroundColor: "#141414",
    borderColor: "#2a2a2a",
    borderWidth: 1,
    titleColor: "#f0f0f0",
    bodyColor: "#c9c9c9",
    footerColor: "#888",
    padding: 10,
    cornerRadius: 8,
    boxWidth: 8,
    boxHeight: 8,
    usePointStyle: true,
    mode: "index",
    intersect: false,
    position: "nearest",
    itemSort: function(a, b) { return (b.raw || 0) - (a.raw || 0); },
    callbacks: {
      labelColor: function(ctx) {
        var c = COLORS[ctx.dataset.label];
        return { borderColor: c, backgroundColor: c, borderWidth: 1 };
      },
      label: function(ctx) { return "  " + ctx.dataset.label + ": " + fmtFull(ctx.raw); },
      footer: function(items) {
        if (!items.length) return "";
        var total = items.reduce(function(a, it) { return a + (it.raw || 0); }, 0);
        return "Total: " + fmtFull(total);
      }
    }
  };

  var legendBase = {
    position: chartLegendPosition("top"),
    labels: {
      boxWidth: 9,
      usePointStyle: true,
      padding: 10,
      font: { size: 10, family: "Space Grotesk" },
      generateLabels: function(chart) {
        var f = focusActivo(chart);
        return SUCURSALES.map(function(suc, idx) {
          var oculta = !!lineasOcultas[suc];
          var atenuada = f !== null && f !== idx;
          return {
            text: suc,
            fillStyle: oculta ? "#333" : COLORS[suc],
            strokeStyle: oculta ? "#333" : COLORS[suc],
            lineWidth: 0,
            pointStyle: "circle",
            datasetIndex: idx,
            hidden: oculta,
            fontColor: oculta ? "#444" : (atenuada ? "#4a4a4a" : "#aaa"),
            color: oculta ? "#444" : (atenuada ? "#4a4a4a" : "#aaa")
          };
        });
      }
    },
    onClick: function(e, item, legend) {
      if (!item) return;
      focusIdx = null;
      toggleSucursalLinea(SUCURSALES[item.datasetIndex]);
    },
    onHover: function(e, item, legend) {
      var chart = legend.chart;
      var idx = item ? item.datasetIndex : null;
      var nuevo = (idx !== null && chart.isDatasetVisible(idx)) ? idx : null;
      if (nuevo !== focusIdx) {
        focusIdx = nuevo;
        chart.update("none");
      }
      if (e && e.native) e.native.target.style.cursor = item ? "pointer" : "default";
    },
    onLeave: function(e, item, legend) {
      var chart = legend.chart;
      if (focusIdx !== null) {
        focusIdx = null;
        chart.update("none");
      }
      if (e && e.native) e.native.target.style.cursor = "default";
    }
  };

  if (charts.linea) charts.linea.destroy();
  charts.linea = new Chart(document.getElementById("chart-linea"), {
    type: "line",
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true,
      interaction: { mode: "index", intersect: false },
      onHover: function(event, activeElements, chart) {
        var nearest = null, minDist = 12;
        for (var i = 0; i < SUCURSALES.length; i++) {
          if (!chart.isDatasetVisible(i)) continue;
          var pts = chart.getDatasetMeta(i).data;
          if (!pts || !pts.length) continue;
          if (pts.length === 1) {
            var d0 = distanciaASegmento(event.x, event.y, pts[0].x, pts[0].y, pts[0].x, pts[0].y);
            if (d0 < minDist) { minDist = d0; nearest = i; }
            continue;
          }
          for (var j = 0; j < pts.length - 1; j++) {
            var d = distanciaASegmento(event.x, event.y, pts[j].x, pts[j].y, pts[j + 1].x, pts[j + 1].y);
            if (d < minDist) { minDist = d; nearest = i; }
          }
        }
        if (nearest !== focusIdx) {
          focusIdx = nearest;
          chart.update("none");
        }
      },
      plugins: { legend: legendBase, tooltip: tooltipBase },
      scales: scalesBase
    }
  });

  charts.linea.canvas.onmouseleave = function() {
    if (focusIdx !== null && charts.linea) {
      focusIdx = null;
      charts.linea.update("none");
    }
  };

  actualizarEstadoSucCards();

  var totPeriod = SUCURSALES.map(function(suc) {
    return fechas.reduce(function(a, f) { return a + sumField(f, suc, "totalIngresos"); }, 0);
  });
  renderParticipacion(totPeriod);
}

function renderParticipacion(totMes) {
  if (!totMes) {
    var dias = diasDeMes(mesOperativo());
    totMes = SUCURSALES.map(function(suc) {
      return dias.reduce(function(a, f) { return a + sumField(f, suc, "totalIngresos"); }, 0);
    });
  }
  var totalMes    = totMes.reduce(function(a, b) { return a + b; }, 0);
  var tooltipBase = { backgroundColor: "#1a1a1a", borderColor: "#2a2a2a", borderWidth: 1, titleColor: "#f0f0f0", bodyColor: "#888" };

  if (charts.donut) { charts.donut.destroy(); charts.donut = null; }

  if (viewParticipacion === "donut") {
    charts.donut = new Chart(document.getElementById("chart-donut"), {
      type: "doughnut",
      data: {
        labels: SUCURSALES,
        datasets: [{
          data: totMes,
          backgroundColor: SUCURSALES.map(function(s) { return COLORS[s]; }),
          borderColor: "#0a0a0a", borderWidth: 3, hoverOffset: 8
        }]
      },
      options: {
        cutout: "60%",
        responsive: true,
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              color: "#aaa", font: { size: 11, family: "Space Grotesk" }, boxWidth: 10, padding: 12,
              generateLabels: function() {
                return SUCURSALES.map(function(suc, i) {
                  var pct = totalMes > 0 ? (totMes[i] / totalMes * 100).toFixed(1) : "0.0";
                  return {
                    text: suc + "  " + pct + "%",
                    fillStyle: COLORS[suc], strokeStyle: COLORS[suc],
                    fontColor: "#aaa", color: "#aaa", index: i
                  };
                });
              }
            }
          },
          tooltip: {
            backgroundColor: "#1a1a1a", borderColor: "#2a2a2a", borderWidth: 1,
            callbacks: {
              label: function(ctx) {
                var pct = totalMes > 0 ? (ctx.raw / totalMes * 100).toFixed(1) : "0.0";
                return "  " + ctx.label + ": " + fmtFull(ctx.raw) + "  (" + pct + "%)";
              }
            }
          }
        }
      }
    });

  } else {
    charts.donut = new Chart(document.getElementById("chart-donut"), {
      type: "bar",
      data: {
        labels: SUCURSALES,
        datasets: [{
          label: "Acumulado mes",
          data: totMes,
          backgroundColor: SUCURSALES.map(function(s) { return COLORS[s] + "cc"; }),
          borderColor:     SUCURSALES.map(function(s) { return COLORS[s]; }),
          borderWidth: 1.5, borderRadius: 6, borderSkipped: false
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, tooltipBase, {
            callbacks: {
              label: function(ctx) {
                var pct = totalMes > 0 ? (ctx.raw / totalMes * 100).toFixed(1) : "0.0";
                return "  " + fmtFull(ctx.raw) + "  (" + pct + "%)";
              }
            }
          })
        },
        scales: {
          x: { ticks: { color: "#888", font: { size: 10, family: "Space Grotesk" } }, grid: { display: false } },
          y: { ticks: { color: "#555", font: { size: 10 }, callback: function(v) { return fmtM(v); } }, grid: { color: "#1f1f1f" } }
        }
      }
    });
  }
}

function initToggleParticipacion() {
  document.getElementById("toggle-participacion").addEventListener("click", function(e) {
    var btn = e.target.closest(".chart-view-btn");
    if (!btn) return;
    document.querySelectorAll("#toggle-participacion .chart-view-btn").forEach(function(b) { b.classList.remove("active"); });
    btn.classList.add("active");
    viewParticipacion = btn.getAttribute("data-val");
    renderParticipacion(null);
  });
}

// ===================== SECCIÓN: OBJETIVOS =====================
function calcDiasHabiles() {
  var hoy    = new Date();
  var anio   = hoy.getFullYear();
  var mes    = hoy.getMonth();
  var ultimo = new Date(anio, mes + 1, 0).getDate();
  var transcurridos = 0, restantes = 0, totales = 0;

  for (var d = 1; d <= ultimo; d++) {
    if (new Date(anio, mes, d).getDay() === 0) continue; // saltar domingos
    totales++;
    if (d <= hoy.getDate()) transcurridos++;
    else                    restantes++;
  }
  return { transcurridos: transcurridos, restantes: restantes, totales: totales };
}

function renderObjetivos(obj) {
  var mes = objetivosMesViendo || mesOperativo();
  if (!obj) obj = todosObjetivos[mes] || Object.assign({}, OBJETIVOS_DEFAULT);
  var esActual = mes === mesOperativo();

  // Actualizar label del mes
  var mesN    = parseInt(mes.slice(5, 7));
  var nombres = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  var labelEl = document.getElementById("obj-mes-label");
  if (labelEl) labelEl.textContent = nombres[mesN] + " " + mes.slice(0, 4);

  // Deshabilitar botón "siguiente" si ya estamos en el mes actual
  var btnNext = document.getElementById("obj-mes-next");
  if (btnNext) btnNext.disabled = esActual;

  var dias  = diasDeMes(mes);
  var habil = calcDiasHabiles();
  var cont  = document.getElementById("obj-cards");
  cont.innerHTML = "";
  cont.classList.toggle("obj-list-view", objetivosView === "list");
  var sucursalFiltro = document.getElementById("obj-sucursal-filtro").value;

  // Para meses pasados: habil refiere al mes viendo, no al actual
  var habilMes = esActual ? habil : (function() {
    var anio = parseInt(mes.slice(0,4)), mesN2 = parseInt(mes.slice(5,7)) - 1;
    var ultimo = new Date(anio, mesN2 + 1, 0).getDate();
    var tot = 0;
    for (var d = 1; d <= ultimo; d++) {
      if (new Date(anio, mesN2, d).getDay() !== 0) tot++;
    }
    return { transcurridos: tot, restantes: 0, totales: tot };
  })();

  // Card global
  var acumTotal = 0, metaTotal = 0;
  SUCURSALES.forEach(function(suc) {
    acumTotal += dias.reduce(function(a, f) { return a + sumField(f, suc, "totalIngresos"); }, 0);
    metaTotal += obj[suc] || 0;
  });
  var pctTotal       = metaTotal > 0 ? Math.min((acumTotal / metaTotal) * 100, 100) : 0;
  var pctRealGlobal  = metaTotal > 0 ? ((acumTotal / metaTotal) * 100).toFixed(1) : "0.0";
  var faltaTotal     = Math.max(metaTotal - acumTotal, 0);
  var barColorGlobal = pctTotal >= 80 ? "var(--green)" : pctTotal >= 50 ? "#f0a500" : "var(--red)";
  var promReqGlobal  = (habilMes.restantes > 0 && faltaTotal > 0) ? faltaTotal / habilMes.restantes : 0;
  var promRealGlobal = habilMes.transcurridos > 0 ? acumTotal / habilMes.transcurridos : 0;

  var globalSubHtml;
  if (acumTotal >= metaTotal && metaTotal > 0) {
    globalSubHtml = '<span style="color:var(--green);font-weight:700">✓ Objetivo global alcanzado</span>';
  } else if (!esActual) {
    globalSubHtml = '<span style="color:#f0a500;font-weight:600">📈 En progreso · ' +
      fmtFull(acumTotal) + ' de ' + fmtFull(metaTotal) + '</span>';
  } else {
    globalSubHtml = '<span>Promedio req. <strong style="color:' + barColorGlobal + '">' + fmtFull(Math.ceil(promReqGlobal)) + '/día</strong> · ' +
      habilMes.restantes + ' días hábiles restantes · Prom. real: ' + fmtM(Math.round(promRealGlobal)) + '/día</span>';
  }

  var globalCard = document.createElement("div");
  globalCard.className = "obj-global-card";
  globalCard.innerHTML =
    '<div class="obj-global-top">' +
      '<div>' +
        '<div class="obj-global-label">Objetivo global — ' + nombres[mesN] + ' ' + mes.slice(0,4) + '</div>' +
        '<div class="obj-global-vals">' +
          '<span class="obj-global-acum">' + fmtFull(acumTotal) + '</span>' +
          '<span class="obj-global-sep">/</span>' +
          '<span class="obj-global-meta">' + fmtFull(metaTotal) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="obj-global-pct" style="color:' + barColorGlobal + '">' + pctRealGlobal + '%</div>' +
    '</div>' +
    '<div class="obj-bar-bg" style="height:8px;margin:10px 0 6px">' +
      '<div class="obj-bar-fill" style="width:' + pctTotal + '%;background:' + barColorGlobal + ';height:8px;border-radius:4px"></div>' +
    '</div>' +
    '<div class="obj-global-sub">' + globalSubHtml + '</div>';
  cont.appendChild(globalCard);

  // Cards por sucursal
  SUCURSALES.forEach(function(suc) {
    if (sucursalFiltro && sucursalFiltro !== suc) return;
    var acum     = dias.reduce(function(a, f) { return a + sumField(f, suc, "totalIngresos"); }, 0);
    var meta     = obj[suc] || 0;
    var falta    = Math.max(meta - acum, 0);
    var pct      = meta > 0 ? Math.min((acum / meta) * 100, 100) : 0;
    var pctReal  = meta > 0 ? ((acum / meta) * 100).toFixed(1) : "0.0";
    var barColor = pct >= 80 ? "var(--green)" : pct >= 50 ? "#f0a500" : "var(--red)";
    var promReq  = (habilMes.restantes > 0 && falta > 0) ? falta / habilMes.restantes : 0;
    var promReal = habilMes.transcurridos > 0 ? acum / habilMes.transcurridos : 0;
    var yaAlcanzo = acum >= meta && meta > 0;

    var promHtml;
    if (yaAlcanzo) {
      promHtml = '<div class="obj-prom-row obj-prom-ok">✓ Objetivo alcanzado</div>';
    } else if (!esActual) {
      promHtml = '<div class="obj-prom-row" style="border-color:var(--red-dim);background:var(--red-dim)">' +
        '<span class="obj-prom-label" style="color:var(--muted2)">Faltan</span>' +
        '<span class="obj-prom-val" style="color:#f0a500">−' + fmtFull(falta) + '</span>' +
        '</div>';
    } else if (habilMes.restantes === 0) {
      promHtml = '<div class="obj-prom-row obj-prom-warn">Sin días hábiles restantes</div>';
    } else {
      var promColor = promReq <= promReal ? "var(--green)" : promReq <= promReal * 1.3 ? "#f0a500" : "var(--red)";
      promHtml =
        '<div class="obj-prom-row">' +
          '<span class="obj-prom-label">Prom. requerido</span>' +
          '<span class="obj-prom-val" style="color:' + promColor + '">' + fmtFull(Math.ceil(promReq)) + '/día</span>' +
        '</div>' +
        '<div class="obj-prom-sub">' +
          '<span>Prom. real: ' + fmtM(Math.round(promReal)) + '/día</span>' +
        '</div>';
    }

    var card = document.createElement("div");
    card.className = "obj-card";
    card.setAttribute("data-suc", suc);
    var comprasFacturas = allFacturas.reduce(function(total, factura) {
      return total + (factura.sucursal === suc && factura.fecha && factura.fecha.slice(0, 7) === mes ? Number(factura.monto) || 0 : 0);
    }, 0);
    // Egresos de efectivo del mes (movimientos de caja), excepto la categoría "retiro"
    var comprasEgresos = dias.reduce(function(total, fecha) {
      return total + RUBROS_EG.reduce(function(sub, rubro) {
        return rubro.id === "retiro" ? sub : sub + sumRubro(fecha, suc, "egresos", rubro.id);
      }, 0);
    }, 0);
    var totalCompras = comprasFacturas + comprasEgresos;
    var totalMerma = dias.reduce(function(total, fecha) {
      return total + getMermaRegs(fecha, suc).reduce(function(subtotal, reg) { return subtotal + (reg.totalMerma || 0); }, 0);
    }, 0);
    var empleadosSucursal = allEmpleados.filter(function(emp) { return emp.sucursal === suc; });
    var sueldoBaseSucursal = empleadosSucursal.reduce(function(total, emp) { return total + (Number(emp.sueldoBase) || 0); }, 0);
    card.innerHTML =
      '<div class="obj-top">' +
        '<span class="obj-suc-name">' + suc + '</span>' +
        '<span class="obj-pct" style="color:' + barColor + '">' + pctReal + '%</span>' +
      '</div>' +
      '<div class="obj-bar-bg"><div class="obj-bar-fill" style="width:' + pct + '%;background:' + barColor + '"></div></div>' +
      '<div class="obj-nums">' +
        '<span class="obj-acum">' + fmtFull(acum) + '</span>' +
        '<span class="obj-meta">Obj: ' + fmtFull(meta) + '</span>' +
      '</div>' +
      promHtml +
      '<div class="obj-sucursal-resumen">' +
        '<div class="obj-res-item"><span>Ventas del mes</span><strong>' + fmtM(acum) + '</strong></div>' +
        '<div class="obj-res-item" title="Facturas: ' + fmtFull(comprasFacturas) + ' · Egresos efectivo: ' + fmtFull(comprasEgresos) + '"><span>Compras del mes</span><strong>' + fmtM(totalCompras) + '</strong></div>' +
        '<div class="obj-res-item"><span>Empleados</span><strong>' + empleadosSucursal.length + '</strong></div>' +
        '<div class="obj-res-item"><span>Merma del mes</span><strong>' + fmtM(totalMerma) + '</strong></div>' +
        '<div class="obj-res-item"><span>Sueldo base</span><strong>' + fmtM(sueldoBaseSucursal) + '</strong></div>' +
      '</div>';
    cont.appendChild(card);
  });
}

function initObjetivosModal() {
  objetivosMesViendo = mesActual();

  var btnEdit   = document.getElementById("btn-edit-obj");
  var modal     = document.getElementById("obj-modal");
  var btnCancel = document.getElementById("btn-cancel-obj");
  var btnSave   = document.getElementById("btn-save-obj");
  var fields    = document.getElementById("obj-fields");

  document.getElementById("obj-sucursal-filtro").addEventListener("change", renderObjetivos);
  document.getElementById("obj-view-toggle").addEventListener("click", function(e) {
    var button = e.target.closest("button[data-view]");
    if (!button) return;
    objetivosView = button.getAttribute("data-view");
    document.querySelectorAll("#obj-view-toggle button").forEach(function(item) { item.classList.toggle("active", item === button); });
    renderObjetivos();
  });

  document.getElementById("obj-mes-prev").addEventListener("click", function() {
    objetivosMesViendo = sumarMes(objetivosMesViendo, -1);
    renderObjetivos();
  });
  document.getElementById("obj-mes-next").addEventListener("click", function() {
    objetivosMesViendo = sumarMes(objetivosMesViendo, +1);
    renderObjetivos();
  });

  btnEdit.addEventListener("click", function() {
    pedirClaveAdmin().then(function(ok) {
      if (!ok) { alert("Clave incorrecta."); return; }
      var mes = objetivosMesViendo || mesOperativo();
      var obj = todosObjetivos[mes] || Object.assign({}, OBJETIVOS_DEFAULT);
      fields.innerHTML = "";
      SUCURSALES.forEach(function(suc) {
        var row = document.createElement("div");
        row.className = "obj-field-row";
        row.innerHTML =
          '<label>' + suc + '</label>' +
          '<div class="obj-input-wrap">' +
            '<span class="obj-prefix">$</span>' +
            '<input type="number" id="obj-inp-' + suc + '" value="' + (obj[suc] || 0) + '" min="0" step="100000">' +
          '</div>';
        fields.appendChild(row);
      });
      modal.classList.remove("hidden");
    });
  });

  btnCancel.addEventListener("click", function() { modal.classList.add("hidden"); });

  btnSave.addEventListener("click", function() {
    var mes = objetivosMesViendo || mesOperativo();
    var obj = {};
    SUCURSALES.forEach(function(suc) {
      obj[suc] = parseFloat(document.getElementById("obj-inp-" + suc).value) || 0;
    });
    btnSave.disabled    = true;
    btnSave.textContent = "Guardando...";
    firebase.database().ref("config/objetivos/" + mes).set(obj)
      .then(function() { modal.classList.add("hidden"); })
      .catch(function(e) { alert("Error al guardar objetivos: " + e.message); })
      .finally(function() { btnSave.disabled = false; btnSave.textContent = "Guardar"; });
  });
}

// ===================== SECCIÓN: FACTURAS =====================
function semanasDelMes(mes) {
  var anio   = parseInt(mes.slice(0, 4));
  var mesN   = parseInt(mes.slice(5, 7)) - 1;
  var primer = new Date(anio, mesN, 1);
  var ultimo = new Date(anio, mesN + 1, 0);
  var semanas = [], sem = 1;
  var d = new Date(primer);

  while (d <= ultimo) {
    var desde = localDateStr(d);
    var fin   = new Date(d);
    fin.setDate(fin.getDate() + (6 - fin.getDay()));
    if (fin > ultimo) fin = new Date(ultimo);
    semanas.push({ label: "SEM " + sem, desde: desde, hasta: localDateStr(fin) });
    sem++;
    d = new Date(fin);
    d.setDate(d.getDate() + 1);
  }
  return semanas;
}

function renderFacturas() {
  var mes     = facturasMesViendo;
  var mesN    = parseInt(mes.slice(5, 7));
  var nombres = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  document.getElementById("fact-mes-label").textContent = nombres[mesN] + " " + mes.slice(0, 4);

  var semanas  = semanasDelMes(mes);
  var del_mes  = (allFacturas || []).filter(function(f) { return f.fecha && f.fecha.slice(0, 7) === mes; });
  del_mes.sort(function(a, b) { return b.fecha.localeCompare(a.fecha); });
  renderTopFacturas(del_mes);
  var totalFacturadoMes = del_mes.reduce(function(total, factura) { return total + (Number(factura.monto) || 0); }, 0);
  document.getElementById("fact-kpis").innerHTML =
    '<div class="global-card"><div class="gc-label">Facturado del mes</div><div class="gc-val green">' + fmtFull(totalFacturadoMes) + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Facturas del mes</div><div class="gc-val">' + del_mes.length + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Promedio por factura</div><div class="gc-val">' + fmtFull(del_mes.length ? totalFacturadoMes / del_mes.length : 0) + '</div></div>';

  // Resumen semanas × sucursal
  var thead = document.getElementById("fact-resumen-thead");
  var tbody = document.getElementById("fact-resumen-tbody");
  thead.innerHTML = "<tr><th>Sucursal</th>" + semanas.map(function(s) { return "<th>" + s.label + "</th>"; }).join("") + "<th>Total</th></tr>";

  var totSem    = semanas.map(function() { return 0; });
  var totGlobal = 0;
  tbody.innerHTML = "";

  SUCURSALES.forEach(function(suc) {
    var c      = COLORS[suc];
    var rowTot = 0;
    var celdas = semanas.map(function(s, i) {
      var sum = del_mes.filter(function(f) {
        return f.sucursal === suc && f.fecha >= s.desde && f.fecha <= s.hasta;
      }).reduce(function(a, f) { return a + (f.monto || 0); }, 0);
      totSem[i] += sum;
      rowTot    += sum;
      totGlobal += sum;
      return "<td class='fact-td-num'>" + (sum ? fmtFull(sum) : "<span class='fact-empty'>—</span>") + "</td>";
    });
    var tr = document.createElement("tr");
    tr.innerHTML =
      "<td><span class='fact-suc-badge' style='color:" + c + "'>" + suc + "</span></td>" +
      celdas.join("") +
      "<td class='fact-td-tot'>" + (rowTot ? fmtFull(rowTot) : "—") + "</td>";
    tbody.appendChild(tr);
  });

  var trTot = document.createElement("tr");
  trTot.className = "fact-row-total";
  trTot.innerHTML =
    "<td>TOTAL</td>" +
    totSem.map(function(t) { return "<td class='fact-td-num'>" + (t ? fmtFull(t) : "—") + "</td>"; }).join("") +
    "<td class='fact-td-tot'>" + (totGlobal ? fmtFull(totGlobal) : "—") + "</td>";
  tbody.appendChild(trTot);

  // Lista detallada con filtros (siempre dentro del mes seleccionado)
  var filtroSuc    = (document.getElementById("filtro-sucursal")    || {}).value || "";
  var filtroProv   = ((document.getElementById("filtro-proveedor")  || {}).value || "").trim().toLowerCase();
  var filtroDesde  = (document.getElementById("filtro-fecha-desde") || {}).value || "";
  var filtroHasta  = (document.getElementById("filtro-fecha-hasta") || {}).value || "";

  var listaTbody = document.getElementById("fact-lista-tbody");
  listaTbody.innerHTML = "";

  var filtradas = del_mes.filter(function(f) {
    if (filtroSuc  && f.sucursal !== filtroSuc) return false;
    if (filtroProv && !(f.proveedor || "").toLowerCase().includes(filtroProv)) return false;
    if (filtroDesde && f.fecha < filtroDesde) return false;
    if (filtroHasta && f.fecha > filtroHasta) return false;
    return true;
  });

  if (!filtradas.length) {
    listaTbody.innerHTML = "<tr><td colspan='6' class='fact-empty-row'>" +
      (del_mes.length ? "Sin facturas para los filtros aplicados en este mes." : "Sin facturas para este mes.") +
      "</td></tr>";
    return;
  }

  filtradas.forEach(function(f) {
    var c  = COLORS[f.sucursal] || "#888";
    var tr = document.createElement("tr");
    tr.innerHTML =
      "<td><span class='fact-suc-badge' style='color:" + c + "'>" + f.sucursal + "</span></td>" +
      "<td class='fact-td-prov'>"  + esc(f.proveedor || "—") + "</td>" +
      "<td class='fact-td-num'>"   + esc(f.numero    || "—") + "</td>" +
      "<td class='fact-td-fecha'>" + fechaDDMMAAAA(f.fecha) + "</td>" +
      "<td class='fact-td-monto'>" + fmtFull(f.monto || 0) + "</td>" +
      "<td><button class='fact-btn-del' data-id='" + f._id + "'>✕</button></td>";
    listaTbody.appendChild(tr);
  });

  listaTbody.querySelectorAll(".fact-btn-del").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var id = btn.getAttribute("data-id");
      pedirClaveAdmin().then(function(ok) {
        if (!ok) { alert("Clave incorrecta."); return; }
        return UI.confirm("¿Eliminar esta factura?", { danger: true }).then(function(conf) {
          if (!conf) return;
          return firebase.database().ref("facturas/" + id).remove().then(function() {
            if (window.VVCore) VVCore.audit("factura.eliminar", id);
            UI.toast("Factura eliminada.", "warn");
          });
        });
      });
    });
  });
}

function renderTopFacturas(facturas) {
  if (!window.Chart) return;
  var lookup = buildProvLookup();
  var totales = {};
  facturas.forEach(function(f) {
    var id = f.proveedor ? lookup[f.proveedor.toLowerCase()] : null;
    var proveedor = allProveedores.find(function(item) { return item._id === id; });
    var nombre = proveedor ? proveedor.nombre : (f.proveedor || "Sin proveedor");
    if (!totales[nombre]) totales[nombre] = { monto: 0, cantidad: 0 };
    totales[nombre].monto += Number(f.monto) || 0;
    totales[nombre].cantidad++;
  });
  var ordenMonto = Object.keys(totales).sort(function(a, b) { return totales[b].monto - totales[a].monto; }).slice(0, 5);
  var ordenCantidad = Object.keys(totales).sort(function(a, b) { return totales[b].cantidad - totales[a].cantidad; }).slice(0, 5);
  ["facturasMonto", "facturasCantidad"].forEach(function(key) {
    if (charts[key]) charts[key].destroy();
  });
  charts.facturasMonto = new Chart(document.getElementById("chart-facturas-monto"), {
    type: "bar",
    data: { labels: ordenMonto, datasets: [{ data: ordenMonto.map(function(n) { return totales[n].monto; }), backgroundColor: "#00e676aa", borderRadius: 4 }] },
    options: { indexAxis: "y", responsive: true, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function(ctx) { return fmtFull(ctx.raw); } } } }, scales: { x: { ticks: { color: "#888", callback: function(v) { return fmtM(v); } }, grid: { color: "#252525" } }, y: { ticks: { color: "#aaa" }, grid: { display: false } } } }
  });
  charts.facturasCantidad = new Chart(document.getElementById("chart-facturas-cantidad"), {
    type: "bar",
    data: { labels: ordenCantidad, datasets: [{ data: ordenCantidad.map(function(n) { return totales[n].cantidad; }), backgroundColor: "#4da6ffbb", borderRadius: 4 }] },
    options: {
      indexAxis: "y",
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: function(ctx) { return ctx.raw + " facturas"; } } }
      },
      scales: {
        x: { ticks: { color: "#888", precision: 0 }, grid: { color: "#252525" } },
        y: { ticks: { color: "#aaa" }, grid: { display: false } }
      }
    }
  });
}

function syncFactMedio() {
  var sel = document.getElementById("fact-medioPago");
  var wrap = document.getElementById("fact-diasCheque-wrap");
  var dias = document.getElementById("fact-diasCheque");
  if (!sel || !wrap || !dias) return;
  wrap.style.display = sel.value === "cheque" ? "" : "none";
  if (sel.value !== "cheque") dias.value = "";
}

function guardarFactura() {
  var suc    = document.getElementById("fact-sucursal").value;
  var prov   = document.getElementById("fact-proveedor").value.trim();
  var numero = document.getElementById("fact-numero").value.trim();
  var fecha  = document.getElementById("fact-fecha").value;
  var montoParsed = window.VVCore ? VVCore.parseAmount(document.getElementById("fact-monto").value) : { ok: true, value: parseFloat(document.getElementById("fact-monto").value) || 0, error: "" };
  var monto  = montoParsed.value;

  if (!suc)   { alert("Seleccioná una sucursal."); return; }
  if (!prov)  { alert("Ingresá el proveedor."); return; }
  if (!fecha) { alert("Ingresá la fecha."); return; }
  if (!montoParsed.ok || !monto) { alert(montoParsed.error || "Ingresá el monto."); return; }

  var btn = document.getElementById("btn-guardar-fact");
  btn.disabled    = true;
  btn.textContent = "Verificando...";

  pedirClaveAdmin().then(function(ok) {
    if (!ok) {
      alert("Clave incorrecta. No se guardó la factura.");
      btn.disabled    = false;
      btn.textContent = "+ Cargar Factura";
      return;
    }
    btn.textContent = "Guardando...";
    var extra = {};
    var provId = buildProvLookup()[prov.toLowerCase()] || null;
    if (provId) extra.proveedorId = provId;
    var medio = document.getElementById("fact-medioPago").value;
    if (medio) extra.medioPago = medio;
    if (medio === "cheque") {
      var dias = parseInt(document.getElementById("fact-diasCheque").value, 10);
      if (!isNaN(dias) && dias >= 0) extra.diasCheque = dias;
    }
    var writes = [Promise.resolve(firebase.database().ref("facturas").push(Object.assign({
      sucursal: suc, proveedor: prov, numero: numero,
      fecha: fecha, monto: monto, timestamp: Date.now()
    }, extra)))];
    if (medio && provId) {
      var fichaUpdate = {
        ["ficha/mediosPago/" + medio]: true,
        "ficha/actualizadoEn": Date.now()
      };
      if (extra.diasCheque !== undefined) fichaUpdate["ficha/diasCheque"] = extra.diasCheque;
      writes.push(Promise.resolve(firebase.database().ref("config/proveedores/" + provId).update(fichaUpdate)));
    }
    Promise.all(writes)
    .then(function() {
      if (window.VVCore) VVCore.audit("factura.crear", suc + " · " + prov + " · " + fmtFull(monto));
      UI.toast("Factura guardada.", "ok");
      document.getElementById("fact-sucursal").value  = "";
      document.getElementById("fact-proveedor").value = "";
      document.getElementById("fact-numero").value    = "";
      document.getElementById("fact-fecha").value     = today();
      document.getElementById("fact-monto").value     = "";
      document.getElementById("fact-medioPago").value = "";
      document.getElementById("fact-diasCheque").value = "";
      syncFactMedio();
    })
    .catch(function(e) { alert("Error al guardar: " + e.message); })
    .finally(function() { btn.disabled = false; btn.textContent = "+ Cargar Factura"; });
  });
}

function exportarFacturasCSV() {
  var mes   = facturasMesViendo;
  var lista = (allFacturas || []).filter(function(f) { return f.fecha && f.fecha.slice(0, 7) === mes; });
  if (!lista.length) { alert("No hay facturas para exportar en este mes."); return; }
  lista.sort(function(a, b) { return a.fecha.localeCompare(b.fecha); });

  var csv = "Sucursal,Proveedor,N° Factura,Fecha,Monto\n";
  lista.forEach(function(f) {
    csv += [
      f.sucursal,
      '"' + (f.proveedor || "").replace(/"/g, '""') + '"',
      '"' + (f.numero    || "") + '"',
      f.fecha ? f.fecha.split("-").reverse().join("/") : "",
      f.monto || 0
    ].join(",") + "\n";
  });

  var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement("a");
  a.href     = url;
  a.download = "facturas-" + mes + ".csv";
  a.click();
  URL.revokeObjectURL(url);
}

function initFacturas() {
  facturasMesViendo = mesActual();
  document.getElementById("fact-fecha").value = today();
  var selMedio  = document.getElementById("fact-medioPago");
  var diasInput = document.getElementById("fact-diasCheque");
  var medioManual = false;
  function cargarFichaFactura() {
    medioManual = false;
    var prov = document.getElementById("fact-proveedor").value.trim().toLowerCase();
    var pid = buildProvLookup()[prov];
    var p = pid ? allProveedores.find(function(x) { return x._id === pid; }) : null;
    var mp = p && p.ficha && p.ficha.mediosPago ? p.ficha.mediosPago : {};
    var activos = PROV_FICHA_MEDIOS.filter(function(k) { return mp[k] === true; });
    var elegido = "";
    if (activos.length === 1) elegido = activos[0];
    else if (activos.length > 1) {
      var reciente = (allFacturas || []).filter(function(f) {
        return activos.indexOf(f.medioPago) >= 0 &&
          (f.proveedorId === pid || String(f.proveedor || "").toLowerCase() === prov);
      }).sort(function(a, b) { return String(b.fecha || "").localeCompare(String(a.fecha || "")); })[0];
      elegido = reciente ? reciente.medioPago : activos[0];
    }
    selMedio.value = elegido;
    diasInput.value = mp.cheque === true && p.ficha.diasCheque != null ? p.ficha.diasCheque : "";
    syncFactMedio();
  }
  document.getElementById("fact-proveedor").addEventListener("change", cargarFichaFactura);
  document.getElementById("fact-proveedor").addEventListener("input", function() {
    if (!medioManual && buildProvLookup()[this.value.trim().toLowerCase()]) cargarFichaFactura();
  });
  selMedio.addEventListener("change", function() { medioManual = true; syncFactMedio(); });
  syncFactMedio();

  document.getElementById("btn-guardar-fact").addEventListener("click", guardarFactura);
  document.getElementById("btn-export-facturas").addEventListener("click", exportarFacturasCSV);
  document.getElementById("btn-ver-proveedores").addEventListener("click", function() { goToSection("proveedores"); });

  document.getElementById("filtro-sucursal").addEventListener("change", renderFacturas);
  document.getElementById("filtro-proveedor").addEventListener("input", renderFacturas);
  document.getElementById("filtro-fecha-desde").addEventListener("change", renderFacturas);
  document.getElementById("filtro-fecha-hasta").addEventListener("change", renderFacturas);
  document.getElementById("btn-limpiar-filtros").addEventListener("click", function() {
    document.getElementById("filtro-sucursal").value    = "";
    document.getElementById("filtro-proveedor").value   = "";
    document.getElementById("filtro-fecha-desde").value = "";
    document.getElementById("filtro-fecha-hasta").value = "";
    renderFacturas();
  });
  document.getElementById("fact-mes-prev").addEventListener("click", function() {
    facturasMesViendo = sumarMes(facturasMesViendo, -1);
    renderFacturas();
  });
  document.getElementById("fact-mes-next").addEventListener("click", function() {
    facturasMesViendo = sumarMes(facturasMesViendo, +1);
    renderFacturas();
  });
}

// ===================== SECCIÓN: EGRESOS =====================
function showEgresoDetail(suc, rubroId, fechas) {
  var modal    = document.getElementById("egreso-detail-modal");
  var titleEl  = document.getElementById("egreso-detail-title");
  var bodyEl   = document.getElementById("egreso-detail-body");
  var closeBtn = document.getElementById("egreso-detail-close");
  if (!modal) return;

  var rubroLabel = (RUBROS_EG.find(function(r) { return r.id === rubroId; }) || {}).label || rubroId;
  titleEl.textContent = suc + " · " + rubroLabel;

  var registros = [];
  fechas.forEach(function(fecha) {
    getRegs(fecha, suc).forEach(function(r) {
      if ((r.tipo === "movimientos" || !r.tipo) && r.egresos && r.egresos[rubroId]) {
        registros.push({ fecha: fecha, monto: r.egresos[rubroId], nota: r.nota || "", timestamp: r.timestamp || 0 });
      }
    });
  });
  registros.sort(function(a, b) { return b.timestamp - a.timestamp; });

  if (!registros.length) {
    bodyEl.innerHTML = '<div class="empty-st" style="padding:20px 0">Sin registros para este rubro en el período.</div>';
  } else {
    var total = registros.reduce(function(a, r) { return a + r.monto; }, 0);
    var rows  = registros.map(function(r) {
      var hora = r.timestamp ? new Date(r.timestamp).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false }) : "—";
      return '<tr style="border-bottom:1px solid var(--border)">' +
        '<td style="padding:7px 6px">' + r.fecha.split("-").reverse().join("/") + '</td>' +
        '<td style="padding:7px 6px;color:var(--muted);font-size:.78rem">' + hora + '</td>' +
        '<td style="padding:7px 6px;color:var(--muted)">' + esc(r.nota || '—') + '</td>' +
        '<td style="padding:7px 6px;text-align:right;color:var(--red);font-weight:600">' + fmtFull(r.monto) + '</td>' +
        '</tr>';
    }).join("");
    bodyEl.innerHTML =
      '<table style="width:100%;border-collapse:collapse;font-size:.82rem">' +
        '<thead><tr style="color:var(--muted);border-bottom:2px solid var(--border)">' +
          '<th style="text-align:left;padding:6px">Fecha</th>' +
          '<th style="text-align:left;padding:6px">Hora</th>' +
          '<th style="text-align:left;padding:6px">Nota</th>' +
          '<th style="text-align:right;padding:6px">Monto</th>' +
        '</tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
        '<tfoot><tr style="border-top:2px solid var(--border);font-weight:700">' +
          '<td colspan="3" style="padding:8px 6px">Total</td>' +
          '<td style="text-align:right;padding:8px 6px;color:var(--red)">' + fmtFull(total) + '</td>' +
        '</tr></tfoot>' +
      '</table>';
  }

  modal.classList.remove("hidden");
  closeBtn.onclick = function() { modal.classList.add("hidden"); };
  modal.onclick = function(e) { if (e.target === modal) modal.classList.add("hidden"); };
}

function renderEgresos(period) {
  if (period) periodEgresos = period;
  period = periodEgresos;
  var fechas  = fechasDePeriodo(period, document.getElementById("egresos-desde").value, document.getElementById("egresos-hasta").value);
  var filtroSuc = document.getElementById("egresos-sucursal").value;
  var sucursales = filtroSuc ? [filtroSuc] : SUCURSALES;
  var totales = {};
  RUBROS_EG.forEach(function(r) { totales[r.id] = 0; });

  fechas.forEach(function(f) {
    sucursales.forEach(function(suc) {
      RUBROS_EG.forEach(function(r) {
        totales[r.id] += sumRubro(f, suc, "egresos", r.id);
      });
    });
  });

  var labels = RUBROS_EG.map(function(r) { return r.label; });
  var data   = RUBROS_EG.map(function(r) { return totales[r.id]; });
  var colors = ["#ff6b6b", "#f0a500", "#4da6ff", "#c084fc", "#888"];
  var totalEgresosPeriodo = data.reduce(function(total, monto) { return total + monto; }, 0);
  var categoriaPrincipal = labels[data.indexOf(Math.max.apply(null, data))] || "—";
  document.getElementById("egresos-kpis").innerHTML =
    '<div class="global-card"><div class="gc-label">Egresos del período</div><div class="gc-val red">' + fmtFull(totalEgresosPeriodo) + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Promedio diario</div><div class="gc-val">' + fmtFull(fechas.length ? totalEgresosPeriodo / fechas.length : 0) + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Mayor categoría</div><div class="gc-val">' + (totalEgresosPeriodo ? categoriaPrincipal : '—') + '</div></div>';

  if (charts.egresosDonut) charts.egresosDonut.destroy();
  var periodoLabel = period === "custom" ? "Período personalizado" : period === "mes" ? "Mes actual" : period === "anterior" ? "Mes anterior" : period === "hoy" ? "Hoy" : "Últimos " + (period === "semana" ? 7 : period) + " días";
  document.querySelector("#section-egresos .chart-subtitle").textContent = "Distribución · " + (filtroSuc || "todas las sucursales") + " · " + periodoLabel;
  charts.egresosDonut = new Chart(document.getElementById("chart-egresos-donut"), {
    type: "doughnut",
    data: { labels: labels, datasets: [{ data: data, backgroundColor: colors, borderColor: "#111", borderWidth: 2, hoverOffset: 5 }] },
    options: {
      cutout: "72%",
      responsive: true,
      plugins: {
        legend: { position: chartLegendPosition("right"), labels: { color: "#888", font: { size: window.innerWidth < 768 ? 9 : 10, family: "Space Grotesk" }, boxWidth: 8, padding: 8, usePointStyle: true } },
        tooltip: { backgroundColor: "#1a1a1a", callbacks: {
          label: function(ctx) {
            var t = ctx.dataset.data.reduce(function(a, b) { return a + b; }, 0);
            return "  " + ctx.label + ": " + fmtM(ctx.raw) + " (" + (t > 0 ? (ctx.raw / t * 100).toFixed(1) : 0) + "%)";
          }
        }}
      }
    }
  });

  var cont = document.getElementById("egresos-detalle");
  cont.innerHTML = "";
  sucursales.forEach(function(suc) {
    var suctot = fechas.reduce(function(a, f) { return a + sumField(f, suc, "totalEgresos"); }, 0);
    if (!suctot) return;
    var card = document.createElement("div");
    card.className = "detalle-suc-card";
    var html = '<div class="detalle-suc-title">' + suc + '</div>';
    RUBROS_EG.forEach(function(r) {
      var val = fechas.reduce(function(a, f) { return a + sumRubro(f, suc, "egresos", r.id); }, 0);
      if (!val) return;
      var pct = suctot > 0 ? (val / suctot * 100) : 0;
      html +=
        '<div class="detalle-row" data-suc="' + suc + '" data-rubro="' + r.id + '" style="cursor:pointer" title="Ver detalle · ' + r.label + '">' +
          '<span class="detalle-row-label">' + r.label + '</span>' +
          '<div class="detalle-row-right">' +
            '<div class="detalle-mini-bar-bg"><div class="detalle-mini-bar-fill" style="width:' + pct + '%;background:var(--red)"></div></div>' +
            '<span class="detalle-row-val">' + fmtM(val) + '</span>' +
          '</div>' +
        '</div>';
    });
    card.innerHTML = html;
    // Capture fechas in closure for click handler
    (function(f) {
      card.addEventListener("click", function(e) {
        var row = e.target.closest(".detalle-row[data-suc]");
        if (!row) return;
        showEgresoDetail(row.getAttribute("data-suc"), row.getAttribute("data-rubro"), f);
      });
    })(fechas.slice());
    cont.appendChild(card);
  });
  if (!cont.children.length) cont.innerHTML = '<div class="empty-st">Sin egresos para los filtros seleccionados.</div>';
}

function initToggleEgresos() {
  initReportFilter("egresos-filtros", "egresos", periodEgresos, function(period) {
    periodEgresos = period;
    renderEgresos(period);
  });
}

// ===================== SECCIÓN: MERMA =====================
function renderMerma() {
  var fechasMes = fechasDePeriodo(periodMerma, document.getElementById("merma-desde").value, document.getElementById("merma-hasta").value);
  var filtroSuc = document.getElementById("merma-sucursal").value;
  var sucursales = filtroSuc ? [filtroSuc] : SUCURSALES;
  var strip     = document.getElementById("merma-global-strip");
  var detCont   = document.getElementById("merma-detalle");
  strip.innerHTML   = "";
  detCont.innerHTML = "";

  var totalGlobal    = 0;

  var totalesPorSuc = {};
  SUCURSALES.forEach(function(suc) { totalesPorSuc[suc] = 0; });

  fechasMes.forEach(function(f) {
    sucursales.forEach(function(suc) {
      getMermaRegs(f, suc).forEach(function(r) {
        var t = r.totalMerma || 0;
        totalGlobal        += t;
        totalesPorSuc[suc] += t;
      });
    });
  });

  // Strip global
  var stripHtml =
    '<div class="merma-strip-card merma-strip-total">' +
      '<div class="ms-label">Total período</div>' +
      '<div class="ms-val">' + fmtM(totalGlobal) + '</div>' +
    '</div>';
  sucursales.forEach(function(suc) {
    var pct = totalGlobal > 0 ? (totalesPorSuc[suc] / totalGlobal * 100).toFixed(1) : "0.0";
    stripHtml +=
      '<div class="merma-strip-card">' +
        '<div class="ms-suc" style="color:' + COLORS[suc] + '">' + suc + '</div>' +
        '<div class="ms-val">' + fmtM(totalesPorSuc[suc]) + '</div>' +
        '<div class="ms-pct">' + pct + '%</div>' +
      '</div>';
  });
  strip.innerHTML = stripHtml;

  if (!totalGlobal) {
    detCont.innerHTML = '<div class="empty-st" style="padding:40px 0">Sin registros de merma este mes.</div>';
    return;
  }

  sucursales.forEach(function(suc) {
    if (!totalesPorSuc[suc]) return;
    var itemsAgrup = {};

    fechasMes.forEach(function(f) {
      getMermaRegs(f, suc).forEach(function(r) {
        (r.items || []).forEach(function(item) {
          var key = item.producto;
          if (!itemsAgrup[key]) itemsAgrup[key] = { cantidad: 0, total: 0, motivos: {} };
          itemsAgrup[key].cantidad += item.cantidad || 0;
          itemsAgrup[key].total    += item.total    || 0;
          var mot = item.motivo || "otros";
          itemsAgrup[key].motivos[mot] = (itemsAgrup[key].motivos[mot] || 0) + (item.cantidad || 0);
        });
      });
    });

    var c    = COLORS[suc];
    var rows = "";
    Object.keys(itemsAgrup)
      .sort(function(a, b) { return itemsAgrup[b].total - itemsAgrup[a].total; })
      .forEach(function(prod) {
        var it     = itemsAgrup[prod];
        var pct    = totalesPorSuc[suc] > 0 ? (it.total / totalesPorSuc[suc] * 100) : 0;
        var motTop = Object.keys(it.motivos).sort(function(a, b) { return it.motivos[b] - it.motivos[a]; })[0];
        rows +=
          '<tr>' +
            '<td class="merma-td-prod">'   + esc(prod) + '</td>' +
            '<td class="merma-td-num">'    + it.cantidad + ' u.</td>' +
            '<td class="merma-td-motivo">' + esc(MOTIVOS_MERMA[motTop] || motTop) + '</td>' +
            '<td class="merma-td-tot">'    + fmtM(it.total) + '</td>' +
            '<td class="merma-td-bar"><div class="merma-mini-bar"><div style="width:' + pct + '%;background:' + c + '"></div></div></td>' +
          '</tr>';
      });

    var card = document.createElement("div");
    card.className = "merma-suc-card";
    card.setAttribute("data-suc", suc);
    card.innerHTML =
      '<div class="merma-suc-header">' +
        '<span class="merma-suc-name" style="color:' + c + '">' + suc + '</span>' +
        '<span class="merma-suc-total">' + fmtFull(totalesPorSuc[suc]) + '</span>' +
      '</div>' +
      '<div class="merma-tabla-wrap">' +
        '<table class="merma-tabla">' +
          '<thead><tr><th>Producto</th><th>Cant.</th><th>Motivo</th><th>Total</th><th></th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>';
    detCont.appendChild(card);
  });
}

// ===================== SECCIÓN: HISTORIAL =====================
var HIST_MES_NOMBRES = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

function histPeriodLabel(period) {
  if (period === "semana")   return "Últimos 7 días";
  if (period === "15" || period === "30") return "Últimos " + period + " días";
  if (period === "mes")      { var m = mesOperativo(); return HIST_MES_NOMBRES[parseInt(m.slice(5,7))] + " " + m.slice(0,4); }
  if (period === "anterior") { var m = mesAnterior();  return HIST_MES_NOMBRES[parseInt(m.slice(5,7))] + " " + m.slice(0,4); }
  if (period === "custom" && historialMesViendo) {
    var m = historialMesViendo; return HIST_MES_NOMBRES[parseInt(m.slice(5,7))] + " " + m.slice(0,4);
  }
  if (period === "personalizado") return "Período personalizado";
  return "Período";
}

function histGetFechas(period) {
  if (period === "semana")   return ultimosDias(7);
  if (period === "15" || period === "30") return ultimosDias(parseInt(period, 10));
  if (period === "mes")      return diasDeMes(mesOperativo());
  if (period === "anterior") return diasDeMes(mesAnterior());
  if (period === "custom")   return diasDeMes(historialMesViendo || mesAnterior());
  if (period === "personalizado") return fechasDePeriodo("custom", document.getElementById("hist-desde").value, document.getElementById("hist-hasta").value);
  return ultimosDias(7);
}

function renderHistorial(period) {
  periodHist = period;
  var fechas = histGetFechas(period);
  var filtroSuc = document.getElementById("hist-sucursal").value;
  var sucursales = filtroSuc ? [filtroSuc] : SUCURSALES;
  var label  = histPeriodLabel(period);

  var subtitleEl = document.getElementById("hist-chart-subtitle");
  if (subtitleEl) subtitleEl.textContent = "Ingresos diarios — " + label;

  var acumTitle = document.getElementById("hist-acumulado-title");
  if (acumTitle) acumTitle.textContent = "Acumulado — " + label;

  var tooltipBase = { backgroundColor: "#1a1a1a", borderColor: "#2a2a2a", borderWidth: 1, titleColor: "#f0f0f0", bodyColor: "#666" };
  var chartMobile = window.innerWidth < 768;
  var scalesBase  = {
    x: { ticks: { color: "#555", autoSkip: true, maxTicksLimit: chartMobile ? 6 : 12, maxRotation: 0, font: { size: chartMobile ? 8 : 10 } }, grid: { color: "#1f1f1f" } },
    y: { ticks: { color: "#555", maxTicksLimit: chartMobile ? 5 : 8, font: { size: chartMobile ? 8 : 10 }, callback: function(v) { return fmtM(v); } }, grid: { color: "#1f1f1f" } }
  };

  var datasets = sucursales.map(function(suc) {
    return {
      label: suc,
      data:  fechas.map(function(f) { return sumField(f, suc, "totalIngresos"); }),
      borderColor: COLORS[suc], backgroundColor: COLORS[suc] + "22",
      borderWidth: 2, pointRadius: 2.5, pointBackgroundColor: COLORS[suc],
      fill: false, tension: 0.3
    };
  });

  if (charts.hist) charts.hist.destroy();
  charts.hist = new Chart(document.getElementById("chart-hist"), {
    type: "line",
    data: { labels: fechas.map(function(d) { return d.slice(5); }), datasets: datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: chartLegendPosition("top"), labels: { color: "#888", font: { size: chartMobile ? 8 : 10, family: "Space Grotesk" }, boxWidth: 8, padding: 8, usePointStyle: true } }, tooltip: tooltipBase },
      scales: scalesBase
    }
  });

  // Ventas por medio de pago (mismo período y sucursal)
  var medios = RUBROS_ING.map(function(r) {
    var total = fechas.reduce(function(a, f) {
      return a + sucursales.reduce(function(b, suc) { return b + sumRubro(f, suc, "ingresos", r.id); }, 0);
    }, 0);
    return { label: r.label, total: total };
  });
  var totalVentas = medios.reduce(function(a, m) { return a + m.total; }, 0);

  var mediosSub = document.getElementById("hist-medios-subtitle");
  if (mediosSub) mediosSub.textContent = "Ventas por medio de pago — " + label + " · Total " + fmtFull(totalVentas);

  if (charts.histMedios) charts.histMedios.destroy();
  charts.histMedios = new Chart(document.getElementById("chart-hist-medios"), {
    type: "bar",
    data: {
      labels: medios.map(function(m) { return m.label; }),
      datasets: [{
        label: "Ventas",
        data: medios.map(function(m) { return m.total; }),
        backgroundColor: medios.map(function(m, i) { return MEDIOS_COLORS[i % MEDIOS_COLORS.length] + "cc"; }),
        borderColor:     medios.map(function(m, i) { return MEDIOS_COLORS[i % MEDIOS_COLORS.length]; }),
        borderWidth: 1.5, borderRadius: 6, borderSkipped: false
      }]
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#1a1a1a", borderColor: "#2a2a2a", borderWidth: 1,
          titleColor: "#f0f0f0", bodyColor: "#c9c9c9",
          callbacks: {
            label: function(ctx) {
              var pct = totalVentas > 0 ? (ctx.raw / totalVentas * 100).toFixed(1) : "0.0";
              return "  " + fmtFull(ctx.raw) + "  (" + pct + "%)";
            }
          }
        }
      },
      scales: {
        x: { ticks: { color: "#555", maxTicksLimit: chartMobile ? 4 : 7, font: { size: chartMobile ? 8 : 10 }, callback: function(v) { return fmtM(v); } }, grid: { color: "#1f1f1f" } },
        y: { ticks: { color: "#aaa", font: { size: chartMobile ? 8 : 10, family: "Space Grotesk" } }, grid: { display: false } }
      }
    }
  });

  // Acumulado table — uses the same period (not hardcoded current month)
  var totalesEl = document.getElementById("hist-totales-mes");
  var totGlobal = 0;
  var diasConGlobal = 0;
  var mejorGlobal = { fecha: "", val: 0 };
  var filasSuc = sucursales.map(function(suc) {
    var total = 0;
    var diasCon = 0;
    var mejor = { fecha: "", val: 0 };
    fechas.forEach(function(f) {
      var v = sumField(f, suc, "totalIngresos");
      total += v;
      if (v > 0) diasCon++;
      if (v > mejor.val) mejor = { fecha: f, val: v };
    });
    totGlobal += total;
    return { suc: suc, total: total, diasCon: diasCon, prom: diasCon ? Math.round(total / diasCon) : 0, mejor: mejor };
  });
  fechas.forEach(function(f) {
    var vDia = sucursales.reduce(function(a, suc) { return a + sumField(f, suc, "totalIngresos"); }, 0);
    if (vDia > 0) diasConGlobal++;
    if (vDia > mejorGlobal.val) mejorGlobal = { fecha: f, val: vDia };
  });
  var promGlobal = diasConGlobal ? Math.round(totGlobal / diasConGlobal) : 0;
  filasSuc.sort(function(a, b) { return b.total - a.total || a.suc.localeCompare(b.suc); });
  var objMes = (period === "custom") ? (historialMesViendo || mesAnterior())
    : (period === "mes") ? mesActual()
    : (period === "anterior") ? mesAnterior()
    : (fechas.length ? fechas[fechas.length - 1].slice(0, 7) : mesActual());
  var objMetas = todosObjetivos[objMes] || Object.assign({}, OBJETIVOS_DEFAULT);
  var objTotal = filasSuc.reduce(function(a, r) { return a + (Number(objMetas[r.suc]) || 0); }, 0);

  var theadAc = '<thead><tr>' +
    '<th style="width:72px">Puesto</th>' +
    '<th>Sucursal</th>' +
    '<th style="text-align:right">Total del período</th>' +
    '<th style="text-align:right">Promedio diario</th>' +
    '<th style="text-align:right">Mejor día</th>' +
    '<th style="text-align:right">Objetivo</th>' +
    '</tr></thead>';
  var tbodyAc = '<tbody>';
  filasSuc.forEach(function(r, i) {
    var mejorTxt = r.mejor.val ? (fechaDDMM(r.mejor.fecha) + ' · ' + fmtFull(r.mejor.val)) : '—';
    var meta = Number(objMetas[r.suc]) || 0;
    tbodyAc += '<tr>' +
      '<td style="font-family:\'JetBrains Mono\',monospace;font-size:.84rem;color:var(--text-muted)">' + (i + 1) + '°</td>' +
      '<td style="font-weight:700;color:' + COLORS[r.suc] + ';font-size:.9rem">' + r.suc + '</td>' +
      '<td class="td-ing" style="font-size:.92rem">' + (r.total ? fmtFull(r.total) : '—') + '</td>' +
      '<td style="text-align:right;font-family:\'JetBrains Mono\',monospace;font-size:.86rem;color:var(--text)">' + (r.prom ? fmtFull(r.prom) : '—') + '</td>' +
      '<td style="text-align:right;font-size:.84rem;color:var(--text-muted);white-space:nowrap">' + mejorTxt + '</td>' +
      '<td style="text-align:right;font-family:\'JetBrains Mono\',monospace;font-size:.86rem;color:var(--text-muted)">' + (meta ? fmtFull(meta) : '—') + '</td>' +
      '</tr>';
  });
  var mejorGlobalTxt = mejorGlobal.val ? (fechaDDMM(mejorGlobal.fecha) + ' · ' + fmtFull(mejorGlobal.val)) : '—';
  tbodyAc += '<tr style="border-top:2px solid var(--border);background:rgba(255,255,255,.03)">' +
    '<td style="font-family:\'JetBrains Mono\',monospace;font-size:.84rem;color:var(--text-muted)">—</td>' +
    '<td style="font-weight:700;color:var(--text);font-size:.9rem">TOTAL</td>' +
    '<td class="td-ing" style="font-weight:700;font-size:.95rem">' + fmtFull(totGlobal) + '</td>' +
    '<td style="text-align:right;font-family:\'JetBrains Mono\',monospace;font-size:.86rem;font-weight:700;color:var(--text)">' + (promGlobal ? fmtFull(promGlobal) : '—') + '</td>' +
    '<td style="text-align:right;font-size:.84rem;color:var(--text-muted);white-space:nowrap">' + mejorGlobalTxt + '</td>' +
    '<td style="text-align:right;font-family:\'JetBrains Mono\',monospace;font-size:.86rem;font-weight:700;color:var(--text-muted)">' + (objTotal ? fmtFull(objTotal) : '—') + '</td>' +
    '</tr></tbody>';

  var tblMes = document.createElement("table");
  tblMes.innerHTML = theadAc + tbodyAc;
  totalesEl.innerHTML = "";
  totalesEl.appendChild(tblMes);

  // Summary strip
  var resumenWrap = document.getElementById("hist-resumen-wrap");
  var resumenEl   = document.getElementById("hist-resumen");
  if (resumenWrap && resumenEl) {
    var totEg = 0;
    fechas.forEach(function(f) {
      sucursales.forEach(function(suc) { totEg += sumField(f, suc, "totalEgresos"); });
    });
    resumenWrap.style.display = "";
    resumenEl.innerHTML =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:6px">' +
        '<div class="global-card"><div class="gc-label">Ingresos totales</div><div class="gc-val green">' + fmtFull(totGlobal) + '</div></div>' +
        '<div class="global-card"><div class="gc-label">Egresos totales</div><div class="gc-val red">' + fmtFull(totEg) + '</div></div>' +
        '<div class="global-card"><div class="gc-label">Prom. diario</div><div class="gc-val">' + (promGlobal ? fmtFull(promGlobal) : '—') + '</div></div>' +
      '</div>';
  }

  // Day-by-day table
  var tabla = document.getElementById("hist-tabla");
  tabla.innerHTML = "";
  if (!fechas.length) { tabla.innerHTML = '<div class="empty-st">Sin datos para este período.</div>'; return; }

  var tbl   = document.createElement("table");
  var thead = '<thead><tr><th>Fecha</th>';
  sucursales.forEach(function(s) { thead += '<th style="color:' + COLORS[s] + '">' + s + '</th>'; });
  thead += '<th>TOTAL</th></tr></thead>';

  var tbody = '<tbody>';
  fechas.forEach(function(f) {
    var rowTotal = 0;
    var row = '<tr><td style="white-space:nowrap">' + fechaDDMMAAAA(f) + '</td>';
    sucursales.forEach(function(suc) {
      var v = sumField(f, suc, "totalIngresos");
      rowTotal += v;
      row += '<td class="td-ing">' + (v ? fmtM(v) : "—") + '</td>';
    });
    row += '<td class="td-ing" style="font-weight:700">' + (rowTotal ? fmtM(rowTotal) : "—") + '</td></tr>';
    tbody += row;
  });
  tbody += '</tbody>';
  tbl.innerHTML = thead + tbody;
  tabla.appendChild(tbl);
}

function exportHistorialCSV() {
  var fechas = histGetFechas(periodHist);
  var filtroSuc = document.getElementById("hist-sucursal").value;
  var sucursales = filtroSuc ? [filtroSuc] : SUCURSALES;
  var rows = [["Fecha"].concat(sucursales).concat(["TOTAL"])];
  fechas.forEach(function(f) {
    var row = [fechaDDMMAAAA(f)];
    var total = 0;
    sucursales.forEach(function(suc) {
      var v = sumField(f, suc, "totalIngresos");
      total += v;
      row.push(v ? VVCore.roundMoney(v) : 0);
    });
    row.push(VVCore.roundMoney(total));
    rows.push(row);
  });
  var totalRow = ["TOTAL"];
  var global = 0;
  sucursales.forEach(function(suc) {
    var t = fechas.reduce(function(a, f) { return a + sumField(f, suc, "totalIngresos"); }, 0);
    global += t;
    totalRow.push(VVCore.roundMoney(t));
  });
  totalRow.push(VVCore.roundMoney(global));
  rows.push(totalRow);
  rows.push([]);
  rows.push(["Ventas por medio de pago"]);
  rows.push(["Medio", "Total"]);
  RUBROS_ING.forEach(function(r) {
    var t = fechas.reduce(function(a, f) {
      return a + sucursales.reduce(function(b, suc) { return b + sumRubro(f, suc, "ingresos", r.id); }, 0);
    }, 0);
    rows.push([r.label, VVCore.roundMoney(t)]);
  });
  UI.downloadCSV("historial_" + periodHist + "_" + fechaOperativa() + ".csv", rows);
  UI.toast("Historial exportado.", "ok");
}

function actualizarLabelHistMes() {
  var mes    = historialMesViendo || mesAnterior();
  var label  = document.getElementById("hist-mes-label");
  var nextBtn = document.getElementById("hist-mes-next");
  if (label)  label.textContent = HIST_MES_NOMBRES[parseInt(mes.slice(5,7))] + " " + mes.slice(0,4);
  if (nextBtn) nextBtn.disabled  = sumarMes(mes, 1) > mesActual();
}

function initToggleHist() {
  if (!historialMesViendo) historialMesViendo = mesAnterior();

  document.getElementById("toggle-hist").addEventListener("click", function(e) {
    var btn = e.target.closest(".toggle-btn");
    if (!btn) return;
    document.querySelectorAll("#toggle-hist .toggle-btn").forEach(function(b) { b.classList.remove("active"); });
    btn.classList.add("active");
    periodHist = btn.getAttribute("data-val");
    var mesNav = document.getElementById("hist-mes-nav");
    var customRange = document.getElementById("hist-custom-range");
    if (mesNav) mesNav.style.display = periodHist === "custom" ? "flex" : "none";
    if (customRange) customRange.classList.toggle("hidden", periodHist !== "personalizado");
    if (periodHist === "custom") actualizarLabelHistMes();
    renderHistorial(periodHist);
  });

  ["hist-desde", "hist-hasta"].forEach(function(id) {
    document.getElementById(id).addEventListener("change", function() {
      if (periodHist === "personalizado") renderHistorial(periodHist);
    });
  });
  document.getElementById("hist-sucursal").addEventListener("change", function() { renderHistorial(periodHist); });
  var histExportBtn = document.getElementById("hist-export-csv");
  if (histExportBtn) histExportBtn.addEventListener("click", exportHistorialCSV);
  var histPrintBtn = document.getElementById("hist-print-pdf");
  if (histPrintBtn) histPrintBtn.addEventListener("click", function() { window.print(); });

  var prevBtn = document.getElementById("hist-mes-prev");
  var nextBtn = document.getElementById("hist-mes-next");
  if (prevBtn) prevBtn.addEventListener("click", function() {
    historialMesViendo = sumarMes(historialMesViendo || mesAnterior(), -1);
    actualizarLabelHistMes();
    renderHistorial(periodHist);
  });
  if (nextBtn) nextBtn.addEventListener("click", function() {
    var sig = sumarMes(historialMesViendo || mesAnterior(), 1);
    if (sig <= mesActual()) {
      historialMesViendo = sig;
      actualizarLabelHistMes();
      renderHistorial(periodHist);
    }
  });
}

// ===================== SECCIÓN: SEMANAL =====================
function diasEnMes(mes) {
  var y = parseInt(mes.slice(0, 4), 10);
  var m = parseInt(mes.slice(5, 7), 10);
  return new Date(y, m, 0).getDate();
}

function semanalRango() {
  var hoy = fechaOperativa();
  if (periodSemanal === "mes") {
    return { desde: mesOperativo() + "-01", hasta: hoy };
  }
  if (periodSemanal === "anterior") {
    var m = mesAnterior();
    return { desde: m + "-01", hasta: m + "-" + String(diasEnMes(m)).padStart(2, "0") };
  }
  if (periodSemanal === "custom") {
    if (!semanalDesde || !semanalHasta || semanalDesde > semanalHasta) {
      return { desde: hoy, hasta: hoy };
    }
    return { desde: semanalDesde, hasta: semanalHasta };
  }
  var n = parseInt(periodSemanal, 10) || 7;
  var fechas = ultimosDias(n);
  return { desde: fechas[0], hasta: fechas[fechas.length - 1] };
}

function semanasEntre(desde, hasta) {
  var semanas = [];
  if (!desde || !hasta || desde > hasta) return semanas;
  var ini = new Date(desde + "T12:00:00");
  var fin = new Date(hasta + "T12:00:00");
  var dow = ini.getDay();
  var offset = dow === 0 ? 6 : dow - 1;
  var cursor = new Date(ini);
  cursor.setDate(cursor.getDate() - offset);
  var idx = 1;
  while (cursor <= fin) {
    var wEnd = new Date(cursor);
    wEnd.setDate(wEnd.getDate() + 6);
    var start = cursor < ini ? new Date(ini) : new Date(cursor);
    var end   = wEnd > fin  ? new Date(fin) : wEnd;
    semanas.push({ label: "SEM " + idx, desde: localDateStr(start), hasta: localDateStr(end) });
    cursor.setDate(cursor.getDate() + 7);
    idx++;
  }
  return semanas;
}

function renderSemanal() {
  var compTbody = document.getElementById("semanal-compras-tbody");
  var ventTbody = document.getElementById("semanal-ventas-tbody");
  if (!compTbody || !ventTbody) return;

  var rango     = semanalRango();
  var semanas   = semanasEntre(rango.desde, rango.hasta);
  var filtroSuc = ((document.getElementById("semanal-filtro-sucursal") || {}).value) || "";
  var sucursales = filtroSuc ? [filtroSuc] : SUCURSALES;
  var facturas  = allFacturas || [];
  var hoy       = fechaOperativa();

  var compSub = document.getElementById("semanal-compras-sub");
  if (compSub) compSub.textContent = "Facturas + egresos insumos/proveedores · " + (filtroSuc || "todas las sucursales");
  var ventSub = document.getElementById("semanal-ventas-sub");
  if (ventSub) ventSub.textContent = "Todos los medios de pago · " + (filtroSuc || "todas las sucursales");

  // Compras: facturas + egresos proveedores/insumos
  var comprasSems = semanas.map(function(s) {
    var factTotal = facturas
      .filter(function(f) {
        if (!f.fecha || f.fecha < s.desde || f.fecha > s.hasta) return false;
        if (filtroSuc && f.sucursal !== filtroSuc) return false;
        return true;
      })
      .reduce(function(a, f) { return a + (Number(f.monto) || 0); }, 0);
    var egTotal = 0;
    Object.keys(allData).forEach(function(fecha) {
      if (fecha < s.desde || fecha > s.hasta) return;
      sucursales.forEach(function(suc) {
        getRegs(fecha, suc).forEach(function(r) {
          var eg = (r.tipo === "movimientos" || !r.tipo) ? (r.egresos || {}) : {};
          egTotal += (eg["proveedores"] || 0) + (eg["insumos"] || 0);
        });
      });
    });
    return { label: s.label, desde: s.desde, hasta: s.hasta, facturas: factTotal, egresos: egTotal, total: factTotal + egTotal };
  });

  // Ventas: todos los medios de pago
  var ventasSems = semanas.map(function(s) {
    var efectivo = 0, digital = 0;
    Object.keys(allData).forEach(function(fecha) {
      if (fecha < s.desde || fecha > s.hasta) return;
      sucursales.forEach(function(suc) {
        getRegs(fecha, suc).forEach(function(r) {
          var v = (r.tipo === "ventas") ? (r.ventas || {}) : (!r.tipo ? (r.ingresos || {}) : {});
          efectivo += v["efectivo"]      || 0;
          digital  += (v["debito"]        || 0) + (v["credito"]       || 0) +
                      (v["prepaga"]       || 0) + (v["mercadopago"]   || 0) +
                      (v["transferencia"] || 0) + (v["linkpago"]      || 0);
        });
      });
    });
    return { label: s.label, desde: s.desde, hasta: s.hasta, efectivo: efectivo, digital: digital, total: efectivo + digital };
  });

  var compTotal = comprasSems.reduce(function(a, s) { return a + s.total; }, 0);
  var ventTotal = ventasSems.reduce(function(a, s) { return a + s.total; }, 0);
  semanalCache = { semanas: semanas, compras: comprasSems, ventas: ventasSems, sucursal: filtroSuc };
  document.getElementById("semanal-compras-total").textContent = fmtFull(compTotal);
  document.getElementById("semanal-ventas-total").textContent  = fmtFull(ventTotal);

  function renderSemTabla(tbody, sems, cols) {
    tbody.innerHTML = "";
    if (!sems.length) {
      tbody.innerHTML = '<tr><td colspan="' + (cols.length + 2) + '" style="text-align:center;color:var(--muted);padding:14px">Sin semanas para el período.</td></tr>';
      return;
    }
    sems.forEach(function(s) {
      var activo = hoy >= s.desde && hoy <= s.hasta;
      var tr = document.createElement("tr");
      if (activo) tr.className = "semanal-row-actual";
      tr.innerHTML =
        '<td><span class="semanal-sem-label" title="' + fechaDDMMAAAA(s.desde) + ' → ' + fechaDDMMAAAA(s.hasta) + '">' + s.label + '</span>' +
        (activo ? ' <span class="semanal-badge-actual">actual</span>' : '') + '</td>' +
        cols.map(function(k) {
          return '<td class="semanal-td-num">' + (s[k] ? fmtM(s[k]) : '—') + '</td>';
        }).join("") +
        '<td class="semanal-td-tot">' + (s.total ? fmtM(s.total) : '—') + '</td>';
      tbody.appendChild(tr);
    });
  }

  renderSemTabla(compTbody, comprasSems, ["facturas", "egresos"]);
  renderSemTabla(ventTbody, ventasSems,  ["efectivo", "digital"]);
}

function exportSemanalCSV() {
  if (!semanalCache || !semanalCache.semanas.length) { UI.toast("No hay datos para exportar.", "error"); return; }
  var rows = [["Resumen semanal", semanalCache.sucursal || "Todas las sucursales"]];
  rows.push([]);
  rows.push(["Compras", "Semana", "Desde", "Hasta", "Facturas", "Egresos", "Total"]);
  semanalCache.compras.forEach(function(s) {
    rows.push(["", s.label, s.desde, s.hasta, VVCore.roundMoney(s.facturas), VVCore.roundMoney(s.egresos), VVCore.roundMoney(s.total)]);
  });
  rows.push([]);
  rows.push(["Ventas", "Semana", "Desde", "Hasta", "Efectivo", "Digital", "Total"]);
  semanalCache.ventas.forEach(function(s) {
    rows.push(["", s.label, s.desde, s.hasta, VVCore.roundMoney(s.efectivo), VVCore.roundMoney(s.digital), VVCore.roundMoney(s.total)]);
  });
  UI.downloadCSV("resumen_semanal_" + fechaOperativa() + ".csv", rows);
  UI.toast("Resumen semanal exportado.", "ok");
}

function initSemanal() {
  var selPeriodo = document.getElementById("semanal-filtro-periodo");
  var selSuc     = document.getElementById("semanal-filtro-sucursal");
  var customWrap = document.getElementById("semanal-custom-range");
  var inputDesde = document.getElementById("semanal-desde");
  var inputHasta = document.getElementById("semanal-hasta");
  var hoy = fechaOperativa();
  if (inputDesde) inputDesde.value = hoy;
  if (inputHasta) inputHasta.value = hoy;
  semanalDesde = hoy;
  semanalHasta = hoy;

  if (selPeriodo) selPeriodo.addEventListener("change", function() {
    periodSemanal = selPeriodo.value;
    if (customWrap) customWrap.classList.toggle("hidden", periodSemanal !== "custom");
    renderSemanal();
  });
  if (selSuc) selSuc.addEventListener("change", renderSemanal);
  [inputDesde, inputHasta].forEach(function(input) {
    if (!input) return;
    input.addEventListener("change", function() {
      periodSemanal = "custom";
      if (selPeriodo) selPeriodo.value = "custom";
      if (customWrap) customWrap.classList.remove("hidden");
      semanalDesde = inputDesde ? inputDesde.value : "";
      semanalHasta = inputHasta ? inputHasta.value : "";
      renderSemanal();
    });
  });

  var semExportBtn = document.getElementById("semanal-export-csv");
  if (semExportBtn) semExportBtn.addEventListener("click", exportSemanalCSV);

  document.querySelectorAll(".semanal-ver-mas").forEach(function(btn) {
    btn.addEventListener("click", function() { goToSection(btn.getAttribute("data-goto")); });
  });
}

// ===================== CIERRE DE CAJA =====================

// Para una sucursal: último cierre registrado (cualquier fecha) + todos los
// movimientos de efectivo registrados DESPUÉS de ese cierre.
// Si no hay cierre: suma todos los movimientos históricos.
function calcEfectivoAcumulado(suc, cierresSnap) {
  // 1. Buscar último cierre de esta sucursal
  var ultimoContado = null;
  var ultimaFecha   = "";

  if (cierresSnap && cierresSnap.exists()) {
    cierresSnap.forEach(function(daySnap) {
      var sucSnap = daySnap.child(suc);
      if (sucSnap.exists() && sucSnap.val().contado != null) {
        if (daySnap.key > ultimaFecha) {
          ultimaFecha   = daySnap.key;
          ultimoContado = sucSnap.val().contado;
        }
      }
    });
  }

  // 2. Sumar movimientos de efectivo posteriores al último cierre (o todos si no hay cierre)
  var movsPosterior = 0;
  Object.keys(allData).sort().forEach(function(fecha) {
    if (ultimaFecha && fecha <= ultimaFecha) return; // solo días posteriores al cierre
    var regs = allData[fecha][suc] || [];
    regs.forEach(function(r) {
      if (r.esEspejoInter) return;
      if (r.tipo === "ventas") {
        movsPosterior += (r.ventas && r.ventas.efectivo) ? r.ventas.efectivo : 0;
      } else if (r.tipo === "movimientos") {
        movsPosterior += r.totalIngInter || 0;
        movsPosterior -= r.totalEgresos  || 0;
      }
    });
  });

  return (ultimoContado !== null ? ultimoContado : 0) + movsPosterior;
}

// Recibe el snapshot completo de cierres para calcular el total acumulado
function renderCierreStrip(cierresSnap) {
  var cont     = document.getElementById("cierre-strip-home");
  var totalVal = document.getElementById("cierre-total-val");
  if (!cont) return;

  var fechaHoy  = fechaOperativa();
  var cierreHoy = (cierresSnap && cierresSnap.exists()) ? cierresSnap.child(fechaHoy) : null;

  cont.innerHTML = "";
  var totalEfectivo = 0;

  SUCURSALES.forEach(function(suc) {
    // Efectivo acumulado real de la sucursal (sin reinicio)
    var efvoAcum = calcEfectivoAcumulado(suc, cierresSnap);
    totalEfectivo += efvoAcum;

    var card = document.createElement("div");
    card.className = "cierre-dash-card";
    var c = COLORS[suc];

    if (cierreHoy && cierreHoy.exists() && cierreHoy.child(suc).exists()) {
      // Sucursal cerrada hoy: mostrar datos del cierre
      var d        = cierreHoy.child(suc).val();
      var difSign  = d.diferencia >= 0 ? "+" : "−";
      var difColor = d.diferencia >= 0 ? "var(--green)" : "var(--red)";
      var hora     = new Date(d.timestamp).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
      card.classList.add("cierre-ok");
      card.innerHTML =
        '<div class="cs-suc" style="color:' + c + '">' + suc + '</div>' +
        '<div class="cs-estado cs-cerrado">✓ Cerrado ' + hora + '</div>' +
        '<div class="cs-row"><span class="cs-lbl">Contado</span><span class="cs-val cs-contado-verde">' + fmtM(d.contado) + '</span></div>' +
        '<div class="cs-row"><span class="cs-lbl">Sistema</span><span class="cs-val">' + fmtM(d.saldoSistema) + '</span></div>' +
        '<div class="cs-row"><span class="cs-lbl">Diferencia</span><span class="cs-val" style="color:' + difColor + '">' + difSign + fmtM(Math.abs(d.diferencia)) + '</span></div>' +
        (d.nota ? '<div class="cs-nota">' + esc(d.nota) + '</div>' : '');
    } else {
      // Sin cierre hoy: mostrar saldo acumulado en tiempo real
      var efvoColor = efvoAcum >= 0 ? "var(--green)" : "var(--red)";
      card.classList.add("cierre-pendiente");
      card.innerHTML =
        '<div class="cs-suc" style="color:' + c + '">' + suc + '</div>' +
        '<div class="cs-estado cs-pendiente">⏳ Sin cerrar hoy</div>' +
        '<div class="cs-row"><span class="cs-lbl">Efectivo</span><span class="cs-val" style="color:' + efvoColor + '">' + fmtM(efvoAcum) + '</span></div>';
    }
    cont.appendChild(card);
  });

  if (totalVal) {
    totalVal.textContent = fmtFull(totalEfectivo);
    totalVal.style.color = totalEfectivo >= 0 ? "var(--green)" : "var(--red)";
  }
}

// ===================== SECCIÓN: DEUDAS =====================
function guardarDeuda() {
  var cat   = document.getElementById("deuda-categoria").value;
  var sucursal = document.getElementById("deuda-sucursal").value;
  var desc  = document.getElementById("deuda-descripcion").value.trim();
  var montoParsed = window.VVCore ? VVCore.parseAmount(document.getElementById("deuda-monto").value) : { ok: true, value: parseFloat(document.getElementById("deuda-monto").value) || 0, error: "" };
  var monto = montoParsed.value;

  if (!cat)   { alert("Seleccioná una categoría."); return; }
  if (!montoParsed.ok || !monto) { alert(montoParsed.error || "Ingresá el monto."); return; }

  var btn = document.getElementById("btn-guardar-deuda");
  btn.disabled    = true;
  btn.textContent = "Verificando...";

  pedirClaveAdmin().then(function(ok) {
    if (!ok) {
      alert("Clave incorrecta.");
      btn.disabled    = false;
      btn.textContent = "+ Registrar Deuda";
      return;
    }
    btn.textContent = "Guardando...";
    firebase.database().ref("deudas").push({
      categoria: cat, sucursal: sucursal, descripcion: desc,
      montoOriginal: monto, montoActual: monto,
      fecha: today(), timestamp: Date.now(), pagos: []
    })
    .then(function() {
      if (window.VVCore) VVCore.audit("deuda.crear", cat + " · " + fmtFull(monto));
      UI.toast("Deuda registrada.", "ok");
      document.getElementById("deuda-categoria").value   = "";
      document.getElementById("deuda-descripcion").value = "";
      document.getElementById("deuda-monto").value       = "";
    })
    .catch(function(e) { alert("Error al guardar: " + e.message); })
    .finally(function() { btn.disabled = false; btn.textContent = "+ Registrar Deuda"; });
  });
}

function abonarDeuda(id, montoActual) {
  var overlay    = document.getElementById("abono-modal");
  var infoEl     = document.getElementById("abono-modal-info");
  var montoInput = document.getElementById("abono-modal-monto");
  var checkTotal = document.getElementById("abono-pago-total");
  var montoWrap  = document.getElementById("abono-monto-wrap");
  var btn        = document.getElementById("abono-modal-btn");
  var cancelBtn  = document.getElementById("abono-modal-cancel");
  var errEl      = document.getElementById("abono-modal-error");

  montoInput.value    = "";
  checkTotal.checked  = false;
  montoInput.disabled = false;
  montoWrap.style.display  = "block";
  montoWrap.style.opacity  = "1";
  btn.disabled    = false;
  btn.textContent = "Confirmar abono";
  errEl.classList.add("hidden");
  infoEl.textContent = "Deuda actual: " + fmtFull(montoActual);

  overlay.classList.remove("hidden");
  setTimeout(function() { montoInput.focus(); }, 80);

  function onCheckTotal() {
    if (checkTotal.checked) {
      montoInput.value    = montoActual;
      montoInput.disabled = true;
      montoWrap.style.opacity = ".5";
    } else {
      montoInput.value    = "";
      montoInput.disabled = false;
      montoWrap.style.opacity = "1";
    }
  }
  checkTotal.addEventListener("change", onCheckTotal);

  function cerrar() {
    overlay.classList.add("hidden");
    btn.removeEventListener("click", confirmar);
    cancelBtn.removeEventListener("click", cerrar);
    montoInput.removeEventListener("keyup", onKey);
    checkTotal.removeEventListener("change", onCheckTotal);
  }

  function confirmar() {
    var parsed = window.VVCore ? VVCore.parseAmount(montoInput.value) : { ok: true, value: parseFloat(montoInput.value) || 0, error: "" };
    var abono = parsed.value;
    if (!parsed.ok || !abono || abono > montoActual) {
      errEl.textContent = abono > montoActual ? "El monto supera la deuda actual." : (parsed.error || "Ingresá un monto válido.");
      errEl.classList.remove("hidden");
      return;
    }
    btn.disabled    = true;
    btn.textContent = "Guardando...";
    errEl.classList.add("hidden");

    var nuevoMonto = Math.max(montoActual - abono, 0);
    var ref = firebase.database().ref("deudas/" + id);

    ref.once("value").then(function(snap) {
      if (!snap.exists()) { cerrar(); return; }
      var d     = snap.val();
      if (window.VVCore) VVCore.audit("deuda.abonar", id + " · " + fmtFull(abono));
      var pagos = Array.isArray(d.pagos) ? d.pagos.slice() : [];
      pagos.push({ monto: abono, fecha: today(), timestamp: Date.now() });

      if (nuevoMonto === 0) {
        firebase.database().ref("deudas_historial").push(
          Object.assign({}, d, { montoActual: 0, pagos: pagos, saldadaEl: today(), saldadaTs: Date.now() })
        ).then(function() { ref.remove(); });
      } else {
        ref.update({ montoActual: nuevoMonto, pagos: pagos });
      }
      cerrar();
    }).catch(function() {
      errEl.textContent = "Error al guardar. Intentá de nuevo.";
      errEl.classList.remove("hidden");
      btn.disabled    = false;
      btn.textContent = "Confirmar abono";
    });
  }

  function onKey(e) { if (e.key === "Enter") confirmar(); }
  btn.addEventListener("click", confirmar);
  cancelBtn.addEventListener("click", cerrar);
  montoInput.addEventListener("keyup", onKey);
}

function eliminarDeuda(id) {
  pedirClaveAdmin().then(function(ok) {
    if (!ok) { alert("Clave incorrecta."); return; }
    return UI.confirm("¿Eliminar esta deuda?", { danger: true }).then(function(conf) {
      if (!conf) return;
      return firebase.database().ref("deudas/" + id).remove().then(function() {
        if (window.VVCore) VVCore.audit("deuda.eliminar", id);
        UI.toast("Deuda eliminada.", "warn");
      });
    });
  });
}

function renderDeudas() {
  var strip = document.getElementById("deuda-resumen-strip");
  var lista = document.getElementById("deuda-lista");
  if (!strip || !lista) return;

  var sueldosGlobal = resumenSueldos(allEmpleados);

  var pagoCat = document.getElementById("deuda-pago-categoria");
  var pagoDeuda = document.getElementById("deuda-pago-id");
  if (pagoCat && pagoDeuda) {
    var selectedId = pagoDeuda.value;
    var elegibles = allDeudas.filter(function(d) { return d.categoria === pagoCat.value && d.categoria !== "sueldos" && (d.montoActual || 0) > 0; });
    pagoDeuda.innerHTML = '<option value="">Seleccioná una deuda</option>' + elegibles.map(function(d) {
      return '<option value="' + d._id + '">' + esc(d.descripcion || CATS_DEUDA[d.categoria]) + ' · ' + fmtFull(d.montoActual) + '</option>';
    }).join("");
    if (elegibles.some(function(d) { return d._id === selectedId; })) pagoDeuda.value = selectedId;
  }

  var periodo = document.getElementById("deuda-filtro-periodo").value;
  var sucursalFiltro = document.getElementById("deuda-filtro-sucursal").value;
  var fechasFiltro = periodo === "todo" ? null : fechasDePeriodo(periodo, document.getElementById("deuda-desde").value, document.getElementById("deuda-hasta").value);
  var deudaFiltrada = allDeudas.filter(function(deuda) {
    var sucursalDeuda = deuda.sucursal || "global";
    if (sucursalFiltro && sucursalDeuda !== sucursalFiltro) return false;
    if (fechasFiltro && fechasFiltro.indexOf(deuda.fecha) === -1) return false;
    return true;
  });

  var porCat = {};
  Object.keys(CATS_DEUDA).forEach(function(k) { porCat[k] = 0; });
  deudaFiltrada.forEach(function(d) {
    var key = porCat[d.categoria] !== undefined ? d.categoria : "proveedores";
    porCat[key] += d.montoActual || 0;
  });
  porCat.sueldos = sueldosGlobal.pendiente;
  var totalDeuda = Object.keys(porCat).reduce(function(a, k) { return a + porCat[k]; }, 0);
  if (window.Chart) {
    if (charts.deudas) charts.deudas.destroy();
    charts.deudas = new Chart(document.getElementById("chart-deudas-categorias"), {
      type: "bar",
      data: { labels: Object.keys(CATS_DEUDA).map(function(key) { return CATS_DEUDA[key]; }), datasets: [{ data: Object.keys(CATS_DEUDA).map(function(key) { return porCat[key]; }), backgroundColor: "#ff6b6bbb", borderRadius: 4 }] },
      options: { indexAxis: "y", responsive: true, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function(ctx) { return fmtFull(ctx.raw); } } } }, scales: { x: { ticks: { color: "#888", callback: function(value) { return fmtM(value); } }, grid: { color: "#26313c" } }, y: { ticks: { color: "#aaa" }, grid: { display: false } } } }
    });
  }

  strip.innerHTML =
    '<div class="deuda-strip-total">' +
      '<div class="ds-label">Total adeudado</div>' +
      '<div class="ds-val">' + fmtFull(totalDeuda) + '</div>' +
    '</div>';

  lista.innerHTML = "";
  Object.keys(CATS_DEUDA).forEach(function(cat) {
    var esSueldos = cat === "sueldos";
    var deudas_cat = esSueldos ? [] : deudaFiltrada
      .filter(function(d) { return d.categoria === cat; })
      .sort(function(a, b) { return b.timestamp - a.timestamp; });
    var totalCat = porCat[cat] || 0;

    var card = document.createElement("div");
    card.className = "deuda-cat-card " + (totalCat > 0 ? "deuda-cat-activa" : "deuda-cat-vacia");

    var itemsHtml = "";
    if (esSueldos) {
      var pctSueldos = sueldosGlobal.total > 0 ? Math.round(sueldosGlobal.pagado / sueldosGlobal.total * 100) : 0;
      itemsHtml =
        '<div class="deuda-item">' +
          '<div class="deuda-item-top">' +
            '<div class="deuda-item-left">' +
              '<div class="deuda-desc">Sueldos pendientes · ciclo ' + sueldosGlobal.ciclo + '</div>' +
              '<div class="deuda-fecha">Total automático de la pestaña Sueldos</div>' +
            '</div>' +
            '<div class="deuda-item-right">' +
              '<div class="deuda-monto-orig">Base: ' + fmtFull(sueldosGlobal.total) + '</div>' +
              '<div class="deuda-monto-actual">' + fmtFull(sueldosGlobal.pendiente) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="deuda-bar-bg"><div class="deuda-bar-fill" style="width:' + pctSueldos + '%;background:var(--green)"></div></div>' +
          '<div class="deuda-bar-label">' + pctSueldos + '% abonado · total global, sin discriminar empleados ni sucursales</div>' +
        '</div>';
    }
    deudas_cat.forEach(function(d) {
      // CORRECCIÓN: multiplicar por 100, no por 10
      var pct      = d.montoOriginal > 0 ? Math.round((1 - d.montoActual / d.montoOriginal) * 100) : 0;
      var barColor = pct >= 75 ? "var(--green)" : pct >= 40 ? "#f0a500" : "var(--red)";
      var pagosHtml = "";
      if (d.pagos && d.pagos.length) {
        pagosHtml = '<div class="deuda-pagos">' +
          d.pagos.map(function(p) {
            return '<span class="deuda-pago-chip">−' + fmtM(p.monto) + ' · ' + fechaDDMMAAAA(p.fecha) + (p.detalle ? ' · ' + esc(p.detalle) : '') + '</span>';
          }).join("") +
        '</div>';
      }
      itemsHtml +=
        '<div class="deuda-item">' +
          '<div class="deuda-item-top">' +
            '<div class="deuda-item-left">' +
              (d.descripcion ? '<div class="deuda-desc">' + esc(d.descripcion) + '</div>' : '') +
              '<div class="deuda-fecha">Registrada: ' + fechaDDMMAAAA(d.fecha) + '</div>' +
            '</div>' +
            '<div class="deuda-item-right">' +
              '<div class="deuda-monto-orig">Original: ' + fmtFull(d.montoOriginal) + '</div>' +
              '<div class="deuda-monto-actual">' + fmtFull(d.montoActual) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="deuda-bar-bg"><div class="deuda-bar-fill" style="width:' + pct + '%;background:' + barColor + '"></div></div>' +
          '<div class="deuda-bar-label">' + pct + '% abonado</div>' +
          pagosHtml +
          '<div class="deuda-actions">' +
            '<button class="deuda-btn-del" data-id="' + d._id + '">✕</button>' +
          '</div>' +
        '</div>';
    });

    card.innerHTML =
      '<div class="deuda-cat-header">' +
        '<div class="deuda-cat-nombre">' + CATS_DEUDA[cat] + '</div>' +
        '<div class="deuda-cat-total ' + (totalCat > 0 ? "deuda-total-rojo" : "deuda-total-cero") + '">' + fmtFull(totalCat) + '</div>' +
      '</div>' +
      (itemsHtml ? '<div class="deuda-items-wrap">' + itemsHtml + '</div>' : '');
    lista.appendChild(card);
  });

  lista.querySelectorAll(".deuda-btn-del").forEach(function(btn) {
    btn.addEventListener("click", function() { eliminarDeuda(btn.getAttribute("data-id")); });
  });
}

function fechaDDMMAAAA(fecha) {
  if (!fecha) return "—";
  var partes = String(fecha).slice(0, 10).split("-");
  return partes.length === 3 ? partes[2] + "/" + partes[1] + "/" + partes[0] : fecha;
}

function fechaDDMM(fecha) {
  if (!fecha) return "—";
  var partes = String(fecha).slice(0, 10).split("-");
  return partes.length === 3 ? partes[2] + "/" + partes[1] : fecha;
}

function registrarPagoDeuda() {
  var categoria = document.getElementById("deuda-pago-categoria").value;
  var deudaId = document.getElementById("deuda-pago-id").value;
  var monto = parseFloat(document.getElementById("deuda-pago-monto").value) || 0;
  var fecha = document.getElementById("deuda-pago-fecha").value;
  var detalle = document.getElementById("deuda-pago-detalle").value.trim();
  var error = document.getElementById("deuda-pago-error");
  var button = document.getElementById("btn-registrar-pago");
  var deuda = allDeudas.find(function(item) { return item._id === deudaId && item.categoria === categoria; });

  if (!deuda || !fecha || monto <= 0) {
    error.textContent = "Seleccioná categoría y deuda, indicá fecha y un monto válido.";
    error.classList.remove("hidden");
    return;
  }
  if (monto > deuda.montoActual) {
    error.textContent = "El pago supera el saldo actual de la deuda.";
    error.classList.remove("hidden");
    return;
  }

  error.classList.add("hidden");
  button.disabled = true;
  button.textContent = "Registrando...";
  var ref = firebase.database().ref("deudas/" + deudaId);
  ref.transaction(function(current) {
    if (!current || monto > (current.montoActual || 0)) return;
    var pagos = Array.isArray(current.pagos) ? current.pagos.slice() : [];
    pagos.push({ monto: monto, fecha: fecha, detalle: detalle, timestamp: Date.now() });
    current.pagos = pagos;
    current.montoActual = Math.max((current.montoActual || 0) - monto, 0);
    return current;
  }).then(function(result) {
    if (!result.committed) throw new Error("El saldo cambió; actualizá la selección e intentá otra vez.");
    var actualizado = result.snapshot.val();
    if (actualizado.montoActual === 0) {
      return firebase.database().ref("deudas_historial").push(
        Object.assign({}, actualizado, { saldadaEl: fecha, saldadaTs: Date.now() })
      ).then(function() { return ref.remove(); });
    }
    return null;
  }).then(function() {
    document.getElementById("deuda-pago-monto").value = "";
    document.getElementById("deuda-pago-detalle").value = "";
  }).catch(function(err) {
    error.textContent = err.message || "No se pudo registrar el pago.";
    error.classList.remove("hidden");
  }).finally(function() {
    button.disabled = false;
    button.textContent = "+ Registrar Pago";
  });
}

// ===================== SECCIÓN: SUELDOS =====================

// Payment cycle: starts on the 23rd of each month.
// If today < 23, we're in last month's cycle; if today >= 23 we're in current month's cycle.
function cicloActual() {
  var d = new Date();
  return d.getDate() < 23 ? sumarMes(mesActual(), -1) : mesActual();
}

function pagoEmpleadoCiclo(emp, ciclo) {
  var base = Number(emp.sueldoBase) || 0;
  if (emp.pagoCiclo === ciclo && emp.pagoMonto != null) return Math.min(base, Math.max(0, Number(emp.pagoMonto) || 0));
  if (emp.pagadoCiclo === ciclo) return base; // compat
  return 0;
}

function resumenSueldos(empleados) {
  var ciclo = cicloActual();
  var total = 0;
  var pagado = 0;
  (empleados || allEmpleados).forEach(function(emp) {
    var base = Number(emp.sueldoBase) || 0;
    total += base;
    pagado += pagoEmpleadoCiclo(emp, ciclo);
  });
  return { ciclo: ciclo, total: total, pagado: pagado, pendiente: Math.max(total - pagado, 0) };
}

function renderSueldos() {
  var sucursalFiltro = document.getElementById("sueldos-sucursal-filtro").value;
  var busqueda = document.getElementById("sueldos-buscar").value.trim().toLowerCase();
  var scopeEmpleados = allEmpleados.filter(function(emp) { return !sucursalFiltro || emp.sucursal === sucursalFiltro; });
  var empleadosVisibles = scopeEmpleados.filter(function(emp) {
    return !busqueda || [emp.nombre, emp.id, emp.dni, emp.puesto].some(function(value) { return String(value || "").toLowerCase().includes(busqueda); });
  });
  var resumen = resumenSueldos(scopeEmpleados);
  var cicloActualId = resumen.ciclo;
  var total = resumen.total;
  var pagado = resumen.pagado;
  var baseEl = document.getElementById("sueldos-base-val");
  var paidEl = document.getElementById("sueldos-pagado-val");
  var pendingEl = document.getElementById("sueldos-total-val");
  if (baseEl) baseEl.textContent = fmtFull(total);
  if (paidEl) paidEl.textContent = fmtFull(pagado);
  if (pendingEl) pendingEl.textContent = fmtFull(total - pagado);

  if (window.Chart) {
    if (charts.sueldos) charts.sueldos.destroy();
    var bases = SUCURSALES.map(function(suc) {
      return allEmpleados.filter(function(emp) { return emp.sucursal === suc; }).reduce(function(sum, emp) { return sum + (Number(emp.sueldoBase) || 0); }, 0);
    });
    var pagos = SUCURSALES.map(function(suc) {
      return allEmpleados.filter(function(emp) { return emp.sucursal === suc; }).reduce(function(sum, emp) { return sum + pagoEmpleadoCiclo(emp, cicloActualId); }, 0);
    });
    charts.sueldos = new Chart(document.getElementById("chart-sueldos-sucursal"), {
      type: "bar",
      data: { labels: SUCURSALES, datasets: [
        { label: "Pagado", data: pagos, backgroundColor: "#00e676bb", stack: "sueldos" },
        { label: "Pendiente", data: bases.map(function(base, index) { return Math.max(base - pagos[index], 0); }), backgroundColor: "#f0a500bb", stack: "sueldos" }
      ] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: chartLegendPosition("top"), labels: { color: "#aaa", font: { size: window.innerWidth < 768 ? 9 : 11 }, boxWidth: 8, padding: 8 } }, tooltip: { callbacks: { label: function(ctx) { return ctx.dataset.label + ": " + fmtFull(ctx.raw); } } } }, scales: { x: { stacked: true, ticks: { color: "#aaa", font: { size: 9 } }, grid: { display: false } }, y: { stacked: true, ticks: { color: "#888", font: { size: 9 }, callback: function(value) { return fmtM(value); } }, grid: { color: "#26313c" } } } }
    });
  }

  var tbody = document.getElementById("emp-tabla-tbody");
  if (!tbody) return;
  tbody.innerHTML = "";

  if (!empleadosVisibles.length) {
    tbody.innerHTML = "<tr><td colspan='7' class='fact-empty-row'>Sin empleados registrados.</td></tr>";
    return;
  }

  // Update sort icon in headers
  document.querySelectorAll(".emp-th-sort").forEach(function(th) {
    var icon = th.querySelector(".sort-icon");
    if (!icon) return;
    icon.textContent = th.getAttribute("data-col") === sueldosSortCol
      ? (sueldosSortDir === "asc" ? "↑" : "↓")
      : "⇅";
  });

  var NUMERIC = ["sueldoBase"];
  var sorted  = empleadosVisibles.slice().sort(function(a, b) {
    var va = a[sueldosSortCol] != null ? a[sueldosSortCol] : "";
    var vb = b[sueldosSortCol] != null ? b[sueldosSortCol] : "";
    if (NUMERIC.indexOf(sueldosSortCol) !== -1) {
      va = parseFloat(String(va).replace(/\D/g, "")) || 0;
      vb = parseFloat(String(vb).replace(/\D/g, "")) || 0;
      return sueldosSortDir === "asc" ? va - vb : vb - va;
    }
    var cmp = String(va).localeCompare(String(vb), "es", { sensitivity: "base" });
    return sueldosSortDir === "asc" ? cmp : -cmp;
  });

  var ciclo = cicloActual();
  sorted.forEach(function(emp) {
    var c      = COLORS[emp.sucursal] || "#888";
    var base   = Number(emp.sueldoBase) || 0;
    var pagado = pagoEmpleadoCiclo(emp, ciclo);
    var completo = base > 0 && pagado >= base;
    var tr     = document.createElement("tr");
    tr.innerHTML =
      "<td class='emp-td-nombre'>" + esc(emp.nombre  || "—") + "</td>" +
      "<td><span class='fact-suc-badge' style='color:" + c + "'>" + esc(emp.sucursal || "—") + "</span></td>" +
      "<td class='emp-td-sueldo'>" + fmtFull(base) + "</td>" +
      "<td class='emp-td-puesto'>" + esc(emp.puesto  || "—") + "</td>" +
      "<td class='emp-td-id'>"     + esc(emp.id     || "—") + "</td>" +
      "<td class='emp-td-pago'>" +
        "<div class='emp-pago-wrap'>" +
          "<span class='emp-pago-prefix'>$</span>" +
          "<input type='number' class='emp-pago-input' data-id='" + emp._id + "' min='0' max='" + base + "' step='1' value='" + (pagado || "") + "' placeholder='0'>" +
          "<button class='emp-btn-pago-max" + (completo ? " active" : "") + "' data-id='" + emp._id + "' title='Marcar 100%'>100%</button>" +
        "</div>" +
        "<div class='emp-pago-sub " + (completo ? "ok" : (pagado > 0 ? "parcial" : "")) + "'>" + (completo ? "Pagado" : (pagado > 0 ? "Resta " + fmtFull(Math.max(base - pagado, 0)) : "Pendiente")) + "</div>" +
      "</td>" +
      "<td class='emp-td-acc'>" +
        "<button class='emp-btn-edit' data-id='" + emp._id + "'>✎</button>" +
        "<button class='fact-btn-del' data-id='" + emp._id + "'>✕</button>" +
      "</td>";
    tbody.appendChild(tr);
  });

  tbody.querySelectorAll(".emp-btn-edit").forEach(function(btn) {
    btn.addEventListener("click", function() { editarEmpleado(btn.getAttribute("data-id")); });
  });
  tbody.querySelectorAll(".fact-btn-del").forEach(function(btn) {
    btn.addEventListener("click", function() { eliminarEmpleado(btn.getAttribute("data-id")); });
  });

  function guardarPagoParcial(empId, monto) {
    var emp = allEmpleados.find(function(item) { return item._id === empId; });
    if (!emp) return;
    var base = Number(emp.sueldoBase) || 0;
    var valor = Math.min(base, Math.max(0, Math.round(Number(monto) || 0)));
    var prevCiclo = emp.pagoCiclo;
    var prevMonto = emp.pagoMonto;
    var prevLegacy = emp.pagadoCiclo;
    emp.pagoCiclo = valor > 0 ? cicloActualId : "";
    emp.pagoMonto = valor;
    emp.pagadoCiclo = valor >= base && base > 0 ? cicloActualId : "";
    renderSueldos();
    firebase.database().ref("empleados/" + empId).update({
      pagoCiclo: emp.pagoCiclo,
      pagoMonto: valor,
      pagadoCiclo: emp.pagadoCiclo
    }).catch(function(err) {
      emp.pagoCiclo = prevCiclo;
      emp.pagoMonto = prevMonto;
      emp.pagadoCiclo = prevLegacy;
      renderSueldos();
      alert("No se pudo actualizar el pago: " + err.message);
    });
  }

  tbody.querySelectorAll(".emp-pago-input").forEach(function(inp) {
    inp.addEventListener("change", function() {
      guardarPagoParcial(inp.getAttribute("data-id"), inp.value);
    });
  });
  tbody.querySelectorAll(".emp-btn-pago-max").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var empId = btn.getAttribute("data-id");
      var emp = allEmpleados.find(function(item) { return item._id === empId; });
      if (!emp) return;
      var base = Number(emp.sueldoBase) || 0;
      var actual = pagoEmpleadoCiclo(emp, cicloActualId);
      guardarPagoParcial(empId, actual >= base ? 0 : base);
    });
  });
}

function guardarEmpleado() {
  var id     = document.getElementById("emp-id").value.trim();
  var nombre = document.getElementById("emp-nombre").value.trim();
  var dni    = document.getElementById("emp-dni").value.trim();
  var suc    = document.getElementById("emp-sucursal").value;
  var puesto = document.getElementById("emp-puesto").value.trim();
  var sueldoParsed = window.VVCore ? VVCore.parseAmount(document.getElementById("emp-sueldo").value) : { ok: true, value: parseFloat(document.getElementById("emp-sueldo").value) || 0, error: "" };
  var sueldo = sueldoParsed.value;

  if (!nombre) { alert("Ingresá el nombre."); return; }
  if (!suc)    { alert("Seleccioná una sucursal."); return; }
  if (!puesto) { alert("Ingresá el puesto."); return; }
  if (!sueldoParsed.ok || !sueldo) { alert(sueldoParsed.error || "Ingresá el sueldo base."); return; }

  var btn = document.getElementById("btn-guardar-empleado");
  btn.disabled    = true;
  btn.textContent = "Verificando...";

  pedirClaveAdmin().then(function(ok) {
    if (!ok) {
      btn.disabled    = false;
      btn.textContent = "+ Agregar empleado";
      return;
    }
    btn.textContent = "Guardando...";
    firebase.database().ref("empleados").push({
      id: id, nombre: nombre, dni: dni, sucursal: suc,
      puesto: puesto, sueldoBase: sueldo, timestamp: Date.now()
    })
    .then(function() {
      if (window.VVCore) VVCore.audit("empleado.crear", nombre + " · " + suc);
      UI.toast("Empleado agregado.", "ok");
      document.getElementById("emp-id").value      = "";
      document.getElementById("emp-nombre").value  = "";
      document.getElementById("emp-dni").value     = "";
      document.getElementById("emp-sucursal").value = "";
      document.getElementById("emp-puesto").value  = "";
      document.getElementById("emp-sueldo").value  = "";
    })
    .catch(function(e) { alert("Error al guardar: " + e.message); })
    .finally(function() { btn.disabled = false; btn.textContent = "+ Agregar empleado"; });
  });
}

function editarEmpleado(id) {
  var emp = allEmpleados.find(function(e) { return e._id === id; });
  if (!emp) return;

  var overlay   = document.getElementById("emp-edit-modal");
  var saveBtn   = document.getElementById("emp-edit-save-btn");
  var cancelBtn = document.getElementById("emp-edit-cancel-btn");
  var errEl     = document.getElementById("emp-edit-error");

  document.getElementById("emp-edit-id").value     = emp.id      || "";
  document.getElementById("emp-edit-nombre").value = emp.nombre  || "";
  document.getElementById("emp-edit-dni").value    = emp.dni     || "";
  document.getElementById("emp-edit-suc").value    = emp.sucursal || "";
  document.getElementById("emp-edit-puesto").value = emp.puesto  || "";
  document.getElementById("emp-edit-sueldo").value = emp.sueldoBase || "";

  errEl.classList.add("hidden");
  saveBtn.disabled    = false;
  saveBtn.textContent = "Guardar cambios";
  overlay.classList.remove("hidden");

  function cerrar() {
    overlay.classList.add("hidden");
    saveBtn.removeEventListener("click", guardar);
    cancelBtn.removeEventListener("click", cerrar);
  }

  function guardar() {
    var nombre = document.getElementById("emp-edit-nombre").value.trim();
    var suc    = document.getElementById("emp-edit-suc").value;
    var puesto = document.getElementById("emp-edit-puesto").value.trim();
    var sueldo = parseFloat(document.getElementById("emp-edit-sueldo").value) || 0;

    if (!nombre || !suc || !puesto || !sueldo) {
      errEl.textContent = "Completá todos los campos obligatorios.";
      errEl.classList.remove("hidden");
      return;
    }

    saveBtn.disabled    = true;
    saveBtn.textContent = "Guardando...";

    firebase.database().ref("empleados/" + id).update({
      id:         document.getElementById("emp-edit-id").value.trim(),
      nombre:     nombre,
      dni:        document.getElementById("emp-edit-dni").value.trim(),
      sucursal:   suc,
      puesto:     puesto,
      sueldoBase: sueldo
    })
    .then(function() { cerrar(); })
    .catch(function(e) {
      errEl.textContent = "Error al guardar: " + e.message;
      errEl.classList.remove("hidden");
      saveBtn.disabled    = false;
      saveBtn.textContent = "Guardar cambios";
    });
  }

  saveBtn.addEventListener("click", guardar);
  cancelBtn.addEventListener("click", cerrar);
}

function eliminarEmpleado(id) {
  pedirClaveAdmin().then(function(ok) {
    if (!ok) { alert("Clave incorrecta."); return; }
    return UI.confirm("¿Eliminar este empleado?", { danger: true }).then(function(conf) {
      if (!conf) return;
      return firebase.database().ref("empleados/" + id).remove().then(function() {
        if (window.VVCore) VVCore.audit("empleado.eliminar", id);
        UI.toast("Empleado eliminado.", "warn");
      });
    });
  });
}

function exportarEmpleadosExcel() {
  if (!allEmpleados.length) { UI.toast("No hay empleados para exportar.", "error"); return; }
  var ciclo = cicloActual();
  var filtroSuc = document.getElementById("sueldos-sucursal-filtro").value;
  var busqueda = document.getElementById("sueldos-buscar").value.trim().toLowerCase();
  var lista = allEmpleados.filter(function(emp) {
    if (filtroSuc && emp.sucursal !== filtroSuc) return false;
    return !busqueda || [emp.nombre, emp.id, emp.dni, emp.puesto].some(function(v) { return String(v || "").toLowerCase().includes(busqueda); });
  }).sort(function(a, b) { return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"); });
  if (!lista.length) { UI.toast("No hay empleados para exportar.", "error"); return; }

  var header = ["ID / Legajo", "Nombre completo", "DNI", "Sucursal", "Puesto", "Sueldo base", "Abonado ciclo " + ciclo, "Pendiente ciclo " + ciclo, "Estado ciclo " + ciclo, "Ciclo pago", "Registrado"];
  var rows = [header];
  lista.forEach(function(emp) {
    var base = Number(emp.sueldoBase) || 0;
    var pagado = pagoEmpleadoCiclo(emp, ciclo);
    var pendiente = Math.max(base - pagado, 0);
    rows.push([
      emp.id || "", emp.nombre || "", emp.dni || "", emp.sucursal || "", emp.puesto || "",
      base, pagado, pendiente,
      (base > 0 && pagado >= base) ? "Pagado" : (pagado > 0 ? "Parcial" : "Pendiente"),
      emp.pagoCiclo || emp.pagadoCiclo || "",
      emp.timestamp ? new Date(emp.timestamp).toLocaleString("es-AR") : ""
    ]);
  });
  function escXml(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  var xml = '<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
    '<Styles><Style ss:ID="hdr"><Font ss:Bold="1"/><Interior ss:Color="#DDEBF7" ss:Pattern="Solid"/></Style></Styles>' +
    '<Worksheet ss:Name="Empleados"><Table>' + rows.map(function(row, i) {
      return '<Row>' + row.map(function(v) {
        var num = typeof v === "number" && isFinite(v);
        return '<Cell' + (i === 0 ? ' ss:StyleID="hdr"' : '') + '><Data ss:Type="' + (num ? "Number" : "String") + '">' + (num ? v : escXml(v)) + '</Data></Cell>';
      }).join("") + '</Row>';
    }).join("") + '</Table></Worksheet></Workbook>';
  var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "empleados_" + fechaOperativa() + ".xls";
  document.body.appendChild(a);
  a.click();
  setTimeout(function() { URL.revokeObjectURL(url); a.remove(); }, 100);
  UI.toast("Lista de empleados exportada.", "ok");
}

function initSueldos() {
  var content = document.getElementById("sueldos-content");

  if (!adminAuthValida()) {
    pedirClaveAdmin().then(function(ok) {
      if (ok) initSueldos();
    });
    return;
  }

  content.style.display = "block";
  document.getElementById("btn-guardar-empleado").onclick = guardarEmpleado;
  document.getElementById("btn-export-empleados").onclick = exportarEmpleadosExcel;

  // One-time event handler setup
  if (!sueldosInitedOnce) {
    sueldosInitedOnce = true;
    document.getElementById("sueldos-sucursal-filtro").addEventListener("change", renderSueldos);
    document.getElementById("sueldos-buscar").addEventListener("input", renderSueldos);

    // Bidirectional column sort
    document.querySelectorAll(".emp-th-sort").forEach(function(th) {
      th.addEventListener("click", function() {
        var col = th.getAttribute("data-col");
        if (sueldosSortCol === col) {
          sueldosSortDir = sueldosSortDir === "asc" ? "desc" : "asc";
        } else {
          sueldosSortCol = col;
          sueldosSortDir = "asc";
        }
        renderSueldos();
      });
    });

    // Collapsible new-employee form
    var toggleBtn = document.getElementById("btn-toggle-emp-form");
    var formWrap  = document.getElementById("emp-form-wrap");
    if (toggleBtn && formWrap) {
      toggleBtn.addEventListener("click", function() {
        var open = formWrap.style.display !== "none";
        formWrap.style.display = open ? "none" : "block";
        toggleBtn.textContent  = open ? "+ Nuevo empleado" : "− Cerrar formulario";
      });
    }
  }

  if (sueldosRef) return; // Firebase listener ya activo — no duplicar
  sueldosRef = firebase.database().ref("empleados");
  sueldosRef.on("value", function(snap) {
    allEmpleados = [];
    if (snap.exists()) {
      snap.forEach(function(child) {
        allEmpleados.push(Object.assign({ _id: child.key }, child.val()));
      });
    }
    renderSueldos();
  });
}

function initDeudas() {
  document.getElementById("btn-guardar-deuda").addEventListener("click", guardarDeuda);
  document.getElementById("deuda-pago-fecha").value = today();
  document.getElementById("deuda-pago-categoria").addEventListener("change", renderDeudas);
  document.getElementById("btn-registrar-pago").addEventListener("click", registrarPagoDeuda);
  document.getElementById("deuda-filtro-periodo").addEventListener("change", function() {
    var custom = document.getElementById("deuda-filtro-periodo").value === "custom";
    document.getElementById("deuda-custom-range").classList.toggle("hidden", !custom);
    renderDeudas();
  });
  document.getElementById("deuda-filtro-sucursal").addEventListener("change", renderDeudas);
  ["deuda-desde", "deuda-hasta"].forEach(function(id) {
    document.getElementById(id).addEventListener("change", renderDeudas);
  });
  firebase.database().ref("deudas").on("value", function(snap) {
    allDeudas = [];
    if (snap.exists()) {
      snap.forEach(function(child) {
        allDeudas.push(Object.assign({ _id: child.key }, child.val()));
      });
    }
    if (sectionActual === "deudas") renderDeudas();
  });
}

var cierresSnapCache = null; // cache del último snapshot de cierres

// ===================== FIREBASE =====================
function initFirebase() {
  if (!empleadosAnalyticsRef) {
    empleadosAnalyticsRef = firebase.database().ref("empleados");
    empleadosAnalyticsRef.on("value", function(snap) {
      allEmpleados = [];
      if (snap.exists()) snap.forEach(function(child) {
        allEmpleados.push(Object.assign({ _id: child.key }, child.val()));
      });
      if (sectionActual === "objetivos") renderObjetivos();
      if (sectionActual === "sueldos") renderSueldos();
      if (sectionActual === "deudas") renderDeudas();
    });
  }
  firebase.database().ref("registros").on("value", function(snap) {
    allData = {};
    if (snap.exists()) {
      snap.forEach(function(daySnap) {
        var fecha = daySnap.key;
        allData[fecha] = {};
        daySnap.forEach(function(sucSnap) {
          allData[fecha][sucSnap.key] = [];
          sucSnap.forEach(function(regSnap) {
            allData[fecha][sucSnap.key].push(regSnap.val());
          });
        });
      });
    }
    clearAggCache();
    renderHome();
    // Recalcular efectivo acumulado con los registros actualizados
    renderCierreStrip(cierresSnapCache);
    if (sectionActual === "objetivos") renderObjetivos();
    if (sectionActual === "egresos")   renderEgresos(periodEgresos);
    if (sectionActual === "merma")     renderMerma();
    if (sectionActual === "historial") renderHistorial(periodHist);
    if (sectionActual === "semanal")   renderSemanal();
  });

  // Listener de cierres — pasa el snapshot completo para calcular efectivo acumulado
  firebase.database().ref("cierres").on("value", function(cierresSnap) {
    cierresSnapCache = cierresSnap;
    renderCierreStrip(cierresSnap);
    if (sectionActual === "home") renderFeed(); // refresh feed so cierre cards appear
  });

  firebase.database().ref("config/objetivos").on("value", function(snap) {
    todosObjetivos = {};
    if (snap.exists()) {
      snap.forEach(function(mesSnap) {
        todosObjetivos[mesSnap.key] = mesSnap.val();
      });
    }
    if (sectionActual === "objetivos") renderObjetivos();
    if (sectionActual === "historial")  renderHistorial(periodHist);
  });

  firebase.database().ref("facturas").on("value", function(snap) {
    allFacturas = [];
    if (snap.exists()) {
      snap.forEach(function(child) {
        allFacturas.push(Object.assign({ _id: child.key }, child.val()));
      });
    }
    updateProveedoresDatalist();
    var dlNum = document.getElementById("numeros-list");
    if (dlNum) {
      var numeros = [];
      allFacturas.forEach(function(f) {
        if (f.numero && numeros.indexOf(f.numero) === -1) numeros.push(f.numero);
      });
      numeros.sort();
      dlNum.innerHTML = numeros.map(function(n) {
        return '<option value="' + esc(n) + '">';
      }).join("");
    }
    if (sectionActual === "facturas")    renderFacturas();
    if (sectionActual === "proveedores") renderProveedores();
    if (sectionActual === "objetivos")   renderObjetivos();
    renderSemanal();
    sincronizarMediosPagoDesdeFacturas();
  });
}

// ===================== SECCIÓN: PROVEEDORES =====================
function normalizarProv(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[.,\-']/g, "")
    .replace(/\b(srl|sa|sac|sacif|sas|srlu|sl|inc|corp|ltda?)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  var m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  var prev = [], curr = [];
  for (var j = 0; j <= n; j++) prev[j] = j;
  for (var i = 1; i <= m; i++) {
    curr[0] = i;
    for (var j = 1; j <= n; j++) {
      curr[j] = a[i-1] === b[j-1] ? prev[j-1]
        : 1 + Math.min(prev[j], curr[j-1], prev[j-1]);
    }
    prev = curr.slice();
  }
  return prev[n];
}

function buildProvLookup() {
  var lookup = {};
  allProveedores.forEach(function(p) {
    if (p.nombre) lookup[p.nombre.toLowerCase()] = p._id;
    (p.variantes || []).forEach(function(v) {
      lookup[v.toLowerCase()] = p._id;
    });
  });
  return lookup;
}

var mediosPagoSyncEnCurso = false;
function sincronizarMediosPagoDesdeFacturas() {
  if (mediosPagoSyncEnCurso || !allFacturas || !allProveedores || !allFacturas.length || !allProveedores.length) return;
  var lookup = buildProvLookup();
  var porProv = {};
  allFacturas.forEach(function(f) {
    if (PROV_FICHA_MEDIOS.indexOf(f.medioPago) < 0) return;
    var pid = f.proveedorId || (f.proveedor ? lookup[String(f.proveedor).toLowerCase()] : null);
    if (!pid) return;
    if (!porProv[pid]) porProv[pid] = { medios: {}, dias: null };
    porProv[pid].medios[f.medioPago] = true;
    if (f.medioPago === "cheque" && f.diasCheque != null &&
        isFinite(Number(f.diasCheque)) && Number(f.diasCheque) >= 0) {
      porProv[pid].dias = Number(f.diasCheque);
    }
  });
  var updates = {};
  allProveedores.forEach(function(p) {
    var data = porProv[p._id];
    if (!data) return;
    var mp = (p.ficha && p.ficha.mediosPago) || {};
    var cambios = {};
    PROV_FICHA_MEDIOS.forEach(function(k) {
      if (data.medios[k] && mp[k] !== true) cambios["ficha/mediosPago/" + k] = true;
    });
    if (!Object.keys(cambios).length) return;
    cambios["ficha/actualizadoEn"] = Date.now();
    if (data.dias != null && !(p.ficha && p.ficha.diasCheque != null && p.ficha.diasCheque !== "")) {
      cambios["ficha/diasCheque"] = data.dias;
    }
    updates[p._id] = cambios;
  });
  if (!Object.keys(updates).length) return;
  mediosPagoSyncEnCurso = true;
  var ref = firebase.database().ref("config/proveedores");
  Promise.all(Object.keys(updates).map(function(id) {
    return Promise.resolve(ref.child(id).update(updates[id]));
  })).catch(function() {}).finally(function() { mediosPagoSyncEnCurso = false; });
}

function getUniqueRawNames() {
  var seen = {}, names = [];
  allFacturas.forEach(function(f) {
    if (!f.proveedor) return;
    var key = f.proveedor.toLowerCase();
    if (!seen[key]) { seen[key] = true; names.push(f.proveedor); }
  });
  return names;
}

function getProvStats(variantes, filtros) {
  var varSet = {};
  (variantes || []).forEach(function(v) { varSet[v.toLowerCase()] = true; });
  var count = 0, total = 0;
  allFacturas.forEach(function(f) {
    if (filtros && filtros.sucursal && f.sucursal !== filtros.sucursal) return;
    if (filtros && filtros.desde && f.fecha < filtros.desde) return;
    if (filtros && filtros.hasta && f.fecha > filtros.hasta) return;
    if (f.proveedor && varSet[f.proveedor.toLowerCase()]) {
      count++; total += (f.monto || 0);
    }
  });
  return { count: count, total: total };
}

function getCountForRaw(rawName) {
  var key = rawName.toLowerCase();
  return allFacturas.filter(function(f) {
    return f.proveedor && f.proveedor.toLowerCase() === key;
  }).length;
}

function findSugerencias(unmatched) {
  var normed = unmatched.map(normalizarProv);
  var pairs = [], used = {};
  for (var i = 0; i < unmatched.length; i++) {
    if (used[i] || !normed[i] || normed[i].length < 4) continue;
    for (var j = i + 1; j < unmatched.length; j++) {
      if (used[j] || !normed[j] || normed[j].length < 4) continue;
      var d = levenshtein(normed[i], normed[j]);
      if (d <= 2) {
        pairs.push([unmatched[i], unmatched[j]]);
        used[i] = true; used[j] = true;
        break;
      }
    }
  }
  return pairs;
}

function updateProveedoresDatalist() {
  var dl = document.getElementById("proveedores-list");
  if (!dl) return;
  var nombres = {};
  allProveedores.forEach(function(p) { if (p.nombre) nombres[p.nombre] = true; });
  var lookup = buildProvLookup();
  allFacturas.forEach(function(f) {
    if (f.proveedor && !lookup[f.proveedor.toLowerCase()]) nombres[f.proveedor] = true;
  });
  var sorted = Object.keys(nombres).sort();
  dl.innerHTML = sorted.map(function(n) {
    return '<option value="' + esc(n) + '">';
  }).join("");
}

function renderProveedores() {
  if (sectionActual !== "proveedores") return;

  var buscar  = (document.getElementById("prov-buscar").value || "").toLowerCase().trim();
  var montoMin = parseFloat(document.getElementById("prov-monto-min").value) || 0;
  var montoMaxRaw = document.getElementById("prov-monto-max").value;
  var montoMax = montoMaxRaw === "" ? Infinity : parseFloat(montoMaxRaw);
  var estado = document.getElementById("prov-estado").value;
  var etiqueta = document.getElementById("prov-etiqueta").value.toLowerCase().trim();
  var val = function(id) { var el = document.getElementById(id); return el ? el.value : ""; };
  var fMedio  = val("prov-medio");
  var fCanal  = val("prov-canal");
  var fComp   = val("prov-completitud");
  var fActivo = val("prov-activo") || "activos";
  renderProximosPagos();
  var filtrosFactura = {
    sucursal: document.getElementById("prov-sucursal").value,
    desde: document.getElementById("prov-desde").value,
    hasta: document.getElementById("prov-hasta").value
  };
  var lookup  = buildProvLookup();
  var rawAll  = getUniqueRawNames();
  var statsAll = allProveedores.map(function(p) { return { proveedor: p, stats: getProvStats((p.variantes || []).concat(p.nombre || []), filtrosFactura) }; });
  var facturasScope = allFacturas.filter(function(f) {
    return (!filtrosFactura.sucursal || f.sucursal === filtrosFactura.sucursal) &&
      (!filtrosFactura.desde || f.fecha >= filtrosFactura.desde) &&
      (!filtrosFactura.hasta || f.fecha <= filtrosFactura.hasta);
  });
  var totalHistorico = facturasScope.reduce(function(total, f) { return total + (Number(f.monto) || 0); }, 0);
  var totalConFactura = statsAll.filter(function(item) { return item.stats.count > 0; }).length;
  var topProveedor = statsAll.slice().sort(function(a, b) { return b.stats.total - a.stats.total; })[0];
  if (window.Chart) {
    if (charts.proveedores) charts.proveedores.destroy();
    var topProveedores = statsAll.filter(function(item) { return item.stats.count > 0; }).sort(function(a, b) { return b.stats.total - a.stats.total; }).slice(0, 5);
    charts.proveedores = new Chart(document.getElementById("chart-prov-top"), {
      type: "bar",
      data: { labels: topProveedores.map(function(item) { return esc(item.proveedor.nombre); }), datasets: [{ data: topProveedores.map(function(item) { return item.stats.total; }), backgroundColor: "#00e676bb", borderRadius: 4 }] },
      options: { indexAxis: "y", responsive: true, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function(ctx) { return fmtFull(ctx.raw); } } } }, scales: { x: { ticks: { color: "#888", callback: function(value) { return fmtM(value); } }, grid: { color: "#26313c" } }, y: { ticks: { color: "#aaa" }, grid: { display: false } } } }
    });
  }
  document.getElementById("prov-kpis").innerHTML =
    '<div class="global-card"><div class="gc-label">Monto del período</div><div class="gc-val">' + fmtFull(totalHistorico) + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Facturas del período</div><div class="gc-val">' + facturasScope.length + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Promedio por proveedor</div><div class="gc-val">' + fmtFull(totalConFactura ? totalHistorico / totalConFactura : 0) + '</div></div>' +
    '<div class="global-card"><div class="gc-label">Mayor facturación</div><div class="gc-val">' + (topProveedor ? esc(topProveedor.proveedor.nombre) + ' · ' + fmtM(topProveedor.stats.total) : '—') + '</div></div>';

  var unmatched = rawAll.filter(function(n) { return !lookup[n.toLowerCase()]; });
  var sugerencias = findSugerencias(unmatched);
  var sugeridosSet = {};
  sugerencias.forEach(function(pair) {
    sugeridosSet[pair[0].toLowerCase()] = true;
    sugeridosSet[pair[1].toLowerCase()] = true;
  });
  var sinClasificar = unmatched.filter(function(n) { return !sugeridosSet[n.toLowerCase()]; });

  // --- Sugerencias ---
  var sugWrap  = document.getElementById("prov-sugerencias-wrap");
  var sugLista = document.getElementById("prov-sugerencias-lista");
  if (sugerencias.length) {
    sugWrap.style.display = "";
    sugLista.innerHTML = "";
    sugerencias.forEach(function(pair) {
      var card = document.createElement("div");
      card.className = "prov-sug-card";
      card.innerHTML =
        '<div class="prov-sug-nombres">' +
          '<span class="prov-sug-name">' + esc(pair[0]) + '</span>' +
          '<span class="prov-sug-badge">' + getCountForRaw(pair[0]) + '</span>' +
          '<span class="prov-sug-sep">·</span>' +
          '<span class="prov-sug-name">' + esc(pair[1]) + '</span>' +
          '<span class="prov-sug-badge">' + getCountForRaw(pair[1]) + '</span>' +
        '</div>' +
        '<button class="prov-btn-unif" data-a="' + encodeURIComponent(pair[0]) + '" data-b="' + encodeURIComponent(pair[1]) + '">Unificar</button>';
      sugLista.appendChild(card);
    });
    sugLista.querySelectorAll(".prov-btn-unif").forEach(function(btn) {
      btn.addEventListener("click", function() {
        abrirModalUnificar(
          decodeURIComponent(btn.getAttribute("data-a")),
          decodeURIComponent(btn.getAttribute("data-b"))
        );
      });
    });
  } else {
    sugWrap.style.display = "none";
  }

  // --- Sin clasificar ---
  var nuevosWrap  = document.getElementById("prov-nuevos-wrap");
  var nuevosLista = document.getElementById("prov-nuevos-lista");
  var filtradosSin = buscar
    ? sinClasificar.filter(function(n) { return n.toLowerCase().includes(buscar); })
    : sinClasificar;
  if (filtradosSin.length) {
    nuevosWrap.style.display = "";
    nuevosLista.innerHTML = "";
    filtradosSin.forEach(function(raw) {
      var chip = document.createElement("div");
      chip.className = "prov-nuevo-chip";
      chip.innerHTML =
        '<span class="prov-nuevo-name">' + esc(raw) + '</span>' +
        '<span class="prov-sug-badge">' + getCountForRaw(raw) + ' fact.</span>' +
        '<button class="prov-btn-asig" data-raw="' + encodeURIComponent(raw) + '">Asignar a existente</button>' +
        '<button class="prov-btn-crear" data-raw="' + encodeURIComponent(raw) + '">+ Crear proveedor</button>';
      nuevosLista.appendChild(chip);
    });
    nuevosLista.querySelectorAll(".prov-btn-crear").forEach(function(btn) {
      btn.addEventListener("click", function() {
        crearProveedorDesdeRaw(decodeURIComponent(btn.getAttribute("data-raw")));
      });
    });
    nuevosLista.querySelectorAll(".prov-btn-asig").forEach(function(btn) {
      btn.addEventListener("click", function() {
        abrirModalAsignar(decodeURIComponent(btn.getAttribute("data-raw")));
      });
    });
  } else {
    nuevosWrap.style.display = "none";
  }

  // --- Lista confirmada ---
  var lista = document.getElementById("prov-lista");
  var provFiltrados = allProveedores.filter(function(p) {
    var stats = getProvStats((p.variantes || []).concat(p.nombre || []), filtrosFactura);
    var tags = p.etiquetas || [];
    var f = p.ficha || {};
    var matchSearch = !buscar || p.nombre.toLowerCase().includes(buscar) ||
      (p.variantes || []).some(function(v) { return v.toLowerCase().includes(buscar); }) ||
      tags.some(function(tag) { return tag.toLowerCase().includes(buscar); });
    var matchTag = !etiqueta || tags.some(function(tag) { return tag.toLowerCase().includes(etiqueta); });
    var matchStatus = !estado || (estado === "con" ? stats.count > 0 : stats.count === 0);
    var matchActivo = fActivo === "todos" ||
      (fActivo === "inactivos" ? f.activo === false : f.activo !== false);
    var matchMedio = !fMedio || !!(f.mediosPago && f.mediosPago[fMedio] === true);
    var matchCanal = !fCanal || f.canalPedido === fCanal;
    var comp = provCompletitud(f);
    var matchComp = !fComp || (fComp === "completa" ? comp.completa : !comp.completa);
    return matchSearch && matchTag && matchStatus && matchActivo && matchMedio && matchCanal && matchComp &&
      stats.total >= montoMin && stats.total <= montoMax;
  });
  provFiltrados.sort(function(a, b) {
    var ca = provCompletitud(a.ficha).completa, cb = provCompletitud(b.ficha).completa;
    if (ca !== cb) return ca ? 1 : -1;
    var sa = getProvStats((a.variantes || []).concat(a.nombre || []), filtrosFactura).total;
    var sb = getProvStats((b.variantes || []).concat(b.nombre || []), filtrosFactura).total;
    return sb - sa || a.nombre.localeCompare(b.nombre);
  });

  if (!provFiltrados.length) {
    lista.innerHTML = '<div class="empty-state">' +
      (allProveedores.length === 0
        ? 'No hay proveedores aún. Clasificá los nombres del historial para armar la base.'
        : 'No hay proveedores que coincidan con la búsqueda.') +
      '</div>';
    return;
  }

  lista.innerHTML = "";
  provFiltrados.forEach(function(p) {
    var stats      = getProvStats((p.variantes || []).concat(p.nombre || []), filtrosFactura);
    var card       = document.createElement("div");
    card.className = "prov-card";
    var variasHtml = (p.variantes || []).map(function(v) {
      return '<span class="prov-var-chip" data-pid="' + p._id + '" data-v="' + encodeURIComponent(v) + '">' +
        esc(v) + ' <button class="prov-var-del" title="Quitar variante">✕</button></span>';
    }).join("");
    card.innerHTML =
      '<div class="prov-card-header">' +
        '<div class="prov-card-nombre" data-id="' + p._id + '" title="Ver vista 360">' + esc(p.nombre) + ' <span class="prov-360-hint">360°</span></div>' +
        '<div class="prov-card-acciones">' +
          '<button class="prov-btn-ficha" data-id="' + p._id + '">✎ Ficha</button>' +
          '<button class="prov-btn-edit" data-id="' + p._id + '">✎ Renombrar</button>' +
          (p.ficha && p.ficha.activo === false
            ? '<button class="prov-btn-reactivar" data-id="' + p._id + '">Reactivar</button>'
            : '<button class="prov-btn-del" data-id="' + p._id + '" title="Dar de baja">✕</button>') +
        '</div>' +
      '</div>' +
      '<div class="prov-card-stats">' +
        '<span>' + stats.count + ' factura' + (stats.count !== 1 ? 's' : '') + '</span>' +
        '<span class="prov-stats-sep">·</span>' +
        '<span>' + fmtFull(stats.total) + '</span>' +
      '</div>' +
      '<div class="prov-card-tags">' +
        (p.etiquetas || []).map(function(tag) { return '<span class="prov-tag">' + esc(tag) + '</span>'; }).join("") +
        '<button class="prov-btn-tags" data-id="' + p._id + '">Etiquetas</button>' +
      '</div>' +
      provFichaBadgesHtml(p) +
      '<div class="prov-card-variantes">' + variasHtml + '</div>';
    lista.appendChild(card);
  });

  lista.querySelectorAll(".prov-btn-ficha").forEach(function(btn) {
    btn.addEventListener("click", function() { abrirModalFicha(btn.getAttribute("data-id")); });
  });
  lista.querySelectorAll(".prov-btn-edit").forEach(function(btn) {
    btn.addEventListener("click", function() { abrirModalRenombrar(btn.getAttribute("data-id")); });
  });
  lista.querySelectorAll(".prov-btn-tags").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var proveedor = allProveedores.find(function(p) { return p._id === btn.getAttribute("data-id"); });
      if (!proveedor) return;
      var raw = prompt("Etiquetas separadas por coma:", (proveedor.etiquetas || []).join(", "));
      if (raw === null) return;
      var tags = Array.from(new Set(raw.split(",").map(function(tag) { return tag.trim(); }).filter(Boolean)));
      firebase.database().ref("config/proveedores/" + proveedor._id + "/etiquetas").set(tags);
    });
  });
  lista.querySelectorAll(".prov-card-nombre").forEach(function(el) {
    el.addEventListener("click", function() { abrirModalVista360(el.getAttribute("data-id")); });
  });
  lista.querySelectorAll(".prov-btn-reactivar").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var id = btn.getAttribute("data-id");
      var p = allProveedores.find(function(x) { return x._id === id; });
      if (!p) return;
      pedirClaveAdmin().then(function(ok) {
        if (!ok) return;
        firebase.database().ref("config/proveedores/" + id).update({ "ficha/activo": true });
        if (window.VVCore) VVCore.audit("proveedor.reactivar", p.nombre);
      });
    });
  });
  lista.querySelectorAll(".prov-btn-del").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var id = btn.getAttribute("data-id");
      var p = allProveedores.find(function(x) { return x._id === id; });
      if (!p) return;
      UI.confirm('¿Dar de baja "' + p.nombre + '"? Se conservan sus variantes e historial.', { danger: true }).then(function(ok) {
        if (!ok) return;
        pedirClaveAdmin().then(function(auth) {
          if (!auth) return;
          firebase.database().ref("config/proveedores/" + id).update({ "ficha/activo": false });
          if (window.VVCore) VVCore.audit("proveedor.desactivar", p.nombre);
        });
      });
    });
  });
  lista.querySelectorAll(".prov-var-del").forEach(function(btn) {
    btn.addEventListener("click", function(e) {
      e.stopPropagation();
      var chip = btn.closest("[data-pid]");
      var pid  = chip.getAttribute("data-pid");
      var v    = decodeURIComponent(chip.getAttribute("data-v"));
      var p    = allProveedores.find(function(x) { return x._id === pid; });
      if (!p) return;
      UI.confirm('¿Quitar "' + v + '" de las variantes de "' + p.nombre + '"?', { danger: true }).then(function(ok) {
        if (!ok) return;
        var nuevas = (p.variantes || []).filter(function(x) { return x !== v; });
        firebase.database().ref("config/proveedores/" + pid + "/variantes").set(nuevas);
      });
    });
  });
}

// ----- Acciones sobre proveedores -----
function abrirProvModal(titulo, html, onOk, wide) {
  var modal  = document.getElementById("prov-modal");
  var titulo_ = document.getElementById("prov-modal-titulo");
  var cuerpo = document.getElementById("prov-modal-cuerpo");
  titulo_.textContent = titulo;
  cuerpo.innerHTML    = html;
  modal.querySelector(".prov-modal-card").classList.toggle("prov-modal-wide", !!wide);
  modal.classList.remove("hidden");

  var btnOk  = document.getElementById("prov-modal-ok");
  var btnCan = document.getElementById("prov-modal-cancel");
  var newOk  = btnOk.cloneNode(true);
  var newCan = btnCan.cloneNode(true);
  btnOk.parentNode.replaceChild(newOk, btnOk);
  btnCan.parentNode.replaceChild(newCan, btnCan);

  newCan.addEventListener("click", function() { modal.classList.add("hidden"); });
  newOk.addEventListener("click", function() { if (onOk() !== false) modal.classList.add("hidden"); });
}

function abrirModalUnificar(nameA, nameB) {
  abrirProvModal("Unificar proveedores",
    '<p class="prov-modal-desc">¿Cuál es el nombre canónico para este proveedor?</p>' +
    '<div class="prov-radio-group">' +
      '<label class="prov-radio-row"><input type="radio" name="prov-canon" value="' + esc(nameA) + '" checked> ' + esc(nameA) + '</label>' +
      '<label class="prov-radio-row"><input type="radio" name="prov-canon" value="' + esc(nameB) + '"> ' + esc(nameB) + '</label>' +
      '<label class="prov-radio-row"><input type="radio" name="prov-canon" value="__custom__"> Personalizado: ' +
        '<input type="text" id="prov-canon-custom" placeholder="Escribí el nombre" class="prov-text-inline">' +
      '</label>' +
    '</div>',
    function() {
      var sel = document.querySelector('input[name="prov-canon"]:checked');
      if (!sel) return false;
      var canonical = sel.value === "__custom__"
        ? (document.getElementById("prov-canon-custom").value.trim())
        : sel.value;
      if (!canonical) { alert("Ingresá un nombre para el proveedor."); return false; }
      firebase.database().ref("config/proveedores").push({ nombre: canonical, variantes: [nameA, nameB] });
    }
  );
  var customInput = document.getElementById("prov-canon-custom");
  if (customInput) {
    customInput.addEventListener("click", function() {
      document.querySelector('input[name="prov-canon"][value="__custom__"]').checked = true;
    });
  }
}

function abrirModalAsignar(rawName) {
  var opts = allProveedores
    .slice().sort(function(a, b) { return a.nombre.localeCompare(b.nombre); })
    .map(function(p) { return '<option value="' + p._id + '">' + esc(p.nombre) + '</option>'; }).join("");
  abrirProvModal('Asignar "' + rawName + '"',
    '<p class="prov-modal-desc">Seleccioná a qué proveedor pertenece este nombre:</p>' +
    '<div class="select-wrap-dark"><select id="prov-asig-select">' +
      '<option value="">— Seleccioná proveedor —</option>' + opts +
    '</select></div>',
    function() {
      var sel = document.getElementById("prov-asig-select").value;
      if (!sel) { alert("Seleccioná un proveedor."); return false; }
      var p = allProveedores.find(function(x) { return x._id === sel; });
      if (!p) return false;
      var nuevas = (p.variantes || []).concat([rawName]);
      firebase.database().ref("config/proveedores/" + sel + "/variantes").set(nuevas);
    }
  );
}

function abrirModalRenombrar(provId) {
  var p = allProveedores.find(function(x) { return x._id === provId; });
  if (!p) return;
  abrirProvModal("Renombrar proveedor",
    '<p class="prov-modal-desc">Nuevo nombre canónico:</p>' +
    '<input type="text" id="prov-rename-input" value="' + esc(p.nombre) + '" class="prov-text-full">',
    function() {
      var nuevo = document.getElementById("prov-rename-input").value.trim();
      if (!nuevo) { alert("Ingresá un nombre."); return false; }
      firebase.database().ref("config/proveedores/" + provId + "/nombre").set(nuevo);
    }
  );
  setTimeout(function() {
    var el = document.getElementById("prov-rename-input");
    if (el) { el.focus(); el.select(); }
  }, 100);
}

var PROV_FICHA_MEDIOS = ["efectivo", "transferencia", "cheque"];
var PROV_FICHA_MEDIOS_LABEL = { efectivo: "Efectivo", transferencia: "Transferencia", cheque: "Cheque" };
var PROV_FICHA_CANALES = ["whatsapp", "excel", "ecommerce", "otro"];
var PROV_FICHA_CANALES_LABEL = { whatsapp: "WhatsApp", excel: "Excel", ecommerce: "E-commerce", otro: "Otro" };

function provCompletitud(f) {
  f = f || {};
  var mp = f.mediosPago || {};
  var tieneMedio = PROV_FICHA_MEDIOS.some(function(k) { return mp[k] === true; });
  var diasOk = mp.cheque !== true ||
    (f.diasCheque != null && f.diasCheque !== "" && isFinite(Number(f.diasCheque)) && Number(f.diasCheque) >= 0);
  var destino = "";
  if (f.canalPedido === "whatsapp") destino = String(f.pedidoWhatsapp || "").replace(/\D/g, "");
  else if (f.canalPedido === "excel" || f.canalPedido === "ecommerce") destino = String(f.pedidoLink || "").trim();
  else if (f.canalPedido === "otro") destino = String(f.pedidoNota || "").trim();
  var checks = [
    !!normalizarCuit(f.cuit),
    !!String(f.telefono || "").trim(),
    tieneMedio,
    diasOk,
    !!destino
  ];
  return { n: checks.filter(Boolean).length, completa: checks.every(Boolean) };
}

function provFichaDestinoHref(f) {
  f = f || {};
  var wa = String(f.pedidoWhatsapp || "").replace(/\D/g, "");
  var link = String(f.pedidoLink || "").trim();
  if (f.canalPedido === "whatsapp" && wa) return "https://wa.me/" + wa;
  if (/^https?:\/\//i.test(link)) return link;
  return "";
}

function provFacturasDe(p) {
  var nombres = {};
  nombres[String(p.nombre || "").toLowerCase()] = true;
  (p.variantes || []).forEach(function(v) { nombres[String(v || "").toLowerCase()] = true; });
  return (allFacturas || []).filter(function(f) {
    if (p._id && f.proveedorId) return f.proveedorId === p._id;
    return f.proveedor && nombres[String(f.proveedor).toLowerCase()];
  });
}

function fechaMasDias(iso, dias) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return "";
  var partes = iso.split("-").map(Number);
  var d = new Date(partes[0], partes[1] - 1, partes[2] + (Number(dias) || 0));
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function csvCell(v) {
  return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
}

function descargarCSV(nombre, header, filas) {
  var csv = header.map(csvCell).join(",") + "\n" +
    filas.map(function(fila) { return fila.map(csvCell).join(","); }).join("\n") + "\n";
  var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  URL.revokeObjectURL(url);
}

function parseCSV(texto) {
  texto = String(texto || "").replace(/^\uFEFF/, "");
  var filas = [], fila = [], cell = "", enComillas = false;
  for (var i = 0; i < texto.length; i++) {
    var c = texto[i];
    if (enComillas) {
      if (c === '"' && texto[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') enComillas = false;
      else cell += c;
    } else if (c === '"') enComillas = true;
    else if (c === ",") { fila.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(cell); filas.push(fila); fila = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || fila.length) { fila.push(cell); filas.push(fila); }
  return filas;
}

function normalizarCuit(v) {
  var s = String(v == null ? "" : v).trim();
  var d = s.replace(/\D/g, "");
  return d.length === 11 ? d.slice(0, 2) + "-" + d.slice(2, 10) + "-" + d.slice(10) : s;
}

function normalizarTelefono(v) {
  var s = String(v == null ? "" : v).trim();
  if (!s) return "";
  var compact = s.replace(/[\s\-().]/g, "");
  var d = s.replace(/\D/g, "");
  if (/^00\d{8,15}$/.test(d)) return "+" + d.slice(2);
  if (/^54\d{10}$/.test(d)) return "+" + d;
  if (/^0\d{9,10}$/.test(d)) return "+54" + d.slice(1);
  if (/^\d{10}$/.test(d)) return "+54" + d;
  if (/^\+\d{8,15}$/.test(compact)) return "+" + d;
  return s;
}

function provFichaBadgesHtml(p) {
  var f = p.ficha || {};
  var mp = f.mediosPago || {};
  var badges = [];
  var medios = PROV_FICHA_MEDIOS.filter(function(k) { return mp[k] === true; }).map(function(k) { return PROV_FICHA_MEDIOS_LABEL[k]; });
  if (medios.length) {
    var texto = medios.join(", ");
    if (mp.cheque === true && f.diasCheque != null && f.diasCheque !== "" && isFinite(Number(f.diasCheque))) {
      texto += " · " + Number(f.diasCheque) + " días";
    }
    badges.push('<span class="prov-tag" title="Medios de pago">' + esc(texto) + '</span>');
  }
  var cuit = normalizarCuit(f.cuit);
  if (cuit) badges.push('<span class="prov-tag" title="CUIT">' + esc(cuit) + '</span>');
  var tel = String(f.telefono || "").trim();
  if (tel) badges.push('<span class="prov-tag" title="Teléfono">' + esc(tel) + '</span>');
  if (f.canalPedido) {
    var canal = PROV_FICHA_CANALES_LABEL[f.canalPedido] || f.canalPedido;
    var wa = String(f.pedidoWhatsapp || "").replace(/\D/g, "");
    var link = String(f.pedidoLink || "").trim();
    var nota = String(f.pedidoNota || "").trim();
    var destino;
    if (f.canalPedido === "whatsapp" && wa) {
      destino = '<a href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener">' + esc(canal) + ' ↗</a>';
    } else if (/^https?:\/\//i.test(link)) {
      destino = '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(canal) + ' ↗</a>';
    } else if (nota) {
      destino = esc(canal + ": " + nota);
    } else {
      destino = esc(canal);
    }
    badges.push('<span class="prov-tag" title="Canal de pedido">' + destino + '</span>');
  }
  if (f.activo === false) badges.push('<span class="prov-tag">Inactivo</span>');
  var comp = provCompletitud(f);
  badges.push('<span class="prov-tag" title="Completitud de la ficha">' + comp.n + '/5</span>');
  if (!comp.completa) badges.push('<span class="prov-tag">Ficha incompleta</span>');
  return '<div class="prov-card-tags">' + badges.join("") + '</div>';
}

function abrirModalFicha(provId) {
  var p = allProveedores.find(function(x) { return x._id === provId; });
  if (!p) return;
  var f = p.ficha || {};
  var mp = f.mediosPago || {};
  var checked = function(k) { return mp[k] === true ? " checked" : ""; };
  var dias = f.diasCheque != null ? f.diasCheque : "";
  var canal = PROV_FICHA_CANALES.indexOf(f.canalPedido) >= 0 ? f.canalPedido : "whatsapp";
  var campo = function(key, label, type, placeholder) {
    return '<div class="fact-field" id="ficha-campo-' + key + '">' +
      '<label for="ficha-' + key + '">' + label + '</label>' +
      '<input type="' + type + '" id="ficha-' + key + '" value="' + esc(f[key] == null ? "" : f[key]) + '" placeholder="' + esc(placeholder || "—") + '">' +
    '</div>';
  };
  abrirProvModal("Ficha · " + p.nombre,
    '<p class="prov-modal-desc">Datos de ficha. Los campos vacíos se muestran como "—".</p>' +
    '<div class="fact-form-grid">' +
      '<div class="fact-field"><label>Medios de pago</label>' +
        '<label class="prov-radio-row"><input type="checkbox" id="ficha-efectivo"' + checked("efectivo") + '> Efectivo</label>' +
        '<label class="prov-radio-row"><input type="checkbox" id="ficha-transferencia"' + checked("transferencia") + '> Transferencia</label>' +
        '<label class="prov-radio-row"><input type="checkbox" id="ficha-cheque"' + checked("cheque") + '> Cheque</label>' +
      '</div>' +
      '<div class="fact-field" id="ficha-dias-wrap"' + (mp.cheque === true ? "" : ' style="display:none"') + '>' +
        '<label for="ficha-diasCheque">Días cheque</label>' +
        '<input type="number" min="0" step="1" id="ficha-diasCheque" value="' + esc(dias) + '" placeholder="—">' +
      '</div>' +
      campo("cuit", "CUIT", "text", "30-12345678-9") +
      campo("telefono", "Teléfono", "text", "+54 9 11 5555-1234") +
      '<div class="fact-field">' +
        '<label for="ficha-canalPedido">Canal de pedido</label>' +
        '<div class="select-wrap-dark"><select id="ficha-canalPedido">' +
          PROV_FICHA_CANALES.map(function(c) {
            return '<option value="' + c + '"' + (c === canal ? " selected" : "") + '>' + esc(PROV_FICHA_CANALES_LABEL[c]) + '</option>';
          }).join("") +
        '</select></div>' +
      '</div>' +
      campo("pedidoWhatsapp", "WhatsApp (solo dígitos)", "text", "5491155551234") +
      campo("pedidoLink", "Link de pedido", "url", "https://...") +
      campo("pedidoNota", "Nota del pedido", "text", "—") +
      campo("notas", "Notas", "text", "—") +
      '<div class="fact-field"><label>Estado</label>' +
        '<label class="prov-radio-row"><input type="checkbox" id="ficha-activo"' + (f.activo === false ? "" : " checked") + '> Activo</label>' +
      '</div>' +
    '</div>',
    function() {
      var medios = {};
      PROV_FICHA_MEDIOS.forEach(function(k) { medios[k] = document.getElementById("ficha-" + k).checked; });
      var ficha = {
        mediosPago: medios,
        cuit: normalizarCuit(document.getElementById("ficha-cuit").value),
        telefono: normalizarTelefono(document.getElementById("ficha-telefono").value),
        canalPedido: document.getElementById("ficha-canalPedido").value,
        pedidoWhatsapp: String(document.getElementById("ficha-pedidoWhatsapp").value || "").replace(/\D/g, "").replace(/^00/, ""),
        pedidoLink: String(document.getElementById("ficha-pedidoLink").value || "").trim(),
        pedidoNota: String(document.getElementById("ficha-pedidoNota").value || "").trim(),
        activo: document.getElementById("ficha-activo").checked,
        notas: String(document.getElementById("ficha-notas").value || "").trim(),
        actualizadoEn: Date.now()
      };
      if (medios.cheque) {
        var n = parseInt(document.getElementById("ficha-diasCheque").value, 10);
        ficha.diasCheque = isNaN(n) || n < 0 ? 0 : n;
      } else {
        ficha.diasCheque = null;
      }
      pedirClaveAdmin().then(function(ok) {
        if (!ok) return;
        firebase.database().ref("config/proveedores/" + provId).update({ ficha: ficha });
        if (window.VVCore) VVCore.audit("proveedor.ficha", provId);
      });
    }, true
  );
  var chkCheque = document.getElementById("ficha-cheque");
  var diasWrap  = document.getElementById("ficha-dias-wrap");
  var diasInput = document.getElementById("ficha-diasCheque");
  function syncCheque() {
    diasWrap.style.display = chkCheque.checked ? "" : "none";
    diasInput.disabled = !chkCheque.checked;
    if (!chkCheque.checked) diasInput.value = "";
  }
  chkCheque.addEventListener("change", syncCheque);
  syncCheque();
}

function renderProximosPagos() {
  var el = document.getElementById("prov-pagos-lista");
  if (!el) return;
  var hoy = today();
  var limite = fechaMasDias(hoy, 30);
  var filas = (allFacturas || []).filter(function(f) {
    if (f.medioPago !== "cheque" || !f.fecha) return false;
    var d = Number(f.diasCheque);
    if (!isFinite(d) || d < 0) return false;
    var vence = fechaMasDias(f.fecha, d);
    return vence && vence <= limite;
  }).map(function(f) {
    return { f: f, vence: fechaMasDias(f.fecha, Number(f.diasCheque)) };
  }).sort(function(a, b) { return a.vence.localeCompare(b.vence); });
  if (!filas.length) { el.innerHTML = '<div class="prov-modal-desc">—</div>'; return; }
  el.innerHTML = filas.slice(0, 30).map(function(item) {
    var f = item.f, vence = item.vence;
    var tag = vence < hoy ? "Vencida" : (vence === hoy ? "Vence hoy" : "Próxima");
    return '<div class="prov-pago-row"><span>' + esc(f.proveedor || "—") + '</span>' +
      '<span>' + esc(fechaDDMMAAAA(f.fecha)) + ' + ' + Number(f.diasCheque) + 'd → <strong>' + esc(fechaDDMMAAAA(vence)) + '</strong></span>' +
      '<span>' + fmtFull(f.monto) + '</span><span class="prov-tag">' + tag + '</span></div>';
  }).join("");
}

function exportarProveedoresCSV() {
  var header = ["nombre", "variantes", "etiquetas", "cuit", "telefono", "mediosPago",
    "diasCheque", "canalPedido", "pedidoWhatsapp", "pedidoLink", "pedidoNota", "activo", "notas"];
  var filas = allProveedores.slice().sort(function(a, b) { return a.nombre.localeCompare(b.nombre); }).map(function(p) {
    var f = p.ficha || {}, mp = f.mediosPago || {};
    return [p.nombre, (p.variantes || []).join("|"), (p.etiquetas || []).join("|"),
      normalizarCuit(f.cuit), f.telefono || "",
      PROV_FICHA_MEDIOS.filter(function(k) { return mp[k] === true; }).join("|"),
      mp.cheque === true && f.diasCheque != null ? f.diasCheque : "",
      f.canalPedido || "", f.pedidoWhatsapp || "", f.pedidoLink || "", f.pedidoNota || "",
      f.activo === false ? "false" : "true", f.notas || ""];
  });
  descargarCSV("proveedores-ficha.csv", header, filas);
}

function importarProveedoresCSV(texto) {
  var filas = parseCSV(texto);
  if (filas.length < 2) { alert("El CSV no tiene filas para importar."); return; }
  var header = filas[0].map(function(h) { return String(h || "").trim().toLowerCase(); });
  var idx = function(name) { return header.indexOf(name); };
  var cols = {
    key: idx("nombre_o_variante"), cuit: idx("cuit"), telefono: idx("telefono"),
    medios: idx("mediospago"), dias: idx("diascheque"), canal: idx("canalpedido"),
    wa: idx("pedidowhatsapp"), link: idx("pedidolink"), nota: idx("pedidonota"), notas: idx("notas")
  };
  if (cols.key < 0) { alert("Falta la columna nombre_o_variante."); return; }
  var lookup = buildProvLookup();
  var matched = [], unmatched = [], payload = {};
  for (var i = 1; i < filas.length; i++) {
    var row = filas[i];
    var key = String(row[cols.key] || "").trim();
    if (!key) continue;
    var id = lookup[key.toLowerCase()];
    var p = id ? allProveedores.find(function(x) { return x._id === id; }) : null;
    if (!p) { unmatched.push(key); continue; }
    var get = function(c) { return c >= 0 ? String(row[c] || "").trim() : ""; };
    var medioRaw = get(cols.medios).toLowerCase().split(/[|,;]/).map(function(s) { return s.trim(); });
    var medios = {};
    PROV_FICHA_MEDIOS.forEach(function(k) { medios[k] = medioRaw.indexOf(k) >= 0; });
    var canal = get(cols.canal).toLowerCase();
    if (PROV_FICHA_CANALES.indexOf(canal) < 0) canal = "";
    var base = "config/proveedores/" + id + "/ficha/";
    if (cols.cuit >= 0) payload[base + "cuit"] = normalizarCuit(get(cols.cuit));
    if (cols.telefono >= 0) payload[base + "telefono"] = normalizarTelefono(get(cols.telefono));
    payload[base + "mediosPago"] = medios;
    if (medios.cheque) {
      var n = parseInt(get(cols.dias), 10);
      payload[base + "diasCheque"] = isNaN(n) || n < 0 ? 0 : n;
    } else {
      payload[base + "diasCheque"] = null;
    }
    if (cols.canal >= 0) payload[base + "canalPedido"] = canal;
    if (cols.wa >= 0) payload[base + "pedidoWhatsapp"] = get(cols.wa).replace(/\D/g, "").replace(/^00/, "");
    if (cols.link >= 0) payload[base + "pedidoLink"] = get(cols.link);
    if (cols.nota >= 0) payload[base + "pedidoNota"] = get(cols.nota);
    if (cols.notas >= 0) payload[base + "notas"] = get(cols.notas);
    payload[base + "actualizadoEn"] = Date.now();
    matched.push(key + " → " + p.nombre);
  }
  if (!matched.length) { alert("Ninguna fila coincide con un proveedor existente."); return; }
  var html = '<p class="prov-modal-desc">Se actualizarán ' + matched.length + ' proveedores. ' +
    unmatched.length + ' filas sin coincidencia se ignorarán.</p>' +
    '<div class="fact-field"><label>Coincidencias (' + matched.length + ')</label>' +
      '<div style="max-height:180px;overflow:auto;font-size:.75rem;color:var(--muted2)">' +
        matched.map(function(m) { return '<div>' + esc(m) + '</div>'; }).join("") + '</div></div>' +
    (unmatched.length ? '<div class="fact-field"><label>Sin coincidencia (' + unmatched.length + ')</label>' +
      '<div style="max-height:120px;overflow:auto;font-size:.75rem;color:var(--muted2)">' +
        unmatched.map(function(u) { return '<div>' + esc(u) + '</div>'; }).join("") + '</div></div>' : '');
  abrirProvModal("Importar CSV · vista previa", html, function() {
    UI.confirm("¿Aplicar la ficha a " + matched.length + " proveedores?").then(function(ok) {
      if (!ok) return;
      pedirClaveAdmin().then(function(auth) {
        if (!auth) return;
        firebase.database().ref().update(payload);
        if (window.VVCore) VVCore.audit("proveedor.ficha.importar", matched.length + " proveedores");
        document.getElementById("prov-modal").classList.add("hidden");
        UI.toast("Fichas importadas.", "ok");
      });
    });
    return false;
  });
}

function abrirModalVista360(provId) {
  var p = allProveedores.find(function(x) { return x._id === provId; });
  if (!p) return;
  var f = p.ficha || {}, mp = f.mediosPago || {};
  var stats = getProvStats((p.variantes || []).concat(p.nombre || []));
  var href = provFichaDestinoHref(f);
  var canal = PROV_FICHA_CANALES_LABEL[f.canalPedido] || "—";
  var medios = PROV_FICHA_MEDIOS.filter(function(k) { return mp[k] === true; }).map(function(k) {
    return PROV_FICHA_MEDIOS_LABEL[k];
  }).join(", ") || "—";
  var destinoVal = String(f.pedidoWhatsapp || f.pedidoLink || f.pedidoNota || "").trim();
  var destinoHtml = href
    ? '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(destinoVal || canal) + ' ↗</a>'
    : (destinoVal ? esc(destinoVal) : "—");
  var actualizado = isFinite(Number(f.actualizadoEn)) && f.actualizadoEn
    ? new Date(Number(f.actualizadoEn)).toLocaleString("es-AR") : "—";
  var facs = provFacturasDe(p).slice().sort(function(a, b) { return String(b.fecha || "").localeCompare(String(a.fecha || "")); }).slice(0, 5);
  var facsHtml = facs.length ? facs.map(function(ff) {
    return '<div class="prov-pago-row"><span>' + esc(fechaDDMMAAAA(ff.fecha)) + '</span>' +
      '<span>' + esc(ff.proveedor || "—") + '</span><span>' + fmtFull(ff.monto) + '</span></div>';
  }).join("") : "—";
  var nombreLower = String(p.nombre || "").toLowerCase();
  var deudas = (allDeudas || []).filter(function(d) {
    return d.categoria === "proveedores" && String(d.descripcion || "").toLowerCase().indexOf(nombreLower) >= 0;
  });
  var deudasHtml = deudas.length ? deudas.map(function(d) {
    return '<div class="prov-pago-row"><span>' + esc(fechaDDMMAAAA(d.fecha)) + '</span>' +
      '<span>' + esc(d.descripcion || CATS_DEUDA.proveedores) + '</span><span>' + fmtFull(d.montoActual) + '</span></div>';
  }).join("") : "—";

  abrirProvModal("360° · " + p.nombre,
    '<p class="prov-modal-desc">Ficha completa del proveedor</p>' +
    '<div class="fact-form-grid">' +
      '<div class="fact-field"><label>Medios de pago</label><div class="prov-ficha-valor">' + esc(medios) +
        (mp.cheque === true && f.diasCheque != null ? ' · ' + esc(f.diasCheque) + ' días' : '') + '</div></div>' +
      '<div class="fact-field"><label>CUIT</label><div class="prov-ficha-valor">' + (normalizarCuit(f.cuit) ? esc(normalizarCuit(f.cuit)) : "—") + '</div></div>' +
      '<div class="fact-field"><label>Teléfono</label><div class="prov-ficha-valor">' + (f.telefono ? esc(f.telefono) : "—") + '</div></div>' +
      '<div class="fact-field"><label>Canal de pedido</label><div class="prov-ficha-valor">' + esc(canal) + '</div></div>' +
      '<div class="fact-field"><label>Destino de pedido</label><div class="prov-ficha-valor">' + destinoHtml + '</div></div>' +
      '<div class="fact-field"><label>Estado</label><div class="prov-ficha-valor">' + (f.activo === false ? "Inactivo" : "Activo") + '</div></div>' +
      '<div class="fact-field"><label>Notas</label><div class="prov-ficha-valor">' + (f.notas ? esc(f.notas) : "—") + '</div></div>' +
      '<div class="fact-field"><label>Actualizado</label><div class="prov-ficha-valor">' + esc(actualizado) + '</div></div>' +
    '</div>' +
    '<p class="prov-modal-desc">Facturas del período: ' + stats.count + ' · ' + fmtFull(stats.total) + '</p>' +
    '<p class="prov-modal-desc">Últimas 5 facturas</p>' + facsHtml +
    '<p class="prov-modal-desc">Deudas asociadas</p>' + deudasHtml,
    function() {}, true
  );
}

function crearProveedorDesdeRaw(rawName) {
  firebase.database().ref("config/proveedores").push({ nombre: rawName, variantes: [rawName] });
}

function initProveedores() {
  if (provRef) { provRef.off(); provRef = null; }
  provRef = firebase.database().ref("config/proveedores");
  provRef.on("value", function(snap) {
    allProveedores = [];
    if (snap.exists()) {
      snap.forEach(function(child) {
        allProveedores.push(Object.assign({ _id: child.key }, child.val()));
      });
    }
    updateProveedoresDatalist();
    if (sectionActual === "proveedores") renderProveedores();
    if (sectionActual === "facturas") renderFacturas();
    sincronizarMediosPagoDesdeFacturas();
  });

  document.getElementById("prov-buscar").addEventListener("input", renderProveedores);
  ["prov-monto-min", "prov-monto-max", "prov-etiqueta", "prov-desde", "prov-hasta"].forEach(function(id) {
    document.getElementById(id).addEventListener("input", renderProveedores);
  });
  ["prov-estado", "prov-sucursal", "prov-medio", "prov-canal", "prov-completitud", "prov-activo"].forEach(function(id) {
    document.getElementById(id).addEventListener("change", renderProveedores);
  });
  document.getElementById("btn-prov-export").addEventListener("click", exportarProveedoresCSV);
  document.getElementById("btn-prov-import").addEventListener("click", function() {
    document.getElementById("prov-csv-file").click();
  });
  document.getElementById("prov-csv-file").addEventListener("change", function(e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function() { importarProveedoresCSV(String(reader.result || "")); };
    reader.readAsText(file, "UTF-8");
    e.target.value = "";
  });
}

// ===================== INIT =====================
function initApp() {
  document.documentElement.lang = "es-AR";
  document.querySelectorAll('input[type="date"]').forEach(function(input) { input.lang = "es-AR"; });
  document.getElementById("fecha-hoy").textContent = fechaDDMMAAAA(fechaOperativa());

  function tickReloj() {
    document.getElementById("reloj").textContent =
      new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }
  tickReloj();
  setInterval(tickReloj, 1000);

  initNav();
  initObjetivosModal();
  initFacturas();
  initDeudas();
  initSemanal();
  initToggleParticipacion();
  initToggleEgresos();
  initReportFilter("merma-filtros", "merma", periodMerma, function(period) {
    periodMerma = period;
    renderMerma();
  });
  initToggleHist();
  initToggleHome();
  initFeedFilters();
  initFirebase();
  initProveedores();
}

document.addEventListener("DOMContentLoaded", function() {
  if (window.Chart) {
    Chart.defaults.color       = "#888";
    Chart.defaults.font.family = "Space Grotesk, sans-serif";
    Chart.defaults.font.size   = 11;
  }

  if (!ensureFirebaseReady("dashboard")) return;

  var yaAutenticado = initDashLogin();
  if (yaAutenticado) initApp();
});