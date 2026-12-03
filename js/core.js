// VV Global — núcleo compartido (sin dependencias, testeable)
(function(root) {
  "use strict";

  var MAX_MONEY = 1000000000000; // $1 billón
  var AUDIT_KEY = "vvglobal_audit";
  var AUDIT_MAX = 200;

  function isFiniteNumber(v) { return typeof v === "number" && isFinite(v); }

  function toNumber(v) {
    if (typeof v === "string" && v.trim() !== "") v = Number(v);
    return isFiniteNumber(v) ? v : null;
  }

  function roundMoney(n) {
    var v = toNumber(n);
    if (v === null) return 0;
    return Math.round((v + Number.EPSILON) * 100) / 100;
  }

  function toCents(n) { var v = toNumber(n); return v === null ? 0 : Math.round(v * 100); }
  function fromCents(c) { var v = toNumber(c); return v === null ? 0 : Math.round(v) / 100; }

  function parseAmount(value, opts) {
    opts = opts || {};
    var min = opts.min == null ? 0 : opts.min;
    var max = opts.max == null ? MAX_MONEY : opts.max;
    if (value === null || value === undefined || String(value).trim() === "") {
      return { ok: false, value: 0, cents: 0, error: "Ingresá un monto." };
    }
    var s = String(value).trim().replace(/\s|\$/g, "");
    if (s.indexOf(",") > -1 && s.indexOf(".") > -1) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(",", ".");
    var n = Number(s);
    if (!isFinite(n)) return { ok: false, value: 0, cents: 0, error: "El monto no es válido." };
    if (n < min) return { ok: false, value: 0, cents: 0, error: "El monto no puede ser negativo." };
    if (n > max) return { ok: false, value: 0, cents: 0, error: "El monto supera el máximo permitido." };
    var cents = toCents(n);
    return { ok: true, value: roundMoney(n), cents: cents, error: "" };
  }

  function pad2(n) { return String(n).padStart(2, "0"); }

  function localDateStr(d) {
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }

  function parseLocalDate(str) {
    if (!isValidDateStr(str)) return null;
    return new Date(Number(str.slice(0, 4)), Number(str.slice(5, 7)) - 1, Number(str.slice(8, 10)), 12, 0, 0);
  }

  function isValidDateStr(str) {
    if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
    var d = new Date(Number(str.slice(0, 4)), Number(str.slice(5, 7)) - 1, Number(str.slice(8, 10)), 12, 0, 0);
    return localDateStr(d) === str;
  }

  function addDays(str, delta) {
    var d = parseLocalDate(str);
    if (!d) return str;
    d.setDate(d.getDate() + delta);
    return localDateStr(d);
  }

  function fechaOperativa(ref, cutoffHour) {
    var ahora = ref instanceof Date ? ref : new Date();
    var cutoff = cutoffHour == null ? 9 : cutoffHour;
    var d = ahora.getHours() < cutoff
      ? new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1)
      : new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    return localDateStr(d);
  }

  function ultimosDias(n, ref) {
    var hoy = ref || fechaOperativa();
    var days = [];
    for (var i = n - 1; i >= 0; i--) days.push(addDays(hoy, -i));
    return days;
  }

  function diasDeMes(mes) {
    if (!/^\d{4}-\d{2}$/.test(String(mes || ""))) return [];
    var y = Number(mes.slice(0, 4));
    var m = Number(mes.slice(5, 7));
    var total = new Date(y, m, 0).getDate();
    var out = [];
    for (var d = 1; d <= total; d++) out.push(mes + "-" + pad2(d));
    return out;
  }

  function mesAnterior(mes) {
    var y = Number(mes.slice(0, 4));
    var m = Number(mes.slice(5, 7));
    var prev = new Date(y, m - 2, 1, 12, 0, 0);
    return prev.getFullYear() + "-" + pad2(prev.getMonth() + 1);
  }

  function fechasDePeriodo(period, desde, hasta, ref) {
    var hoy = ref || fechaOperativa();
    var mes = hoy.slice(0, 7);
    if (period === "hoy") return [hoy];
    if (period === "7" || period === "semana") return ultimosDias(7, hoy);
    if (period === "15" || period === "30") return ultimosDias(Number(period), hoy);
    if (period === "mes") return diasDeMes(mes).filter(function(f) { return f <= hoy; });
    if (period === "anterior") return diasDeMes(mesAnterior(mes));
    if (period === "custom" && isValidDateStr(desde) && isValidDateStr(hasta) && desde <= hasta) {
      var out = [];
      var cursor = desde;
      while (cursor <= hasta && out.length < 367) {
        out.push(cursor);
        cursor = addDays(cursor, 1);
      }
      return out;
    }
    return [];
  }

  function semanasEntre(desde, hasta) {
    var semanas = [];
    if (!isValidDateStr(desde) || !isValidDateStr(hasta) || desde > hasta) return semanas;
    var ini = parseLocalDate(desde);
    var fin = parseLocalDate(hasta);
    var dow = ini.getDay();
    var offset = dow === 0 ? 6 : dow - 1; // lunes como inicio
    var cursor = new Date(ini);
    cursor.setDate(cursor.getDate() - offset);
    var idx = 1;
    while (cursor <= fin) {
      var wEnd = new Date(cursor);
      wEnd.setDate(wEnd.getDate() + 6);
      var start = cursor < ini ? new Date(ini) : new Date(cursor);
      var end = wEnd > fin ? new Date(fin) : wEnd;
      semanas.push({ label: "SEM " + idx, desde: localDateStr(start), hasta: localDateStr(end) });
      cursor.setDate(cursor.getDate() + 7);
      idx++;
    }
    return semanas;
  }

  function escapeHtml(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function(c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function csvEscape(v) {
    var s = v == null ? "" : String(v);
    if (/[",\n\r;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(rows) {
    return (rows || []).map(function(row) {
      return (row || []).map(csvEscape).join(",");
    }).join("\r\n");
  }

  function debounce(fn, wait) {
    var t = null;
    return function() {
      var ctx = this, args = arguments;
      clearTimeout(t);
      t = setTimeout(function() { fn.apply(ctx, args); }, wait || 250);
    };
  }

  function formatMoney(n) {
    var v = roundMoney(n);
    return "$" + v.toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function formatMoneyShort(n) {
    var v = roundMoney(n);
    if (Math.abs(v) >= 1000000) return "$" + (v / 1000000).toFixed(2) + "M";
    if (Math.abs(v) >= 1000) return "$" + (v / 1000).toFixed(0) + "K";
    return formatMoney(v);
  }

  function getStorage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function audit(action, detail) {
    var store = getStorage();
    if (!store || !action) return false;
    try {
      var list = JSON.parse(store.getItem(AUDIT_KEY) || "[]");
      if (!Array.isArray(list)) list = [];
      list.unshift({ ts: Date.now(), action: String(action), detail: detail == null ? "" : detail });
      store.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, AUDIT_MAX)));
      return true;
    } catch (e) { return false; }
  }

  function getAudit() {
    var store = getStorage();
    if (!store) return [];
    try {
      var list = JSON.parse(store.getItem(AUDIT_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  // Métricas de ventas a partir de un mapa { "YYYY-MM-DD": total }
  function salesInsights(dailyTotals, opts) {
    opts = opts || {};
    var days = Math.max(1, Math.min(120, Number(opts.days) || 30));
    var hoy = opts.hoy || fechaOperativa();
    var datos = dailyTotals || {};
    function valor(f) { var v = toNumber(datos[f]); return v === null ? 0 : roundMoney(v); }

    var serie = ultimosDias(days, hoy).map(function(f) { return { fecha: f, total: valor(f) }; });
    var total = 0, activos = 0;
    var mejor = { fecha: "", total: 0 };
    serie.forEach(function(d) {
      total += d.total;
      if (d.total > 0) activos++;
      if (d.total > mejor.total) mejor = d;
    });
    total = roundMoney(total);
    var promedio = activos ? roundMoney(total / activos) : 0;
    var hoyTotal = valor(hoy);

    var prevTotal = 0;
    for (var i = days; i < days * 2; i++) prevTotal += valor(addDays(hoy, -i));
    prevTotal = roundMoney(prevTotal);
    var delta = prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : null;

    // Meta de hoy: promedio de los 30 días previos (sin hoy) + 10% de stretch.
    var baseTotal = 0, baseActivos = 0;
    for (var j = 1; j <= 30; j++) {
      var v = valor(addDays(hoy, -j));
      baseTotal += v;
      if (v > 0) baseActivos++;
    }
    var meta = baseActivos ? roundMoney((baseTotal / baseActivos) * 1.1) : 0;


    return {
      days: days, hoy: hoy, series: serie, total: total, activeDays: activos,
      average: promedio, best: mejor, todayTotal: hoyTotal, meta: meta,
      previousTotal: prevTotal, delta: delta
    };
  }

  var API = {
    MAX_MONEY: MAX_MONEY,
    roundMoney: roundMoney,
    toCents: toCents,
    fromCents: fromCents,
    parseAmount: parseAmount,
    localDateStr: localDateStr,
    parseLocalDate: parseLocalDate,
    isValidDateStr: isValidDateStr,
    addDays: addDays,
    fechaOperativa: fechaOperativa,
    ultimosDias: ultimosDias,
    diasDeMes: diasDeMes,
    mesAnterior: mesAnterior,
    fechasDePeriodo: fechasDePeriodo,
    semanasEntre: semanasEntre,
    escapeHtml: escapeHtml,
    csvEscape: csvEscape,
    toCSV: toCSV,
    debounce: debounce,
    formatMoney: formatMoney,
    formatMoneyShort: formatMoneyShort,
    salesInsights: salesInsights,
    audit: audit,
    getAudit: getAudit
  };

  root.VVCore = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
