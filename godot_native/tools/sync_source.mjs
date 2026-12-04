import {currentAssetManifest} from './source_asset_manifest.mjs';
import {acquireNativeWorkspaceLock} from './native_validation_lock.mjs';
import {synchronizeSourceTextRevisions} from './apply-zh-text-revisions.mjs';
import { stripTypeScriptTypes } from 'node:module';import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
const root=path.resolve(import.meta.dirname,'../..');const dest=path.join(root,'godot_native');
const releaseWorkspaceLock=acquireNativeWorkspaceLock(dest,'source synchronization');
const {DEFAULT_PHONE_HOME_APP_ORDER} = await import('data:text/javascript;base64,' + Buffer.from(
 stripTypeScriptTypes(fs.readFileSync(path.join(root,'src/core/PhoneHomeApps.ts'),'utf8'), {mode:'transform'})
).toString('base64'));
function synchronizeInitialState() {
 const src=fs.readFileSync(path.join(root,'src/core/GameState.ts'),'utf8');
 const body=src.split('export function createInitialGameState(): GameState {')[1].split('\nexport function createGameStore')[0];
 const initial=vm.runInNewContext('(function(){'+body+')()', {DEFAULT_PHONE_HOME_APP_ORDER});
 fs.mkdirSync(path.join(dest,'data'),{recursive:true});
 fs.writeFileSync(path.join(dest,'data/initial_state.json'),JSON.stringify(initial,null,2)+'\n');
}
// Schema-only updates must not overwrite curated native artwork or generated media.
if(process.argv.includes('--initial-state-only')) {
 synchronizeInitialState();
 releaseWorkspaceLock();
 console.log('Synchronized initial state only; no words, assets or media changed.');
 process.exit(0);
}
// The Web JSON is the sole authored clue text. Native reads a build-time copy.
const wordSource=path.join(root,'src/data/prologue-interception.content.json');
const wordTarget=path.join(dest,'data/native/prologue-interception.content.json');
const wordBytes=fs.readFileSync(wordSource);
if(process.argv.includes('--check-prologue-words')){
 if(!fs.existsSync(wordTarget)||!wordBytes.equals(fs.readFileSync(wordTarget)))throw Error('Native prologue words differ from the authored Web JSON');
 console.log('Prologue word source copy matches exactly.');process.exit(0);
}
fs.mkdirSync(path.dirname(wordTarget),{recursive:true});fs.writeFileSync(wordTarget,wordBytes);
if(process.argv.includes('--prologue-words-only')){
 console.log('Synchronized prologue word JSON only; no media or other source fixtures changed.');process.exit(0);
}
synchronizeInitialState();
fs.mkdirSync(path.join(dest,'data/source'),{recursive:true});
fs.cpSync(path.join(root,'src/data'),path.join(dest,'data/source'),{recursive:true,filter:(s)=>fs.statSync(s).isDirectory()||s.endsWith('.json')});
console.log('Applied native Chinese display revisions:', synchronizeSourceTextRevisions(root));
fs.cpSync(path.join(root,'src/assets'),path.join(dest,'assets'),{recursive:true});
const sourceAssets = path.join(root, 'src/assets');
const assets = [];
function walkAssets(directory) {
 for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
  const file = path.join(directory, entry.name);
  if (entry.isDirectory()) {
   walkAssets(file);
   continue;
  }
  const bytes = fs.readFileSync(file);
  const resourcePath = path.relative(sourceAssets, file).split(path.sep).join('/');
  assets.push({ path: `assets/${resourcePath}`, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
 }
}
walkAssets(sourceAssets);
const inventory = {assetCount:assets.length,totalBytes:assets.reduce((a,b)=>a+b.bytes,0),assets};
fs.writeFileSync(path.join(dest,'tools/source_asset_inventory.json'),JSON.stringify(inventory,null,2)+'\n');
fs.writeFileSync(path.join(dest,'data/asset_manifest.json'),currentAssetManifest(root,inventory));
console.log('Synchronized initial state, JSON and '+assets.length+' source assets.');

const itemModule=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(fs.readFileSync(path.join(root,'src/data/itemCatalog.ts'),'utf8'),{mode:'transform'})).toString('base64'));
fs.mkdirSync(path.join(dest,'data/native'),{recursive:true});fs.writeFileSync(path.join(dest,'data/native/item_catalog.json'),JSON.stringify(itemModule.ITEM_CATALOG,null,2)+'\n');
// The full source sync deterministically creates portable GPU-sized tiles.
// Prologue-only early exits above intentionally never generate other assets.
await import('./build_panorama_tiles.mjs');

releaseWorkspaceLock();
