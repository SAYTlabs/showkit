/**
 * @file math-expr.js: Sicherer Mathe-Parser, Funktions-Sampler, Regression,
 * Spline-Glaettung & Achsen-Tick-Berechnung (ohne eval / ohne DOM).
 * Kompatibel mit ESM-Bundler in src/export.js (nur export const/function).
 */

export const MATH_CONSTANTS = {
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E,
  E: Math.E,
  tau: Math.PI * 2
};

export const MATH_FUNCS = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  atan2: (y, x) => Math.atan2(y, x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  exp: (x) => Math.exp(x),
  ln: (x) => Math.log(x),
  log: (x) => (Math.log10 ? Math.log10(x) : Math.log(x) / Math.LN10),
  log10: (x) => (Math.log10 ? Math.log10(x) : Math.log(x) / Math.LN10),
  log2: (x) => (Math.log2 ? Math.log2(x) : Math.log(x) / Math.LN2),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => (Math.cbrt ? Math.cbrt(x) : (x < 0 ? -Math.pow(-x, 1 / 3) : Math.pow(x, 1 / 3))),
  abs: (x) => Math.abs(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  sign: (x) => (x > 0 ? 1 : x < 0 ? -1 : 0),
  pow: (a, b) => Math.pow(a, b),
  min: (...args) => Math.min(...args),
  max: (...args) => Math.max(...args),
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  step: (x) => (x >= 0 ? 1 : 0),
  heaviside: (x) => (x >= 0 ? 1 : 0),
  gauss: (x) => Math.exp(-(x * x)),
  ifelse: (cond, a, b) => (cond ? a : b)
};

function tokenizeMathRaw(input) {
  const src = String(input || '').trim();
  const raw = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Zahl (inkl. wissenschaftliche Notation 1e-4 / .5)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let numStr = '';
      let seenDot = false;
      while (i < src.length) {
        const c = src[i];
        if (/[0-9]/.test(c)) {
          numStr += c;
          i++;
        } else if (c === '.' && !seenDot) {
          seenDot = true;
          numStr += c;
          i++;
        } else if ((c === 'e' || c === 'E') && (/[0-9]/.test(src[i + 1] || '') || ((src[i + 1] === '+' || src[i + 1] === '-') && /[0-9]/.test(src[i + 2] || '')))) {
          numStr += c;
          i++;
          if (src[i] === '+' || src[i] === '-') {
            numStr += src[i];
            i++;
          }
          if (!/[0-9]/.test(src[i] || '')) {
            throw new Error('Ungueltiger Exponent in Zahl: "' + numStr + '"');
          }
          while (i < src.length && /[0-9]/.test(src[i])) {
            numStr += src[i];
            i++;
          }
          break;
        } else {
          break;
        }
      }
      const val = Number(numStr);
      if (!isFinite(val)) throw new Error('Ungueltige Zahl: "' + numStr + '"');
      raw.push({ type: 'num', val, text: numStr });
      continue;
    }

    // Bezeichner (Funktion, Konstante oder Variable)
    if (/[A-Za-z_]/.test(ch)) {
      let ident = '';
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) {
        ident += src[i];
        i++;
      }
      raw.push({ type: 'ident', val: ident });
      continue;
    }

    // Zweistellige Vergleichsoperatoren
    const two = src.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
      raw.push({ type: 'op', val: two });
      i += 2;
      continue;
    }

    if ('+-*/^<>'.includes(ch)) {
      raw.push({ type: 'op', val: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')' || ch === ',') {
      raw.push({ type: ch, val: ch });
      i++;
      continue;
    }

    throw new Error('Unerwartetes Zeichen "' + ch + '" an Position ' + (i + 1));
  }

  // Implizite Multiplikation einfuegen: 2x, 2(x+1), (x+1)(x-1), a(x+1)
  const tokens = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const prev = tokens[tokens.length - 1];
    const cur = raw[idx];
    if (prev) {
      const prevIsVal = prev.type === 'num' || prev.type === ')' ||
        (prev.type === 'ident' && !Object.prototype.hasOwnProperty.call(MATH_FUNCS, prev.val));
      const curStartsFactor = cur.type === 'num' || cur.type === 'ident' || cur.type === '(';
      const isKnownCall = prev.type === 'ident' && cur.type === '(' && Object.prototype.hasOwnProperty.call(MATH_FUNCS, prev.val);
      const isImplicitVarCall = prev.type === 'ident' && cur.type === '(' &&
        !Object.prototype.hasOwnProperty.call(MATH_FUNCS, prev.val) &&
        (prev.val.length === 1 || Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, prev.val));
      if ((prev.type === 'num' || prev.type === ')') && curStartsFactor) {
        tokens.push({ type: 'op', val: '*' });
      } else if (prev.type === 'ident' && !isKnownCall && (cur.type === 'num' || isImplicitVarCall)) {
        tokens.push({ type: 'op', val: '*' });
      }
    }
    tokens.push(cur);
  }
  return tokens;
}

function parseMathTokens(tokens) {
  let pos = 0;
  const varsSet = new Set();

  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++] || null;

  function parseCmp() {
    let left = parseAddSub();
    while (peek() && peek().type === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(peek().val)) {
      const op = consume().val;
      const right = parseAddSub();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  function parseAddSub() {
    let left = parseMulDiv();
    while (peek() && peek().type === 'op' && (peek().val === '+' || peek().val === '-')) {
      const op = consume().val;
      const right = parseMulDiv();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  function parseMulDiv() {
    let left = parseUnary();
    while (peek() && peek().type === 'op' && (peek().val === '*' || peek().val === '/')) {
      const op = consume().val;
      const right = parseUnary();
      left = { kind: 'bin', op, left, right };
    }
    return left;
  }

  function parseUnary() {
    const t = peek();
    if (t && t.type === 'op' && (t.val === '-' || t.val === '+')) {
      consume();
      const expr = parseUnary();
      return t.val === '-' ? { kind: 'neg', expr } : expr;
    }
    return parsePow();
  }

  function parsePow() {
    const base = parsePrimary();
    if (peek() && peek().type === 'op' && peek().val === '^') {
      consume();
      const exp = parseUnary();
      return { kind: 'bin', op: '^', left: base, right: exp };
    }
    return base;
  }

  function parsePrimary() {
    const t = peek();
    if (!t) throw new Error('Unerwartetes Ende des Ausdrucks');

    if (t.type === 'num') {
      consume();
      return { kind: 'num', val: t.val };
    }

    if (t.type === '(') {
      consume();
      const inner = parseCmp();
      const close = consume();
      if (!close || close.type !== ')') {
        throw new Error('Schliessende Klammer ")" fehlt');
      }
      return inner;
    }

    if (t.type === 'ident') {
      consume();
      if (peek() && peek().type === '(') {
        const fn = Object.prototype.hasOwnProperty.call(MATH_FUNCS, t.val) ? MATH_FUNCS[t.val] : null;
        if (!fn) {
          throw new Error('Unbekannte Funktion "' + t.val + '()"');
        }
        consume();
        const args = [];
        if (peek() && peek().type !== ')') {
          args.push(parseCmp());
          while (peek() && peek().type === ',') {
            consume();
            args.push(parseCmp());
          }
        }
        const close = consume();
        if (!close || close.type !== ')') {
          throw new Error('Schliessende Klammer ")" nach ' + t.val + '(...) fehlt');
        }
        if (args.length === 0) {
          throw new Error('Funktion ' + t.val + '() benoetigt mindestens ein Argument');
        }
        return { kind: 'call', name: t.val, fn, args };
      }

      if (Object.prototype.hasOwnProperty.call(MATH_CONSTANTS, t.val)) {
        return { kind: 'num', val: MATH_CONSTANTS[t.val] };
      }
      varsSet.add(t.val);
      return { kind: 'var', name: t.val };
    }

    throw new Error('Unerwartetes Token: "' + (t.val || t.type) + '"');
  }

  const ast = parseCmp();
  if (pos < tokens.length) {
    throw new Error('Unerwartetes Token am Ende: "' + (tokens[pos].val || tokens[pos].type) + '"');
  }
  return { ast, vars: Array.from(varsSet) };
}

function evalMathAstNode(node, scope) {
  switch (node.kind) {
    case 'num':
      return node.val;
    case 'var': {
      const v = scope && Object.prototype.hasOwnProperty.call(scope, node.name) ? Number(scope[node.name]) : NaN;
      return isFinite(v) ? v : NaN;
    }
    case 'neg':
      return -evalMathAstNode(node.expr, scope);
    case 'call': {
      const args = node.args.map((a) => evalMathAstNode(a, scope));
      if (node.name !== 'ifelse' && args.some((v) => !isFinite(v))) return NaN;
      return node.fn(...args);
    }
    case 'bin': {
      const l = evalMathAstNode(node.left, scope);
      const r = evalMathAstNode(node.right, scope);
      if (!isFinite(l) || !isFinite(r)) return NaN;
      switch (node.op) {
        case '+': return l + r;
        case '-': return l - r;
        case '*': return l * r;
        case '/': return r === 0 ? NaN : l / r;
        case '^': return Math.pow(l, r);
        case '<': return l < r ? 1 : 0;
        case '<=': return l <= r ? 1 : 0;
        case '>': return l > r ? 1 : 0;
        case '>=': return l >= r ? 1 : 0;
        case '==': return l === r ? 1 : 0;
        case '!=': return l !== r ? 1 : 0;
        default: return NaN;
      }
    }
    default:
      return NaN;
  }
}

/**
 * Kompiliert eine Formel (optional mit Praefix wie "f(x) = ...").
 * @param {string} exprStr
 * @returns {{ expr: string, vars: string[], params: string[], eval: (scope: Object) => number }}
 */
export function compileMathExpr(exprStr) {
  let clean = String(exprStr || '').trim();
  // Akzeptiere optionales "f(x) = ..." oder "y = ..."
  const lhsMatch = clean.match(/^[A-Za-z_][A-Za-z0-9_]*\s*(?:\([^)]*\))?\s*=(?!=)\s*(.+)$/);
  if (lhsMatch) clean = lhsMatch[1].trim();
  if (!clean) throw new Error('Leere Formel');

  const tokens = tokenizeMathRaw(clean);
  if (!tokens.length) throw new Error('Leere Formel');
  const { ast, vars } = parseMathTokens(tokens);
  return {
    expr: clean,
    vars,
    params: vars.filter((v) => v !== 'x' && v !== 't'),
    eval(scope) {
      try {
        const res = evalMathAstNode(ast, scope || {});
        return typeof res === 'number' && isFinite(res) ? res : NaN;
      } catch (_e) {
        return NaN;
      }
    }
  };
}

export function validateMathExpr(exprStr) {
  try {
    const compiled = compileMathExpr(exprStr);
    return { ok: true, error: '', vars: compiled.vars, params: compiled.params };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'Ungueltige Formel', vars: [], params: [] };
  }
}

export function evaluateMathExpr(exprStr, scope) {
  try {
    return compileMathExpr(exprStr).eval(scope);
  } catch (_e) {
    return NaN;
  }
}

/**
 * Abtastung einer mathematischen Funktion f(x) in Segmente (bricht bei Polstellen).
 * @param {string} exprStr
 * @param {Object} opts
 * @returns {{ segments: Array<Array<{x: number, y: number}>>, points: Array<{x: number, y: number}>, params: string[] }}
 */
export function sampleMathFunction(exprStr, opts = {}) {
  const compiled = compileMathExpr(exprStr);
  const logX = Boolean(opts.logX);
  let xMin = Number(opts.xMin);
  let xMax = Number(opts.xMax);
  if (!isFinite(xMin)) xMin = logX ? 0.1 : -5;
  if (!isFinite(xMax)) xMax = 5;
  if (logX && xMin <= 0) xMin = 0.01;
  if (xMax <= xMin) xMax = xMin + 1;

  const steps = Math.max(16, Math.min(800, Math.round(Number(opts.steps) || 160)));
  const varName = opts.varName || 'x';
  const baseParams = Object.assign({}, opts.params || {});

  const rawSamples = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = logX
      ? Math.pow(10, Math.log10(xMin) + t * (Math.log10(xMax) - Math.log10(xMin)))
      : (xMin + t * (xMax - xMin));
    baseParams[varName] = x;
    const y = compiled.eval(baseParams);
    rawSamples.push({ x, y });
  }

  // Median der absoluten Nachbardifferenzen fuer robuste Polstellen-Erkennung
  const diffs = [];
  for (let i = 1; i < rawSamples.length; i++) {
    const a = rawSamples[i - 1].y;
    const b = rawSamples[i].y;
    if (isFinite(a) && isFinite(b)) diffs.push(Math.abs(b - a));
  }
  diffs.sort((a, b) => a - b);
  const medDiff = diffs.length ? Math.max(diffs[Math.floor(diffs.length * 0.5)], 1e-4) : 1;
  const poleThreshold = Math.max(medDiff * 45, 50);

  const segments = [];
  let cur = [];
  let prev = null;
  for (let i = 0; i < rawSamples.length; i++) {
    const pt = rawSamples[i];
    if (!isFinite(pt.y) || Math.abs(pt.y) > 1e7) {
      if (cur.length) {
        segments.push(cur);
        cur = [];
      }
      prev = null;
      continue;
    }
    if (prev && prev.y * pt.y < 0 && Math.abs(pt.y - prev.y) > poleThreshold) {
      if (cur.length) segments.push(cur);
      cur = [pt];
    } else {
      cur.push(pt);
    }
    prev = pt;
  }
  if (cur.length) segments.push(cur);

  const points = [];
  segments.forEach((seg) => seg.forEach((p) => points.push(p)));
  return { segments, points, params: compiled.params };
}

/**
 * Berechnet lineare Regression y = slope * x + intercept samt R^2.
 * @param {Array<{x: number, y: number}>} rawPoints
 */
export function computeLinearRegression(rawPoints) {
  const pts = (Array.isArray(rawPoints) ? rawPoints : [])
    .filter((p) => p && isFinite(Number(p.x)) && isFinite(Number(p.y)))
    .map((p) => ({ x: Number(p.x), y: Number(p.y) }));
  const n = pts.length;
  if (n < 2) return null;

  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  pts.forEach((p) => {
    sx += p.x;
    sy += p.y;
    sxx += p.x * p.x;
    sxy += p.x * p.y;
  });
  const denom = n * sxx - sx * sx;
  if (Math.abs(denom) < 1e-12) return null;

  const slope = (n * sxy - sx * sy) / denom;
  const intercept = (sy - slope * sx) / n;
  const meanY = sy / n;
  let ssTot = 0;
  let ssRes = 0;
  pts.forEach((p) => {
    const pred = slope * p.x + intercept;
    ssTot += (p.y - meanY) * (p.y - meanY);
    ssRes += (p.y - pred) * (p.y - pred);
  });
  const r2 = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 1;

  const fmtCoeff = (v) => (Math.abs(v) < 0.005 && v !== 0 ? v.toExponential(1) : v.toFixed(2));
  const signStr = intercept >= 0 ? '+ ' + fmtCoeff(intercept) : '- ' + fmtCoeff(Math.abs(intercept));
  const label = 'y = ' + fmtCoeff(slope) + 'x ' + signStr + ' (R\u00b2=' + r2.toFixed(2) + ')';

  return {
    slope,
    intercept,
    r2,
    n,
    label,
    predict(x) {
      return slope * x + intercept;
    }
  };
}

/**
 * Erzeugt einen weichen Catmull-Rom Bezier-SVG-Pfad durch 2D-Pixelpunkte.
 * @param {Array<[number, number]>} pts
 * @param {number} tension
 * @returns {string}
 */
export function computeSmoothSplinePath(pts, tension = 0.5) {
  if (!Array.isArray(pts) || pts.length === 0) return '';
  if (pts.length === 1) return 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
  if (pts.length === 2) {
    return 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1) +
      ' L ' + pts[1][0].toFixed(1) + ' ' + pts[1][1].toFixed(1);
  }
  const d = ['M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1)];
  const k = Math.max(0, Math.min(1, tension)) / 3;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) * k;
    const c1y = p1[1] + (p2[1] - p0[1]) * k;
    const c2x = p2[0] - (p3[0] - p1[0]) * k;
    const c2y = p2[1] - (p3[1] - p1[1]) * k;
    d.push(
      'C ' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ', ' +
      c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ', ' +
      p2[0].toFixed(1) + ' ' + p2[1].toFixed(1)
    );
  }
  return d.join(' ');
}

function niceStep125(rawStep) {
  const exp = Math.floor(Math.log10(rawStep));
  const frac = rawStep / Math.pow(10, exp);
  let nice;
  if (frac <= 1.2) nice = 1;
  else if (frac <= 2.4) nice = 2;
  else if (frac <= 5.5) nice = 5;
  else nice = 10;
  return nice * Math.pow(10, exp);
}

/**
 * Berechnet menschenlesbare Achsen-Ticks inkl. negativer Werte & Log10-Skala.
 * @param {number} minVal
 * @param {number} maxVal
 * @param {number} targetCount
 * @param {{ log?: boolean, includeZero?: boolean, lockBounds?: boolean }} opts
 */
export function computeNiceTicks(minVal, maxVal, targetCount = 5, opts = {}) {
  const log = Boolean(opts.log);
  let lo = Number(minVal);
  let hi = Number(maxVal);
  if (!isFinite(lo)) lo = log ? 1 : 0;
  if (!isFinite(hi)) hi = lo + 10;

  if (log) {
    lo = Math.max(lo, 1e-4);
    hi = Math.min(Number.MAX_VALUE, Math.max(hi, lo * 10));
    const minExp = Math.floor(Math.log10(lo));
    const maxExp = Math.ceil(Math.log10(hi));
    const ticks = [];
    const stepExp = Math.max(1, Math.ceil((maxExp - minExp) / 6));
    if (!Number.isFinite(stepExp)) {
      return { min: lo, max: hi, step: 10, ticks: [lo, hi], decimals: 0 };
    }
    for (let e = minExp; e <= maxExp && ticks.length < 64; e += stepExp) {
      ticks.push(Math.pow(10, e));
    }
    return {
      min: opts.lockBounds ? lo : Math.pow(10, minExp),
      max: opts.lockBounds ? hi : Math.pow(10, maxExp),
      step: 10,
      ticks,
      decimals: lo < 1 ? 2 : 0
    };
  }

  if (opts.includeZero) {
    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;
  }
  if (hi <= lo) hi = lo + (Math.abs(lo) > 0 ? Math.abs(lo) * 0.2 : 1);

  const count = Math.max(2, targetCount);
  const rawStep = (hi - lo) / (count - 1);
  const step = niceStep125(rawStep);
  const lockMin = opts.lockMin != null ? Boolean(opts.lockMin) : Boolean(opts.lockBounds);
  const lockMax = opts.lockMax != null ? Boolean(opts.lockMax) : Boolean(opts.lockBounds);
  const niceMin = lockMin ? lo : Math.floor(lo / step - 1e-9) * step;
  const niceMax = lockMax ? hi : Math.ceil(hi / step + 1e-9) * step;

  const firstTick = Math.ceil(niceMin / step - 1e-9) * step;
  const ticks = [];
  const maxTicks = 64;
  for (let v = firstTick; v <= niceMax + step * 1e-6 && ticks.length < maxTicks; v += step) {
    const clean = Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10));
    ticks.push(clean);
    if (v + step === v) break;
  }
  const decimals = step < 1 ? Math.min(4, Math.max(1, -Math.floor(Math.log10(step)) + (String(step).includes('5') && step < 0.5 ? 0 : 0))) : 0;
  return {
    min: niceMin,
    max: niceMax,
    step,
    ticks,
    decimals
  };
}

export function formatAxisTick(val, decimals = 0) {
  if (val == null || !isFinite(Number(val))) return '\u2013';
  const num = Number(val);
  if (Math.abs(num) >= 1e5 || (Math.abs(num) > 0 && Math.abs(num) < 1e-3)) {
    return num.toExponential(1).replace('.', ',');
  }
  const d = Math.max(0, Math.min(4, Number(decimals) || 0));
  const rounded = d === 0 ? Math.round(num) : Number(num.toFixed(d));
  return rounded.toLocaleString('de-DE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: d
  });
}
