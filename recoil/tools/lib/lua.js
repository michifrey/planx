// JS-Werte als Lua-Tabellenliteral ausgeben
'use strict';
function luaStr(s) { return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"'; }
function isIdent(k) { return /^[A-Za-z_][A-Za-z0-9_]*$/.test(k); }
function toLua(v, ind) {
  ind = ind || '';
  if (v === null || v === undefined) return 'nil';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 10000) / 10000);
  if (typeof v === 'string') return luaStr(v);
  const n = ind + '  ';
  if (Array.isArray(v)) {
    if (!v.length) return '{}';
    return '{\n' + v.map((x) => n + toLua(x, n) + ',').join('\n') + '\n' + ind + '}';
  }
  const keys = Object.keys(v).filter((k) => v[k] !== undefined);
  if (!keys.length) return '{}';
  return '{\n' + keys.map((k) => n + (isIdent(k) ? k : '[' + luaStr(k) + ']') + ' = ' + toLua(v[k], n) + ',').join('\n') + '\n' + ind + '}';
}
module.exports = { toLua };
