#!/usr/bin/env node
// Reusable Wave 1-6 term merger for Yihui Atlas v4.0.
// Preserves the base 160 terms in exact original order & fields, then appends
// data/v4/*.json slices in deterministic wave order with strict slug uniqueness assertions.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const TERMS_PATH = path.join(PROJECT_ROOT, 'data', 'terms.json');
const V4_DIR = path.join(PROJECT_ROOT, 'data', 'v4');

// Canonical order for landed v4 slices; any newer wave files in data/v4/
// not listed here are automatically appended in numeric wave order (w3, w4, ...),
// then lexicographical order.
const ORDERED_V4_FILES = [
  'w1_color_a.json',
  'w1_color_b.json',
  'w1_material_a.json',
  'w1_mat_comp.json',
  'w2_artcraft_a.json',
  'w2_artcraft_b.json',
  'w2_animation_a.json',
  'w2_anim_comp.json',
];

function compareV4FileNames(a, b) {
  const ma = /^w(\d+)_/.exec(a);
  const mb = /^w(\d+)_/.exec(b);
  if (ma && mb) {
    const wa = Number(ma[1]);
    const wb = Number(mb[1]);
    if (wa !== wb) return wa - wb;
  } else if (ma) {
    return -1;
  } else if (mb) {
    return 1;
  }
  return a.localeCompare(b);
}

const EXPECTED_BASE_COUNT = 160;

function readJsonArray(filePath) {
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(raw)) {
    throw new Error(`Expected JSON array in ${filePath}`);
  }
  return raw;
}

function discoverV4Files() {
  if (!fs.existsSync(V4_DIR)) {
    throw new Error(`Missing v4 directory: ${V4_DIR}`);
  }
  const onDisk = fs
    .readdirSync(V4_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort(compareV4FileNames);

  const onDiskSet = new Set(onDisk);
  const ordered = [];
  for (const name of ORDERED_V4_FILES) {
    if (onDiskSet.has(name)) {
      ordered.push(name);
      onDiskSet.delete(name);
    }
  }
  for (const remaining of onDisk) {
    if (onDiskSet.has(remaining)) {
      ordered.push(remaining);
    }
  }
  return ordered;
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const v4Files = discoverV4Files();

  // 1. Load all v4 slices and validate internal uniqueness first
  const v4Terms = [];
  const v4SlugSource = new Map();
  const sliceCounts = [];

  for (const fileName of v4Files) {
    const filePath = path.join(V4_DIR, fileName);
    const items = readJsonArray(filePath);
    for (const item of items) {
      if (!item || typeof item.slug !== 'string' || !item.slug.trim()) {
        throw new Error(`Invalid or missing slug in ${fileName}`);
      }
      if (v4SlugSource.has(item.slug)) {
        throw new Error(
          `Duplicate v4 slug "${item.slug}" in ${fileName} (already defined in ${v4SlugSource.get(item.slug)})`
        );
      }
      v4SlugSource.set(item.slug, fileName);
      v4Terms.push(item);
    }
    sliceCounts.push({ fileName, count: items.length });
  }

  // 2. Load current data/terms.json and isolate untouched base 160 terms (idempotent across reruns)
  const existingTerms = readJsonArray(TERMS_PATH);
  const baseTerms = existingTerms.filter((t) => t && !v4SlugSource.has(t.slug));

  if (baseTerms.length !== EXPECTED_BASE_COUNT) {
    throw new Error(
      `Expected ${EXPECTED_BASE_COUNT} base terms, found ${baseTerms.length}. Refusing to overwrite data/terms.json.`
    );
  }

  // Verify the base 160 terms still sit at indices 0..159 in exact order
  for (let i = 0; i < EXPECTED_BASE_COUNT; i++) {
    if (existingTerms[i]?.slug !== baseTerms[i]?.slug) {
      throw new Error(
        `Base term order mismatch at index ${i}: expected "${baseTerms[i]?.slug}", found "${existingTerms[i]?.slug}"`
      );
    }
  }

  // Verify zero collisions between base terms and v4 terms, and total uniqueness
  const seen = new Set();
  for (const term of baseTerms) {
    if (!term || typeof term.slug !== 'string' || !term.slug.trim()) {
      throw new Error('Invalid base term slug');
    }
    if (seen.has(term.slug)) {
      throw new Error(`Duplicate base slug "${term.slug}"`);
    }
    seen.add(term.slug);
  }
  for (const term of v4Terms) {
    if (seen.has(term.slug)) {
      throw new Error(
        `Slug collision between base terms and ${v4SlugSource.get(term.slug)}: "${term.slug}"`
      );
    }
    seen.add(term.slug);
  }

  const merged = [...baseTerms, ...v4Terms];
  if (seen.size !== merged.length) {
    throw new Error(`Uniqueness assertion failed: ${seen.size} unique vs ${merged.length} total`);
  }

  if (!dryRun) {
    fs.writeFileSync(TERMS_PATH, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  }

  const breakdown = sliceCounts.map((s) => `${s.fileName}(${s.count})`).join(' + ');
  console.log(
    `${dryRun ? '[DRY-RUN] ' : ''}Merged data/terms.json: base(${baseTerms.length}) + ${breakdown} = ${merged.length} terms (${seen.size}/${merged.length} unique slugs)`
  );
}

main();
