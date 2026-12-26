// Merges a chunk of translations into js/util/i18n/<lang>.json and rebuilds language.js.
//
//   node tools/merge-translation.mjs de path/to/chunk.json
//
// The chunk is a flat JSON object: { "key": "translated string", ... }.
// Keys are validated against js/util/i18n/en.full.json (unknown keys are reported
// and skipped). Existing translations for other keys are preserved.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const I18N_DIR = path.join(ROOT, 'js', 'util', 'i18n');
const LANGS = ['en', 'de', 'es', 'fr', 'pt', 'ru', 'tr', 'zh', 'ja', 'ko', 'it', 'pl', 'ar'];

const [lang, chunkPath] = process.argv.slice(2);
if (!lang || !chunkPath) {
    console.error('Usage: node tools/merge-translation.mjs <lang> <chunk.json>');
    process.exit(1);
}
if (!LANGS.includes(lang) || lang === 'en') {
    console.error('Unknown language: ' + lang + ' (expected one of ' + LANGS.filter(l => l !== 'en').join(', ') + ')');
    process.exit(1);
}
const en = JSON.parse(fs.readFileSync(path.join(I18N_DIR, 'en.full.json'), 'utf8'));
const chunkRaw = fs.readFileSync(path.resolve(chunkPath), 'utf8').replace(/^\uFEFF/, '');
let chunk;
try { chunk = JSON.parse(chunkRaw); }
catch (e) { console.error('Chunk is not valid JSON: ' + e.message); process.exit(1); }
if (typeof chunk !== 'object' || chunk === null || Array.isArray(chunk)) {
    console.error('Chunk must be a flat JSON object of key -> string');
    process.exit(1);
}
const target = path.join(I18N_DIR, lang + '.json');
const table = fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, 'utf8')) : {};
const unknown = [];
const bad = [];
let added = 0, updated = 0;
for (const [k, v] of Object.entries(chunk)) {
    if (!(k in en)) { unknown.push(k); continue; }
    if (typeof v !== 'string') { bad.push(k); continue; }
    if (k in table) { if (table[k] !== v) { table[k] = v; updated++; } }
    else { table[k] = v; added++; }
}
// Keep en order first, extras after.
const ordered = {};
for (const k of Object.keys(en)) if (typeof table[k] === 'string') ordered[k] = table[k];
for (const k of Object.keys(table)) if (!(k in ordered)) ordered[k] = table[k];
// Write via a temp file + rename so a concurrent build never reads a half-written file.
const tmp = target + '.' + process.pid + '.tmp';
fs.writeFileSync(tmp, JSON.stringify(ordered, null, 4) + '\n', 'utf8');
fs.renameSync(tmp, target);

console.log(lang + ': +' + added + ' added, ~' + updated + ' updated | ' + Object.keys(ordered).length + '/' + Object.keys(en).length + ' keys');
if (unknown.length) console.log('unknown keys skipped (' + unknown.length + '): ' + unknown.slice(0, 20).join(', '));
if (bad.length) console.log('non-string values skipped: ' + bad.join(', '));

let out = '';
for (let attempt = 0; attempt < 3; attempt++) {
    try {
        out = execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build-i18n.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        break;
    } catch (e) {
        // Another agent's merge may have been writing a language file at the same instant; retry.
        if (attempt === 2) { console.error('build-i18n failed:\n' + (e.stdout || '') + (e.stderr || '')); process.exit(1); }
        const until = Date.now() + 400 * (attempt + 1);
        while (Date.now() < until) { /* brief spin before retry */ }
    }
}
const line = out.split('\n').find(l => l.startsWith(lang + ':'));
console.log('build ok | ' + (line || ''));
