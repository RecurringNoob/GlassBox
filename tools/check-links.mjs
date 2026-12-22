#!/usr/bin/env node
// Checks every relative link and #anchor in the repository's Markdown files.
//   node tools/check-links.mjs
// Checks Markdown links, #anchors and <img src> paths.
// External (http/https/mailto) links are not fetched: they need the network and are flaky in CI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'lib', 'out', 'cache', 'dist', 'broadcast']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : walk(path.join(dir, e.name));
    return e.name.endsWith('.md') ? [path.join(dir, e.name)] : [];
  });
}

/** GitHub-style heading slug. */
// Trim the heading first, then strip characters: an emoji prefix leaves a leading space, which GitHub turns into a
// leading hyphen ("## 🚀 Quick start" -> "#-quick-start").
const slug = text =>
  text.trim().toLowerCase().replace(/<[^>]+>/g, '').replace(/`/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

const anchorCache = new Map();
function anchorsOf(file) {
  if (anchorCache.has(file)) return anchorCache.get(file);
  const text = fs.readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');
  const seen = new Map();
  const anchors = new Set();
  for (const m of text.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = slug(m[1]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    anchors.add(n === 0 ? base : `${base}-${n}`);
  }
  for (const m of text.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) anchors.add(m[1]);
  anchorCache.set(file, anchors);
  return anchors;
}

let errors = 0;
let links = 0;
for (const file of walk(root)) {
  const rel = path.relative(root, file);
  const text = fs.readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const m of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|data:)/.test(target)) continue;
    links++;
    const [pathPart, hash] = target.split('#');
    const dest = pathPart ? path.resolve(path.dirname(file), decodeURIComponent(pathPart)) : file;
    if (!fs.existsSync(dest)) {
      console.error(`✗ ${rel}: broken link -> ${target}`);
      errors++;
      continue;
    }
    if (hash && dest.endsWith('.md') && !anchorsOf(dest).has(decodeURIComponent(hash))) {
      console.error(`✗ ${rel}: missing anchor -> ${target}`);
      errors++;
    }
  }
  // Images written as HTML (needed for side-by-side layouts): <img src="...">
  for (const m of text.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)) {
    const target = m[1];
    if (/^(https?:|data:)/.test(target)) continue;
    links++;
    if (!fs.existsSync(path.resolve(path.dirname(file), decodeURIComponent(target)))) {
      console.error(`✗ ${rel}: broken image -> ${target}`);
      errors++;
    }
  }
}
if (errors) {
  console.error(`\n${errors} broken link(s)`);
  process.exit(1);
}
console.log(`✓ ${links} relative links and anchors OK`);
