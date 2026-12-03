"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function noop() {}
function fakeDocument() {
  return new Proxy({}, {
    get(target, prop) {
      if (prop === "addEventListener" || prop === "removeEventListener") return noop;
      if (prop === "querySelectorAll") return () => [];
      if (prop === "getElementById") return () => null;
      if (prop === "createElement") return () => ({
        style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
        setAttribute: noop, appendChild: noop, addEventListener: noop
      });
      if (prop === "body") return { appendChild: noop };
      if (prop === "documentElement") return { lang: "" };
      return undefined;
    }
  });
}

for (const file of ["js/dashboard.js", "js/sucursal.js"]) {
  test("carga sin errores de sintaxis/ejecución: " + file, () => {
    const sandbox = {
      document: fakeDocument(),
      firebase: { database: () => ({ ref: () => ({ on: noop, once: () => Promise.resolve(), off: noop }) }) },
      Chart: function() { this.destroy = noop; },
      localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
      navigator: { onLine: true },
      console, setTimeout, clearTimeout, Promise, Date, Math, JSON, Object, Array, String, Number, Intl,
      requestAnimationFrame: noop,
      URL: { createObjectURL: () => "", revokeObjectURL: noop },
      Blob: function() {},
      location: {}, history: { replaceState: noop }
    };
    sandbox.window = sandbox;
    assert.doesNotThrow(() => {
      vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
    });
  });
}
