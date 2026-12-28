#!/usr/bin/env node
// Build the single-file workbench for spec 007 from live repo artifacts.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_DIR = path.resolve(HERE, '..')
const REPO_DIR = path.resolve(PLUGIN_DIR, '..')
const SPEC = 'specs/007-human-deep-thinking'
const OUT = path.join(REPO_DIR, 'workbench/human-deep-thinking.html')
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const exists = (rel) => fs.existsSync(path.join(REPO_DIR, rel))
const read = (rel) => fs.readFileSync(path.join(REPO_DIR, rel), 'utf8')
const readJson = (rel, fallback) => { try { return JSON.parse(read(rel)) } catch { return fallback } }
const fileUrl = (rel) => pathToFileURL(path.join(REPO_DIR, rel)).href
const tasksText = read(SPEC + '/tasks.md')
const taskRows = []
for (const m of tasksText.matchAll(/^- \[([ x])\] \*\*(T\d{3})\*\* (.+)$/gm)) taskRows.push({ done: m[1] === 'x', id: m[2], text: m[3] })
const done = taskRows.filter(t => t.done).length
const total = taskRows.length || 12
const todo = Math.max(0, total - done)
const pct = total ? Math.round(done / total * 100) : 0
const verify = readJson('dsh-human-deep-thinking/evidence/verify-report.json', null)
const negative = readJson('dsh-human-deep-thinking/evidence/verify-report-negative.json', null)
const e2e = readJson('dsh-human-deep-thinking/evidence/e2e/dsh-e2e.json', null)
const uiChecks = (e2e && e2e.ui && e2e.ui.checks) || []
const uiPass = uiChecks.filter(c => c.status === 'pass').length
const blockers = readJson(SPEC + '/review/council-blockers.json', { blockers: [] })
const blockerList = blockers.blockers || []
const unresolved = blockerList.filter(b => !b.final || b.final === 'unresolved').length
const reviewPending = taskRows.filter(t => !t.done && /T008|T009|T010/.test(t.id)).length
const questionsOpen = taskRows.some(t => !t.done) ? 1 : 0
const allOk = done === total && !!(e2e && e2e.ok) && !!(verify && verify.ok) && unresolved === 0
const status = allOk ? 'DONE / VERIFIED' : 'IN PROGRESS'
const rows = (list) => list.map(c => '<tr><td>' + esc(c.id) + '</td><td class="' + (c.status === 'pass' ? 'ok' : 'bad') + '">' + esc(c.status) + '</td><td>' + esc(c.detail) + '</td></tr>').join('')
const taskList = taskRows.map(t => '<tr><td>' + esc(t.id) + '</td><td>' + esc(t.text) + '</td><td class="' + (t.done ? 'ok' : 'wait') + '">' + (t.done ? 'done' : 'todo') + '</td></tr>').join('')
const checksRows = ((verify && verify.checks) || []).map(c => '<tr><td>' + esc(c.id) + '</td><td class="' + (c.status === 'pass' ? 'ok' : 'bad') + '">' + esc(c.status) + '</td><td>' + esc(c.detail) + '</td></tr>').join('') || '<tr><td colspan="3">verify 尚未运行</td></tr>'
const uiRows = rows(uiChecks) || '<tr><td colspan="3">E2E 尚未运行</td></tr>'
const shotDefs = [
  ['01-dock.png', '默认关模式：dock 挂载在输入框上方'],
  ['02-low-blocked.png', 'Low 30s：未满 30 秒被拦下，草稿保留'],
  ['03-media-native-ready.png', '必须带媒体：原生图片附件已通过媒体门槛'],
  ['04-media-embed.png', '必须带媒体：草稿媒体嵌入满足门槛'],
  ['05-ultra-ready.png', '极限努力：连续输入把努力值推到 100'],
  ['06-settings-restored.png', '刷新后设置从 localStorage 恢复'],
  ['07-final.png', 'dispose 后原生发送恢复']
]
const shots = shotDefs.filter(s => exists('dsh-human-deep-thinking/evidence/e2e/screenshots/' + s[0])).map(s => {
  const fp = path.join(REPO_DIR, 'dsh-human-deep-thinking/evidence/e2e/screenshots', s[0])
  const b64 = fs.readFileSync(fp).toString('base64')
  return '<figure><img alt="' + esc(s[1]) + '" src="data:image/png;base64,' + b64 + '"><figcaption>' + esc(s[0]) + ' — ' + esc(s[1]) + '</figcaption></figure>'
}).join('') || '<p>no screenshots yet</p>'
const sessionDefs = [['S0', 'Lead: spec + client + guard'], ['S1', 'core-dev: lib/core.js + 28 unit tests'], ['S2', 'scout: install / isolated DSH / verify notes'], ['S0b', 'Lead: build + isolated DSH E2E'], ['S3', 'docs: workbench + product/technical manuals'], ['S4', 'council: 3 seats R1 -> R2'], ['S0c', 'Lead: fix -> verify -> deliverables -> report']]
const sessionCards = sessionDefs.map(s => '<div class="sess"><b>' + s[0] + '</b><span>' + esc(s[1]) + '</span><em class="' + (allOk ? 'ok' : 'wait') + '">' + (allOk ? 'done' : 'in progress') + '</em></div>').join('')
const links = [
  ['插件 README', 'dsh-human-deep-thinking/README.md'], ['产品手册', 'docs/PRODUCT-MANUAL-human-deep-thinking.md'],
  ['技术手册', 'docs/TECHNICAL-MANUAL-human-deep-thinking.md'], ['人类交接文档', 'HANDOFF-human-deep-thinking.md'],
  ['spec.md', SPEC + '/spec.md'], ['plan.md', SPEC + '/plan.md'], ['tasks.md', SPEC + '/tasks.md'],
  ['dependencies.md', SPEC + '/dependencies.md'], ['sessions.md', SPEC + '/sessions.md'], ['prompt-pro brief', SPEC + '/prompt-pro-brief.md'], ['revision v0.1.2', SPEC + '/revision-v0.1.2.md'], ['revision v0.1.3', SPEC + '/revision-v0.1.3.md'], ['revision v0.1.4', SPEC + '/revision-v0.1.4.md'], ['revision v0.1.5', SPEC + '/revision-v0.1.5.md'], ['revision v0.1.6', SPEC + '/revision-v0.1.6.md'], ['revision v0.1.7', SPEC + '/revision-v0.1.7.md'], ['revision v0.1.8', SPEC + '/revision-v0.1.8.md'], ['revision v0.1.9', SPEC + '/revision-v0.1.9.md'], ['revision v0.1.10', SPEC + '/revision-v0.1.10.md'],
  ['self review', SPEC + '/review/self-review.md'], ['council R2', SPEC + '/review/council-r2.md'],
  ['verify report', 'dsh-human-deep-thinking/evidence/verify-report.json'], ['MANIFEST', SPEC + '/MANIFEST.sha256.json']
].filter(([, rel]) => exists(rel)).map(([label, rel]) => '<a href="' + fileUrl(rel) + '" target="_blank" rel="noopener">' + esc(label) + '</a>').join('')
const progress = { done, total, todo, pct, uiPass, uiTotal: uiChecks.length, verifyOk: !!(verify && verify.ok), e2eOk: !!(e2e && e2e.ok), unresolved, blockersTotal: blockerList.length, reviewPending, questionsOpen, status }
const tokens = {
  '{{PCT}}': String(pct), '{{DONE}}': String(done), '{{TOTAL}}': String(total), '{{TODO}}': String(todo),
  '{{E2E_PASS}}': String(uiPass), '{{E2E_TOTAL}}': String(uiChecks.length || '—'), '{{E2E_STATUS}}': e2e ? (e2e.ok ? 'PASS' : 'FAIL') : 'pending',
  '{{VERIFY_STATUS}}': verify ? (verify.ok ? 'PASS' : 'FAIL') : '—', '{{VERIFY_PASS}}': verify ? (verify.checks.filter(c => c.status === 'pass').length + '/' + verify.checks.length) : '—',
  '{{NEG_STATUS}}': negative ? (negative.ok ? 'unexpected PASS' : 'exit 1 as expected') : 'pending',
  '{{UNRESOLVED}}': String(unresolved), '{{BLOCKERS_TOTAL}}': String(blockerList.length), '{{REVIEW_PENDING}}': String(reviewPending), '{{QUESTIONS_OPEN}}': String(questionsOpen),
  '{{W_DONE}}': String(Math.round(done / total * 100)), '{{W_TODO}}': String(Math.round(todo / total * 100)), '{{W_BLOCK}}': String(Math.min(100, unresolved * 20)),
  '{{W_Q}}': String(questionsOpen ? 35 : 0), '{{W_REVIEW}}': String(reviewPending ? 35 : 0),
  '{{STATUS}}': status, '{{UPDATED}}': new Date().toISOString(), '{{LINKS}}': links, '{{TASK_LIST}}': taskList,
  '{{CHECKS_ROWS}}': checksRows, '{{UI_ROWS}}': uiRows, '{{SHOTS}}': shots, '{{SESSION_CARDS}}': sessionCards,
  '{{PROGRESS_JSON}}': esc(JSON.stringify(progress))
}
let html = fs.readFileSync(path.join(PLUGIN_DIR, 'src/workbench.template.html'), 'utf8')
for (const [key, value] of Object.entries(tokens)) html = html.split(key).join(value)
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, html, 'utf8')
console.log('workbench built: ' + OUT + ' (' + Buffer.byteLength(html) + ' bytes), tasks=' + done + '/' + total + ', e2e=' + uiPass + '/' + uiChecks.length)
