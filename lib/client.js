(function () {
  'use strict';
  if (window.__dshHumanDeepThinkingBundle__ === true) return;
  if (!window.__ModuleLoader__ || typeof window.__ModuleLoader__.load !== 'function') return;
  try {
    window.__ModuleLoader__.load({
      id: 'dsh-human-deep-thinking',
      factory: function (require) {
        var module = { exports: {} };
        var exports = module.exports;
        var React = require('react');
        var h = React.createElement;
        var useState = React.useState;
        var useEffect = React.useEffect;
        var useRef = React.useRef;

        var VERSION = '0.1.10';
        var GUARD = '__dshHumanDeepThinkingV1';
        var SETTINGS_KEY = 'dsh-human-deep-thinking:settings:v1';
        var STYLE_ID = 'dsh-human-deep-thinking-style';
        
        // --- inlined lib/core.js (generated; edit lib/core.js + re-run build) ---
const MODES = ['off', 'low', 'medium', 'high', 'extra-high', 'max', 'ultra'];
const TIME_THRESHOLDS = { off: 0, low: 30000, medium: 60000, high: 120000, 'extra-high': 180000, max: 300000, ultra: 600000 };
const EFFORT_DEFAULTS = {
  threshold: 100,
  gainPerInput: 1,
  pauseGraceMs: 2500,
  decayPerSecond: 8,
  max: 100,
};

const clamp01 = (value) => Math.min(1, Math.max(0, value));

function normalizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    mode: MODES.includes(input.mode) ? input.mode : 'off',
    requireMedia: Boolean(input.requireMedia),
    persistent: Boolean(input.persistent),
  };
}

function createState(now, settings) {
  const normalized = normalizeSettings(settings);
  void now;
  return {
    mode: normalized.mode,
    requireMedia: normalized.requireMedia,
    persistent: normalized.persistent,
    typingStartedAt: null,
    lastActivityAt: null,
    effort: 0,
    effortAt: 0,
    mediaCount: 0,
    draft: '',
  };
}

function noteDraftEdit(state, draft, now) {
  const nextDraft = typeof draft === 'string' ? draft : String(draft ?? '');
  if (nextDraft.trim() === '') {
    return {
      ...state,
      draft: nextDraft,
      typingStartedAt: null,
      lastActivityAt: null,
      effort: 0,
      effortAt: now,
    };
  }
  const next = { ...state, draft: nextDraft };
  if (next.typingStartedAt == null) next.typingStartedAt = now;
  if (next.persistent && nextDraft !== state.draft) {
    const decayed = tick(state, now);
    next.effort = Math.min(
      EFFORT_DEFAULTS.max,
      decayed.effort + EFFORT_DEFAULTS.gainPerInput,
    );
    next.lastActivityAt = now;
    next.effortAt = now;
  }
  return next;
}

function tick(state, now) {
  const next = { ...state };
  if (now < state.effortAt) return next;
  if (state.lastActivityAt != null && now < state.lastActivityAt) return next;
  if (!state.persistent || state.effort <= 0 || state.lastActivityAt == null) {
    return next;
  }
  const graceEndsAt = state.lastActivityAt + EFFORT_DEFAULTS.pauseGraceMs;
  if (now <= graceEndsAt) return next;
  const decayStartsAt = Math.max(state.effortAt, graceEndsAt);
  const elapsedMs = Math.max(0, now - decayStartsAt);
  next.effort = Math.max(
    0,
    state.effort - (elapsedMs / 1000) * EFFORT_DEFAULTS.decayPerSecond,
  );
  next.effortAt = now;
  return next;
}

function setSettings(state, settings, now) {
  const raw = settings && typeof settings === 'object' ? settings : {};
  const normalized = normalizeSettings({
    mode: raw.mode === undefined ? state.mode : raw.mode,
    requireMedia: raw.requireMedia === undefined ? state.requireMedia : raw.requireMedia,
    persistent: raw.persistent === undefined ? state.persistent : raw.persistent,
  });
  void now;
  return { ...state, ...normalized };
}

function setMediaCount(state, count, now) {
  const numeric = Number(count);
  const mediaCount = Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
  void now;
  return { ...state, mediaCount };
}

function evaluate(state, now) {
  const next = tick(state, now);
  const requiredMs = TIME_THRESHOLDS[next.mode] ?? 0;
  const elapsedMs =
    next.typingStartedAt == null ? 0 : Math.max(0, now - next.typingStartedAt);
  const remainingMs = Math.max(0, requiredMs - elapsedMs);
  const time = {
    elapsedMs,
    requiredMs,
    remainingMs,
    progress: requiredMs <= 0 ? 1 : clamp01(elapsedMs / requiredMs),
  };
  const threshold = EFFORT_DEFAULTS.threshold;
  const value = next.effort;
  const graceEndsAt =
    next.lastActivityAt == null
      ? null
      : next.lastActivityAt + EFFORT_DEFAULTS.pauseGraceMs;
  const effort = {
    value,
    threshold,
    progress: threshold <= 0 ? 1 : clamp01(value / threshold),
    decaying: Boolean(
      next.persistent &&
        value > 0 &&
        graceEndsAt != null &&
        now > graceEndsAt &&
        now >= next.effortAt,
    ),
    remainingToThreshold: Math.max(0, threshold - value),
  };
  const media = {
    satisfied: !next.requireMedia || next.mediaCount > 0,
    count: next.mediaCount,
    required: next.requireMedia,
  };
  const reasons = [];
  if (remainingMs > 0) reasons.push({ code: 'time', remainingMs });
  if (!media.satisfied) reasons.push({ code: 'media' });
  if (next.persistent && value < threshold) reasons.push({ code: 'effort' });
  return {
    state: next,
    allowed: reasons.length === 0,
    reasons,
    time,
    effort,
    media,
    mode: next.mode,
    persistent: next.persistent,
    requireMedia: next.requireMedia,
  };
}

function formatRemaining(ms) {
  const numeric = Number(ms);
  const safeMs = Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
        // --- end inlined core ---

        var STYLE_TEXT = [
          '.dsh-hdt-root{width:calc(100% - 2 * var(--dsh-composer-side-clearance, 16px));max-width:var(--dsh-composer-card-max-width, 912px);margin-left:auto;margin-right:auto;min-width:0;box-sizing:border-box;padding:0 0 6px;font-family:var(--dsw-font-sans,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif);color:var(--dsw-alias-label-secondary,#61666b)}',
          '.dsh-hdt-root *{box-sizing:border-box}',
          '.dsh-hdt-shell{border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.10));border-radius:12px;background:var(--dsw-alias-bg-layer-2,#fbfbfc);padding:5px 10px;display:flex;flex-direction:column;gap:3px;transition:border-color .18s,box-shadow .18s,background .18s}',
          '.dsh-hdt-shell[data-ready="true"]{border-color:rgba(34,160,107,.42);box-shadow:0 0 0 2px rgba(34,160,107,.08)}',
          '.dsh-hdt-shell[data-ready="false"]{border-color:rgba(217,119,6,.35);background:var(--dsw-alias-bg-base,#fff)}',
          '.dsh-hdt-shake{animation:dsh-hdt-shake .42s cubic-bezier(.36,.07,.19,.97)}',
          '@keyframes dsh-hdt-shake{10%,90%{transform:translateX(-2px)}20%,80%{transform:translateX(3px)}30%,50%,70%{transform:translateX(-4px)}40%,60%{transform:translateX(4px)}}',
          '.dsh-hdt-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}',
          '.dsh-hdt-brand{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;letter-spacing:.02em;color:var(--dsw-alias-label-primary,#16181d);white-space:nowrap;margin-right:2px}',
          '.dsh-hdt-brand-icon{font-size:14px;line-height:1}',
          '.dsh-hdt-level-panel{flex:1 1 220px;min-width:160px;max-width:none}',
          '.dsh-hdt-toggles{display:flex;align-items:center;gap:5px;flex:0 0 auto;margin-left:12px}',
          '.dsh-hdt-slider-wrap{width:100%;min-width:0}',
          '.dsh-hdt-slider-shell{position:relative;display:flex;align-items:center;height:36px;min-width:0}',
          '.dsh-hdt-slider-rail{position:absolute;left:0;right:0;top:50%;height:24px;transform:translateY(-50%);border-radius:999px;background:linear-gradient(180deg,#e1e4ec 0%,#eef0f5 100%);box-shadow:inset 0 1px 2px rgba(15,23,42,.09),0 1px 0 rgba(255,255,255,.75);overflow:hidden;pointer-events:none}',
          '.dsh-hdt-slider-fill{height:100%;border-radius:999px;box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 1px 3px rgba(15,23,42,.14);transition:width .12s linear,background .18s}',
          '.dsh-hdt-slider{position:relative;z-index:1;-webkit-appearance:none;appearance:none;width:100%;height:36px;margin:0;background:transparent;cursor:pointer;outline:none}',
          '.dsh-hdt-slider::-webkit-slider-runnable-track{height:24px;background:transparent}',
          '.dsh-hdt-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:32px;height:32px;margin-top:-4px;border-radius:50%;background:radial-gradient(circle at 50% 50%,var(--hdt-accent,#4d6bfe) 0 3px,#fff 3.5px);border:2px solid #fff;box-shadow:0 0 0 1px rgba(15,23,42,.12),0 3px 8px rgba(15,23,42,.20);transition:transform .12s,box-shadow .12s}',
          '.dsh-hdt-slider:hover::-webkit-slider-thumb{transform:scale(1.04);box-shadow:0 0 0 1px rgba(15,23,42,.14),0 4px 12px rgba(15,23,42,.26)}',
          '.dsh-hdt-slider:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 4px rgba(51,119,255,.20),0 0 0 1px rgba(15,23,42,.12),0 3px 8px rgba(15,23,42,.22)}',
          '.dsh-hdt-slider:active::-webkit-slider-thumb{transform:scale(1.02)}',
          '.dsh-hdt-slider::-moz-range-track{height:24px;background:transparent}',
          '.dsh-hdt-slider::-moz-range-thumb{width:32px;height:32px;border-radius:50%;background:radial-gradient(circle at 50% 50%,var(--hdt-accent,#4d6bfe) 0 3px,#fff 3.5px);border:2px solid #fff;box-shadow:0 0 0 1px rgba(15,23,42,.12),0 3px 8px rgba(15,23,42,.20)}',
          '.dsh-hdt-ticks{position:absolute;left:15px;right:15px;top:50%;z-index:2;display:flex;justify-content:space-between;transform:translateY(-50%);pointer-events:none}',
          '.dsh-hdt-tick{width:5px;height:5px;border-radius:50%;background:#c4c8d2;box-shadow:0 0 0 1px rgba(255,255,255,.65);transition:background .15s,transform .15s}',
          '.dsh-hdt-tick.is-past{background:rgba(255,255,255,.72)}',
          '.dsh-hdt-tick.is-active{background:#fff;transform:scale(1.15)}',
          '.dsh-hdt-level-label{flex:0 0 132px;width:132px;margin-left:12px;text-align:center;padding:5px 8px;border-radius:999px;border:1px solid rgba(77,107,254,.18);background:rgba(77,107,254,.08);box-shadow:0 1px 2px rgba(15,23,42,.04);font:700 11px/1.1 var(--dsw-font-sans,system-ui,sans-serif);color:var(--dsw-alias-link,#4059d8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
          '.dsh-hdt-toggle{appearance:none;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.10));background:var(--dsw-alias-bg-layer-2,#fff);color:var(--dsw-alias-label-secondary,#61666b);font:600 10.5px/1 var(--dsw-font-sans,system-ui,sans-serif);height:24px;padding:0 8px;border-radius:8px;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;transition:background .12s,border-color .12s,color .12s}',
          '.dsh-hdt-toggle:hover{background:var(--dsw-alias-bg-hover,#f3f4f6);color:var(--dsw-alias-label-primary,#16181d)}',
          '.dsh-hdt-toggle[aria-pressed="true"]{border-color:rgba(77,107,254,.42);background:rgba(77,107,254,.10);color:var(--dsw-alias-link,#4059d8)}',
          '.dsh-hdt-spacer{flex:1 1 auto;min-width:2px}',
          '.dsh-hdt-metrics{display:flex;align-items:center;justify-content:flex-start;gap:6px;flex-wrap:wrap;font-size:10.5px;line-height:1.2;min-width:0;width:100%}',
          '.dsh-hdt-status{font-weight:650;color:var(--dsw-alias-label-primary,#30343b);min-width:0}',
          '.dsh-hdt-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-3,#f0f1f4);color:var(--dsw-alias-label-secondary,#666b73);white-space:nowrap;font-variant-numeric:tabular-nums}',
          '.dsh-hdt-pill[data-ok="true"]{background:rgba(34,160,107,.11);color:#167a52}',
          '.dsh-hdt-pill[data-ok="false"]{background:rgba(217,119,6,.10);color:#9a5a05}',
          '.dsh-hdt-meter{display:inline-flex;align-items:center;gap:5px;min-width:82px;flex:1 1 96px;max-width:200px}',
          '.dsh-hdt-track{position:relative;flex:1 1 auto;height:5px;border-radius:999px;background:var(--dsw-alias-bg-layer-3,#eceef2);overflow:hidden;min-width:36px}',
          '.dsh-hdt-fill{position:absolute;left:0;top:0;bottom:0;border-radius:999px;background:var(--dsw-alias-link,#4d6bfe);transition:width .25s linear,background .2s}',
          '.dsh-hdt-fill[data-done="true"]{background:#1f9d6b}',
          '.dsh-hdt-notice{font-size:11px;color:#9a5a05;min-height:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
          '.dsh-hdt-hint{font-size:10px;color:var(--dsw-alias-label-tertiary,#8a8f97);margin-left:auto;white-space:nowrap}',
          '@media (max-width:760px){.dsh-hdt-hint{display:none}.dsh-hdt-shell{padding:5px 8px}.dsh-hdt-level-panel{flex-basis:180px;min-width:140px}.dsh-hdt-level-label{flex-basis:118px;width:118px;margin-left:8px}.dsh-hdt-toggles{margin-left:0}}',
        ].join('');

        function ensureStyle() {
          if (document.getElementById(STYLE_ID)) return;
          var style = document.createElement('style');
          style.id = STYLE_ID;
          style.textContent = STYLE_TEXT;
          (document.head || document.documentElement).appendChild(style);
        }

        function readSettings() {
          var raw = null;
          try { raw = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null'); } catch (_) { raw = null; }
          return normalizeSettings(raw || {});
        }

        function saveSettings(settings) {
          try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); return true; } catch (_) { return false; }
        }

        function countMediaEmbeds(draft) {
          var text = String(draft || '');
          var matches = text.match(/!\[[^\]]*\]\([^)]+\)|\]\(data:(?:image|audio|video)\/[^)]+\)/g) || [];
          return matches.length;
        }

        function mediaCountOf(input) {
          var native = input && input.attachmentIds ? input.attachmentIds.length : 0;
          return native + countMediaEmbeds(input && input.draft);
        }

        function missingParts(result) {
          var parts = [];
          for (var i = 0; i < result.reasons.length; i++) {
            var reason = result.reasons[i];
            if (reason.code === 'time') parts.push('再想 ' + formatRemaining(reason.remainingMs || result.time.remainingMs));
            else if (reason.code === 'media') parts.push('还缺媒体');
            else if (reason.code === 'effort') parts.push('努力值还差 ' + Math.ceil(result.effort.remainingToThreshold || 0));
          }
          return parts;
        }

        function createController() {
          var settings = readSettings();
          var entries = new Map();
          var activeKey = null;
          var blockSeq = 0;
          var lastBlock = null;
          var listeners = [];
          function ensure(key, now) {
            var entry = entries.get(key);
            if (!entry) {
              entry = { key: key, state: createState(now, settings), input: null, actions: null };
              entries.set(key, entry);
            }
            return entry;
          }
          function sync(key, input, actions, now) {
            var entry = ensure(key, now);
            if (input) entry.input = input;
            if (actions) entry.actions = actions;
            var state = entry.state;
            state = setMediaCount(state, mediaCountOf(input), now);
            var draft = input && typeof input.draft === 'string' ? input.draft : state.draft;
            if (draft !== state.draft) state = noteDraftEdit(state, draft, now);
            entry.state = tick(state, now);
            return entry;
          }
          function evaluateKey(key, now) {
            var entry = ensure(key, now);
            entry.state = tick(entry.state, now);
            var result = evaluate(entry.state, now);
            entry.state = result.state;
            var copy = {};
            for (var k in result) copy[k] = result[k];
            copy.input = entry.input || { draft: entry.state.draft, attachmentIds: [] };
            return copy;
          }
          function activeEntry(now) {
            if (activeKey && entries.has(activeKey)) return entries.get(activeKey);
            var first = entries.keys().next();
            return first.done ? null : entries.get(first.value);
          }
          function guardActive(now) {
            var entry = activeEntry(now);
            if (!entry) return { allowed: true, reasons: [] };
            var result = evaluateKey(entry.key, now);
            result.key = entry.key;
            return result;
          }
          function block(result) {
            var missing = missingParts(result);
            blockSeq += 1;
            lastBlock = { seq: blockSeq, at: Date.now(), key: result.key || activeKey, missing: missing, reasons: result.reasons };
            for (var i = 0; i < listeners.length; i++) { try { listeners[i](lastBlock); } catch (_) {} }
            return lastBlock;
          }
          return {
            sync: sync,
            evaluateKey: evaluateKey,
            guardActive: guardActive,
            block: block,
            setActive: function (key) { activeKey = key; },
            getActiveKey: function () { return activeKey; },
            getSettings: function () { return settings; },
            setSettings: function (patch) {
              settings = normalizeSettings(Object.assign({}, settings, patch));
              saveSettings(settings);
              var now = Date.now();
              entries.forEach(function (entry) { entry.state = setSettings(entry.state, settings, now); });
              return settings;
            },
            getLastBlock: function () { return lastBlock; },
            subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
            debug: function (key) { var entry = entries.get(key || activeKey); return entry ? { state: entry.state, input: entry.input } : null; },
          };
        }

        function createDockComponent(controller) {
          return function HumanDeepThinkingDock(props) {
            var live = typeof props.useInput === 'function' ? props.useInput(function (s) { return s; }) : props.input;
            var actions = props.inputActions;
            var sessionId = props.session && props.session.sessionId ? props.session.sessionId : (props.sessionId || 'active');
            var key = String(sessionId);
            var nowPair = useState(Date.now());
            var now = nowPair[0];
            var setNow = nowPair[1];
            var noticePair = useState('');
            var notice = noticePair[0];
            var setNotice = noticePair[1];
            var lastSeenBlock = useRef(0);
            var noticeTimer = useRef(0);
            var latest = useRef({ input: live, actions: actions });
            latest.current = { input: live, actions: actions };
            controller.sync(key, live || { draft: '', attachmentIds: [] }, actions, now);
            controller.setActive(key);
            var result = controller.evaluateKey(key, now);
            var settings = controller.getSettings();

            useEffect(function () {
              setNow(Date.now());
              var id = window.setInterval(function () { setNow(Date.now()); }, 250);
              return function () { window.clearInterval(id); window.clearTimeout(noticeTimer.current); };
            }, [key]);

            useEffect(function () {
              setNow(Date.now());
            }, [live && live.draft, live && live.phase, live && live.attachmentIds && live.attachmentIds.length]);

            useEffect(function () {
              var block = controller.getLastBlock();
              if (!block || block.seq === lastSeenBlock.current) return;
              lastSeenBlock.current = block.seq;
              setNotice('被拦下：' + (block.missing.join(' · ') || '还没想清楚'));
              window.clearTimeout(noticeTimer.current);
              noticeTimer.current = window.setTimeout(function () { setNotice(''); }, 2400);
            }, [now]);

            function updateSettings(patch) { controller.setSettings(patch); setNow(Date.now()); }

            var missing = missingParts(result);
            var ready = result.allowed;
            var activeMode = settings.mode;
            var timeDone = result.time.remainingMs <= 0;
            var effortDone = result.effort.value >= result.effort.threshold;
            var timePct = result.time.requiredMs > 0 ? Math.max(0, Math.min(100, result.time.elapsedMs / result.time.requiredMs * 100)) : 0;
            var effortPct = Math.max(0, Math.min(100, result.effort.value / result.effort.threshold * 100));
            var block = controller.getLastBlock();
            var pulsing = block && (now - block.at) < 650;
            var statusText = missing.length ? missing.join(' · ') : (result.mode === 'off' && !result.requireMedia && !result.persistent ? '自由发送' : '可以发送了，深呼吸一下');
            var timeLabel = result.mode === 'off' ? '时间不限' : (timeDone ? '思考时间已满' : '思考 ' + formatRemaining(result.time.remainingMs));
            var effortLabel = result.persistent ? '努力值 ' + Math.round(result.effort.value) + '/' + result.effort.threshold + (result.effort.decaying ? ' ↓' : '') : '努力值关闭';
            var mediaLabel = result.requireMedia ? (result.media.satisfied ? '媒体已满足' : '还缺媒体') : '媒体不限';
            var modeItems = [
              { id: 'off', label: '关' },
              { id: 'low', label: 'Low · 30s' },
              { id: 'medium', label: 'Medium · 1m' },
              { id: 'high', label: 'High · 2m' },
              { id: 'extra-high', label: 'Extra high · 3m' },
              { id: 'max', label: 'Max · 5min' },
              { id: 'ultra', label: 'Ultra · 10min' },
            ];
            var activeModeIndex = 0;
            for (var mi = 0; mi < modeItems.length; mi++) { if (modeItems[mi].id === activeMode) activeModeIndex = mi; }
            var activeModeLabel = modeItems[activeModeIndex].label;
            var modeListText = modeItems.map(function (item) { return item.label; }).join(' / ');
            var modeAccents = {
              off: { solid: '#9ca3af' },
              low: { solid: '#22c55e' },
              medium: { solid: '#14b8a6' },
              high: { solid: '#3b82f6' },
              'extra-high': { solid: '#8b5cf6' },
              max: { solid: '#f97316' },
              ultra: { solid: '#8b5cf6', fill: 'linear-gradient(90deg, #ff3b6b 0%, #ff9f1c 22%, #ffe66d 42%, #32d583 60%, #3b82f6 80%, #9b5cff 100%)' },
            };
            var activeAccentInfo = modeAccents[activeMode] || modeAccents.off;
            var activeAccent = activeAccentInfo.fill || activeAccentInfo.solid;
            var activeAccentSolid = activeAccentInfo.solid;
            var fillPct = (activeModeIndex / (modeItems.length - 1) * 100).toFixed(2) + '%';

            return h('div', {
              className: 'dsh-hdt-root', 'data-dsh-hdt-root': '', 'data-dsh-hdt-dock': '',
              'data-dsh-hdt-allowed': ready ? 'true' : 'false',
              'data-dsh-hdt-reasons': result.reasons.map(function (r) { return r.code; }).join(','),
              'data-dsh-hdt-session': key,
            }, h('div', { className: 'dsh-hdt-shell' + (pulsing ? ' dsh-hdt-shake' : ''), 'data-ready': ready ? 'true' : 'false' },
              h('div', { className: 'dsh-hdt-row' },
                h('span', { className: 'dsh-hdt-brand' }, h('span', { className: 'dsh-hdt-brand-icon', 'aria-hidden': 'true' }, '🧠'), '人类深度思考'),
                h('div', { className: 'dsh-hdt-level-panel' },
                  h('div', { className: 'dsh-hdt-slider-wrap' },
                    h('div', { className: 'dsh-hdt-slider-shell', style: { '--hdt-accent': activeAccentSolid } },
                      h('div', { className: 'dsh-hdt-slider-rail', 'aria-hidden': 'true' },
                        h('div', { className: 'dsh-hdt-slider-fill', 'data-dsh-hdt-slider-fill': '', style: { width: fillPct, background: activeAccent } }),
                      ),
                      h('input', {
                        type: 'range', className: 'dsh-hdt-slider', 'data-dsh-hdt-slider': '',
                        min: 0, max: modeItems.length - 1, step: 1, value: String(activeModeIndex),
                        'aria-label': '深度思考等级', 'aria-valuetext': activeModeLabel, title: '时间档：' + modeListText,
                        onChange: function (e) { var item = modeItems[Number(e.target.value)]; if (item) updateSettings({ mode: item.id }); },
                      }),
                      h('div', { className: 'dsh-hdt-ticks', 'aria-hidden': 'true' }, modeItems.map(function (item, index) {
                        var tickClass = 'dsh-hdt-tick' + (index < activeModeIndex ? ' is-past' : index === activeModeIndex ? ' is-active' : ' is-future');
                        return h('span', { key: item.id, className: tickClass });
                      })),
                    ),
                  ),
                ),
                h('span', { className: 'dsh-hdt-level-label', 'data-dsh-hdt-current-mode': activeMode, 'data-dsh-hdt-mode-label': '', style: { color: activeAccentSolid, borderColor: activeAccentSolid + '40', background: activeAccentSolid + '14' } }, activeModeLabel),
                h('div', { className: 'dsh-hdt-toggles' },
                  h('button', { type: 'button', className: 'dsh-hdt-toggle', 'data-dsh-hdt-toggle': 'media', 'aria-pressed': settings.requireMedia ? 'true' : 'false', title: '消息必须包含图片、音频或视频', onMouseDown: function (e) { e.preventDefault(); }, onClick: function () { updateSettings({ requireMedia: !settings.requireMedia }); } }, '🖼 必须带媒体'),
                  h('button', { type: 'button', className: 'dsh-hdt-toggle', 'data-dsh-hdt-toggle': 'persistent', 'aria-pressed': settings.persistent ? 'true' : 'false', title: '不停打字或说话；停顿会掉努力值', onMouseDown: function (e) { e.preventDefault(); }, onClick: function () { updateSettings({ persistent: !settings.persistent }); } }, '🔥 极限努力'),
                ),
              ),
              h('div', { className: 'dsh-hdt-metrics' },
                h('span', { className: 'dsh-hdt-status', 'data-dsh-hdt-status': '', role: 'status', 'aria-live': 'polite' }, statusText),
                h('span', { className: 'dsh-hdt-pill', 'data-dsh-hdt-time': '', 'data-ok': timeDone ? 'true' : 'false' }, '⏳ ' + timeLabel),
                h('span', { className: 'dsh-hdt-pill', 'data-dsh-hdt-media-state': '', 'data-ok': !result.requireMedia || result.media.satisfied ? 'true' : 'false' }, '🖼 ' + mediaLabel),
                h('span', { className: 'dsh-hdt-meter', title: effortLabel },
                  h('span', { 'data-dsh-hdt-effort': '' }, '🔥 ' + effortLabel),
                  h('span', { className: 'dsh-hdt-track', 'aria-hidden': 'true' }, h('span', { className: 'dsh-hdt-fill', 'data-dsh-hdt-effort-bar': '', 'data-done': effortDone ? 'true' : 'false', style: { width: effortPct.toFixed(1) + '%' } })),
                ),
                notice ? h('span', { className: 'dsh-hdt-notice', 'data-dsh-hdt-notice': '', role: 'alert' }, notice) : null,
              ),
            ));
          };
        }

        function installGuard(controller) {
          function inOwnUi(target) { return !!(target && target.closest && target.closest('[data-dsh-hdt-root]')); }
          function composerInput(target) { return target && target.closest ? target.closest('[data-composer-input]') : null; }
          function isStopButton(button) {
            var label = String(button.getAttribute('aria-label') || '');
            return /^(停止|停止生成|中止|stop|stop generating|stop response)$/i.test(label.trim());
          }
          function findSendButton(card) {
            var primary = card.querySelector('button[class*="_primary"]:not([disabled])');
            if (primary && primary.offsetParent !== null) return primary;
            return null;
          }
          function onKeyDown(event) {
            if (event.defaultPrevented || inOwnUi(event.target)) return;
            if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
            var inputEl = composerInput(event.target);
            if (!inputEl || inputEl.hasAttribute('data-composer-composing')) return;
            var card = inputEl.closest('[data-composer-card]');
            if (!card) return;
            if (card.querySelector('[role="listbox"]')) return;
            var result = controller.guardActive(Date.now());
            if (result.allowed) return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            controller.block(result);
          }
          function onPointerDown(event) {
            if (event.button !== 0 || inOwnUi(event.target)) return;
            var card = event.target && event.target.closest ? event.target.closest('[data-composer-card]') : null;
            if (!card) return;
            var button = event.target.closest('button');
            if (!button || button.disabled || isStopButton(button)) return;
            var sendButton = findSendButton(card);
            if (!sendButton || sendButton !== button) return;
            var result = controller.guardActive(Date.now());
            if (result.input && String(result.input.draft || '').trim() === '' && (!result.input.attachmentIds || result.input.attachmentIds.length === 0)) return;
            if (result.allowed) return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            controller.block(result);
          }
          function onFocusIn() {
            if (activeKeyHint) controller.setActive(activeKeyHint);
          }
          var activeKeyHint = null;
          var onChange = function () {
            var root = document.querySelector('[data-dsh-hdt-root]');
            activeKeyHint = root ? root.getAttribute('data-dsh-hdt-session') : null;
          };
          document.addEventListener('focusin', onFocusIn, true);
          document.addEventListener('input', onChange, true);
          window.addEventListener('keydown', onKeyDown, true);
          window.addEventListener('pointerdown', onPointerDown, true);
          window.addEventListener('click', onPointerDown, true);
          return function () {
            document.removeEventListener('focusin', onFocusIn, true);
            document.removeEventListener('input', onChange, true);
            window.removeEventListener('keydown', onKeyDown, true);
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('click', onPointerDown, true);
          };
        }

        function apply(ctx) {
          ensureStyle();
          var controller = createController();
          var previous = window[GUARD];
          if (previous && typeof previous.dispose === 'function') { try { previous.dispose(); } catch (_) {} }
          var Dock = createDockComponent(controller);
          var disposed = false;
          var teardownGuard = installGuard(controller);
          function dispose() {
            if (disposed) return;
            disposed = true;
            teardownGuard();
            if (window[GUARD] && window[GUARD].controller === controller) {
              try { window[GUARD] = undefined; } catch (_) {}
            }
          }
          var api = {
            version: VERSION, controller: controller, dispose: dispose,
            __internals: {
              core: { MODES: MODES, TIME_THRESHOLDS: TIME_THRESHOLDS, EFFORT_DEFAULTS: EFFORT_DEFAULTS, normalizeSettings: normalizeSettings, createState: createState, noteDraftEdit: noteDraftEdit, tick: tick, setSettings: setSettings, setMediaCount: setMediaCount, evaluate: evaluate, formatRemaining: formatRemaining },
              countMediaEmbeds: countMediaEmbeds, mediaCountOf: mediaCountOf, readSettings: readSettings, saveSettings: saveSettings,
            },
          };
          window[GUARD] = api;
          if (ctx.slots && typeof ctx.slots.inject === 'function') {
            ctx.slots.inject('conversation.input.dock', function () {
              return ctx.slots.register({ name: 'conversation.input.dock', id: 'human-deep-thinking', order: 12 }, Dock);
            });
          }
          if (ctx.effect && typeof ctx.effect === 'function') ctx.effect(function () { return dispose; }, 'dsh-human-deep-thinking: lifecycle');
          if (ctx.logger && typeof ctx.logger.debug === 'function') { try { ctx.logger.debug('dsh-human-deep-thinking client ' + VERSION + ' ready'); } catch (_) {} }
          return dispose;
        }

        exports.apply = apply;
        exports.inject = ['slots'];
        exports.version = VERSION;
        exports.__internals = { version: VERSION, countMediaEmbeds: countMediaEmbeds, mediaCountOf: mediaCountOf, readSettings: readSettings, createController: createController };
        window.__dshHumanDeepThinkingInternals = exports.__internals;
        return module.exports;
      },
    });
    window.__dshHumanDeepThinkingBundle__ = true;
  } catch (err) {
    try { console.error('[dsh-human-deep-thinking] bundle load failed', err); } catch (_) {}
  }
})();