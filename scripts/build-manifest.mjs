#!/usr/bin/env node
// Generate MANIFEST.sha256.json for dsh-human-deep-thinking deliverables (hashes relative to repo root).
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_DIR = path.resolve(HERE, '..')
const REPO_DIR = path.resolve(PLUGIN_DIR, '..')
const targets = [
  'dsh-human-deep-thinking/package.json', 'dsh-human-deep-thinking/cordis.patch.yml', 'dsh-human-deep-thinking/README.md',
  'dsh-human-deep-thinking/lib/core.js', 'dsh-human-deep-thinking/lib/index.js', 'dsh-human-deep-thinking/lib/client.js',
  'dsh-human-deep-thinking/src/client.template.js', 'dsh-human-deep-thinking/scripts/build-client.mjs',
  'dsh-human-deep-thinking/scripts/install.mjs', 'dsh-human-deep-thinking/scripts/verify.mjs',
  'dsh-human-deep-thinking/test/core.test.mjs', 'dsh-human-deep-thinking/test/isolated_dsh_e2e.mjs', 'dsh-human-deep-thinking/test/ui_e2e.py',
  'dsh-human-deep-thinking/evidence/e2e/dsh-e2e.json',
  'specs/007-human-deep-thinking/spec.md', 'specs/007-human-deep-thinking/plan.md', 'specs/007-human-deep-thinking/tasks.md',
  'specs/007-human-deep-thinking/dependencies.md', 'specs/007-human-deep-thinking/sessions.md', 'specs/007-human-deep-thinking/revision-v0.1.1.md', 'specs/007-human-deep-thinking/revision-v0.1.2.md', 'specs/007-human-deep-thinking/revision-v0.1.3.md', 'specs/007-human-deep-thinking/revision-v0.1.4.md', 'specs/007-human-deep-thinking/revision-v0.1.5.md', 'specs/007-human-deep-thinking/revision-v0.1.6.md', 'specs/007-human-deep-thinking/revision-v0.1.7.md', 'specs/007-human-deep-thinking/revision-v0.1.8.md', 'specs/007-human-deep-thinking/revision-v0.1.9.md', 'specs/007-human-deep-thinking/revision-v0.1.10.md',
  'specs/007-human-deep-thinking/review/self-review.md', 'specs/007-human-deep-thinking/review/council-r1-arch.md',
  'specs/007-human-deep-thinking/review/council-r1-security.md', 'specs/007-human-deep-thinking/review/council-r1-minimal.md',
  'specs/007-human-deep-thinking/review/council-r2.md', 'specs/007-human-deep-thinking/review/council-blockers.json',
  'docs/PRODUCT-MANUAL-human-deep-thinking.md', 'docs/TECHNICAL-MANUAL-human-deep-thinking.md',
  'docs/PROGRESS-DUMP-human-deep-thinking.md', 'HANDOFF-human-deep-thinking.md', 'workbench/human-deep-thinking.html'
]
const files = []
for (const rel of targets) {
  const fp = path.join(REPO_DIR, rel)
  if (!fs.existsSync(fp)) { console.error('MISSING ' + rel); process.exitCode = 1; continue }
  const data = fs.readFileSync(fp)
  files.push({ path: rel, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') })
}
const out = path.join(REPO_DIR, 'specs/007-human-deep-thinking/MANIFEST.sha256.json')
fs.writeFileSync(out, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), files }, null, 2) + '\n', 'utf8')
console.log('manifest files=' + files.length + ' -> ' + out)
