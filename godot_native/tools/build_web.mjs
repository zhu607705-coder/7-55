import { buttonMaterialSource, inlineButtonMaterial, verifyButtonMaterial } from './web_button_material.mjs';
import {verifyAssetManifest} from './source_asset_manifest.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readPack } from './partition_web_pack.mjs';
import { createContentDelivery, verifyContentDelivery, fileSha256, CONTENT_PACK_LIMIT } from './web_content_delivery.mjs';
import { campusPayloadIdentity, assertStoryOnlyPackEntries, assertTokenizedWebScripts, isFlcRuntimePath, FLC_REFERENCE_ART } from './web_story_content_policy.mjs';
import { createBootChunks, verifyBootChunks } from './web_boot_chunks.mjs';
import { applyWebAudioCompatibility, verifyWebAudioCompatibility } from './web_audio_compat.mjs';
import { prepareWebCompression, verifyWebCompression, listVerifiedCompressedFiles } from './web_precompress.mjs';
import { bootTypographySources, installBootTypography, verifyBootTypography } from './web_boot_typography.mjs';
import { applyTextureImportTiers } from './apply_texture_import_tiers.mjs';
import { startValidationProcess } from './managed_validation_process.mjs';

// This builds the independent Godot project. The retained Vite/React build is
// deliberately not an input, fallback, or output of this command.
const root = path.resolve(import.meta.dirname, '../..');
const project = path.join(root, 'godot_native');
const args = process.argv.slice(2);
const godot = process.env.GODOT_BIN || 'godot';
const version = '4.7.1.stable.official';
const preset = 'Web production';
const output = path.resolve(args.find(value => value.startsWith('--output='))?.slice(9) || path.join(project, 'exports/web-release'));
const verifyOnly = args.includes('--verify-only');
const prepareFixtures = args.includes('--prepare-controller-fixtures');
if (prepareFixtures && verifyOnly) throw Error('Controller fixtures require a fresh completed export');
let fixtureProcess, fixtureOverlapStartedAt, buildCancelled = false;
const cancelFixture = () => { buildCancelled = true; fixtureProcess?.stop('Web build cancelled'); };
if (prepareFixtures) { process.once('SIGINT', cancelFixture); process.once('SIGTERM', cancelFixture); }
const monolithic = args.includes('--monolithic');
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const relative = file => path.relative(project, file).split(path.sep).join('/');
const limits = { siteBytes: 950_000_000, packBytes: 800_000_000, wasmBytes: 70_000_000, deferredPackBytes: CONTENT_PACK_LIMIT };
const deliveryTools = ['tools/web_button_material.mjs', 'tools/build_web.mjs', 'tools/managed_validation_process.mjs', 'tools/build_panorama_tiles.mjs', 'tools/apply_texture_import_tiers.mjs', 'tools/texture_import_tiers.json', 'tools/convert_media.sh', 'tools/media_conversion_cache.cjs', 'tools/resource_import_cache.mjs', 'tools/plan_web_content.mjs', 'tools/partition_web_pack.mjs', 'tools/partition_web_pack.gd', 'tools/web_content_delivery.mjs', 'tools/web_prefetch_plan.json', 'tools/web_content_chunks.mjs', 'tools/web_content_packing.mjs', 'tools/web_story_content_policy.mjs', 'tools/web_boot_chunks.mjs', 'tools/web_audio_compat.mjs', 'tools/web_boot_typography.mjs', 'tools/web_precompress.mjs', 'tools/serve_web.mjs'];
const bootArtSource = 'web/boot_art/morning_room.webp';
const bootArtPlaceholder = '__755_BOOT_ART_MORNING_ROOM__';
const bootArtPortraitSource = 'web/boot_art/morning_room_portrait.webp';
const bootArtPortraitPlaceholder = '__755_BOOT_ART_MORNING_ROOM_PORTRAIT__';
const stagePreviewDirectory = 'liangzhu-trailer';
const stagePreviewFiles = ['index.html', 'poster.jpg', 'voiced.mp4', 'score.mp4'];
const browserSources = [...stagePreviewFiles.map(file => `web/${stagePreviewDirectory}/${file}`), buttonMaterialSource, 'web/index.html', 'web/player-account.js', 'web/cloud-saves.js', 'web/content_loader.js', 'web/scene_orientation.js', 'web/boot_intro.js', 'web/boot_art/.gdignore', bootArtSource, bootArtPortraitSource, ...bootTypographySources];
const appManifest = 'web/game-app.json';
const appIcons = ['game-icon-192.png', 'game-icon-512.png'];
browserSources.push(appManifest, ...appIcons.map(file => 'web/boot_art/' + file));
const campusLocationAtlasTool = 'tools/build_campus_location_atlas.mjs';
deliveryTools.push(campusLocationAtlasTool, 'tools/source_asset_manifest.mjs', 'tools/source_asset_inventory.json');
// Exports are hosting artifacts, not editor resources. Git ignores do not stop
// Godot's resource scanner from creating sidecars inside immutable site output.
// Establish the parent boundary before the editor/import/export process runs.
if (!verifyOnly) {
  const exportRoot = path.join(project, 'exports');
  const ignore = path.join(exportRoot, '.gdignore');
  fs.mkdirSync(exportRoot, { recursive: true });
  if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '# Browser/build outputs are not Godot project resources.\n');
  if (!fs.lstatSync(ignore).isFile() || fs.lstatSync(ignore).isSymbolicLink()) throw new Error('Export resource-scan boundary must be a regular .gdignore file');
}
// The full plate stays a source/pixel oracle. Production uses lossless tiles
// without uploading a 13668-wide texture or shipping the same pixels twice.
const oversizedPanorama = 'assets/rpg/campus/zijingang_campus_loop_panorama.png';
const excludedPrefixes = ['addons/RodinBridge/', 'docs/', 'tests/', 'tools/', 'verification/', 'exports/', 'web/', '.screenshots/', 'examples/', 'samples/', 'assets/rpg/campus/source/', 'assets/rpg/interiors/source/', 'assets/rpg/optimized/'];
// The layered campus and the runtime WebP library covers already own these
// views. These paths remain editable source assets and native references.
const webReferencePrefixes = ['assets/rpg/landmarks/', 'assets/rpg/campus/weather/', 'assets/rpg/campus/sectors/', 'assets/rpg/campus/water/'];
const librarySourceCoverPrefix = 'assets/phone/library-search/';
const librarySourceCoverGlob = `${librarySourceCoverPrefix}three_minute_*.png`;
function webReferenceArt(name) {
  return webReferencePrefixes.some(prefix => name.startsWith(prefix)) || /^assets\/phone\/library-search\/three_minute_[a-z_]+\.png(?:\.import)?$/.test(name);
}
const excludedSuffixes = ['.mp4', '.md', '.log', '.blend', '.blend1', '.py', '.ts', '.mjs'];
// Historical UI-laboratory faces remain editable source references. Active
// phone, world and theater text now use the same project pixel family.
const retiredUiFonts = ['CampusUISans-Regular.otf', 'SelectedSans-Bold.otf', 'SelectedCoverage-Bold.otf', 'SelectedBoutique-Regular.ttf'];
function excluded(name) {
  name = name.replace(/^res:\/\//, '');
  return webReferenceArt(name) || (name.startsWith('campuses/') && !isFlcRuntimePath(name)) || excludedPrefixes.some(prefix => name.startsWith(prefix)) || excludedSuffixes.some(suffix => name.endsWith(suffix)) || name === 'scenes/library_stamp_review.tscn' || retiredUiFonts.some(file => name === `ui_assets/fonts/${file}` || name === `ui_assets/fonts/${file}.import` || name.startsWith(`.godot/imported/${file}-`));
}
function run(command, commandArgs, capture = false, environment = process.env) {
  const result = spawnSync(command, commandArgs, { cwd: root, env: environment, encoding: 'utf8', stdio: capture ? 'pipe' : 'inherit', maxBuffer: 16 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error(`${command} failed (${result.status}): ${result.error || result.stderr || ''}`);
  return capture ? result.stdout.trim() : '';
}
function runGodot(stage, commandArgs) {
  const logs = path.join(project, 'exports/verification/godot-web-build');
  fs.mkdirSync(logs, { recursive: true });
  const filename = path.join(logs, `${new Date().toISOString().replace(/[:.]/g, '-')}-${stage}.log`);
  const result = spawnSync(godot, ['--quiet', ...commandArgs], { cwd: root, encoding: 'utf8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 });
  const log = `${result.stdout || ''}\n${result.stderr || ''}`;
  fs.writeFileSync(filename, log);
  const errors = log.split('\n').filter(line => /^\s*(?:SCRIPT ERROR|ERROR):/.test(line));
  console.log(`Godot ${stage}: ${result.status === 0 && !errors.length ? 'PASS' : 'FAIL'}; full log ${filename}`);
  if (result.error || result.status !== 0 || errors.length) throw new Error(`Godot ${stage} failed (${result.status}): ${result.error || errors.slice(0, 12).join('\n') || log.slice(-4000)}`);
}
function bindScript(name) {
  const filename = path.join(output, 'index.html');
  const html = fs.readFileSync(filename, 'utf8');
  let references = 0;
  const pattern = new RegExp(`(<script\\b[^>]*\\bsrc=["'])${name.replaceAll('.', '\\.')}(?:\\?v=[a-f0-9]+)?(["'])`, 'g');
  const bound = html.replace(pattern, (_, prefix, quote) => {
    references++;
    return `${prefix}${name}?v=${fileSha256(path.join(output, name))}${quote}`;
  });
  if (references !== 1) throw new Error(`Expected exactly one local ${name} script in exported HTML`);
  fs.writeFileSync(filename, bound);
}
function inlineBootPresentation() {
  const filename = path.join(output, 'index.html');
  const source = fs.readFileSync(path.join(project, 'web/boot_intro.js'), 'utf8');
  // Preserve exact source bytes and execution order without a separate network
  // request before the engine script. HTML must never terminate this body early.
  if (/<\/script[\s/>]/i.test(source)) throw new Error('Boot presentation contains an unsafe HTML script terminator');
  const html = fs.readFileSync(filename, 'utf8');
  const tag = '<script src="boot-intro.js"></script>';
  if (html.split(tag).length !== 2) throw new Error('Expected one boot presentation placeholder');
  fs.writeFileSync(filename, html.replace(tag, () => `<script id="boot-intro" data-source-sha256="${sha256(source)}">${source}</script>`));
}
function usesExternalBootArt() {
  return fs.readFileSync(path.join(project, 'web/index.html'), 'utf8').includes(bootArtPlaceholder);
}
function bootPresentationAssets() {
  if (!usesExternalBootArt()) return [];
  const htmlSource = fs.readFileSync(path.join(project, 'web/index.html'), 'utf8');
  const specs = [{ source: bootArtSource, placeholder: bootArtPlaceholder, stem: 'morning_room' }];
  if (htmlSource.includes(bootArtPortraitPlaceholder)) {
    specs.push({ source: bootArtPortraitSource, placeholder: bootArtPortraitPlaceholder, stem: 'morning_room_portrait' });
  }
  return specs.map(spec => {
    const source = fs.readFileSync(path.join(project, spec.source));
    if (source.length < 12 || source.toString('ascii', 0, 4) !== 'RIFF' || source.toString('ascii', 8, 12) !== 'WEBP') throw new Error(`Morning boot art must be a WebP image: ${spec.source}`);
    const digest = sha256(source);
    const file = `boot-art/${spec.stem}.${digest}.webp`;
    return { source: spec.source, placeholder: spec.placeholder, file, url: file, bytes: source.length, sha256: digest };
  });
}
function copyBootPresentationAssets() {
  const filename = path.join(output, 'index.html');
  let html = fs.readFileSync(filename, 'utf8');
  const assets = bootPresentationAssets();
  if (!assets.length) {
    if (html.includes(bootArtPlaceholder) || html.includes(bootArtPortraitPlaceholder)) throw new Error('Unexpected morning boot art placeholder in pure-code shell');
    return;
  }
  for (const asset of assets) {
    if (html.split(asset.placeholder).length !== 2) throw new Error(`Expected one placeholder for ${asset.placeholder}`);
    fs.mkdirSync(path.dirname(path.join(output, asset.file)), { recursive: true });
    fs.copyFileSync(path.join(project, asset.source), path.join(output, asset.file));
    html = html.replace(asset.placeholder, () => asset.url);
  }
  fs.writeFileSync(filename, html);
}
function verifyBootPresentationAssets(html) {
  const assets = bootPresentationAssets();
  if (html.includes(bootArtPlaceholder) || html.includes(bootArtPortraitPlaceholder)) throw new Error('Unexpanded morning boot art placeholder');
  const references = [...html.matchAll(/[^\s"'<>()[\]{}]*morning_room[^\s"'<>()[\]{}]*\.webp(?:[?#][^\s"'<>()[\]{}]*)?/gi)].map(match => match[0]).sort();
  const actualFiles = walk(path.join(output, 'boot-art')).map(file => path.relative(output, file).split(path.sep).join('/')).sort();
  if (!assets.length) {
    if (references.length !== 0) throw new Error('Pure-code boot shell must not reference morning_room WebP art');
    if (actualFiles.length !== 0) throw new Error('Pure-code boot shell must not ship boot-art files');
    return [];
  }
  const expectedUrls = assets.map(asset => asset.url).sort();
  const expectedFiles = assets.map(asset => asset.file).sort();
  if (JSON.stringify(references) !== JSON.stringify(expectedUrls)) throw new Error('Morning boot art HTML reference must use its exact content-hashed URL');
  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) throw new Error('Missing or unexpected browser-only boot art file');
  for (const asset of assets) {
    const filename = path.join(output, asset.file);
    if (fs.statSync(filename).size !== asset.bytes || fileSha256(filename) !== asset.sha256) throw new Error('Morning boot art differs from its exact source bytes');
  }
  return assets.map(({ placeholder: _placeholder, ...rest }) => rest);
}
function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en')).flatMap(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink is not a reproducible build input: ${relative(file)}`);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
function sourceInventory() {
  const files = ['scripts', 'scenes', 'data', 'assets', 'campuses', 'shaders', 'addons', 'ui_assets'].flatMap(directory => walk(path.join(project, directory)))
    .concat(['project.godot', 'export_presets.cfg', ...browserSources, ...deliveryTools].map(file => path.join(project, file)))
    // Import sidecars and newly generated UIDs can differ between a clean CI
    // checkout and an editor workspace; the exported PCK has its own byte hash.
    .filter(file => !file.endsWith('.import') && !file.endsWith('.uid') && !file.includes('/.DS_Store'));
  const uniqueFiles = [...new Set(files)];
  const inventory = uniqueFiles.filter(file => !excluded(relative(file)) || [...browserSources, ...deliveryTools].includes(relative(file)))
    .map(file => ({ path: relative(file), bytes: fs.statSync(file).size, sha256: sha256(fs.readFileSync(file)) }))
    .sort((a, b) => a.path.localeCompare(b.path, 'en'));
  const excludedFiles = uniqueFiles.filter(file => excluded(relative(file)) && ![...browserSources, ...deliveryTools].includes(relative(file)))
    .map(file => ({ path: relative(file), bytes: fs.statSync(file).size }));
  return { inventory, excludedFiles, digest: sha256(JSON.stringify(inventory)) };
}
function webReferencePaths() {
  const source = path.join(root, 'src');
  return walk(path.join(source, 'assets')).map(file => path.relative(source, file).split(path.sep).join('/')).filter(webReferenceArt);
}
function validatePreset() {
  const text = fs.readFileSync(path.join(project, 'export_presets.cfg'), 'utf8');
  const web = text.split('[preset.2]')[1];
  for (const expected of ['name="Web production"', 'custom_features="755_production,755_web,755_story_only"', 'variant/thread_support=false', 'variant/extensions_support=false', 'html/custom_html_shell="res://web/index.html"', 'progressive_web_app/enabled=false']) {
    if (!web?.includes(expected)) throw new Error(`Web preset contract missing: ${expected}`);
  }
  if (!web.split('\n').find(line => line.startsWith('exclude_filter='))?.includes('campuses/buct*')) throw new Error('Story-only Web preset must exclude research BUCT campuses');
  if (web.split('\n').find(line => line.startsWith('exclude_filter='))?.includes('campuses/*,')) throw new Error('Approved FLC activity must not be stripped by the old blanket campus filter');
  if (!web.split('\n').find(line => line.startsWith('exclude_filter='))?.includes(oversizedPanorama)) throw new Error('Web preset must exclude the oversized source panorama in favor of its lossless tiles');
  if (!/^script_export_mode=[12]\s*$/m.test(web)) throw new Error('Web preset must export binary GDScript tokens');
  const excludeFilter = web.match(/^exclude_filter="([^"]*)"/m)?.[1]?.split(',') ?? [];
  for (const pattern of [...webReferencePrefixes.map(prefix => `${prefix}*`), librarySourceCoverGlob, ...FLC_REFERENCE_ART]) {
    if (!excludeFilter.includes(pattern)) throw new Error(`Web preset must exclude reference-only art: ${pattern}`);
  }
  const projectSettings = fs.readFileSync(path.join(project, 'project.godot'), 'utf8');
  if (!projectSettings.includes('renderer/rendering_method="gl_compatibility"')) throw new Error('Web requires the Compatibility renderer');
  if (!/^general\/default_playback_type\.web=0\s*$/m.test(projectSettings)) throw new Error('The pinned HTTP audio compatibility path requires Stream playback');
  const librarySourceCovers = webReferencePaths().filter(file => file.startsWith(librarySourceCoverPrefix));
  const runtimeDirs = ['scripts', 'scenes', 'campuses', 'data/native'];
  const codeOnlyReferencePrefixes = ['assets/rpg/campus/source/', 'assets/rpg/interiors/source/', 'assets/rpg/optimized/'];
  for (const file of runtimeDirs.flatMap(name => walk(path.join(project, name)))) {
    if (excluded(relative(file)) || !/\.(gd|tscn|tres|json)$/.test(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const prefixes = file.endsWith('.json') ? webReferencePrefixes : [...codeOnlyReferencePrefixes, ...webReferencePrefixes];
    for (const prefix of prefixes) {
      if (text.includes(prefix)) throw new Error(`Excluded source art acquired a runtime consumer: ${relative(file)} → ${prefix}`);
    }
    const oldCover = librarySourceCovers.find(cover => text.includes(cover) || text.includes(cover.slice('assets/'.length)));
    if (oldCover) throw new Error(`Excluded library cover acquired a runtime consumer: ${relative(file)} → ${oldCover}`);
    const oldFlcArt = FLC_REFERENCE_ART.find(art => text.includes(art));
    if (oldFlcArt) throw new Error(`Excluded FLC reference art acquired a runtime consumer: ${relative(file)} → ${oldFlcArt}`);
  }
}
function validatePackEntries(entries, full = false) {
  assertTokenizedWebScripts(entries);
  assertStoryOnlyPackEntries(entries, campusPayloadIdentity(project));
  if (entries.some(entry => /(?:^|\/)morning_room(?:_portrait)?\.webp(?:\.import)?$/.test(entry.path) || entry.path.startsWith('.godot/imported/morning_room'))) throw new Error('Browser-only morning boot art leaked into a Godot resource pack');
  if (entries.some(entry => entry.path === oversizedPanorama || entry.path === `${oversizedPanorama}.import` || entry.path.startsWith('.godot/imported/zijingang_campus_loop_panorama.png-'))) throw new Error('Oversized original panorama leaked into production instead of its lossless tiles');
  // Godot hashes the source resource path into the import name. Active layered
  // objects can share the basename of an excluded image.
  const webReferenceDigests = new Set(webReferencePaths().map(name => crypto.createHash('md5').update(`res://${name}`).digest('hex')));
  for (const entry of entries) {
    const importedDigest = entry.path.match(/^\.godot\/imported\/.*-([0-9a-f]{32})\./)?.[1];
    if (excluded(entry.path) || webReferenceDigests.has(importedDigest)) throw new Error(`Non-production resource leaked into PCK: ${entry.path}`);
  }
  const required = ['project.binary', 'scripts/entry.gd', 'scripts/main.gd', 'scripts/state.gd', 'scripts/developer_tools_policy.gd', 'scripts/release_content_policy.gd', 'scenes/entry.tscn', 'scenes/main.tscn', 'data/initial_state.json', 'data/native/prologue-interception.content.json', 'ui_assets/fonts/FusionPixel-CoreSubset.ttf.import', 'ui_assets/fonts/MorningNote-Regular.ttf.import', 'ui_assets/fonts/MorningNote-Medium.ttf.import', 'ui_assets/fonts/OFL.txt', 'ui_assets/fonts/MORNING_NOTE_OFL.txt', 'assets/rpg/fonts/licenses/FUSION_PIXEL_FONT_OFL.txt'];
  for (const name of required) if (!entries.some(entry => entry.path === name || entry.path === `${name}.remap`)) throw new Error(`Formal ${full ? 'full-export' : 'boot-core'} dependency absent from PCK: ${name}`);
}
function readPck(filename, full = false) {
  const pack = readPack(filename);
  validatePackEntries(pack.entries, full);
  const config = pack.entries.find(entry => entry.path === 'project.binary');
  const fd = fs.openSync(filename, 'r');
  try {
    const configBytes = Buffer.alloc(config.bytes);
    if (fs.readSync(fd, configBytes, 0, config.bytes, config.offset) !== config.bytes) throw new Error('Truncated project.binary');
    for (const feature of ['755_production', '755_web', '755_story_only', 'gl_compatibility']) if (!configBytes.includes(Buffer.from(feature))) throw new Error(`PCK lost production feature: ${feature}`);
  } finally { fs.closeSync(fd); }
  return pack;
}

try {
validatePreset();
// Clean checkouts do not contain generated panorama tiles. Prepare their
// source copy before checking it; verification-only and --skip-prepare still
// require the existing tiles and manifest to match exactly.
if (!verifyOnly) {
  const actual = run(godot, ['--version'], true);
  if (!actual.startsWith(version)) throw new Error(`Godot must be ${version}, found ${actual}`);
  if (!args.includes('--skip-prepare')) {
    run(process.execPath, ['godot_native/tools/sync_source.mjs']);
    run('bash', ['godot_native/tools/convert_media.sh'], false, { ...process.env, NODE_BIN: process.execPath });
  }
}
console.log('Panorama source tiles: ' + run(process.execPath, [path.join(project, 'tools/build_panorama_tiles.mjs'), '--check'], true));
console.log(run(process.execPath, [path.join(project, campusLocationAtlasTool), '--check'], true));
let sourceBeforeExport;
let bootChunks;
let audioCompatibility;
if (!verifyOnly) {
  for (const required of ['ui_assets/fonts/FusionPixel-CoreSubset.ttf', 'assets/rpg/fonts/fusion_pixel_12px_proportional_zh_hans.ttf', 'data/source/items.config.json', 'assets/rpg/cinematics/chapter4-prologue/chapter35_to_chapter4_h3_transition.ogv', 'assets/rpg/cinematics/qizhen-rain-rescue/qizhen_rain_rescue_hailuo23_v01.ogv']) {
    if (!fs.existsSync(path.join(project, required))) throw new Error(`Build input missing: ${required}; run without --skip-prepare`);
  }
  if (output === root || output === project || !output.startsWith(path.join(project, 'exports') + path.sep)) throw new Error('Build output must be a dedicated directory inside godot_native/exports/');
  if (fs.existsSync(output) && fs.readdirSync(output).length) {
    if (!args.includes('--replace')) throw new Error('Output exists; use --replace to preserve it as a timestamped backup');
    const backup = `${output}.previous-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    fs.renameSync(output, backup);
    console.log(`Preserved previous build: ${backup}`);
  }
  fs.mkdirSync(output, { recursive: true });
  const tierSummary = applyTextureImportTiers(project);
  console.log('Texture import tiers:', JSON.stringify(tierSummary));
  if (!args.includes('--skip-import')) runGodot('import', ['--headless', '--path', project, '--editor', '--import']);
  sourceBeforeExport = sourceInventory().digest;
  runGodot('export', ['--headless', '--path', project, '--export-release', preset, path.join(output, 'index.html')]);
  // Import/export have CLOSED. The two recorders now read this frozen source
  // cache while pack postprocessing writes only its own separate temp project
  // and export directory. The helper keeps separate user:// and capture paths.
  if (prepareFixtures) {
    fixtureOverlapStartedAt = Date.now();
    fixtureProcess = startValidationProcess(process.execPath,
    [path.join(project, 'tools/prepare_web_controller_fixtures.mjs')],
    {cwd: root, logFile: path.join(project, 'exports/verification/controller-fixture-process.log')});
  }
  audioCompatibility = applyWebAudioCompatibility(output, version);
  fs.copyFileSync(path.join(project, 'web/content_loader.js'), path.join(output, 'content-loader.js'));
  fs.copyFileSync(path.join(project, 'web/scene_orientation.js'), path.join(output, 'scene-orientation.js'));
  bindScript('content-loader.js');
  fs.copyFileSync(path.join(project, 'web/player-account.js'), path.join(output, 'player-account.js'));
  bindScript('player-account.js');
  fs.copyFileSync(path.join(project, 'web/cloud-saves.js'), path.join(output, 'cloud-saves.js'));
  bindScript('cloud-saves.js');
  bindScript('scene-orientation.js');
  inlineBootPresentation();
  inlineButtonMaterial(project, output);
  copyBootPresentationAssets();
  for (const file of appIcons) fs.copyFileSync(path.join(project, 'web/boot_art', file), path.join(output, file));
  fs.copyFileSync(path.join(project, appManifest), path.join(output, 'game-app.json'));
  // OSS serves assets from immutable release folders. Installed games must launch the live root.
  const rootApp = { ...JSON.parse(fs.readFileSync(path.join(project, appManifest), 'utf8')), id: '/', start_url: '/', scope: '/' };
  fs.writeFileSync(path.join(output, 'game-app-root.json'), JSON.stringify(rootApp, null, 2) + '\n');
  const stagePreviewOutput = path.join(output, stagePreviewDirectory);
  fs.mkdirSync(stagePreviewOutput, { recursive: true });
  for (const file of stagePreviewFiles) {
    fs.copyFileSync(path.join(project, 'web', stagePreviewDirectory, file), path.join(stagePreviewOutput, file));
  }
  installBootTypography(project, output);
  bindScript('index.js');
  // Validate the complete Godot export before assigning any resources to packs.
  readPck(path.join(output, 'index.pck'), true);
  if (!monolithic) createContentDelivery({ exportDirectory: output, intermediateDirectory: path.join(project, 'exports/verification/godot-web-build', `${path.basename(output)}-${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`) });
  // Chunk the final boot-core, never the full intermediate PCK. Original PCK
  // and WASM stay intact for independent engine validation and rollback.
  if (!monolithic) bootChunks = createBootChunks(output);
}

const html = fs.readFileSync(path.join(output, 'index.html'), 'utf8');
if (!html.includes('name="seven55-runtime" content="godot-web"') || !html.includes('new Engine(') || !html.includes('index.js')) throw new Error('HTML is not the dedicated Godot shell');
if (/<iframe\b|react-dom|phaser|@vite|\/src\/main/.test(html) || /\$GODOT_[A-Z_]+/.test(html)) throw new Error('Invalid hybrid/unexpanded Web shell');
const contentLoaderSha256 = fileSha256(path.join(output, 'content-loader.js'));
const orientationSha256 = fileSha256(path.join(output, 'scene-orientation.js'));
const orientationUrl = `scene-orientation.js?v=${orientationSha256}`;
if (html.split(`src="${orientationUrl}"`).length !== 2) throw new Error('Orientation presentation script URL must match its actual SHA-256');
const bootIntroSha256 = fileSha256(path.join(project, 'web/boot_intro.js'));
const bootIntroScripts = [...html.matchAll(/<script id="boot-intro" data-source-sha256="([a-f0-9]{64})">([\s\S]*?)<\/script>/g)];
if (bootIntroScripts.length !== 1 || bootIntroScripts[0][1] !== bootIntroSha256 || sha256(bootIntroScripts[0][2]) !== bootIntroSha256) throw new Error('Inline boot presentation must match its exact source SHA-256');
if (/<script\b[^>]*\bsrc=["'][^"']*boot-intro\.js(?:[?#][^"']*)?["']/i.test(html) || fs.existsSync(path.join(output, 'boot-intro.js'))) throw new Error('Inline boot presentation must not add an external script dependency');
const bootIntroPresentation = { mode: 'inline', source: 'web/boot_intro.js', sha256: bootIntroSha256, assets: verifyBootPresentationAssets(html) };
const bootTypography = verifyBootTypography(project, output, html);
const buttonMaterial = verifyButtonMaterial(project, html);
const contentLoaderUrl = `content-loader.js?v=${contentLoaderSha256}`;
const loaderReferences = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match => match[1]).filter(value => /(?:^|\/)content-loader\.js(?:[?#]|$)/.test(value));
if (loaderReferences.length !== 1 || loaderReferences[0] !== contentLoaderUrl) throw new Error('Exported HTML content-loader URL is not bound to its actual SHA-256');
const playerAccountSha256 = fileSha256(path.join(output, 'player-account.js'));
const playerAccountUrl = `player-account.js?v=${playerAccountSha256}`;
const playerAccountReferences = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match => match[1]).filter(value => /(?:^|\/)player-account\.js(?:[?#]|$)/.test(value));
if (playerAccountReferences.length !== 1 || playerAccountReferences[0] !== playerAccountUrl) throw new Error('Exported HTML player-account URL is not bound to its actual SHA-256');
const cloudSavesSha256 = fileSha256(path.join(output, 'cloud-saves.js'));
const cloudSavesUrl = `cloud-saves.js?v=${cloudSavesSha256}`;
const cloudSavesReferences = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match => match[1]).filter(value => /(?:^|\/)cloud-saves\.js(?:[?#]|$)/.test(value));
if (cloudSavesReferences.length !== 1 || cloudSavesReferences[0] !== cloudSavesUrl) throw new Error('Exported HTML cloud-saves URL is not bound to its actual SHA-256');
const engineLoaderSha256 = fileSha256(path.join(output, 'index.js'));
const engineLoaderUrl = `index.js?v=${engineLoaderSha256}`;
const engineReferences = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)].map(match => match[1]).filter(value => /(?:^|\/)index\.js(?:[?#]|$)/.test(value));
if (engineReferences.length !== 1 || engineReferences[0] !== engineLoaderUrl) throw new Error('Exported HTML engine-loader URL is not bound to its actual SHA-256');
const wasm = fs.openSync(path.join(output, 'index.wasm'), 'r');
try {
  const magic = Buffer.alloc(8);
  fs.readSync(wasm, magic, 0, 8, 0);
  if (!magic.equals(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))) throw new Error('Missing or invalid WebAssembly module');
} finally { fs.closeSync(wasm); }
const streaming = fs.existsSync(path.join(output, 'content-manifest.json'));
if (monolithic && streaming) throw new Error('--monolithic cannot verify a split delivery');
if (!streaming && !monolithic) throw new Error('Production delivery requires content-manifest.json; use --monolithic only for an internal full-export intermediate');
const previous = verifyOnly ? JSON.parse(fs.readFileSync(path.join(output, 'build-manifest.json'), 'utf8')) : null;
const transportCompression = verifyWebCompression(output, verifyOnly ? previous.transportCompression : prepareWebCompression(output));
const verifiedCompressedFiles = listVerifiedCompressedFiles(transportCompression);
const content = streaming ? verifyContentDelivery(output, { verifiedCompressedFiles }) : null;
if (content && (content.manifest.packs.some(pack => pack.family.startsWith('campus_')) || content.manifest.backgroundOrder.some(family => family.startsWith('campus_')))) throw new Error('Story-only manifest includes research campus families');
if (content) {
  validatePackEntries(content.fullEntries, true);
  if (!content.manifest.packs.some(pack => pack.family === 'flc_activity')) throw new Error('Approved FLC activity family is missing');
  if (content.manifest.backgroundOrder.includes('flc_activity')) throw new Error('Optional FLC activity must not enter story background prefetch');
  const identity = campusPayloadIdentity(project);
  for (let index = 0; index < content.packs.length; index++) {
    const family = index === 0 ? 'core' : content.manifest.packs[index - 1].family;
    for (const entry of content.packs[index].entries) {
      const owner = identity.owner(entry.path);
      if (owner && isFlcRuntimePath(owner) && family !== 'flc_activity') throw new Error(`FLC runtime escaped its lazy family: ${entry.path}`);
    }
  }
}
const pack = readPck(path.join(output, 'index.pck'), !streaming);
audioCompatibility = verifyWebAudioCompatibility(output, verifyOnly ? previous.engineAudioCompatibility : audioCompatibility, version);
if (verifyOnly) bootChunks = previous.bootChunks;
const boot = streaming ? verifyBootChunks(output, bootChunks, { verifiedCompressedFiles }) : null;
const files = walk(output).filter(file => !['build-manifest.json', 'source-inputs.json', 'pack-inventory.json', '.nojekyll'].includes(path.basename(file)))
  .map(file => ({ path: path.relative(output, file).split(path.sep).join('/'), bytes: fs.statSync(file).size, sha256: fileSha256(file) }));
if (files.some(file => /service\.worker|\.worker\.js$|\.side\.wasm$/.test(file.path))) throw new Error('Unexpected threaded/PWA dependency');
const siteBytes = files.reduce((total, file) => total + file.bytes, 0);
// Hosted originals duplicate their static transport chunks. Count both in the
// hosting budget, and count only chunks in the player's initial transfer.
for (const file of stagePreviewFiles) {
  const relative = `${stagePreviewDirectory}/${file}`;
  const hosted = files.find(row => row.path === relative);
  if (!hosted || hosted.sha256 !== fileSha256(path.join(project, 'web', relative))) throw new Error(`Stage preview differs from the source: ${relative}`);
}
const initialFiles = files.filter(file => !file.path.startsWith(stagePreviewDirectory + '/') && !file.path.endsWith('.gz') && !file.path.endsWith('.br') && !file.path.startsWith('content/') && file.path !== 'content-inventory.json' && (!boot || !['index.pck', 'index.wasm'].includes(file.path)));
const initialPayloadBytes = initialFiles.reduce((sum, file) => sum + file.bytes, 0);
const gzipBySource = new Map((transportCompression?.files ?? []).map(file => [file.source, file]));
const brotliBySource = new Map((transportCompression?.brotli?.files ?? []).map(file => [file.source, file]));
const initialGzipPayloadBytes = initialFiles.reduce((sum, file) => sum + (gzipBySource.get(file.path)?.bytes ?? file.bytes), 0);
const initialBrotliPayloadBytes = initialFiles.reduce((sum, file) => sum + (brotliBySource.get(file.path)?.bytes ?? gzipBySource.get(file.path)?.bytes ?? file.bytes), 0);
const logicalPayloadBytes = siteBytes - (transportCompression?.bytes ?? 0) - (transportCompression?.brotli?.bytes ?? 0) - (boot?.bytes ?? 0) - (content?.transportChunks.bytes ?? 0);
if (boot) for (const resource of Object.values(bootChunks.resources)) {
  const original = files.find(file => file.path === resource.file);
  if (!original || original.bytes !== resource.bytes || original.sha256 !== resource.sha256) throw new Error(`Static boot map differs from original build artifact: ${resource.file}`);
  for (const chunk of resource.chunks) {
    const actual = files.find(file => file.path === chunk.file);
    if (!actual || actual.bytes !== chunk.bytes || actual.sha256 !== chunk.sha256) throw new Error(`Static boot map differs from build file receipt: ${chunk.file}`);
  }
}
if (content) for (const pack of content.manifest.packs) for (const chunk of pack.transportChunks || []) {
  const actual = files.find(file => file.path === chunk.file);
  if (!actual || actual.bytes !== chunk.bytes || actual.sha256 !== chunk.sha256) throw new Error(`Static content map differs from build file receipt: ${chunk.file}`);
}
if (siteBytes > limits.siteBytes || files.find(file => file.path === 'index.pck').bytes > limits.packBytes || files.find(file => file.path === 'index.wasm').bytes > limits.wasmBytes) throw new Error(`Web build exceeds declared delivery budget: ${siteBytes} bytes`);
verifyAssetManifest(root);
const source = sourceInventory();
if (sourceBeforeExport && sourceBeforeExport !== source.digest) throw new Error('Source inputs changed during export/partition; freeze inputs and rebuild');
if (verifyOnly) {
  if (JSON.stringify(previous.transportCompression ?? null) !== JSON.stringify(transportCompression) || (transportCompression && previous.initialGzipPayloadBytes !== initialGzipPayloadBytes) || (transportCompression?.brotli && previous.initialBrotliPayloadBytes !== initialBrotliPayloadBytes)) throw new Error('HTTP compression identity or initial transfer budget differs');
  if (previous.engine !== version) throw new Error('Engine version differs from the pinned compatibility transform');
  const recordedPack = JSON.parse(fs.readFileSync(path.join(output, 'pack-inventory.json'), 'utf8'));
  const recordedSource = JSON.parse(fs.readFileSync(path.join(output, 'source-inputs.json'), 'utf8'));
  if (JSON.stringify(recordedPack) !== JSON.stringify(pack) || recordedSource.digest !== source.digest || JSON.stringify(recordedSource.files) !== JSON.stringify(source.inventory)) throw new Error('Published core/source inventories differ from their actual verified inputs');
  for (const file of files) {
    const recorded = previous.files.find(item => item.path === file.path);
    if (!recorded || recorded.bytes !== file.bytes || recorded.sha256 !== file.sha256) throw new Error(`Artifact no longer matches its build manifest: ${file.path}`);
  }
  if (previous.files.length !== files.length || previous.sourceInputSha256 !== source.digest || previous.pack.inventorySha256 !== sha256(JSON.stringify(pack.entries))) throw new Error('Build provenance differs from current inputs/PCK; rebuild instead of rewriting provenance');
  if (previous.delivery !== (streaming ? 'chapter-content-packs' : 'internal-monolithic') || previous.initialPayloadBytes !== initialPayloadBytes || previous.totalPayloadBytes !== siteBytes) throw new Error('Delivery layout or byte budget differs from its build manifest');
  if (previous.logicalPayloadBytes !== logicalPayloadBytes || (streaming && previous.storyOnly !== true)) throw new Error('Logical payload or story-only release policy differs from its build manifest');
  if (previous.contentLoader?.sha256 !== contentLoaderSha256 || previous.contentLoader?.url !== contentLoaderUrl) throw new Error('Content-loader version differs from its build provenance');
  if (previous.playerAccount?.sha256 !== playerAccountSha256 || previous.playerAccount?.url !== playerAccountUrl) throw new Error('Player-account version differs from its build provenance');
  if (previous.cloudSaves?.sha256 !== cloudSavesSha256 || previous.cloudSaves?.url !== cloudSavesUrl) throw new Error('Cloud-saves version differs from its build provenance');
  if (previous.orientationPresentation?.sha256 !== orientationSha256 || previous.orientationPresentation?.url !== orientationUrl) throw new Error('Orientation presentation differs from its build provenance');
  if (JSON.stringify(previous.bootIntroPresentation) !== JSON.stringify(bootIntroPresentation)) throw new Error('Boot presentation differs from its build provenance');
  if (JSON.stringify(previous.buttonMaterial) !== JSON.stringify(buttonMaterial)) throw new Error('Button material differs from its build provenance');
  if (JSON.stringify(previous.bootTypography) !== JSON.stringify(bootTypography)) throw new Error('Boot typography differs from its build provenance');
  if (previous.engineLoader?.file !== 'index.js' || previous.engineLoader?.sha256 !== engineLoaderSha256 || previous.engineLoader?.url !== engineLoaderUrl) throw new Error('Engine-loader version differs from its build provenance');
  if (content && (JSON.stringify(previous.fullPack) !== JSON.stringify(content.inventory.full) || previous.content?.inventorySha256 !== fileSha256(path.join(output, 'content-inventory.json')) || previous.content?.entryCount !== content.fullEntries.length)) throw new Error('Complete-export provenance differs from the verified content inventory');
  if (content?.manifest.packPolicy && JSON.stringify(previous.content?.transportChunks) !== JSON.stringify(content.transportChunks)) throw new Error('Deferred transport coverage differs from the build manifest');
  console.log(JSON.stringify({ verified: true, output, originalSourceCommit: previous.sourceCommit, sourceInputSha256: source.digest, payloadBytes: siteBytes, logicalPayloadBytes, initialPayloadBytes, initialGzipPayloadBytes, initialBrotliPayloadBytes, bootChunkFiles: boot?.files ?? 0, coreFiles: pack.count, fullFiles: content?.inventory.full.count ?? pack.count, deferredPacks: content?.manifest.packs.length ?? 0 }, null, 2));
  process.exit(0);
}
const commit = run('git', ['rev-parse', 'HEAD'], true);
const tree = run('git', ['rev-parse', 'HEAD^{tree}'], true);
const dirty = run('git', ['status', '--porcelain=v1', '--untracked-files=all', '--', 'src', 'godot_native', '.github/workflows/deploy-pages.yml'], true).split('\n').filter(Boolean);
const manifest = {
  schema: '7-55-godot-web-release/v1', runtime: 'godot-web', engine: '4.7.1.stable.official', preset,
  renderer: 'gl_compatibility', threads: false, pwa: false, production: true, storyOnly: true, chapterShortcuts: false,
  builtAt: new Date().toISOString(), sourceCommit: commit, sourceTree: tree, sourceDirty: dirty.length !== 0,
  sourceChanges: dirty, sourceInputSha256: source.digest, sourceInputCount: source.inventory.length,
  excludedSourceFiles: source.excludedFiles.length, excludedSourceBytes: source.excludedFiles.reduce((sum, file) => sum + file.bytes, 0),
  delivery: streaming ? 'chapter-content-packs' : 'internal-monolithic', totalPayloadBytes: siteBytes, logicalPayloadBytes, initialPayloadBytes, initialGzipPayloadBytes, initialBrotliPayloadBytes, transportCompression, limits, files,
  contentLoader: { file: 'content-loader.js', sha256: contentLoaderSha256, url: contentLoaderUrl },
  playerAccount: { file: 'player-account.js', sha256: playerAccountSha256, url: playerAccountUrl },
  cloudSaves: { file: 'cloud-saves.js', sha256: cloudSavesSha256, url: cloudSavesUrl },
  orientationPresentation: { file: 'scene-orientation.js', sha256: orientationSha256, url: orientationUrl },
  bootIntroPresentation,
  bootTypography,
  buttonMaterial,
  engineLoader: { file: 'index.js', sha256: engineLoaderSha256, url: engineLoaderUrl },
  engineAudioCompatibility: audioCompatibility,
  ...(boot ? { bootChunks } : {}),
  pack: { role: streaming ? 'boot-core' : 'internal-full-export', format: pack.format, engine: pack.engine, flags: pack.flags, files: pack.count, inventorySha256: sha256(JSON.stringify(pack.entries)) },
  ...(content ? { fullPack: content.inventory.full, content: { schema: content.manifest.schema, packs: content.manifest.packs.length, deferredBytes: content.manifest.packs.reduce((sum, item) => sum + item.bytes, 0), coreBytes: content.manifest.core.bytes, exactCoverage: true, entryCount: content.inventory.full.count, inventorySha256: fileSha256(path.join(output, 'content-inventory.json')), transportChunks: content.transportChunks } } : {}),
  acceptance: 'Artifact verification only. Actual browser input, rendering, persistence and chapter continuity are separate required gates.',
};
fs.writeFileSync(path.join(output, 'source-inputs.json'), JSON.stringify({ digest: source.digest, files: source.inventory, excluded: source.excludedFiles }, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'pack-inventory.json'), JSON.stringify(pack, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'build-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(output, '.nojekyll'), '');
console.log(JSON.stringify({ output, sourceCommit: commit, sourceInputSha256: source.digest, payloadBytes: siteBytes, logicalPayloadBytes, initialPayloadBytes, initialGzipPayloadBytes, initialBrotliPayloadBytes, bootChunkFiles: boot?.files ?? 0, coreFiles: pack.count, fullFiles: content?.inventory.full.count ?? pack.count, deferredPacks: content?.manifest.packs.length ?? 0, excludedSourceBytes: manifest.excludedSourceBytes }, null, 2));
if (fixtureProcess) {
  const postprocessingFinishedAt = Date.now(), child = await fixtureProcess.completion;
  fs.writeFileSync(path.join(project, 'exports/verification/controller-fixture-process.json'), JSON.stringify({fixtureOverlapStartedAt, postprocessingFinishedAt, child, scope: 'Observed preparation overlap only; not browser acceptance.'}, null, 2)+'\n');
}
if (buildCancelled) throw Error('Web build cancelled');
} finally {
  if (fixtureProcess) await fixtureProcess.stopAndJoin();
  process.removeListener('SIGINT', cancelFixture); process.removeListener('SIGTERM', cancelFixture);
}
