#!/usr/bin/env node
// Builds a static, Obsidian-style website from the MTG-Draft vault folder.
// The vault is only read. Output goes to ./docs (served by GitHub Pages).
//
//   node build.mjs                 # build from the default vault folder
//   HOBBIT_SRC=/path node build.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.env.HOBBIT_SRC || path.join(process.env.HOME,
  'Library/Mobile Documents/iCloud~md~obsidian/Documents/Home/Personal/Projects/MTG-Draft');
const OUT = process.env.HOBBIT_OUT ? path.resolve(process.env.HOBBIT_OUT) : path.join(ROOT, 'docs');
const SITE_NAME = 'The Hobbit · Draft Guide';
const HOME_NOTE = '00 The Hobbit Draft Guide';
const HIDDEN_DIRS = new Set(['Art', 'attachments', '.obsidian']);
// Old page names that moved. Their old URLs redirect to the new page.
const REDIRECTS = {
  '01 Hobbit Table Guide': '09 Table Cheat Sheet',
  '02 Learn These Cards First': '04 Learn These Cards First',
  '03 How to Pick and Change Colors': '05 How to Pick and Change Colors',
  '04 Build Your 40': '06 Build Your 40',
  '05 Hobbit Mechanics and Combat': '02 Keywords and Mechanics',
  '06 Practice Picks': '08 Practice Picks',
  '07 Draft Results and Sources': 'Hobbit Results and Sources',
  '08 Hobbit Card Gallery': 'Hobbit Card Gallery',
  '09 My Draft Worksheet': 'Hobbit Draft Worksheet',
};
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.avif']);

// Obsidian's default "strict line breaks" is off: a single newline is a line break.
marked.setOptions({ gfm: true, breaks: true });

// ---------- helpers ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';
const stripTags = s => s.replace(/<[^>]+>/g, '');
const stripFrontmatter = s => s.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

function walk(dir, rel = '') {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    const r = rel ? `${rel}/${ent.name}` : ent.name;
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(abs, r));
    else out.push({ rel: r, abs, name: ent.name, ext: path.extname(ent.name).toLowerCase(), dir: rel });
  }
  return out;
}

// ---------- icons (Lucide, ISC licence) ----------
const ICON_PATHS = {
  pencil: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  bug: '<path d="m8 2 1.88 1.88"/><path d="M14.12 3.88 16 2"/><path d="M9 7.13v-1a3 3 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6"/><path d="M12 20v-9"/>',
  quote: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.76-2-2-2H4c-1.25 0-2 .75-2 1.97V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 0-1 1v3c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.76-2-2-2h-4c-1.25 0-2 .75-2 1.97V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>',
  clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
};
const icon = (name, cls = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon ${cls}" aria-hidden="true">${ICON_PATHS[name]}</svg>`;

const CALLOUT_TYPES = {
  note: 'note', abstract: 'abstract', summary: 'abstract', tldr: 'abstract', info: 'info', todo: 'todo',
  tip: 'tip', hint: 'tip', important: 'tip', success: 'success', check: 'success', done: 'success',
  question: 'question', help: 'question', faq: 'question', warning: 'warning', caution: 'warning',
  attention: 'warning', failure: 'failure', fail: 'failure', missing: 'failure', danger: 'danger',
  error: 'danger', bug: 'bug', example: 'example', quote: 'quote', cite: 'quote',
};
const CALLOUT_ICONS = {
  note: 'pencil', abstract: 'clipboard', info: 'info', todo: 'checkCircle', tip: 'flame', success: 'check',
  question: 'help', warning: 'alert', failure: 'x', danger: 'zap', bug: 'bug', example: 'list', quote: 'quote',
};

// ---------- discover files ----------
if (!fs.existsSync(SRC)) { console.error(`Source folder not found: ${SRC}`); process.exit(1); }
const files = walk(SRC);
const visible = f => !f.rel.split('/').slice(0, -1).some(d => HIDDEN_DIRS.has(d));

const pages = [];        // notes and canvases that become pages
const passthrough = [];  // .html files copied as-is (they appear in the sidebar)
const assets = [];       // images, flattened into docs/art
const usedUrls = new Set(['index.html']);
const uniqueUrl = base => { let u = `${base}.html`, i = 2; while (usedUrls.has(u)) u = `${base}-${i++}.html`; usedUrls.add(u); return u; };

for (const f of files) {
  const base = path.basename(f.name, path.extname(f.name));
  if (f.ext === '.md' && visible(f)) {
    pages.push({ ...f, kind: 'note', title: base, url: base === HOME_NOTE ? 'index.html' : uniqueUrl(slugify(base)) });
  } else if (f.ext === '.canvas' && visible(f)) {
    pages.push({ ...f, kind: 'canvas', title: base, url: uniqueUrl(slugify(base)) });
  } else if (f.ext === '.html' && visible(f)) {
    passthrough.push({ ...f, kind: 'html', title: base, url: uniqueUrl(slugify(base)) });
  } else if (IMAGE_EXT.has(f.ext)) {
    assets.push({ ...f, url: `art/${f.name}` });
  }
}

// Obsidian resolves links by file name (then by path), case-insensitively.
const linkIndex = new Map();
const addKey = (k, v) => { k = k.toLowerCase(); if (!linkIndex.has(k)) linkIndex.set(k, v); };
for (const p of [...pages, ...passthrough]) {
  const noExt = p.rel.slice(0, -p.ext.length);
  if (p.kind === 'note') { addKey(p.title, p); addKey(p.name, p); addKey(noExt, p); addKey(p.rel, p); }
  else { addKey(p.name, p); addKey(p.rel, p); }
}
for (const a of assets) { addKey(a.name, a); addKey(a.rel, a); }

function resolve(target) {
  let [name, anchor] = target.split('#');
  name = name.trim();
  if (!name) return { anchor };
  const hit = linkIndex.get(name.toLowerCase()) || linkIndex.get(path.basename(name).toLowerCase())
    || linkIndex.get(`${name}.md`.toLowerCase());
  return { hit, anchor };
}

// Card names, from the Scryfall links in the notes: HOB-101.jpg -> "Gundabad Opportunist".
const cardNames = new Map();
for (const f of files.filter(f => f.ext === '.md')) {
  for (const m of fs.readFileSync(f.abs, 'utf8').matchAll(/\[([^\]]+)\]\(https:\/\/scryfall\.com\/card\/hob\/(\d+)\//g)) {
    const key = `HOB-${m[2].padStart(3, '0')}`;
    if (!cardNames.has(key)) cardNames.set(key, m[1].replace(/\*/g, '').trim());
  }
}
const altFor = name => cardNames.get(name.replace(/\.[a-z]+$/i, '')) || name.replace(/\.[a-z]+$/i, '');

// ---------- markdown ----------
function preprocessInline(src) {
  // Leave fenced code untouched.
  return src.split(/(```[\s\S]*?```)/g).map((chunk, i) => i % 2 ? chunk : chunk
    .replace(/(!?)\[\[([^\[\]\n]+?)\]\]/g, (m, bang, inner) => {
      const [target, ...rest] = inner.replace(/\\\|/g, '|').split('|');
      const alias = rest.join('|').trim();
      const { hit, anchor } = resolve(target);
      if (bang) {
        if (hit && IMAGE_EXT.has(hit.ext)) {
          const size = alias.match(/^(\d+)(?:x(\d+))?$/);
          const attrs = size ? ` width="${size[1]}"${size[2] ? ` height="${size[2]}"` : ''}` : '';
          const alt = size ? altFor(hit.name) : (alias || altFor(hit.name));
          return `<img class="embed-image" src="${hit.url}" alt="${esc(alt)}"${attrs} loading="lazy" decoding="async">`;
        }
        if (hit) return `<a class="internal-link embed-link" href="${hit.url}">${esc(alias || hit.title)}</a>`;
        return `<span class="internal-link is-unresolved">${esc(alias || target)}</span>`;
      }
      const text = esc(alias || (anchor && !target.split('#')[0] ? anchor : target.replace(/\.md$/i, '')));
      if (!hit && anchor !== undefined && !target.split('#')[0].trim())
        return `<a class="internal-link" href="#${slugify(anchor)}">${text}</a>`;
      if (!hit) return `<span class="internal-link is-unresolved">${text}</span>`;
      const href = hit.url + (anchor ? `#${slugify(anchor)}` : '');
      const cls = hit.kind === 'canvas' ? 'internal-link is-canvas' : 'internal-link';
      return `<a class="${cls}" href="${href}">${text}</a>`;
    })
    .replace(/==([^=\n]+)==/g, '<mark>$1</mark>')
  ).join('');
}

function renderCallout(rawType, fold, title, body, ctx) {
  const type = CALLOUT_TYPES[rawType] || rawType;
  const titleHtml = title.trim() ? marked.parseInline(preprocessInline(title.trim()))
    : esc(rawType[0].toUpperCase() + rawType.slice(1));
  const content = body.trim() ? renderMarkdown(body, ctx) : '';
  const head = `<div class="callout-icon">${icon(CALLOUT_ICONS[type] || 'pencil')}</div><div class="callout-title-inner">${titleHtml}</div>`;
  const contentHtml = content ? `<div class="callout-content">${content}</div>` : '';
  if (fold) {
    return `<details class="callout" data-callout="${esc(type)}"${fold === '+' ? ' open' : ''}>`
      + `<summary class="callout-title">${head}<div class="callout-fold">${icon('chevronDown')}</div></summary>${contentHtml}</details>`;
  }
  return `<div class="callout" data-callout="${esc(type)}"><div class="callout-title">${head}</div>${contentHtml}</div>`;
}

function renderMarkdown(src, ctx = { ids: new Map() }) {
  src = stripFrontmatter(src).replace(/%%[\s\S]*?%%/g, '');
  const blocks = [];
  const lines = src.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^>\s?\[!([\w-]+)\]([+-]?)\s*(.*)$/);
    if (!m) { out.push(lines[i]); continue; }
    const body = [];
    let j = i + 1;
    while (j < lines.length && /^>/.test(lines[j])) body.push(lines[j++].replace(/^>\s?/, ''));
    blocks.push(renderCallout(m[1].toLowerCase(), m[2], m[3], body.join('\n'), ctx));
    out.push('', `<div data-block="${blocks.length - 1}"></div>`, '');
    i = j - 1;
  }
  let html = marked.parse(preprocessInline(out.join('\n')));
  html = html.replace(/<div data-block="(\d+)"><\/div>/g, (_, n) => blocks[+n]);
  // heading ids
  html = html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (m, lvl, inner) => {
    let id = slugify(stripTags(inner));
    const n = ctx.ids.get(id) || 0; ctx.ids.set(id, n + 1);
    if (n) id += `-${n}`;
    return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
  });
  // A row of card images followed by text on the next line is one paragraph in markdown.
  // Split it so the cards sit in their own row and the text reads normally below.
  html = html.replace(/<p>([\s\S]*?)<\/p>/g, (m, inner) => {
    if (!inner.includes('embed-image')) return m;
    const out = [];
    let text = [];
    const flush = () => { if (text.length) { out.push(`<p>${text.join('<br>\n')}</p>`); text = []; } };
    for (const line of inner.split(/<br\s*\/?>\n?/)) {
      const rest = line.replace(/<img class="embed-image"[^>]*>/g, '').trim();
      if (line.includes('embed-image') && !rest) { flush(); out.push(`<p class="embed-row">${line.trim()}</p>`); }
      else text.push(line);
    }
    flush();
    return out.join('\n');
  });
  return html
    .replace(/<a href="(https?:[^"]+)"/g, '<a class="external-link" href="$1" target="_blank" rel="noopener"')
    .replace(/<input (checked="" )?disabled="" type="checkbox">/g, (m, c) => `<input class="task-list-item-checkbox" type="checkbox"${c ? ' checked' : ''}>`)
    .replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
}

function plainText(md) {
  return stripFrontmatter(md)
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/\[\[([^\]|]+?)(?:\\?\|([^\]]+))?\]\]/g, (m, t, a) => a || t)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^>\s?\[![\w-]+\][+-]?/gm, '')
    .replace(/[#>*_`|]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

// ---------- canvas ----------
function buildCanvas(page) {
  const data = JSON.parse(fs.readFileSync(page.abs, 'utf8'));
  const ctx = { ids: new Map() };
  const nodes = (data.nodes || []).map(n => {
    const o = { id: n.id, type: n.type, x: n.x, y: n.y, width: n.width, height: n.height };
    if (n.color) o.color = n.color;
    if (n.type === 'text') o.html = renderMarkdown(n.text || '', ctx);
    if (n.type === 'group') { if (n.label) o.label = n.label; }
    if (n.type === 'link') o.url = n.url;
    if (n.type === 'file') {
      const { hit } = resolve(n.file);
      if (!hit) { o.type = 'text'; o.html = `<p class="is-unresolved">${esc(n.file)}</p>`; }
      else if (IMAGE_EXT.has(hit.ext)) { o.src = hit.url; o.alt = altFor(hit.name); }
      else if (hit.kind === 'note') { o.href = hit.url; o.title = hit.title; o.html = renderMarkdown(fs.readFileSync(hit.abs, 'utf8')); }
      else { o.href = hit.url; o.title = hit.title; }
    }
    return o;
  });
  const edges = (data.edges || []).map(e => ({
    id: e.id, fromNode: e.fromNode, toNode: e.toNode, fromSide: e.fromSide, toSide: e.toSide,
    fromEnd: e.fromEnd || 'none', toEnd: e.toEnd || 'arrow', color: e.color, label: e.label,
  }));
  const text = (data.nodes || []).filter(n => n.type === 'text').map(n => n.text).join('\n');
  return { json: { nodes, edges }, text };
}

// ---------- sidebar ----------
function buildTree() {
  const root = { folders: new Map(), files: [] };
  for (const p of [...pages, ...passthrough]) {
    let node = root;
    for (const part of (p.dir ? p.dir.split('/') : [])) {
      if (!node.folders.has(part)) node.folders.set(part, { name: part, folders: new Map(), files: [] });
      node = node.folders.get(part);
    }
    node.files.push(p);
  }
  return root;
}
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

function renderTree(node, activeUrl, prefix = '') {
  let html = '';
  for (const name of [...node.folders.keys()].sort(byName)) {
    const f = node.folders.get(name);
    const p = prefix ? `${prefix}/${name}` : name;
    const inner = renderTree(f, activeUrl, p);
    const open = inner.includes('is-active') ? ' open' : '';
    html += `<details class="nav-folder" data-path="${esc(p)}"${open}><summary class="nav-folder-title">`
      + `<span class="collapse-icon">${icon('chevronDown')}</span><span class="nav-folder-title-content">${esc(name)}</span></summary>`
      + `<div class="nav-folder-children">${inner}</div></details>`;
  }
  for (const p of [...node.files].sort((a, b) => byName(a.name, b.name))) {
    const tag = p.kind === 'note' ? '' : `<span class="nav-file-tag">${p.ext.slice(1)}</span>`;
    const active = p.url === activeUrl ? ' is-active' : '';
    html += `<a class="nav-file-title${active}" href="${p.url}"${active ? ' aria-current="page"' : ''}>`
      + `<span class="nav-file-title-content">${esc(p.title)}</span>${tag}</a>`;
  }
  return html;
}

// ---------- page shell ----------
const FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="none" stroke="#d4a72c" stroke-width="7"/></svg>')}`;

// Runs in <head> before first paint: theme, then which layout fits this screen.
//   layout-phone  narrow screens, including the iPhone Duo outer screen
//   layout-split  open-book view: reading pane left of the fold, a side pane right of it
//                 (on by default on wide touch screens such as the iPhone Duo inner screen)
//   otherwise     desktop: file tree beside the page, like Obsidian
const HEAD_SCRIPT = `(function(){var d=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){return null}};
var t=g('theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');d.classList.add('theme-'+t);
var emb=false;try{emb=window.self!==window.top}catch(e){emb=true}if(emb)d.classList.add('is-embedded');
window.__layout=function(){var w=innerWidth,coarse=matchMedia('(pointer: coarse)').matches,segs=matchMedia('(horizontal-viewport-segments: 2)').matches,pref=g('split');
var can=!emb&&(w>=860||segs),want=d.dataset.kind==='canvas'?pref==='on':(pref?pref==='on':(coarse||segs)),split=can&&want;
d.classList.toggle('can-split',can);d.classList.toggle('layout-split',split);d.classList.toggle('layout-phone',!split&&w<=768);
d.classList.toggle('sidebar-collapsed',g('sidebar')==='closed'&&!split&&w>768);return split};window.__layout()})()`;

const SPLIT_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/></svg>';
const CLOSE_ICON = icon('x');
const OPEN_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>';
const CHEV_L = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
const CHEV_R = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="svg-icon" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

function shell({ page, title, body, tree, companion = '', extraHead = '', extraBody = '' }) {
  const crumbs = page.dir ? `<span class="view-header-breadcrumb">${esc(page.dir.split('/').join(' / '))} / </span>` : '';
  const desc = 'A first-draft guide to The Hobbit Booster Draft: archetypes, pick orders, deck canvases and a full card gallery.';
  return `<!doctype html>
<html lang="en" data-kind="${page.kind}" data-companion="${esc(companion)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} · ${esc(SITE_NAME)}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${esc(title)} · ${esc(SITE_NAME)}">
<meta property="og:description" content="${desc}">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#262626">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Hobbit Draft">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<link rel="icon" href="${FAVICON}">
<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="stylesheet" href="assets/app.css">
<script>${HEAD_SCRIPT}</script>
${extraHead}</head>
<body class="is-${page.kind}">
<div class="app">
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-header"><a class="site-name" href="index.html">${esc(SITE_NAME)}</a></div>
    <label class="search-input-container">${icon('search')}<input type="search" id="search" placeholder="Search notes and cards…" autocomplete="off" spellcheck="false" enterkeyhint="go"></label>
    <div class="search-results" id="search-results" hidden></div>
    <nav class="nav-files-container" id="file-tree">${tree}</nav>
    <div class="sidebar-footer">
      <button class="offline-button" id="offline-save" hidden>Save for offline use</button>
      <div class="offline-status" id="offline-status" hidden></div>
      <div>Unofficial fan guide. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.</div>
    </div>
  </aside>
  <div class="sidebar-scrim" id="scrim"></div>
  <main class="workspace">
    <header class="view-header">
      <button class="clickable-icon" id="sidebar-toggle" aria-label="Show files">${icon('menu')}</button>
      <div class="view-header-title">${crumbs}<span>${esc(page.title)}</span></div>
      <button class="clickable-icon split-toggle" id="split-toggle" aria-label="Open-book view: side pane" title="Open-book view">${SPLIT_ICON}</button>
      <button class="clickable-icon" id="theme-toggle" aria-label="Toggle light and dark">${icon('sun', 'icon-sun')}${icon('moon', 'icon-moon')}</button>
    </header>
    <div class="view-content" id="view-content">${body}</div>
  </main>
  <aside class="companion" id="companion" aria-label="Side pane">
    <header class="view-header">
      <a class="clickable-icon" id="companion-promote" href="index.html" aria-label="Open in the reading pane" title="Open on the left">${OPEN_ICON}</a>
      <div class="view-header-title" id="companion-title">Side pane</div>
      <button class="clickable-icon" id="companion-close" aria-label="Close side pane" title="Close side pane">${CLOSE_ICON}</button>
    </header>
    <div class="companion-body">
      <iframe id="companion-frame" title="Side pane" hidden></iframe>
      <div class="companion-card" id="companion-card" hidden>
        <img alt="">
        <div class="companion-card-nav">
          <button class="clickable-icon" data-step="-1" aria-label="Previous card">${CHEV_L}</button>
          <span id="companion-card-count"></span>
          <button class="clickable-icon" data-step="1" aria-label="Next card">${CHEV_R}</button>
        </div>
      </div>
      <div class="companion-empty markdown-rendered" id="companion-empty" hidden>
        <p><strong>Tap a card or a link</strong> on the left and it opens here, so the page you're reading stays put.</p>
        <p><a class="internal-link" href="01-hobbit-table-guide.html">Table guide</a> · <a class="internal-link is-canvas" href="hobbit-archetype-map.html">Archetype map</a> · <a class="internal-link is-canvas" href="hobbit-pivot-map.html">Pivot map</a></p>
      </div>
    </div>
  </aside>
</div>
<div class="lightbox" id="lightbox" hidden><img alt=""></div>
<script src="assets/search-index.js"></script>
<script src="assets/app.js"></script>
${extraBody}</body>
</html>
`;
}

// The side pane's starting page for a note: its own deck canvas, a card viewer for
// card-heavy pages, or the first canvas the note points to below its top link row.
function companionFor(page, html) {
  const links = [...html.matchAll(/<a class="internal-link is-canvas" href="([^"#]+)/g)].map(m => m[1]);
  const prefix = page.title.split(' ').slice(0, 2).join(' ').toLowerCase();
  const own = pages.find(p => p.kind === 'canvas' && p.title.toLowerCase().startsWith(prefix) && links.includes(p.url));
  if (own) return own.url;
  if ((html.match(/class="embed-image"/g) || []).length >= 6) return 'cards';
  const afterTitle = html.slice(Math.max(0, html.search(/<h[12][ >]/)));
  const first = afterTitle.match(/<a class="internal-link is-canvas" href="([^"#]+)/);
  return first ? first[1] : '';
}

// Top-level notes numbered "00 " to "99 " form the course, read in number order.
// Unnumbered top-level notes (quick start, reference) sit outside it.
const inCourse = p => p.kind === 'note' && p.dir === '' && /^\d\d /.test(p.name);
function pageNav(page) {
  if (page.dir === '' && !inCourse(page)) return '';
  const sibs = pages.filter(p => page.dir === '' ? inCourse(p) : (p.kind === 'note' && p.dir === page.dir))
    .sort((a, b) => byName(a.name, b.name));
  const i = sibs.indexOf(page);
  const prev = sibs[i - 1], next = sibs[i + 1];
  if (!prev && !next) return '';
  return `<nav class="page-nav">${prev ? `<a class="page-nav-prev" href="${prev.url}"><span>Previous</span>${esc(prev.title)}</a>` : '<span></span>'}`
    + `${next ? `<a class="page-nav-next" href="${next.url}"><span>Next</span>${esc(next.title)}</a>` : ''}</nav>`;
}

// ---------- write ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'art'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');

const tree = buildTree();
const searchIndex = [];

for (const page of pages) {
  const treeHtml = renderTree(tree, page.url);
  if (page.kind === 'note') {
    const md = fs.readFileSync(page.abs, 'utf8');
    const html = renderMarkdown(md);
    const body = `<div class="markdown-preview-view markdown-rendered"><div class="markdown-preview-sizer" data-page="${esc(page.url)}">${html}${pageNav(page)}</div></div>`;
    const h1 = stripTags((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || page.title);
    fs.writeFileSync(path.join(OUT, page.url), shell({
      page, title: page.url === 'index.html' ? h1 : page.title, body, tree: treeHtml, companion: companionFor(page, html),
    }));
    searchIndex.push({ t: page.title, u: page.url, x: plainText(md) });
  } else {
    const { json, text } = buildCanvas(page);
    const body = `<div class="canvas-wrapper" id="canvas-wrapper" tabindex="0">
  <div class="canvas" id="canvas"></div>
  <div class="canvas-controls">
    <button class="clickable-icon" data-zoom="in" aria-label="Zoom in">${icon('plus')}</button>
    <button class="clickable-icon" data-zoom="out" aria-label="Zoom out">${icon('minus')}</button>
    <button class="clickable-icon" data-zoom="fit" aria-label="Zoom to fit">${icon('fit')}</button>
  </div>
  <div class="canvas-hint">Drag to move · pinch or Ctrl/⌘ + scroll to zoom · tap a card to enlarge</div>
</div>`;
    const data = `<script type="application/json" id="canvas-data">${JSON.stringify(json).replace(/</g, '\\u003c')}</script>\n<script src="assets/canvas.js"></script>\n`;
    fs.writeFileSync(path.join(OUT, page.url), shell({ page, title: page.title, body, tree: treeHtml, extraBody: data }));
    searchIndex.push({ t: page.title, u: page.url, x: plainText(text) });
  }
}
for (const p of passthrough) fs.copyFileSync(p.abs, path.join(OUT, p.url));
for (const [from, to] of Object.entries(REDIRECTS)) {
  const target = pages.find(p => p.title === to);
  const url = `${slugify(from)}.html`;
  if (!target || usedUrls.has(url)) continue;
  fs.writeFileSync(path.join(OUT, url), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(to)}</title>`
    + `<link rel="canonical" href="${target.url}"><meta http-equiv="refresh" content="0; url=${target.url}"></head>`
    + `<body><a href="${target.url}">This page moved to ${esc(to)}.</a></body></html>\n`);
}
for (const a of assets) fs.copyFileSync(a.abs, path.join(OUT, a.url));
for (const f of ['app.css', 'app.js', 'canvas.js']) fs.copyFileSync(path.join(ROOT, 'src', f), path.join(OUT, 'assets', f));
for (const f of fs.readdirSync(path.join(ROOT, 'src', 'icons'))) fs.copyFileSync(path.join(ROOT, 'src', 'icons', f), path.join(OUT, 'assets', f));
fs.writeFileSync(path.join(OUT, 'assets', 'search-index.js'), `window.SEARCH_INDEX=${JSON.stringify(searchIndex)};\n`);

// Home-screen app + offline support.
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify({
  name: SITE_NAME, short_name: 'Hobbit Draft', start_url: './', scope: './', display: 'standalone',
  background_color: '#262626', theme_color: '#262626',
  icons: [{ src: 'assets/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'assets/icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
const core = ['./', ...pages.map(p => p.url), ...fs.readdirSync(path.join(OUT, 'assets')).map(f => `assets/${f}`), 'manifest.webmanifest'];
const artUrls = assets.map(a => a.url);
const artBytes = assets.reduce((n, a) => n + fs.statSync(a.abs).size, 0);
const version = Date.now().toString(36);
fs.writeFileSync(path.join(OUT, 'assets', 'offline-list.js'),
  `window.OFFLINE={version:${JSON.stringify(version)},urls:${JSON.stringify([...core, ...artUrls])},mb:${Math.round(artBytes / 1e6)}};\n`);
fs.writeFileSync(path.join(OUT, 'sw.js'), fs.readFileSync(path.join(ROOT, 'src', 'sw.js'), 'utf8')
  .replace('__VERSION__', version).replace('__CORE__', JSON.stringify([...core, 'assets/offline-list.js'])));

console.log(`Built ${pages.length} pages (${pages.filter(p => p.kind === 'canvas').length} canvases), `
  + `${passthrough.length} html, ${assets.length} images → ${path.relative(process.cwd(), OUT) || OUT}`);
