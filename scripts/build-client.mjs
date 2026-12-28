#!/usr/bin/env node
// Inline the single source of truth (lib/core.js) into the no-build DSH client bundle.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const core = fs.readFileSync(path.join(root, 'lib/core.js'), 'utf8')
const inlined = core.replace(/^export\s+/gm, '').trim()
const template = fs.readFileSync(path.join(root, 'src/client.template.js'), 'utf8')
if (!template.includes('/*__CORE__*/')) throw new Error('client template is missing /*__CORE__*/ slot')
const out = template.replace('/*__CORE__*/', '// --- inlined lib/core.js (generated; edit lib/core.js + re-run build) ---\n' + inlined + '\n        // --- end inlined core ---')
fs.writeFileSync(path.join(root, 'lib/client.js'), out, 'utf8')
console.log('built lib/client.js (' + Buffer.byteLength(out) + ' bytes)')
