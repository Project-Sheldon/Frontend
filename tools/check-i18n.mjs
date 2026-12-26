// Checks that every i18n key referenced from HTML/JS exists in the merged English
// table (js/util/i18n/en.full.json). Read-only.
//
//   node tools/check-i18n.mjs
//
// Scans .html and .js files (skipping vendor/build dirs) for:
//   data-i18n="key"  data-i18n-html="key"  data-i18n-ph="key"
//   data-i18n-title="key"  data-i18n-aria="key"  data-i18n-alt="key"
//   t('key')  tf('key')  t("key")  tf("key")
// and reports keys that are missing from en.full.json, plus unused keys.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'js', 'util', 'i18n', 'en.full.json'), 'utf8'));
const SKIP_DIRS = new Set(['.git', 'node_modules', 'favicon', 'tools', 'artifacts', '.opencode', 'ui']);
const ATTR_RE = /\bdata-i18n(?:-(?:html|ph|title|aria|alt))?\s*=\s*["']([^"']+)["']/g;
const CALL_RE = /(?:^|[^\w.])t(?:f)?\(\s*["']([a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+)["']/g;
const used = new Map();
const files = [];
(function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) { if (!SKIP_DIRS.has(ent.name)) walk(full); continue; }
        if (/\.(html|js|mjs)$/.test(ent.name) && ent.name !== 'language.js' && ent.name !== 'build-i18n.mjs') files.push(full);
    }
})(ROOT);
for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    let m;
    ATTR_RE.lastIndex = 0;
    while ((m = ATTR_RE.exec(src))) {
        const line = src.slice(0, m.index).split('\n').length;
        if (!used.has(m[1])) used.set(m[1], []);
        used.get(m[1]).push(rel + ':' + line);
    }
    CALL_RE.lastIndex = 0;
    while ((m = CALL_RE.exec(src))) {
        // Skip CSS-ish matches like scale(1.5) by requiring a dotted key above.
        const line = src.slice(0, m.index).split('\n').length;
        if (!used.has(m[1])) used.set(m[1], []);
        used.get(m[1]).push(rel + ':' + line);
    }
}
const missing = [...used.keys()].filter(k => !(k in en)).sort();
const unused = Object.keys(en).filter(k => !used.has(k)).sort();
console.log('en keys: ' + Object.keys(en).length + ' | referenced keys: ' + used.size + ' | missing: ' + missing.length + ' | unused: ' + unused.length);
if (missing.length) {
    console.log('\nMISSING (referenced but not in en.full.json):');
    for (const k of missing) console.log('  ' + k + '  <- ' + used.get(k).slice(0, 3).join(', ') + (used.get(k).length > 3 ? ' (+' + (used.get(k).length - 3) + ')' : ''));
}
if (process.argv.includes('--unused') && unused.length) {
    console.log('\nUNUSED (in en.full.json but not referenced statically):');
    for (const k of unused) console.log('  ' + k);
}
if (missing.length && process.argv.includes('--strict')) process.exit(1);
