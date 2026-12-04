#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyTextureImportTiers, loadTextureImportTiers } from './apply_texture_import_tiers.mjs';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { quality, plates } = loadTextureImportTiers();
assert.ok(plates.length >= 60, 'Audited plate list covers major continuous-tone backgrounds');
assert.ok(quality >= 0.85 && quality <= 0.95, 'Quality remains in high-fidelity WebP range');

// Verify zero audited plates are read via .get_image() in any runtime GDScript.
function walkGd(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walkGd(full);
    return entry.name.endsWith('.gd') ? [full] : [];
  });
}
const getImageScripts = [
  ...walkGd(path.join(project, 'scripts')),
  ...walkGd(path.join(project, 'campuses/future_learning_center/scripts')),
].map(file => ({ file: path.relative(project, file), text: fs.readFileSync(file, 'utf8') }))
 .filter(item => item.text.includes('.get_image('));

for (const plate of plates) {
  const base = path.basename(plate);
  for (const script of getImageScripts) {
    assert.ok(!script.text.includes(plate) && !script.text.includes(base),
      `Lossy WebP tier must never include .get_image() texture ${plate} (referenced in ${script.file})`);
  }
}

// Verify idempotent sidecar creation/updating in an isolated temp directory.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '755-tex-tiers-'));
try {
  const rel = 'assets/rpg/interiors/test_plate.png';
  const cfgPath = path.join(tmp, 'tiers.json');
  fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
  fs.writeFileSync(path.join(tmp, rel), Buffer.from('stub-png'));
  fs.writeFileSync(cfgPath, JSON.stringify({
    schema: '755-texture-import-tiers-v1',
    policy: { defaultLossyQuality: 0.88 },
    webpLossyPlates: [rel],
  }));
  const first = applyTextureImportTiers(tmp, { configPath: cfgPath });
  assert.equal(first.updated, 1);
  const second = applyTextureImportTiers(tmp, { configPath: cfgPath });
  assert.equal(second.updated, 0);
  assert.equal(second.unchanged, 1);
  const checked = applyTextureImportTiers(tmp, { checkOnly: true, configPath: cfgPath });
  assert.equal(checked.unchanged, 1);
  // Existing lossless sidecar transitions cleanly to mode=1 without dropping other keys.
  fs.writeFileSync(path.join(tmp, rel + '.import'), '[remap]\nimporter="texture"\n[deps]\nsource_file="res://x"\n[params]\ncompress/mode=0\ncompress/lossy_quality=0.7\nmipmaps/generate=false\n');
  const upgraded = applyTextureImportTiers(tmp, { configPath: cfgPath });
  assert.equal(upgraded.updated, 1);
  const txt = fs.readFileSync(path.join(tmp, rel + '.import'), 'utf8');
  assert.match(txt, /compress\/mode=1/);
  assert.match(txt, /compress\/lossy_quality=0\.88/);
  assert.match(txt, /mipmaps\/generate=false/);
  // Reject pixel-art / sprite paths cleanly.
  const badCfg = path.join(tmp, 'bad.json');
  fs.writeFileSync(badCfg, JSON.stringify({
    schema: '755-texture-import-tiers-v1',
    policy: { defaultLossyQuality: 0.88 },
    webpLossyPlates: ['assets/rpg/player/player_down.png'],
  }));
  assert.throws(() => loadTextureImportTiers(badCfg), /cannot enter lossy WebP tier/);
  console.log(JSON.stringify({ passed: true, auditedPlates: plates.length, quality, checkedGetImageScripts: getImageScripts.length }));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
