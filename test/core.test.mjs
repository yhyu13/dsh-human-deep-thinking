import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODES,
  TIME_THRESHOLDS,
  EFFORT_DEFAULTS,
  normalizeSettings,
  createState,
  noteDraftEdit,
  tick,
  setSettings,
  setMediaCount,
  evaluate,
  formatRemaining,
} from '../lib/core.js';

const closeTo = (actual, expected, epsilon = 1e-9) => {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `expected ${actual} to be within ${epsilon} of ${expected}`,
  );
};

test('exports exact modes, thresholds, and effort defaults', () => {
  assert.deepEqual(MODES, ['off', 'low', 'medium', 'high', 'extra-high', 'max', 'ultra']);
  assert.deepEqual(TIME_THRESHOLDS, { off: 0, low: 30000, medium: 60000, high: 120000, 'extra-high': 180000, max: 300000, ultra: 600000 });
  assert.deepEqual(EFFORT_DEFAULTS, {
    threshold: 100,
    gainPerInput: 1,
    pauseGraceMs: 2500,
    decayPerSecond: 8,
    max: 100,
  });
});

test('normalizeSettings defaults invalid modes and coerces booleans', () => {
  const defaults = { mode: 'off', requireMedia: false, persistent: false };
  assert.deepEqual(normalizeSettings(), defaults);
  assert.deepEqual(normalizeSettings(null), defaults);
  assert.deepEqual(normalizeSettings('low'), defaults);
  assert.deepEqual(normalizeSettings({ mode: 'nope', requireMedia: 1, persistent: 'yes' }), {
    mode: 'off',
    requireMedia: true,
    persistent: true,
  });
  assert.equal(normalizeSettings({ mode: 'ultra' }).mode, 'ultra');
  assert.equal(normalizeSettings({ mode: 'extra-high' }).mode, 'extra-high');
  assert.deepEqual(normalizeSettings({ mode: 'max', requireMedia: 0, persistent: '' }), {
    mode: 'max',
    requireMedia: false,
    persistent: false,
  });
  assert.deepEqual(normalizeSettings({ mode: 'low' }), {
    mode: 'low',
    requireMedia: false,
    persistent: false,
  });
});

test('createState returns the exact initial shape and falls back on bad settings', () => {
  const state = createState(12345, { mode: 'low', requireMedia: true, persistent: true });
  assert.deepEqual(state, {
    mode: 'low',
    requireMedia: true,
    persistent: true,
    typingStartedAt: null,
    lastActivityAt: null,
    effort: 0,
    effortAt: 0,
    mediaCount: 0,
    draft: '',
  });
  const fallback = createState(0, { mode: 'nope', requireMedia: 'yes', persistent: 0 });
  assert.deepEqual(fallback, {
    mode: 'off',
    requireMedia: true,
    persistent: false,
    typingStartedAt: null,
    lastActivityAt: null,
    effort: 0,
    effortAt: 0,
    mediaCount: 0,
    draft: '',
  });
  assert.equal(createState().mode, 'off');
});

test('off passes immediately with default settings', () => {
  const state = createState(0, { mode: 'off' });
  for (const now of [0, 123456]) {
    const result = evaluate(state, now);
    assert.equal(result.allowed, true);
    assert.deepEqual(result.reasons, []);
    assert.equal(result.mode, 'off');
    assert.equal(result.time.elapsedMs, 0);
    assert.equal(result.time.requiredMs, 0);
    assert.equal(result.time.remainingMs, 0);
    assert.equal(result.time.progress, 1);
  }
});

test('low mode fails at 29999 ms and passes exactly at 30000 ms', () => {
  const state = noteDraftEdit(createState(0, { mode: 'low' }), 'abc', 0);
  const early = evaluate(state, 29999);
  assert.equal(early.allowed, false);
  assert.deepEqual(early.reasons, [{ code: 'time', remainingMs: 1 }]);
  assert.equal(early.time.elapsedMs, 29999);
  assert.equal(early.time.requiredMs, 30000);
  assert.equal(early.time.remainingMs, 1);
  assert.equal(early.time.progress, 29999 / 30000);

  const exact = evaluate(state, 30000);
  assert.equal(exact.allowed, true);
  assert.deepEqual(exact.reasons, []);
  assert.equal(exact.time.elapsedMs, 30000);
  assert.equal(exact.time.remainingMs, 0);
  assert.equal(exact.time.progress, 1);
});

test('max mode fails at 299999 ms and passes exactly at 300000 ms', () => {
  const state = noteDraftEdit(createState(0, { mode: 'max' }), 'x', 0);
  const early = evaluate(state, 299999);
  assert.equal(early.allowed, false);
  assert.deepEqual(early.reasons, [{ code: 'time', remainingMs: 1 }]);
  assert.equal(early.time.elapsedMs, 299999);
  assert.equal(early.time.requiredMs, 300000);

  const exact = evaluate(state, 300000);
  assert.equal(exact.allowed, true);
  assert.deepEqual(exact.reasons, []);
  assert.equal(exact.time.elapsedMs, 300000);
  assert.equal(exact.time.remainingMs, 0);
  assert.equal(exact.time.progress, 1);
});

test('medium, high, extra-high, and ultra enforce the new boundaries', () => {
  const boundaries = [['medium', 60000], ['high', 120000], ['extra-high', 180000], ['ultra', 600000]];
  for (const [mode, requiredMs] of boundaries) {
    const state = noteDraftEdit(createState(0, { mode }), 'x', 0);
    const early = evaluate(state, requiredMs - 1);
    assert.equal(early.allowed, false);
    assert.deepEqual(early.reasons, [{ code: 'time', remainingMs: 1 }]);
    assert.equal(early.time.requiredMs, requiredMs);
    const exact = evaluate(state, requiredMs);
    assert.equal(exact.allowed, true);
    assert.equal(exact.time.remainingMs, 0);
  }
});

test('time starts at the first non-empty draft, not at the first callback', () => {
  let state = createState(100, { mode: 'low' });
  state = noteDraftEdit(state, '   ', 200);
  assert.equal(state.typingStartedAt, null);
  assert.equal(state.draft, '   ');

  state = noteDraftEdit(state, 'h', 5000);
  assert.equal(state.typingStartedAt, 5000);
  assert.equal(state.lastActivityAt, null);
  state = noteDraftEdit(state, 'hi', 9000);
  assert.equal(state.typingStartedAt, 5000);

  const early = evaluate(state, 34999);
  assert.equal(early.time.elapsedMs, 29999);
  assert.equal(early.allowed, false);
  assert.equal(evaluate(state, 35000).allowed, true);
});

test('clearing the draft resets timing and effort but leaves mediaCount alone', () => {
  let state = createState(0, { mode: 'low', persistent: true, requireMedia: true });
  for (let i = 0; i < 5; i += 1) {
    state = noteDraftEdit(state, 'x'.repeat(i + 1), i * 100);
  }
  state = setMediaCount(state, 2, 400);
  assert.equal(state.effort, 5);
  assert.equal(state.typingStartedAt, 0);

  const cleared = noteDraftEdit(state, '  \n ', 5000);
  assert.equal(cleared.draft, '  \n ');
  assert.equal(cleared.typingStartedAt, null);
  assert.equal(cleared.lastActivityAt, null);
  assert.equal(cleared.effort, 0);
  assert.equal(cleared.effortAt, 5000);
  assert.equal(cleared.mediaCount, 2);
  assert.equal(state.effort, 5);
  assert.equal(state.typingStartedAt, 0);

  const restarted = noteDraftEdit(cleared, 'new', 8000);
  assert.equal(restarted.typingStartedAt, 8000);
  assert.equal(restarted.lastActivityAt, 8000);
  assert.equal(restarted.effort, 1);
  assert.equal(restarted.effortAt, 8000);
});

test('media gate requires media only when requireMedia is enabled', () => {
  let state = noteDraftEdit(createState(0, { mode: 'off', requireMedia: true }), 'a', 0);
  let result = evaluate(state, 0);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasons, [{ code: 'media' }]);
  assert.deepEqual(result.media, { satisfied: false, count: 0, required: true });

  state = setMediaCount(state, 1, 10);
  result = evaluate(state, 10);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.reasons, []);
  assert.deepEqual(result.media, { satisfied: true, count: 1, required: true });

  const optional = noteDraftEdit(createState(0, { mode: 'off' }), 'a', 0);
  result = evaluate(optional, 0);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.media, { satisfied: true, count: 0, required: false });
});

test('setMediaCount normalizes counts to non-negative integers without mutating state', () => {
  const base = noteDraftEdit(createState(0, { mode: 'low' }), 'a', 0);
  assert.equal(setMediaCount(base, 3, 10).mediaCount, 3);
  assert.equal(setMediaCount(base, -2, 10).mediaCount, 0);
  assert.equal(setMediaCount(base, 2.9, 10).mediaCount, 2);
  assert.equal(setMediaCount(base, Number.NaN, 10).mediaCount, 0);
  assert.equal(setMediaCount(base, Infinity, 10).mediaCount, 0);
  assert.equal(base.mediaCount, 0);
  assert.equal(setMediaCount(base, 4, 10).typingStartedAt, 0);
});

test('evaluate reports unsatisfied reasons in time, media, effort order', () => {
  const state = {
    mode: 'low',
    requireMedia: true,
    persistent: true,
    typingStartedAt: 0,
    lastActivityAt: 20000,
    effort: 0,
    effortAt: 20000,
    mediaCount: 0,
    draft: 'x',
  };
  const result = evaluate(state, 29999);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasons.map((reason) => reason.code), ['time', 'media', 'effort']);
  assert.deepEqual(result.reasons[0], { code: 'time', remainingMs: 1 });
  assert.equal(result.time.progress, 29999 / 30000);
});

test('all three gates must pass together, and satisfying media unlocks the send', () => {
  let state = createState(0, { mode: 'low', persistent: true, requireMedia: true });
  state = noteDraftEdit(state, 'seed', 0);
  for (let i = 0; i < 100; i += 1) {
    state = noteDraftEdit(state, 'seed' + 'x'.repeat(i + 1), 20100 + i * 100);
  }
  assert.equal(state.typingStartedAt, 0);
  assert.equal(state.effort, 100);
  assert.equal(state.lastActivityAt, 30000);

  let result = evaluate(state, 30000);
  assert.equal(result.time.remainingMs, 0);
  assert.equal(result.effort.value, 100);
  assert.equal(result.media.satisfied, false);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasons, [{ code: 'media' }]);

  state = setMediaCount(state, 1, 30000);
  result = evaluate(state, 30000);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.reasons, []);
});

test('persistent continuous input grows effort by 1 per edit and caps at 100', () => {
  let state = createState(0, { mode: 'max', persistent: true });
  const efforts = [];
  for (let i = 0; i < 120; i += 1) {
    state = noteDraftEdit(state, `draft-${i}`, i * 100);
    efforts.push(state.effort);
  }
  assert.equal(efforts[0], 1);
  assert.equal(efforts[98], 99);
  assert.equal(efforts[99], 100);
  assert.equal(efforts[119], 100);
  assert.equal(state.effort, 100);
  assert.equal(state.typingStartedAt, 0);
  assert.equal(state.lastActivityAt, 11900);
  assert.equal(state.effortAt, 11900);
});

test('persistent effort below threshold blocks low mode even after the time gate opens', () => {
  const state = noteDraftEdit(createState(0, { mode: 'low', persistent: true }), 'a', 0);
  const result = evaluate(state, 30000);
  assert.equal(result.time.remainingMs, 0);
  assert.equal(result.effort.value, 0);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasons, [{ code: 'effort' }]);
});

test('non-persistent draft edits never change effort or activity timestamps', () => {
  let state = noteDraftEdit(createState(0, { mode: 'low', persistent: false }), 'a', 100);
  assert.equal(state.typingStartedAt, 100);
  assert.equal(state.effort, 0);
  assert.equal(state.effortAt, 0);
  assert.equal(state.lastActivityAt, null);

  state = noteDraftEdit(state, 'ab', 2000);
  assert.equal(state.typingStartedAt, 100);
  assert.equal(state.effort, 0);
  assert.equal(state.effortAt, 0);
  assert.equal(state.lastActivityAt, null);
});

test('an unchanged draft does not add effort, even after the grace period', () => {
  let state = noteDraftEdit(createState(0, { mode: 'off', persistent: true }), 'a', 0);
  assert.equal(state.effort, 1);

  const same = noteDraftEdit(state, 'a', 1000);
  assert.equal(same.effort, 1);
  assert.equal(same.lastActivityAt, 0);
  assert.equal(same.effortAt, 0);
  assert.equal(same.draft, 'a');

  const sameAfterGrace = noteDraftEdit(state, 'a', 10000);
  assert.equal(sameAfterGrace.effort, 1);
  assert.equal(sameAfterGrace.lastActivityAt, 0);
  assert.equal(sameAfterGrace.effortAt, 0);

  state = noteDraftEdit(same, 'ab', 1000);
  assert.equal(state.effort, 2);
  assert.equal(state.lastActivityAt, 1000);
  assert.equal(state.effortAt, 1000);
});

test('tick preserves effort during the grace period and decays after it ends', () => {
  let state = createState(0, { mode: 'off', persistent: true });
  for (let i = 0; i < 100; i += 1) {
    state = noteDraftEdit(state, `c${i}`, i * 100);
  }
  assert.equal(state.effort, 100);
  assert.equal(state.lastActivityAt, 9900);

  const atBoundary = tick(state, 12400);
  assert.notEqual(atBoundary, state);
  assert.equal(atBoundary.effort, 100);
  assert.equal(atBoundary.effortAt, 9900);
  assert.equal(atBoundary.lastActivityAt, 9900);

  const justAfter = tick(state, 12401);
  closeTo(justAfter.effort, 99.992);
  assert.equal(justAfter.effortAt, 12401);
  assert.equal(justAfter.lastActivityAt, 9900);

  const oneSecondAfterGrace = tick(state, 13400);
  assert.equal(oneSecondAfterGrace.effort, 92);
  assert.equal(oneSecondAfterGrace.effortAt, 13400);
  assert.equal(oneSecondAfterGrace.lastActivityAt, 9900);
});

test('decay starts at max(effortAt, lastActivityAt + grace)', () => {
  const base = {
    mode: 'off',
    requireMedia: false,
    persistent: true,
    typingStartedAt: 0,
    lastActivityAt: 1000,
    effort: 100,
    effortAt: 4000,
    mediaCount: 0,
    draft: 'x',
  };
  assert.equal(tick(base, 4500).effort, 96);
  assert.equal(tick({ ...base, effortAt: 1000 }, 4500).effort, 92);
});

test('decay floors at zero and never goes negative', () => {
  const state = noteDraftEdit(createState(0, { mode: 'off', persistent: true }), 'z', 1000);
  assert.equal(state.effort, 1);
  const zero = tick(state, 5000);
  assert.equal(zero.effort, 0);
  assert.equal(zero.effortAt, 5000);

  const later = tick(zero, 999999);
  assert.equal(later.effort, 0);
  assert.equal(later.effortAt, 5000);

  const again = noteDraftEdit(zero, 'za', 1000000);
  assert.equal(again.effort, 1);
  assert.equal(again.effortAt, 1000000);
  assert.equal(again.lastActivityAt, 1000000);
});

test('persistent effort threshold is 100 for off and other modes', () => {
  const base = {
    mode: 'off',
    requireMedia: false,
    persistent: true,
    typingStartedAt: null,
    lastActivityAt: 1000,
    effort: 99,
    effortAt: 1000,
    mediaCount: 0,
    draft: 'x',
  };
  let result = evaluate(base, 1000);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasons, [{ code: 'effort' }]);
  assert.equal(result.effort.remainingToThreshold, 1);
  closeTo(result.effort.progress, 0.99);

  result = evaluate({ ...base, effort: 100 }, 1000);
  assert.equal(result.allowed, true);
  assert.equal(result.effort.remainingToThreshold, 0);
  assert.equal(result.effort.progress, 1);

  result = evaluate({ ...base, persistent: false, effort: 0 }, 1000);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.reasons, []);
  assert.equal(result.effort.value, 0);
});

test('noteDraftEdit decays first and then adds 1 when a draft changes after grace', () => {
  let state = createState(0, { mode: 'off', persistent: true });
  for (let i = 0; i < 100; i += 1) {
    state = noteDraftEdit(state, `e${i}`, i * 100);
  }
  assert.equal(state.effort, 100);
  const edited = noteDraftEdit(state, 'e100', 13400);
  assert.equal(edited.effort, 93);
  assert.equal(edited.lastActivityAt, 13400);
  assert.equal(edited.effortAt, 13400);
  assert.equal(edited.typingStartedAt, 0);
});

test('setSettings keeps timers and effort, defaults omitted fields, and applies valid patches', () => {
  let state = createState(0, { mode: 'low', requireMedia: true, persistent: true });
  state = noteDraftEdit(state, 'hello', 1000);
  state = setMediaCount(state, 2, 1000);
  const snapshot = { ...state };

  const switched = setSettings(state, { mode: 'max' }, 5000);
  assert.notEqual(switched, state);
  assert.equal(switched.mode, 'max');
  assert.equal(switched.requireMedia, true);
  assert.equal(switched.persistent, true);
  for (const key of [
    'typingStartedAt',
    'lastActivityAt',
    'effort',
    'effortAt',
    'mediaCount',
    'draft',
  ]) {
    assert.equal(switched[key], state[key]);
  }
  assert.deepEqual(state, snapshot);

  const mediaDisabled = setSettings(state, { requireMedia: false }, 5000);
  assert.equal(mediaDisabled.mode, 'low');
  assert.equal(mediaDisabled.requireMedia, false);
  assert.equal(mediaDisabled.persistent, true);
  assert.equal(mediaDisabled.typingStartedAt, 1000);

  const invalid = setSettings(state, { mode: 'nope', persistent: 'yes' }, 5000);
  assert.equal(invalid.mode, 'off');
  assert.equal(invalid.persistent, true);
  assert.equal(invalid.requireMedia, true);
  assert.equal(invalid.typingStartedAt, 1000);
  assert.equal(invalid.effort, 1);

  const noop = setSettings(state, undefined, 5000);
  assert.deepEqual(noop, state);
  assert.notEqual(noop, state);
});

test('tick leaves state unchanged when time moves backwards', () => {
  let state = createState(0, { mode: 'off', persistent: true });
  for (let i = 0; i < 100; i += 1) {
    state = noteDraftEdit(state, `t${i}`, i * 100);
  }
  const early = tick(state, 100);
  assert.deepEqual(early, state);
  assert.notEqual(early, state);

  const decayed = tick(state, 13400);
  assert.equal(decayed.effort, 92);
  assert.equal(decayed.effortAt, 13400);
  const backwards = tick(decayed, 13000);
  assert.deepEqual(backwards, decayed);
  assert.notEqual(backwards, decayed);
});

test('state updates are immutable and evaluate returns the ticked state', () => {
  let state = createState(0, { mode: 'max', persistent: true });
  for (let i = 0; i < 5; i += 1) {
    state = noteDraftEdit(state, `frozen-${i}`, i * 100);
  }
  Object.freeze(state);
  const before = structuredClone(state);

  const ticked = tick(state, 10000);
  assert.notEqual(ticked, state);
  assert.equal(ticked.effort, 0);
  assert.equal(state.effort, 5);

  const edited = noteDraftEdit(state, 'frozen-next', 10000);
  assert.notEqual(edited, state);
  assert.equal(edited.effort, 1);
  assert.equal(edited.typingStartedAt, 0);
  assert.equal(edited.draft, 'frozen-next');
  assert.equal(state.draft, 'frozen-4');

  const settings = setSettings(state, { mode: 'low' }, 10000);
  assert.notEqual(settings, state);
  assert.equal(settings.mode, 'low');
  assert.equal(settings.effort, 5);

  const media = setMediaCount(state, 1, 10000);
  assert.notEqual(media, state);
  assert.equal(media.mediaCount, 1);

  const result = evaluate(state, 10000);
  assert.notEqual(result.state, state);
  assert.deepEqual(result.state, tick(state, 10000));
  assert.deepEqual(state, before);
});

test('evaluate exposes deadline, effort, media, and flag fields', () => {
  let state = noteDraftEdit(createState(0, { mode: 'low', requireMedia: true }), 'a', 1000);
  state = setMediaCount(state, 2, 1000);
  const result = evaluate(state, 16000);
  assert.equal(result.allowed, false);
  assert.deepEqual(result.reasons, [{ code: 'time', remainingMs: 15000 }]);
  assert.deepEqual(result.time, {
    elapsedMs: 15000,
    requiredMs: 30000,
    remainingMs: 15000,
    progress: 0.5,
  });
  assert.equal(result.effort.value, 0);
  assert.equal(result.effort.threshold, 100);
  assert.equal(result.effort.progress, 0);
  assert.equal(result.effort.decaying, false);
  assert.equal(result.effort.remainingToThreshold, 100);
  assert.deepEqual(result.media, { satisfied: true, count: 2, required: true });
  assert.equal(result.mode, 'low');
  assert.equal(result.persistent, false);
  assert.equal(result.requireMedia, true);
  assert.deepEqual(result.state, tick(state, 16000));
});

test('effort.decaying is true only while persistent effort is actively decaying', () => {
  const state = noteDraftEdit(createState(0, { mode: 'off', persistent: true }), 'a', 1000);
  assert.equal(evaluate(state, 3500).effort.decaying, false);

  const decaying = evaluate(state, 3501);
  closeTo(decaying.effort.value, 0.992);
  assert.equal(decaying.effort.decaying, true);
  assert.equal(decaying.state.effortAt, 3501);

  const drained = evaluate(state, 10000);
  assert.equal(drained.effort.value, 0);
  assert.equal(drained.effort.decaying, false);

  const nonPersistent = evaluate({ ...state, persistent: false }, 3501);
  assert.equal(nonPersistent.effort.decaying, false);
});

test('formatRemaining rounds seconds up and uses M:SS', () => {
  assert.equal(formatRemaining(0), '0:00');
  assert.equal(formatRemaining(-100), '0:00');
  assert.equal(formatRemaining(1), '0:01');
  assert.equal(formatRemaining(1000), '0:01');
  assert.equal(formatRemaining(1001), '0:02');
  assert.equal(formatRemaining(29999), '0:30');
  assert.equal(formatRemaining(30000), '0:30');
  assert.equal(formatRemaining(30001), '0:31');
  assert.equal(formatRemaining(60000), '1:00');
  assert.equal(formatRemaining(61000), '1:01');
  assert.equal(formatRemaining(120000), '2:00');
  assert.equal(formatRemaining(180000), '3:00');
  assert.equal(formatRemaining(300000), '5:00');
  assert.equal(formatRemaining(600000), '10:00');
  assert.equal(formatRemaining(Number.NaN), '0:00');
});
