#!/usr/bin/env node
// verify.mjs — checks dsh-human-deep-thinking static contracts, unit tests, E2E evidence, docs and manifest.
// Usage: node scripts/verify.mjs [--negative]
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_DIR = path.resolve(HERE, '..')
const REPO_DIR = path.resolve(PLUGIN_DIR, '..')
const NEGATIVE = process.argv.includes('--negative')
const checks = []
function add(id, ok, detail, evidence) {
  checks.push({ id, status: ok ? 'pass' : 'fail', detail: String(detail), ...(evidence === undefined ? {} : { evidence }) })
  console.log((ok ? 'PASS ' : 'FAIL ') + id + ' :: ' + detail)
}
function read(rel) { return fs.readFileSync(path.join(REPO_DIR, rel), 'utf8') }
function exists(rel) { return fs.existsSync(path.join(REPO_DIR, rel)) }
function sha256(text) { return crypto.createHash('sha256').update(text).digest('hex') }
function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 120000, windowsHide: true })
  return { code: r.status, stdout: r.stdout || '', stderr: r.stderr || '' }
}

// 1. Package / manifest static shape
try {
  const pkg = JSON.parse(read('dsh-human-deep-thinking/package.json'))
  const ok = pkg.name === 'dsh-human-deep-thinking' && pkg.type === 'module' && pkg.main === 'lib/index.js'
    && pkg.exports && pkg.exports['./client'] === './lib/client.js'
    && pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch === './cordis.patch.yml'
    && pkg.dsh.client && pkg.dsh.client.platform === 'web'
    && pkg.dsh.client.inject && pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-conversation')
  add('package-shape', ok, 'package.json has ESM host, ./client export, dsh.bundle.patch and dsh.client(web)', pkg.dsh)
} catch (e) { add('package-shape', false, 'package.json check failed: ' + e.message) }

// 2. Client bundle is generated from core.js + template (single source of truth)
try {
  const core = fs.readFileSync(path.join(PLUGIN_DIR, 'lib/core.js'), 'utf8')
  const inlined = core.replace(/^export\s+/gm, '').trim()
  const template = fs.readFileSync(path.join(PLUGIN_DIR, 'src/client.template.js'), 'utf8')
  const expected = template.replace('/*__CORE__*/', '// --- inlined lib/core.js (generated; edit lib/core.js + re-run build) ---\n' + inlined + '\n        // --- end inlined core ---')
  const actual = fs.readFileSync(path.join(PLUGIN_DIR, 'lib/client.js'), 'utf8')
  add('client-in-sync', expected === actual, 'lib/client.js exactly matches template + inlined lib/core.js', { expectedBytes: Buffer.byteLength(expected), actualBytes: Buffer.byteLength(actual) })
} catch (e) { add('client-in-sync', false, 'sync check failed: ' + e.message) }

// 2b. No HTML injection sinks in the client template
try {
  const tpl = read('dsh-human-deep-thinking/src/client.template.js')
  const sinks = ['innerHTML', 'dangerouslySetInnerHTML', 'document.write', 'eval(', 'new Function']
  const hits = sinks.filter(s => tpl.includes(s))
  add('no-unsafe-html', hits.length === 0, 'client template has no innerHTML/document.write/eval/new Function sinks', { hits })
} catch (e) { add('no-unsafe-html', false, 'unsafe-html scan failed: ' + e.message) }

// 3. Syntax checks
try {
  const files = ['dsh-human-deep-thinking/lib/index.js', 'dsh-human-deep-thinking/lib/core.js', 'dsh-human-deep-thinking/lib/client.js']
  const results = files.map(f => ({ f, ...run(process.execPath, ['--check', path.join(REPO_DIR, f)], REPO_DIR) }))
  const py = run('python', ['-m', 'py_compile', path.join(PLUGIN_DIR, 'test/ui_e2e.py')], PLUGIN_DIR)
  const ok = results.every(r => r.code === 0) && py.code === 0
  add('syntax-check', ok, 'node --check on host/core/client and Python py_compile on ui_e2e.py', { js: results.map(r => ({ f: r.f, code: r.code })), py: py.code })
} catch (e) { add('syntax-check', false, 'syntax check failed: ' + e.message) }

// 4. Unit tests
try {
  const r = run(process.execPath, ['--test', 'test/core.test.mjs'], PLUGIN_DIR)
  const tests = Number((r.stdout.match(/^# tests (\d+)/m) || [])[1] || 0)
  const pass = Number((r.stdout.match(/^# pass (\d+)/m) || [])[1] || 0)
  const fail = Number((r.stdout.match(/^# fail (\d+)/m) || [])[1] || 0)
  add('unit-tests', r.code === 0 && tests >= 18 && pass === tests && fail === 0, 'node --test test/core.test.mjs: tests=' + tests + ', pass=' + pass + ', fail=' + fail, { exitCode: r.code })
} catch (e) { add('unit-tests', false, 'unit test run failed: ' + e.message) }

// 5. E2E evidence
const REQUIRED_E2E = [
  'dock-mounted', 'dock-width-matches-card', 'dock-width-matches-card-narrow', 'depth-slider-present', 'slider-width-stable-across-labels',
  'off-immediate', 'low-blocked-initial', 'low-enter-blocked', 'low-button-blocked',
  'guard-scope-outside-composer', 'guard-no-guess-fallback', 'guard-no-primary-fail-open',
  'low-allowed-after-30s', 'low-sends-after-30s', 'max-blocked-300s', 'max-allowed-after-300s-boundary',
  'max-button-sends', 'ultra-10min-gate', 'media-blocks-text', 'media-text-enter-blocked',
  'media-picker-removed', 'media-native-image-attachment-passes', 'media-native-image-sends',
  'media-embed-initially-blocked', 'media-embed-passes', 'media-embed-sends',
  'effort-reaches-threshold', 'effort-decays-on-pause', 'effort-paused-enter-blocked',
  'effort-recovers-with-typing', 'effort-sends-at-threshold', 'settings-written', 'settings-survive-reload',
  'dispose-precondition-blocked', 'dispose-removes-guard', 'dispose-allows-send', 'no-plugin-errors'
]
try {
  const evPath = path.join(PLUGIN_DIR, 'evidence/e2e/dsh-e2e.json')
  const ev = JSON.parse(fs.readFileSync(evPath, 'utf8'))
  const uiChecks = ev.ui && Array.isArray(ev.ui.checks) ? ev.ui.checks : []
  const byId = new Map(uiChecks.map(c => [c.id, c]))
  const missing = REQUIRED_E2E.filter(id => !byId.has(id))
  const failed = uiChecks.filter(c => c.status !== 'pass').map(c => c.id)
  const stepsOk = Array.isArray(ev.steps) && ev.steps.length > 0 && ev.steps.every(s => s.ok)
  const ok = ev.ok === true && !!ev.ui && ev.ui.ok === true && stepsOk && missing.length === 0 && failed.length === 0 && uiChecks.length >= REQUIRED_E2E.length
  add('e2e-evidence', ok, 'isolated real DSH E2E evidence passes all required checks (' + uiChecks.length + ' checks)', { ok: ev.ok, uiOk: ev.ui && ev.ui.ok, missing, failed, stepsOk, finishedAt: ev.finishedAt })
  add('e2e-no-raw-token', !/token=[A-Za-z0-9._~%+/-]{8,}/.test(JSON.stringify(ev)), 'E2E evidence has no raw host token', {})
} catch (e) { add('e2e-evidence', false, 'E2E evidence missing/unreadable: ' + e.message); add('e2e-no-raw-token', false, 'E2E evidence missing') }

// 6. Required docs + workbench
const REQUIRED_FILES = [
  'dsh-human-deep-thinking/README.md', 'specs/007-human-deep-thinking/spec.md', 'specs/007-human-deep-thinking/plan.md',
  'specs/007-human-deep-thinking/tasks.md', 'specs/007-human-deep-thinking/dependencies.md', 'specs/007-human-deep-thinking/sessions.md',
  'docs/PRODUCT-MANUAL-human-deep-thinking.md', 'docs/TECHNICAL-MANUAL-human-deep-thinking.md', 'HANDOFF-human-deep-thinking.md',
  'workbench/human-deep-thinking.html', 'specs/007-human-deep-thinking/review/self-review.md',
  'specs/007-human-deep-thinking/review/council-r1-arch.md', 'specs/007-human-deep-thinking/review/council-r1-security.md',
  'specs/007-human-deep-thinking/review/council-r1-minimal.md', 'specs/007-human-deep-thinking/review/council-r2.md',
  'specs/007-human-deep-thinking/review/council-blockers.json', 'specs/007-human-deep-thinking/MANIFEST.sha256.json',
  'docs/PROGRESS-DUMP-human-deep-thinking.md', 'specs/007-human-deep-thinking/review/council-r3.md',
  'specs/007-human-deep-thinking/review/council-r4.md', 'specs/007-human-deep-thinking/prompt-pro-brief.md',
  'specs/007-human-deep-thinking/revision-v0.1.1.md', 'specs/007-human-deep-thinking/revision-v0.1.2.md', 'specs/007-human-deep-thinking/revision-v0.1.3.md', 'specs/007-human-deep-thinking/revision-v0.1.4.md', 'specs/007-human-deep-thinking/revision-v0.1.5.md', 'specs/007-human-deep-thinking/revision-v0.1.6.md', 'specs/007-human-deep-thinking/revision-v0.1.7.md', 'specs/007-human-deep-thinking/revision-v0.1.8.md', 'specs/007-human-deep-thinking/revision-v0.1.9.md', 'specs/007-human-deep-thinking/revision-v0.1.10.md'
]
const missingFiles = REQUIRED_FILES.filter(f => !exists(f) || fs.statSync(path.join(REPO_DIR, f)).size === 0)
try {
  const specText = read('specs/007-human-deep-thinking/spec.md')
  if (specText.length < 4000 || !specText.includes('## 6. 验收标准') || !specText.includes('FR-10') || !specText.includes('AC-11')) missingFiles.push('spec-sections-or-size')
} catch { missingFiles.push('spec-unreadable') }
add('required-docs', missingFiles.length === 0, 'required docs/workbench/review/manifest exist; spec has full sections and sufficient size', { missing: missingFiles })

// 7. Tasks all checked
try {
  const tasks = read('specs/007-human-deep-thinking/tasks.md')
  const unchecked = (tasks.match(/^\s*- \[ \] \*\*T\d{3}\*\*/gm) || []).length
  const checked = (tasks.match(/^\s*- \[x\] \*\*T\d{3}\*\*/gm) || []).length
  add('tasks-all-done', checked === 43 && unchecked === 0, 'tasks.md has T001–T043 all checked', { checked, unchecked })
} catch (e) { add('tasks-all-done', false, 'tasks.md unreadable: ' + e.message) }

// 8. Workbench markers
try {
  const html = read('workbench/human-deep-thinking.html')
  const markers = ['data-progress', 'T001', 'S0', 'dsh-human-deep-thinking', '<svg']
  const miss = markers.filter(m => !html.includes(m))
  add('workbench-markers', html.length > 20000 && miss.length === 0, 'single-file workbench includes progress data, diagram SVG, T/S ids and plugin name', { bytes: Buffer.byteLength(html), missing: miss })
} catch (e) { add('workbench-markers', false, 'workbench missing: ' + e.message) }

// 9. Manifest hashes
try {
  const manifest = JSON.parse(read('specs/007-human-deep-thinking/MANIFEST.sha256.json'))
  const bad = []
  for (const item of manifest.files || []) {
    const fp = path.join(REPO_DIR, item.path)
    if (!fs.existsSync(fp)) { bad.push({ path: item.path, reason: 'missing' }); continue }
    const data = fs.readFileSync(fp)
    const got = crypto.createHash('sha256').update(data).digest('hex')
    if (got !== item.sha256) bad.push({ path: item.path, reason: 'hash-mismatch', expected: item.sha256, got })
  }
  add('manifest-check', Array.isArray(manifest.files) && manifest.files.length >= 12 && bad.length === 0, 'MANIFEST.sha256.json hashes match every listed deliverable', { files: manifest.files && manifest.files.length, bad })
} catch (e) { add('manifest-check', false, 'manifest missing/unreadable: ' + e.message) }

// 10. No raw token in text deliverables
try {
  const textFiles = ['docs/PRODUCT-MANUAL-human-deep-thinking.md', 'docs/TECHNICAL-MANUAL-human-deep-thinking.md', 'HANDOFF-human-deep-thinking.md', 'dsh-human-deep-thinking/README.md', 'workbench/human-deep-thinking.html', 'specs/007-human-deep-thinking/review/self-review.md']
  const hits = []
  for (const f of textFiles) {
    if (!exists(f)) continue
    const text = read(f)
    if (/token=[A-Za-z0-9._~%+/-]{8,}/.test(text)) hits.push(f)
  }
  add('no-raw-token', hits.length === 0, 'text deliverables contain no raw DSH host token', { hits })
} catch (e) { add('no-raw-token', false, 'token scan failed: ' + e.message) }

if (NEGATIVE) add('negative-intentional-failure', false, 'intentional failure for --negative: proves verify exits 1 when a check fails')

const failed = checks.filter(c => c.status !== 'pass')
const report = { mode: NEGATIVE ? 'negative' : 'normal', ok: failed.length === 0, generatedAt: new Date().toISOString(), checks, failed: failed.map(c => c.id) }
const out = path.join(PLUGIN_DIR, 'evidence', 'verify-report' + (NEGATIVE ? '-negative' : '') + '.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n', 'utf8')
console.log('VERIFY ' + (report.ok ? 'PASS' : 'FAIL') + ' checks=' + checks.length + ' failed=' + failed.length + ' report=' + out)
process.exitCode = report.ok ? 0 : 1
