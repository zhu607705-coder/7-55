import {currentAssetManifest} from './source_asset_manifest.mjs';
import {acquireNativeWorkspaceLock} from './native_validation_lock.mjs';
import {applyTextRevisions, readTextRevisions} from './apply-zh-text-revisions.mjs';
import { stripTypeScriptTypes } from 'node:module';import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
const root=path.resolve(import.meta.dirname,'../..');const dest=path.join(root,'godot_native');
const releaseWorkspaceLock=acquireNativeWorkspaceLock(dest,'source synchronization');

function readIfPresent(file) {
 try { return fs.readFileSync(file); }
 catch (error) {
  if (error.code !== 'ENOENT') throw error;
  return null;
 }
}

function writeIfChanged(file, value) {
 const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
 const existing = readIfPresent(file);
 if (!existing || !bytes.equals(existing)) {
  fs.writeFileSync(file, bytes);
 }
}

function* walkFiles(directory) {
 for (const entry of fs.readdirSync(directory, {withFileTypes:true})) {
  const file = path.join(directory, entry.name);
  if (entry.isDirectory()) yield* walkFiles(file);
  else yield file;
 }
}

function fileStat(file) {
 return fs.statSync(file, {throwIfNoEntry:false});
}

function stamp(stat) {
 // ctime and inode catch backdated edits and file replacement; mtime alone
 // is not proof that a copy on disk still matches its source.
 return stat && [stat.size, stat.mtimeMs, stat.ctimeMs, stat.dev, stat.ino].join(':');
}

function readCache(file) {
 const bytes = readIfPresent(file);
 if (!bytes) return {};
 try {
  const cache = JSON.parse(bytes);
  return cache?.version === 1 ? cache : {};
 } catch (error) {
  if (!(error instanceof SyntaxError)) throw error;
  return {};
 }
}

function synchronizeSourceData() {
 const source = path.join(root, 'src/data');
 const output = path.join(dest, 'data/source');
 const {revisions} = readTextRevisions(root);
 const revised = new Map();
 for (const [file, entries] of Map.groupBy(revisions, entry => entry.sourceFile)) {
  if (file !== path.basename(file) || !file.endsWith('.json')) throw Error(`Invalid source content filename: ${file}`);
  const original = JSON.parse(fs.readFileSync(path.join(source, file), 'utf8'));
  revised.set(file, JSON.stringify(applyTextRevisions(original, entries, file), null, 2) + '\n');
 }
 for (const file of walkFiles(source)) {
  if (!file.endsWith('.json')) continue;
  const relative = path.relative(source, file);
  const target = path.join(output, relative);
  fs.mkdirSync(path.dirname(target), {recursive:true});
  writeIfChanged(target, revised.get(relative) ?? fs.readFileSync(file));
 }
 return {files:revised.size, replacements:revisions.length};
}

function synchronizeAssets(previous) {
 const source = path.join(root, 'src/assets');
 const entries = {};
 const assets = [];
 for (const file of walkFiles(source)) {
  const resourcePath = 'assets/' + path.relative(source, file).split(path.sep).join('/');
  const target = path.join(dest, resourcePath);
  const sourceStat = fs.statSync(file);
  const targetStat = fileStat(target);
  const sourceStamp = stamp(sourceStat);
  let targetStamp = stamp(targetStat);
  const record = previous?.[resourcePath];
  let sha256;
  if (record?.source === sourceStamp && targetStat?.isFile() && record.target === targetStamp &&
      /^[0-9a-f]{64}$/.test(record.sha256)) {
   sha256 = record.sha256;
  } else {
   const bytes = fs.readFileSync(file);
   // On a cold cache, identical size and a fresh timestamp are only a
   // candidate match. Confirm the bytes before trusting an existing output.
   if (!(targetStat?.isFile() && targetStat.size === sourceStat.size &&
       targetStat.mtimeMs >= sourceStat.mtimeMs && bytes.equals(fs.readFileSync(target)))) {
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.copyFileSync(file, target);
    targetStamp = stamp(fs.statSync(target));
   }
   sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  }
  entries[resourcePath] = {source:sourceStamp, target:targetStamp, sha256};
  assets.push({path:resourcePath, bytes:sourceStat.size, sha256});
 }
 return {assets, entries};
}

async function synchronizePanorama(sourceSha256, previous) {
 const generator = path.join(import.meta.dirname, 'build_panorama_tiles.mjs');
 const manifestPath = 'data/native/campus-loop-panorama-tiles.json';
 // Output PNG encoding depends on both the generator and the zlib version.
 const input = [sourceSha256, stamp(fs.statSync(generator)), process.versions.zlib].join(':');
 if (previous?.input === input && previous.outputs?.[manifestPath] &&
     Object.entries(previous.outputs).every(([file, identity]) => stamp(fileStat(path.join(dest, file))) === identity)) {
  return previous;
 }
 await import('./build_panorama_tiles.mjs');
 const manifest = JSON.parse(fs.readFileSync(path.join(dest, manifestPath), 'utf8'));
 const paths = [manifestPath, ...manifest.tiles.map(tile => tile.path.slice('res://'.length))];
 return {input, outputs:Object.fromEntries(paths.map(file => [file, stamp(fs.statSync(path.join(dest, file)))]))};
}

const {DEFAULT_PHONE_HOME_APP_ORDER} = await import('data:text/javascript;base64,' + Buffer.from(
 stripTypeScriptTypes(fs.readFileSync(path.join(root,'src/core/PhoneHomeApps.ts'),'utf8'), {mode:'transform'})
).toString('base64'));
function synchronizeInitialState() {
 const src=fs.readFileSync(path.join(root,'src/core/GameState.ts'),'utf8');
 const body=src.split('export function createInitialGameState(): GameState {')[1].split('\nexport function createGameStore')[0];
 const initial=vm.runInNewContext('(function(){'+body+')()', {DEFAULT_PHONE_HOME_APP_ORDER});
 fs.mkdirSync(path.join(dest,'data'),{recursive:true});
 writeIfChanged(path.join(dest,'data/initial_state.json'),JSON.stringify(initial,null,2)+'\n');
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
fs.mkdirSync(path.dirname(wordTarget),{recursive:true});writeIfChanged(wordTarget,wordBytes);
if(process.argv.includes('--prologue-words-only')){
 console.log('Synchronized prologue word JSON only; no media or other source fixtures changed.');process.exit(0);
}
synchronizeInitialState();
console.log('Applied native Chinese display revisions:', synchronizeSourceData());
const cachePath = path.join(dest, '.validation/source-sync.json');
const cache = readCache(cachePath);
const {assets, entries} = synchronizeAssets(cache.assets);
const inventory = {assetCount:assets.length,totalBytes:assets.reduce((a,b)=>a+b.bytes,0),assets};
writeIfChanged(path.join(dest,'tools/source_asset_inventory.json'),JSON.stringify(inventory,null,2)+'\n');
writeIfChanged(path.join(dest,'data/asset_manifest.json'),currentAssetManifest(root,inventory));
console.log('Synchronized initial state, JSON and '+assets.length+' source assets.');

const itemModule=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(fs.readFileSync(path.join(root,'src/data/itemCatalog.ts'),'utf8'),{mode:'transform'})).toString('base64'));
writeIfChanged(path.join(dest,'data/native/item_catalog.json'),JSON.stringify(itemModule.ITEM_CATALOG,null,2)+'\n');
// The full source sync deterministically creates portable GPU-sized tiles.
// Prologue-only early exits above intentionally never generate other assets.
const panorama = await synchronizePanorama(entries['assets/rpg/campus/zijingang_campus_loop_panorama.png'].sha256, cache.panorama);
writeIfChanged(cachePath, JSON.stringify({version:1, assets:entries, panorama}) + '\n');

releaseWorkspaceLock();
