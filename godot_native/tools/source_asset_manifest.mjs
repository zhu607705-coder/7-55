import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

export function assetManifestText(inventory, sourceCommit, sourceDirty) {
  return JSON.stringify({sourceCommit, sourceDirty, ...inventory}, null, 2) + '\n';
}

export function currentAssetManifest(root, inventory) {
  const git = args => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
  return assetManifestText(inventory, git(['rev-parse', 'HEAD']),
    Boolean(git(['status', '--porcelain', '--untracked-files=all', '--', 'src/assets'])));
}

export function verifyAssetManifest(root) {
  const native = path.join(root, 'godot_native');
  const inventory = JSON.parse(fs.readFileSync(path.join(native, 'tools/source_asset_inventory.json'), 'utf8'));
  const actual = fs.readFileSync(path.join(native, 'data/asset_manifest.json'), 'utf8');
  if (actual !== currentAssetManifest(root, inventory)) throw Error('Stale native asset manifest: run native:sync');
}
