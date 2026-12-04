#!/usr/bin/env node
// Applies audited WebP lossy .ctex import settings (compress/mode=1) to large
// continuous-tone background plates before Godot import/export while leaving
// all original PNG sources and pixel-art/UI/sprite/.get_image() textures untouched.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultConfigPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'texture_import_tiers.json');
const forbiddenSegments = [
  '/sprites/', '/player/', '/npcs/', '/portraits/', '/ui/', '/phone_icons/',
  '/bonsai/', '/chapter4-755/base/', '/chapter4-755/states/', '/objects/', '/puzzles/',
];

export function loadTextureImportTiers(configPath = defaultConfigPath) {
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  if (config.schema !== '755-texture-import-tiers-v1') throw new Error('Invalid texture import tiers schema');
  const quality = Number(config.policy?.defaultLossyQuality);
  if (!Number.isFinite(quality) || quality < 0.85 || quality > 0.95) {
    throw new Error(`Lossy WebP quality out of audited range [0.85, 0.95]: ${quality}`);
  }
  const seen = new Set();
  const plates = [];
  for (const rel of config.webpLossyPlates || []) {
    if (typeof rel !== 'string' || !rel.endsWith('.png') || rel.startsWith('/') || rel.includes('..') || rel.includes('\\')) {
      throw new Error(`Invalid texture tier path: ${rel}`);
    }
    if (seen.has(rel)) throw new Error(`Duplicate texture tier entry: ${rel}`);
    if (forbiddenSegments.some(seg => `/${rel}`.includes(seg))) {
      throw new Error(`Pixel-art/sprite/UI/get_image path cannot enter lossy WebP tier: ${rel}`);
    }
    seen.add(rel);
    plates.push(rel);
  }
  return { quality, plates, config };
}

function updateSidecarContent(existing, quality) {
  const qLine = `compress/lossy_quality=${quality.toFixed(2)}`;
  if (!existing) {
    return `[remap]\n\nimporter="texture"\ntype="CompressedTexture2D"\n\n[params]\n\ncompress/mode=1\n${qLine}\n`;
  }
  const lines = existing.split(/\r?\n/);
  let inParams = false;
  let foundParams = false;
  let wroteMode = false;
  let wroteQuality = false;
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\[[^\]]+\]\s*$/.test(line)) {
      if (inParams) {
        if (!wroteMode) out.push('compress/mode=1');
        if (!wroteQuality) out.push(qLine);
      }
      inParams = line.trim() === '[params]';
      if (inParams) foundParams = true;
      out.push(line);
      continue;
    }
    if (inParams && /^\s*compress\/mode\s*=/.test(line)) {
      out.push('compress/mode=1');
      wroteMode = true;
      continue;
    }
    if (inParams && /^\s*compress\/lossy_quality\s*=/.test(line)) {
      out.push(qLine);
      wroteQuality = true;
      continue;
    }
    out.push(line);
  }
  if (inParams) {
    if (!wroteMode) out.push('compress/mode=1');
    if (!wroteQuality) out.push(qLine);
  } else if (!foundParams) {
    out.push('', '[params]', '', 'compress/mode=1', qLine);
  }
  return out.join('\n').replace(/\n*$/, '\n');
}

export function applyTextureImportTiers(projectDir, { checkOnly = false, configPath = defaultConfigPath } = {}) {
  const project = path.resolve(projectDir);
  const { quality, plates } = loadTextureImportTiers(configPath);
  let updated = 0;
  let unchanged = 0;
  let missingSources = [];
  for (const rel of plates) {
    const src = path.join(project, rel);
    if (!fs.existsSync(src)) {
      missingSources.push(rel);
      continue;
    }
    const sidecar = src + '.import';
    const existing = fs.existsSync(sidecar) ? fs.readFileSync(sidecar, 'utf8') : null;
    const next = updateSidecarContent(existing, quality);
    if (existing === next) {
      unchanged++;
    } else {
      if (checkOnly) throw new Error(`Texture import tier not applied: ${rel}.import`);
      fs.writeFileSync(sidecar, next, 'utf8');
      updated++;
    }
  }
  if (missingSources.length) {
    throw new Error(`Texture import tier missing ${missingSources.length} source PNG(s): ${missingSources.slice(0, 5).join(', ')}`);
  }
  return { total: plates.length, quality, updated, unchanged, checkOnly };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const checkOnly = process.argv.includes('--check');
  const summary = applyTextureImportTiers(project, { checkOnly });
  console.log(JSON.stringify(summary));
}
