export const MODES = ['off', 'low', 'medium', 'high', 'extra-high', 'max', 'ultra'];
export const TIME_THRESHOLDS = { off: 0, low: 30000, medium: 60000, high: 120000, 'extra-high': 180000, max: 300000, ultra: 600000 };
export const EFFORT_DEFAULTS = {
  threshold: 100,
  gainPerInput: 1,
  pauseGraceMs: 2500,
  decayPerSecond: 8,
  max: 100,
};

const clamp01 = (value) => Math.min(1, Math.max(0, value));

export function normalizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    mode: MODES.includes(input.mode) ? input.mode : 'off',
    requireMedia: Boolean(input.requireMedia),
    persistent: Boolean(input.persistent),
  };
}

export function createState(now, settings) {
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

export function noteDraftEdit(state, draft, now) {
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

export function tick(state, now) {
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

export function setSettings(state, settings, now) {
  const raw = settings && typeof settings === 'object' ? settings : {};
  const normalized = normalizeSettings({
    mode: raw.mode === undefined ? state.mode : raw.mode,
    requireMedia: raw.requireMedia === undefined ? state.requireMedia : raw.requireMedia,
    persistent: raw.persistent === undefined ? state.persistent : raw.persistent,
  });
  void now;
  return { ...state, ...normalized };
}

export function setMediaCount(state, count, now) {
  const numeric = Number(count);
  const mediaCount = Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0;
  void now;
  return { ...state, mediaCount };
}

export function evaluate(state, now) {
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

export function formatRemaining(ms) {
  const numeric = Number(ms);
  const safeMs = Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
