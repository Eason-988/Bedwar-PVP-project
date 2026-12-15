#!/usr/bin/env node
/*
 * build.mjs - zero-dependency assembler for Voxel Bed Wars.
 *
 * Reads src/index.template.html. Any line that is exactly
 *   @include-dir:<path>
 * is replaced with the contents of src/<path>, concatenating every file in
 * that directory in natural filename order (01-, 02-, ...).
 * The result is written to dist/index.html.
 *
 * Usage:
 *   node scripts/build.mjs           build dist/index.html
 *   node scripts/build.mjs --check   validate the source tree, write nothing
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, cpSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
const TEMPLATE = join(SRC, 'index.template.html');
const CHECK = process.argv.includes('--check');

function listParts(dir) {
  const abs = join(SRC, dir);
  if (!existsSync(abs)) throw new Error(`Include directory does not exist: src/${dir}`);
  const files = [];
  const walk = (d) => {
    for (const name of readdirSync(d).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(abs);
  if (!files.length) throw new Error(`Include directory is empty: src/${dir}`);
  return files;
}

function expand(text, depth = 0, seen = new Set()) {
  if (depth > 8) throw new Error('Include nesting is too deep (possible cycle)');
  // A fresh regex per call: a shared global regex would corrupt its own
  // lastIndex while nested replaces run inside the replacer.
  const marker = /^[ \t]*@include-dir:([A-Za-z0-9._/-]+)[ \t]*(?:\r?\n|$)/gm;
  return text.replace(marker, (_, dir) => {
    if (seen.has(dir)) throw new Error(`Include cycle detected at: ${dir}`);
    const nextSeen = new Set(seen).add(dir);
    // Every part file already ends with its separator newline, so the parts
    // are concatenated with no extra glue.
    return listParts(dir)
      .map((file) => expand(readFileSync(file, 'utf8'), depth + 1, nextSeen))
      .join('');
  });
}

const template = readFileSync(TEMPLATE, 'utf8');
const output = expand(template);

if (!output.includes('<!DOCTYPE html>')) throw new Error('Template is missing <!DOCTYPE html>');
if (/@include-dir:/.test(output)) throw new Error('Unresolved @include-dir marker left in output');

if (CHECK) {
  console.log('Source tree OK - all includes resolve.');
  process.exit(0);
}

mkdirSync(DIST, { recursive: true });
writeFileSync(join(DIST, 'index.html'), output, 'utf8');

// Copy optional static assets (favicon etc.) if the folder exists.
const pub = join(SRC, 'public');
if (existsSync(pub)) cpSync(pub, DIST, { recursive: true });

const kb = (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1);
console.log(`Built dist/index.html (${kb} KB) from src/`);
