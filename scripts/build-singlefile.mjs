#!/usr/bin/env node
/**
 * Build single-file standalone HTML (`phet_chemistry_all_42_sims.html`)
 * from `index.html`, `styles.css`, and local `js/*.js` modules.
 * Ensures 100% parity with the modular build (including `.workspace-overlay { z-index: 100000; }`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const indexPath = path.join(rootDir, 'index.html');
const cssPath = path.join(rootDir, 'styles.css');
const outputPath = path.join(rootDir, 'phet_chemistry_all_42_sims.html');

let html = fs.readFileSync(indexPath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');

// Verify .workspace-overlay z-index vaccine before bundling
const zMatch = css.match(/\.workspace-overlay\s*\{[^}]*?z-index:\s*(\d+)/s);
if (!zMatch || parseInt(zMatch[1], 10) < 100000) {
  throw new Error('Aborting build: styles.css .workspace-overlay z-index must be >= 100000');
}

// 1. Inline styles.css
const cssLinkRegex = /<link\s+rel=["']stylesheet["']\s+href=["']styles\.css["']\s*\/?>/;
if (!cssLinkRegex.test(html)) {
  throw new Error('Aborting build: <link rel="stylesheet" href="styles.css" /> not found in index.html');
}
html = html.replace(cssLinkRegex, () => `<style>\n${css}\n  </style>`);

// 2. Inline all local js/*.js scripts in exact load order (preserving external scripts such as ecosystem-nav.js)
const scriptRegex = /<script\s+src=["'](js\/[^"']+\.js)["']\s*><\/script>/g;
const inlinedScripts = [];

html = html.replace(scriptRegex, (_, relScriptPath) => {
  const fullScriptPath = path.join(rootDir, relScriptPath);
  if (!fs.existsSync(fullScriptPath)) {
    throw new Error(`Aborting build: referenced script not found: ${relScriptPath}`);
  }
  const scriptCode = fs.readFileSync(fullScriptPath, 'utf8').replace(/<\/script>/gi, '<\\/script>');
  inlinedScripts.push(relScriptPath);
  return `<script>\n${scriptCode}\n</script>`;
});

if (inlinedScripts.length === 0) {
  throw new Error('Aborting build: no local js/*.js scripts were found to inline');
}

fs.writeFileSync(outputPath, html, 'utf8');
const outSizeKB = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(
  `[build:single] Generated phet_chemistry_all_42_sims.html (${outSizeKB} KB) | inlined ${inlinedScripts.length} scripts | .workspace-overlay z-index=${zMatch[1]}`
);
