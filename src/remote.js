/**
 * @file remote.js: Smartphone-Fernbedienung (--remote) mit Session-PIN, LAN-IP-Erkennung, Terminal-QR und Mobile-Controller-UI
 */

import crypto from 'node:crypto';
import os from 'node:os';
import { encodeQrMatrix, qrSvgString } from './qr.js';

const PIN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const REMOTE_ALLOWED_EVENTS = new Set([
  'next',
  'prev',
  'stepNext',
  'stepPrev',
  'blackout',
  'blackout-on',
  'blackout-off',
  'laser',
  'laser-off',
  'timer-toggle',
  'timer-reset',
  'go',
  'ping'
]);

/**
 * Erzeugt einen 6-stelligen kryptografisch zufaelligen Session-PIN ohne verwechselbare Zeichen (0/O/1/I).
 * @param {number} [length=6]
 * @returns {string}
 */
export function generateRemotePin(length = 6) {
  const len = Math.max(4, Math.min(12, Math.floor(Number(length) || 6)));
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += PIN_ALPHABET[bytes[i] & 31];
  }
  return out;
}

function isPrivateLanIpv4(ip) {
  if (typeof ip !== 'string') return false;
  if (ip.startsWith('192.168.') || ip.startsWith('10.')) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const second = Number(m[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

/**
 * Ermittelt die bevorzugte lokale LAN-IPv4-Adresse fuer QR-Code und Terminal-Anzeige.
 * Bevorzugt private LAN-Adressen (192.168.x.x / 10.x.x.x / 172.16-31.x.x) vor Link-Local/Loopback.
 * @param {Record<string, Array<{address:string, family:string|number, internal:boolean}>>} [interfaces]
 * @returns {string}
 */
export function discoverLanIp(interfaces = os.networkInterfaces()) {
  const candidates = [];
  for (const name of Object.keys(interfaces || {})) {
    const entries = interfaces[name];
    if (!Array.isArray(entries)) continue;
    for (const info of entries) {
      if (!info || info.internal) continue;
      const fam = info.family;
      if (fam !== 'IPv4' && fam !== 4) continue;
      if (!info.address || info.address.startsWith('169.254.')) continue;
      candidates.push({ name, address: info.address, priv: isPrivateLanIpv4(info.address) });
    }
  }
  const preferred = candidates.find((c) => c.priv && !/utun|tun|tap|wg|docker|vbox|vmnet/i.test(c.name))
    || candidates.find((c) => c.priv)
    || candidates[0];
  return preferred ? preferred.address : '127.0.0.1';
}

/**
 * Prueft einen Request auf Loopback-Ursprung (lokaler Desktop-Browser).
 * @param {import('node:http').IncomingMessage} req
 * @returns {boolean}
 */
export function isLoopbackRequest(req) {
  const addr = req && req.socket && typeof req.socket.remoteAddress === 'string'
    ? req.socket.remoteAddress
    : '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

/**
 * Rendert eine kompakte Terminal-QR-Darstellung per Unicode-Halbbloecken (ohne externe Abhaengigkeiten).
 * @param {string} text
 * @returns {string}
 */
export function renderQrTerminal(text) {
  const { size, matrix } = encodeQrMatrix(text);
  const pad = 2;
  const full = size + pad * 2;
  const at = (r, c) => {
    const mr = r - pad;
    const mc = c - pad;
    if (mr < 0 || mc < 0 || mr >= size || mc >= size) return false;
    return Boolean(matrix[mr][mc]);
  };
  const lines = [];
  for (let r = 0; r < full; r += 2) {
    let row = '';
    for (let c = 0; c < full; c++) {
      const top = at(r, c);
      const bot = r + 1 < full ? at(r + 1, c) : false;
      if (top && bot) row += '\u2588';
      else if (top) row += '\u2580';
      else if (bot) row += '\u2584';
      else row += ' ';
    }
    lines.push('  ' + row);
  }
  return lines.join('\n');
}

/**
 * Validiert und bereinigt eingehende Remote-Steuerungs-Events vom Smartphone.
 * @param {any} raw
 * @returns {{ok:true, event:object}|{ok:false, error:string}}
 */
export function sanitizeRemoteEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Event-Objekt erwartet' };
  }
  const type = typeof raw.type === 'string' ? raw.type.trim() : '';
  if (!REMOTE_ALLOWED_EVENTS.has(type)) {
    return { ok: false, error: 'Unbekannter Remote-Event-Typ: ' + (type || '(leer)') };
  }
  const event = { type };
  if (type === 'laser') {
    const x = Number(raw.xPct);
    const y = Number(raw.yPct);
    event.xPct = Number.isFinite(x) ? Math.max(0, Math.min(100, x)) : 50;
    event.yPct = Number.isFinite(y) ? Math.max(0, Math.min(100, y)) : 50;
    event.active = raw.active !== false;
  } else if (type === 'go') {
    const t = Math.max(0, Math.floor(Number(raw.t) || 0));
    const r = Math.max(0, Math.floor(Number(raw.r) || 0));
    const step = Math.max(0, Math.floor(Number(raw.step) || 0));
    event.t = t;
    event.r = r;
    event.step = step;
  }
  return { ok: true, event };
}

/**
 * Erzeugt eine isolierte Smartphone-Remote-Session fuer showkit-dev (--remote).
 * @param {number} initialPort
 * @param {{pin?:string, ip?:string}} [opts]
 */
export function createRemoteSession(initialPort = 4173, opts = {}) {
  const pin = typeof opts.pin === 'string' && opts.pin.trim()
    ? opts.pin.trim().toUpperCase()
    : generateRemotePin(6);
  const ip = typeof opts.ip === 'string' && opts.ip.trim()
    ? opts.ip.trim()
    : discoverLanIp();
  let port = Number(initialPort) || 4173;
  let eventSeq = 0;

  let state = {
    t: 0,
    r: 0,
    step: 0,
    maxStep: 0,
    slideNumber: 1,
    totalSlides: 1,
    slideTitle: '',
    topicTitle: '',
    notes: '',
    blackout: false,
    timerSeconds: 0,
    timerRunning: false,
    updatedAt: 0
  };

  function isValidToken(candidate) {
    if (typeof candidate !== 'string') return false;
    const clean = candidate.trim().toUpperCase();
    if (!clean || clean.length !== pin.length) return false;
    const a = Buffer.from(clean, 'utf8');
    const b = Buffer.from(pin, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function extractToken(req, urlObj, body = null) {
    if (urlObj && urlObj.searchParams) {
      const q = urlObj.searchParams.get('token');
      if (q) return q;
    }
    const headerVal = req && req.headers ? req.headers['x-showkit-token'] : '';
    if (typeof headerVal === 'string' && headerVal.trim()) return headerVal.trim();
    if (body && typeof body === 'object' && typeof body.token === 'string' && body.token.trim()) {
      return body.token.trim();
    }
    return '';
  }

  function updateState(partial) {
    if (!partial || typeof partial !== 'object') return { ...state };
    state = {
      t: Math.max(0, Math.floor(Number(partial.t) || 0)),
      r: Math.max(0, Math.floor(Number(partial.r) || 0)),
      step: Math.max(0, Math.floor(Number(partial.step) || 0)),
      maxStep: Math.max(0, Math.floor(Number(partial.maxStep) || 0)),
      slideNumber: Math.max(1, Math.floor(Number(partial.slideNumber) || 1)),
      totalSlides: Math.max(1, Math.floor(Number(partial.totalSlides) || 1)),
      slideTitle: typeof partial.slideTitle === 'string' ? partial.slideTitle.slice(0, 240) : '',
      topicTitle: typeof partial.topicTitle === 'string' ? partial.topicTitle.slice(0, 160) : '',
      notes: typeof partial.notes === 'string' ? partial.notes.slice(0, 12000) : '',
      blackout: Boolean(partial.blackout),
      timerSeconds: Math.max(0, Math.floor(Number(partial.timerSeconds) || 0)),
      timerRunning: Boolean(partial.timerRunning),
      updatedAt: Date.now()
    };
    return { ...state };
  }

  function nextEventId() {
    eventSeq += 1;
    return eventSeq;
  }

  function getInfo(actualPort = port, connectedPhones = 0) {
    const usePort = Number(actualPort) || port;
    const baseUrl = 'http://' + ip + ':' + usePort;
    const url = baseUrl + '/remote?token=' + encodeURIComponent(pin);
    return {
      enabled: true,
      pin,
      ip,
      port: usePort,
      baseUrl,
      url,
      connectedPhones: Math.max(0, Number(connectedPhones) || 0),
      qrSvg: qrSvgString(url, { color: '#0f172a', bg: '#ffffff', margin: 2 })
    };
  }

  // Audience Poll & Q&A State
  const pollVotes = new Map(); // pollId -> Map(voterToken -> optionIdx)
  const questions = [];
  let qSeq = 0;

  function computePollResult(pollId) {
    const pid = String(pollId || 'default');
    const votes = pollVotes.get(pid);
    const counts = [];
    if (votes) {
      for (const idx of votes.values()) {
        while (counts.length <= idx) counts.push(0);
        counts[idx] += 1;
      }
    }
    const total = counts.reduce((a, b) => a + b, 0);
    return { pollId: pid, counts, total };
  }

  function castVote(pollId, optionIdx, voterToken) {
    const pid = String(pollId || 'default').slice(0, 64);
    const idx = Number(optionIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= 32) return null;
    const tok = String(voterToken || 'anon-' + Math.random().toString(36).slice(2, 10)).slice(0, 64);
    if (!pollVotes.has(pid)) {
      if (pollVotes.size >= 64) return null;
      pollVotes.set(pid, new Map());
    }
    const voters = pollVotes.get(pid);
    if (!voters.has(tok) && voters.size >= 2000) return computePollResult(pid);
    voters.set(tok, idx);
    return computePollResult(pid);
  }

  function submitQuestion(text, author = '') {
    const cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) return null;
    if (questions.length >= 200) questions.shift();
    const item = {
      id: 'q-' + (++qSeq),
      text: cleanText,
      author: String(author || '').trim().slice(0, 80) || 'Anonym',
      createdAt: Date.now(),
      onStage: false
    };
    questions.push(item);
    return { ...item };
  }

  function toggleQuestionOnStage(qId) {
    const id = String(qId || '');
    const target = questions.find((q) => q.id === id);
    if (!target) return null;
    const nextState = !target.onStage;
    questions.forEach((q) => { q.onStage = false; });
    target.onStage = nextState;
    return { ...target };
  }

  function getAudienceState() {
    const polls = {};
    for (const pid of pollVotes.keys()) {
      polls[pid] = computePollResult(pid);
    }
    return {
      polls,
      questions: questions.map((q) => ({ ...q }))
    };
  }

  return {
    pin,
    ip,
    get port() { return port; },
    set port(v) { port = Number(v) || port; },
    isValidToken,
    extractToken,
    updateState,
    getState: () => ({ ...state }),
    nextEventId,
    getInfo,
    castVote,
    submitQuestion,
    toggleQuestionOnStage,
    getAudienceState
  };
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Erzeugt die abhaengigkeitsfreie Mobile-Controller-HTML-Seite fuer /remote.
 * WICHTIG: Bettet niemals den geheimen Session-PIN in das unauthentifizierte HTML ein.
 * @param {{title?:string}} [opts]
 * @returns {string}
 */
export function buildRemoteHtml(opts = {}) {
  const title = escHtml(opts.title || 'ShowKit Fernbedienung');
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>${title} - Remote</title>
<style>
  :root {
    --bg: #0b1120;
    --card: #131c31;
    --line: rgba(148,163,184,.22);
    --txt: #f1f5f9;
    --mut: #94a3b8;
    --blue: #38bdf8;
    --green: #34d399;
    --red: #f87171;
    --amber: #fbbf24;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0; padding: 0;
    background: var(--bg); color: var(--txt);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    min-height: 100dvh;
    touch-action: manipulation;
  }
  .wrap {
    max-width: 560px; margin: 0 auto; min-height: 100dvh;
    padding: 12px 14px 18px; display: flex; flex-direction: column; gap: 12px;
  }
  .topbar {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    background: var(--card); border: 1px solid var(--line); border-radius: 14px;
    padding: 10px 14px;
  }
  .brand { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--mut); flex-shrink: 0; }
  .dot { width: 8px; height: 8px; border-radius: 99px; background: var(--amber); }
  .dot.ok { background: var(--green); box-shadow: 0 0 8px rgba(52,211,153,.7); }
  .dot.err { background: var(--red); }

  .pin-card {
    margin: auto 0; background: var(--card); border: 1px solid var(--line); border-radius: 18px;
    padding: 24px 20px; display: flex; flex-direction: column; gap: 14px; text-align: center;
  }
  .pin-card h1 { margin: 0; font-size: 20px; }
  .pin-card p { margin: 0; color: var(--mut); font-size: 14px; line-height: 1.45; }
  .pin-input {
    width: 100%; padding: 14px; font-size: 26px; font-weight: 800; letter-spacing: 0.28em;
    text-align: center; text-transform: uppercase; border-radius: 12px;
    border: 1px solid var(--line); background: #0f172a; color: var(--txt);
  }
  .pin-err { min-height: 18px; font-size: 13px; color: var(--red); }
  .btn-primary {
    border: 0; border-radius: 14px; padding: 15px 18px; font-size: 16px; font-weight: 700;
    background: var(--blue); color: #082f49; cursor: pointer;
  }

  .meta-row {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    background: var(--card); border: 1px solid var(--line); border-radius: 14px;
    padding: 10px 14px;
  }
  .slide-pos { font-size: 14px; font-weight: 700; color: var(--blue); }
  .step-pos { font-size: 12px; color: var(--mut); margin-left: 6px; font-weight: 600; }
  .timer-wrap { display: inline-flex; align-items: center; gap: 8px; }
  .timer-val { font-variant-numeric: tabular-nums; font-size: 18px; font-weight: 800; }
  .mini-btn {
    border: 1px solid var(--line); background: #0f172a; color: var(--txt);
    border-radius: 9px; padding: 6px 10px; font-size: 13px; font-weight: 700; cursor: pointer;
  }

  .notes-card {
    flex: 1 1 auto; min-height: 140px; display: flex; flex-direction: column;
    background: var(--card); border: 1px solid var(--line); border-radius: 16px;
    padding: 12px 14px; overflow: hidden;
  }
  .slide-title { font-size: 16px; font-weight: 700; margin-bottom: 4px; }
  .topic-sub { font-size: 12px; color: var(--mut); margin-bottom: 10px; }
  .notes-head {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 12px; color: var(--mut); border-top: 1px solid var(--line);
    padding-top: 8px; margin-bottom: 8px;
  }
  .notes-body {
    flex: 1 1 auto; overflow-y: auto; font-size: 17px; line-height: 1.5;
    white-space: pre-wrap; color: var(--txt);
  }
  .notes-body.empty { color: var(--mut); font-style: italic; }

  .controls {
    display: grid; grid-template-columns: 1fr 1.35fr; gap: 10px;
  }
  .nav-btn {
    min-height: 78px; border-radius: 18px; border: 1px solid var(--line);
    background: var(--card); color: var(--txt); font-size: 19px; font-weight: 800;
    cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;
  }
  .nav-btn.next { background: var(--blue); color: #082f49; border-color: transparent; }
  .nav-btn:active, .sec-btn:active { transform: scale(0.98); }

  .secondary-row {
    display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
  }
  .sec-btn {
    min-height: 48px; border-radius: 14px; border: 1px solid var(--line);
    background: var(--card); color: var(--txt); font-size: 14px; font-weight: 700; cursor: pointer;
  }
  .sec-btn.active { background: #dc2626; border-color: #ef4444; color: #fff; }
  .sec-btn.laser-on { background: #1e293b; border-color: var(--blue); color: var(--blue); }

  .touchpad {
    display: none; height: 170px; border-radius: 16px;
    border: 1.5px dashed rgba(56,189,248,.55);
    background: radial-gradient(circle at center, rgba(56,189,248,.12), rgba(15,23,42,.9));
    align-items: center; justify-content: center; text-align: center;
    color: var(--mut); font-size: 13px; padding: 12px;
    touch-action: none; user-select: none; position: relative;
  }
  .touchpad.open { display: flex; }
  .tp-dot {
    position: absolute; width: 16px; height: 16px; border-radius: 50%;
    background: #ff2d2d; box-shadow: 0 0 12px rgba(255,45,45,.9);
    transform: translate(-50%, -50%); pointer-events: none; display: none;
  }
  .tp-dot.visible { display: block; }
  .hidden { display: none !important; }
</style>
</head>
<body>
<div class="wrap">
  <header class="topbar">
    <div class="brand">${title}</div>
    <div class="status"><span id="rDot" class="dot"></span><span id="rStat">Verbinde...</span></div>
  </header>

  <section id="pinGate" class="pin-card hidden">
    <h1>Smartphone-Fernbedienung</h1>
    <p>Bitte den 6-stelligen Session-PIN aus dem Terminal oder Pr&auml;sentationsmen&uuml; eingeben.</p>
    <input id="pinInput" class="pin-input" type="text" maxlength="8" autocomplete="off" autocapitalize="characters" placeholder="PIN">
    <div id="pinErr" class="pin-err"></div>
    <button id="pinSubmit" class="btn-primary" type="button">Verbinden</button>
  </section>

  <main id="remoteApp" class="hidden" style="display:flex;flex-direction:column;gap:12px;flex:1 1 auto;">
    <div class="meta-row">
      <div>
        <span id="rPos" class="slide-pos">Folie 1 / 1</span>
        <span id="rStep" class="step-pos"></span>
      </div>
      <div class="timer-wrap">
        <span id="rTimer" class="timer-val">00:00</span>
        <button id="rTimerBtn" class="mini-btn" type="button">Start</button>
      </div>
    </div>

    <section class="notes-card">
      <div id="rSlideTitle" class="slide-title">Warte auf Pr&auml;sentation...</div>
      <div id="rTopicTitle" class="topic-sub"></div>
      <div class="notes-head">
        <span>Sprechernotizen</span>
        <span>
          <button id="rFontDown" class="mini-btn" type="button">A-</button>
          <button id="rFontUp" class="mini-btn" type="button">A+</button>
        </span>
      </div>
      <div id="rNotes" class="notes-body empty">Noch keine Sprechernotizen auf dieser Folie.</div>
    </section>

    <div id="rTouchpad" class="touchpad">
      <span>Finger hier bewegen, um den roten Laserpointer auf der Folie zu steuern</span>
      <div id="rTpDot" class="tp-dot"></div>
    </div>

    <div class="secondary-row">
      <button id="rBlackout" class="sec-btn" type="button">Blackout</button>
      <button id="rLaserToggle" class="sec-btn" type="button">Laser-Touchpad</button>
    </div>

    <div class="controls">
      <button id="rPrev" class="nav-btn" type="button">&#8592; Zur&uuml;ck</button>
      <button id="rNext" class="nav-btn next" type="button">Weiter &#8594;</button>
    </div>
  </main>
</div>

<script>
(function () {
  var qs = new URLSearchParams(window.location.search);
  var token = (qs.get('token') || '').trim().toUpperCase();
  var pinGate = document.getElementById('pinGate');
  var remoteApp = document.getElementById('remoteApp');
  var pinInput = document.getElementById('pinInput');
  var pinSubmit = document.getElementById('pinSubmit');
  var pinErr = document.getElementById('pinErr');
  var rDot = document.getElementById('rDot');
  var rStat = document.getElementById('rStat');
  var rPos = document.getElementById('rPos');
  var rStep = document.getElementById('rStep');
  var rTimer = document.getElementById('rTimer');
  var rTimerBtn = document.getElementById('rTimerBtn');
  var rSlideTitle = document.getElementById('rSlideTitle');
  var rTopicTitle = document.getElementById('rTopicTitle');
  var rNotes = document.getElementById('rNotes');
  var rFontDown = document.getElementById('rFontDown');
  var rFontUp = document.getElementById('rFontUp');
  var rBlackout = document.getElementById('rBlackout');
  var rLaserToggle = document.getElementById('rLaserToggle');
  var rTouchpad = document.getElementById('rTouchpad');
  var rTpDot = document.getElementById('rTpDot');
  var rPrev = document.getElementById('rPrev');
  var rNext = document.getElementById('rNext');

  var notesSize = 17;
  var es = null;
  var lastLaserSent = 0;

  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function applyState(st) {
    if (!st || typeof st !== 'object') return;
    rPos.textContent = 'Folie ' + (st.slideNumber || 1) + ' / ' + (st.totalSlides || 1);
    rStep.textContent = st.maxStep > 0 ? ('Schritt ' + (st.step || 0) + '/' + st.maxStep) : '';
    rTimer.textContent = fmtTime(st.timerSeconds || 0);
    rTimerBtn.textContent = st.timerRunning ? 'Pause' : 'Start';
    rSlideTitle.textContent = st.slideTitle || 'Folie ' + (st.slideNumber || 1);
    rTopicTitle.textContent = st.topicTitle || '';
    var txt = typeof st.notes === 'string' ? st.notes.trim() : '';
    if (txt) {
      rNotes.classList.remove('empty');
      rNotes.textContent = txt;
    } else {
      rNotes.classList.add('empty');
      rNotes.textContent = 'Keine Sprechernotizen auf dieser Folie.';
    }
    rBlackout.classList.toggle('active', Boolean(st.blackout));
    rBlackout.textContent = st.blackout ? 'Blackout AN' : 'Blackout';
  }

  function sendEvent(payload) {
    if (!token) return Promise.resolve(false);
    return fetch('/__remote-event?token=' + encodeURIComponent(token), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-showkit-token': token
      },
      body: JSON.stringify(payload || {})
    }).then(function (resp) {
      if (resp.status === 403) {
        showPinGate('Session-PIN ungueltig oder abgelaufen.');
        return false;
      }
      return resp.ok;
    }).catch(function () { return false; });
  }

  function showPinGate(errText) {
    if (es) { try { es.close(); } catch (_) {} es = null; }
    remoteApp.classList.add('hidden');
    pinGate.classList.remove('hidden');
    rDot.className = 'dot err';
    rStat.textContent = 'PIN erforderlich';
    pinErr.textContent = errText || '';
  }

  function connectWithToken(tok) {
    token = String(tok || '').trim().toUpperCase();
    if (!token) { showPinGate(''); return; }
    fetch('/__remote-state?token=' + encodeURIComponent(token))
      .then(function (resp) {
        if (!resp.ok) throw new Error(resp.status === 403 ? 'PIN ungueltig.' : 'Fehler ' + resp.status);
        return resp.json();
      })
      .then(function (data) {
        pinGate.classList.add('hidden');
        remoteApp.classList.remove('hidden');
        pinErr.textContent = '';
        if (data && data.state) applyState(data.state);
        if (window.history && window.history.replaceState) {
          var nextUrl = window.location.pathname + '?token=' + encodeURIComponent(token);
          window.history.replaceState(null, '', nextUrl);
        }
        if (es) { try { es.close(); } catch (_) {} }
        es = new EventSource('/__remote-stream?role=phone&token=' + encodeURIComponent(token));
        es.onopen = function () {
          rDot.className = 'dot ok';
          rStat.textContent = 'Verbunden';
        };
        es.addEventListener('state', function (ev) {
          try { applyState(JSON.parse(ev.data)); } catch (_) {}
        });
        es.onerror = function () {
          rDot.className = 'dot err';
          rStat.textContent = 'Verbindung getrennt';
        };
        sendEvent({ type: 'ping' });
      })
      .catch(function (err) {
        showPinGate(err && err.message ? err.message : 'Verbindung fehlgeschlagen');
      });
  }

  pinSubmit.addEventListener('click', function () {
    connectWithToken(pinInput.value);
  });
  pinInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') connectWithToken(pinInput.value);
  });

  rPrev.addEventListener('click', function () { sendEvent({ type: 'prev' }); });
  rNext.addEventListener('click', function () { sendEvent({ type: 'next' }); });
  rBlackout.addEventListener('click', function () { sendEvent({ type: 'blackout' }); });
  rTimerBtn.addEventListener('click', function () { sendEvent({ type: 'timer-toggle' }); });

  rFontDown.addEventListener('click', function () {
    notesSize = Math.max(12, notesSize - 2);
    rNotes.style.fontSize = notesSize + 'px';
  });
  rFontUp.addEventListener('click', function () {
    notesSize = Math.min(28, notesSize + 2);
    rNotes.style.fontSize = notesSize + 'px';
  });

  rLaserToggle.addEventListener('click', function () {
    var open = rTouchpad.classList.toggle('open');
    rLaserToggle.classList.toggle('laser-on', open);
    if (!open) {
      rTpDot.classList.remove('visible');
      sendEvent({ type: 'laser-off' });
    }
  });

  function handleLaserPoint(clientX, clientY, force) {
    var rect = rTouchpad.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    var yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    rTpDot.style.left = xPct + '%';
    rTpDot.style.top = yPct + '%';
    rTpDot.classList.add('visible');
    var now = Date.now();
    if (!force && now - lastLaserSent < 33) return;
    lastLaserSent = now;
    sendEvent({ type: 'laser', xPct: Math.round(xPct * 10) / 10, yPct: Math.round(yPct * 10) / 10, active: true });
  }

  rTouchpad.addEventListener('pointerdown', function (e) {
    if (rTouchpad.setPointerCapture) {
      try { rTouchpad.setPointerCapture(e.pointerId); } catch (_) {}
    }
    handleLaserPoint(e.clientX, e.clientY, true);
  });
  rTouchpad.addEventListener('pointermove', function (e) {
    if (!e.buttons && e.pointerType === 'mouse') return;
    handleLaserPoint(e.clientX, e.clientY, false);
  });
  function stopLaser() {
    rTpDot.classList.remove('visible');
    sendEvent({ type: 'laser-off' });
  }
  rTouchpad.addEventListener('pointerup', stopLaser);
  rTouchpad.addEventListener('pointercancel', stopLaser);

  if (token) connectWithToken(token);
  else showPinGate('');
})();
</script>
</body>
</html>
`;
}

/**
 * Erzeugt die mobile Audience-HTML-Seite fuer /audience (Live-Umfragen & Q&A, ohne PIN).
 * @param {{title?:string}} [opts]
 * @returns {string}
 */
export function buildAudienceHtml(opts = {}) {
  const title = escHtml(opts.title || 'ShowKit Publikum');
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<title>${title}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 16px;
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: #0b1220;
    color: #e2e8f0;
    min-height: 100vh;
  }
  .aud-wrap { max-width: 520px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
  .aud-card {
    background: #131c31;
    border: 1px solid #22304d;
    border-radius: 14px;
    padding: 16px;
  }
  h1 { font-size: 18px; margin: 0 0 4px; color: #38bdf8; }
  h2 { font-size: 15px; margin: 0 0 12px; color: #f8fafc; }
  .aud-sub { font-size: 13px; color: #94a3b8; margin: 0; }
  .aud-opts { display: flex; flex-direction: column; gap: 8px; }
  .aud-opt-btn {
    width: 100%;
    text-align: left;
    padding: 12px 14px;
    border-radius: 10px;
    border: 1px solid #22304d;
    background: #0f172a;
    color: #e2e8f0;
    font: inherit;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .aud-opt-btn.selected {
    border-color: #38bdf8;
    background: rgba(56, 189, 248, 0.16);
    color: #38bdf8;
  }
  input, textarea {
    width: 100%;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid #22304d;
    background: #0f172a;
    color: #f8fafc;
    font: inherit;
    font-size: 14px;
    margin-bottom: 10px;
  }
  .aud-submit {
    width: 100%;
    padding: 12px;
    border-radius: 10px;
    border: none;
    background: #38bdf8;
    color: #0b1220;
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
  }
  .aud-status { font-size: 13px; color: #34d399; margin-top: 8px; min-height: 18px; }
</style>
</head>
<body>
<div class="aud-wrap">
  <div class="aud-card">
    <h1>${title}</h1>
    <p class="aud-sub">Live-Abstimmung &amp; Publikumsfragen</p>
  </div>

  <div class="aud-card" id="audPollCard">
    <h2 id="audPollQ">Abstimmung</h2>
    <div class="aud-opts" id="audPollOpts"></div>
    <div class="aud-status" id="audPollStatus"></div>
  </div>

  <div class="aud-card">
    <h2>Frage an den Speaker stellen</h2>
    <input id="audQaAuthor" type="text" placeholder="Ihr Name (optional)" maxlength="80">
    <textarea id="audQaText" rows="3" placeholder="Ihre Frage..." maxlength="500"></textarea>
    <button class="aud-submit" id="audQaSend" type="button">Frage absenden</button>
    <div class="aud-status" id="audQaStatus"></div>
  </div>
</div>
<script>
(function(){
  const params = new URLSearchParams(location.search);
  const pollId = params.get('poll') || 'poll-default';
  let voterToken = localStorage.getItem('sk-voter-token');
  if (!voterToken) {
    voterToken = 'v-' + Math.random().toString(36).slice(2, 12);
    localStorage.setItem('sk-voter-token', voterToken);
  }
  const optsEl = document.getElementById('audPollOpts');
  const pollStatus = document.getElementById('audPollStatus');
  const qaStatus = document.getElementById('audQaStatus');
  let selectedIdx = -1;

  function renderDefaultOptions(counts) {
    const labels = (counts && counts.length) ? counts.map((_, i) => 'Option ' + (i + 1)) : ['Option 1', 'Option 2', 'Option 3'];
    optsEl.innerHTML = '';
    labels.forEach((lbl, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'aud-opt-btn' + (selectedIdx === i ? ' selected' : '');
      const cnt = counts && counts[i] ? counts[i] : 0;
      btn.innerHTML = '<span>' + lbl + '</span><span>' + cnt + '</span>';
      btn.addEventListener('click', () => castVote(i));
      optsEl.appendChild(btn);
    });
  }

  async function castVote(idx) {
    selectedIdx = idx;
    try {
      const res = await fetch('/__audience-vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pollId, optionIdx: idx, voterToken })
      });
      const data = await res.json();
      if (res.ok && data && data.ok) {
        pollStatus.textContent = 'Stimme gespeichert!';
        renderDefaultOptions(data.result && data.result.counts);
      } else {
        pollStatus.textContent = 'Fehler beim Senden.';
      }
    } catch {
      pollStatus.textContent = 'Fehler beim Senden.';
    }
  }

  document.getElementById('audQaSend').addEventListener('click', async () => {
    const textEl = document.getElementById('audQaText');
    const authorEl = document.getElementById('audQaAuthor');
    const text = textEl.value.trim();
    if (!text) return;
    try {
      const res = await fetch('/__audience-qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, author: authorEl.value.trim() })
      });
      const data = await res.json();
      if (res.ok && data && data.ok) {
        textEl.value = '';
        qaStatus.textContent = 'Frage gesendet!';
      } else {
        qaStatus.textContent = 'Fehler beim Senden.';
      }
    } catch {
      qaStatus.textContent = 'Fehler beim Senden.';
    }
  });

  renderDefaultOptions([]);
  fetch('/__audience-state').then((r) => r.ok ? r.json() : null).then((data) => {
    const st = data && (data.state || data);
    if (st && st.polls && st.polls[pollId] && Array.isArray(st.polls[pollId].counts)) {
      renderDefaultOptions(st.polls[pollId].counts);
    }
  }).catch(() => {});
  if (typeof EventSource !== 'undefined') {
    const es = new EventSource('/__audience-stream');
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg && msg.type === 'poll' && msg.pollId === pollId && Array.isArray(msg.counts)) {
          renderDefaultOptions(msg.counts);
        }
      } catch {}
    };
  }
})();
</script>
</body>
</html>`;
}
