import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const schema = '755-http-gzip-v1';
const gzipLevel = 9;
const legacyGzipLevel = 6;
const brotliCodeQuality = 11;
const brotliPackQuality = 6;
const excluded = new Set(['build-manifest.json', 'source-inputs.json', 'pack-inventory.json']);
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const eligible = file => !excluded.has(file) && /\.(?:wasm|pck|js|json)$/.test(file) || /^(?:boot|content\/chunks)\/[^/]+\.bin$/.test(file);
const brotliQualityFor = file => /\.(?:wasm|js|json)$/.test(file) || /^boot\/index-wasm-/.test(file) ? brotliCodeQuality : brotliPackQuality;

function walk(root, directory = root) {
  return fs.readdirSync(directory, {withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry => {
    const full = path.join(directory,entry.name);
    if(entry.isSymbolicLink()) throw Error('Compression rejects symlink: '+full);
    if(entry.isDirectory()) return walk(root,full);
    if(!entry.isFile()) throw Error('Compression rejects non-file: '+full);
    return [path.relative(root,full).split(path.sep).join('/')];
  });
}
function safe(root, file) {
  if(typeof file!=='string'||!file||file.startsWith('/')||/[\\?#\x00-\x1f]/.test(file)||file.split('/').some(x=>!x||x==='.'||x==='..')) throw Error('Invalid compression path');
  const full=path.resolve(root,file), real=fs.realpathSync(full);
  if(!real.startsWith(root+path.sep)||real!==full||!fs.lstatSync(full).isFile()) throw Error('Compression file escaped root');
  return full;
}
function brotliReceipt(files, quality = brotliCodeQuality, packQuality = brotliPackQuality) {
  return {
    encoding:'br', quality, packQuality, minSavingsBytes:4096, minSavingsRatio:0.1, files,
    bytes:files.reduce((sum,f)=>sum+f.bytes,0),
    sourceBytes:files.reduce((sum,f)=>sum+f.sourceBytes,0),
    savedBytes:files.reduce((sum,f)=>sum+f.sourceBytes-f.bytes,0),
  };
}
function receipt(files, level, brotli = null) {
  const base = {schema,encoding:'gzip',level,minSavingsBytes:4096,minSavingsRatio:0.1,files,
    bytes:files.reduce((sum,f)=>sum+f.bytes,0),sourceBytes:files.reduce((sum,f)=>sum+f.sourceBytes,0),
    savedBytes:files.reduce((sum,f)=>sum+f.sourceBytes-f.bytes,0)};
  return brotli ? {...base, brotli} : base;
}
export function listVerifiedCompressedFiles(expected) {
  if(!expected) return [];
  return [
    ...(expected.files ?? []).map(file=>file.file),
    ...(expected.brotli?.files ?? []).map(file=>file.file),
  ];
}
export function prepareWebCompression(directory) {
  const root=fs.realpathSync(directory), candidates=walk(root);
  if(candidates.some(file=>file.endsWith('.gz')||file.endsWith('.br'))) throw Error('Compression output already exists; use a fresh export');
  const files=[], brFiles=[];
  for(const source of candidates.filter(eligible)) {
    const input=fs.readFileSync(safe(root,source));
    if(input.length<8192) continue;
    const sourceSha256=hash(input);
    const compressed=zlib.gzipSync(input,{level:gzipLevel});
    if(input.length-compressed.length>=4096&&compressed.length<=input.length*0.9) {
      const file=source+'.gz';
      fs.writeFileSync(path.join(root,file),compressed,{flag:'wx'});
      files.push({source,file,sourceBytes:input.length,sourceSha256,bytes:compressed.length,sha256:hash(compressed)});
    }
    const br=zlib.brotliCompressSync(input,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:brotliQualityFor(source)}});
    if(input.length-br.length>=4096&&br.length<=input.length*0.9) {
      const file=source+'.br';
      fs.writeFileSync(path.join(root,file),br,{flag:'wx'});
      brFiles.push({source,file,sourceBytes:input.length,sourceSha256,bytes:br.length,sha256:hash(br)});
    }
  }
  return receipt(files,gzipLevel,brotliReceipt(brFiles));
}
export function verifyWebCompression(directory, expected) {
  const root=fs.realpathSync(directory);
  const allWalked=walk(root);
  const actualGz=allWalked.filter(file=>file.endsWith('.gz')).sort();
  const actualBr=allWalked.filter(file=>file.endsWith('.br')).sort();
  if(expected==null) {
    if(actualGz.length||actualBr.length) throw Error('Unregistered compressed files');
    return null;
  }
  if(expected.schema!==schema||expected.encoding!=='gzip'||![legacyGzipLevel,gzipLevel].includes(expected.level)||!Array.isArray(expected.files)||expected.files.length>2000) throw Error('Invalid compression receipt');
  const seen=new Set();
  for(const file of expected.files) {
    if(!eligible(file.source)||file.file!==file.source+'.gz'||seen.has(file.source)||!Number.isSafeInteger(file.sourceBytes)||file.sourceBytes<8192||!Number.isSafeInteger(file.bytes)||file.bytes<1||!/^[a-f0-9]{64}$/.test(file.sourceSha256)||!/^[a-f0-9]{64}$/.test(file.sha256)) throw Error('Invalid compressed file identity');
    seen.add(file.source);
    const input=fs.readFileSync(safe(root,file.source)), compressed=fs.readFileSync(safe(root,file.file));
    if(input.length!==file.sourceBytes||hash(input)!==file.sourceSha256||compressed.length!==file.bytes||hash(compressed)!==file.sha256) throw Error('Compressed file differs from receipt: '+file.source);
    if(input.length-compressed.length<4096||compressed.length>input.length*0.9) throw Error('Compression does not meet savings policy');
    const restored=zlib.gunzipSync(compressed,{maxOutputLength:file.sourceBytes});
    if(!restored.equals(input)) throw Error('Compressed payload does not restore its original: '+file.source);
  }
  if(JSON.stringify(actualGz)!==JSON.stringify(expected.files.map(file=>file.file).sort())) throw Error('Missing or unexpected gzip file');
  let canonicalBrotli=null;
  if(expected.brotli!=null) {
    const br=expected.brotli;
    if(br.encoding!=='br'||br.quality!==brotliCodeQuality||br.packQuality!==brotliPackQuality||!Array.isArray(br.files)||br.files.length>2000) throw Error('Invalid brotli compression receipt');
    const seenBr=new Set();
    for(const file of br.files) {
      if(!eligible(file.source)||file.file!==file.source+'.br'||seenBr.has(file.source)||!Number.isSafeInteger(file.sourceBytes)||file.sourceBytes<8192||!Number.isSafeInteger(file.bytes)||file.bytes<1||!/^[a-f0-9]{64}$/.test(file.sourceSha256)||!/^[a-f0-9]{64}$/.test(file.sha256)) throw Error('Invalid brotli file identity');
      seenBr.add(file.source);
      const input=fs.readFileSync(safe(root,file.source)), compressed=fs.readFileSync(safe(root,file.file));
      if(input.length!==file.sourceBytes||hash(input)!==file.sourceSha256||compressed.length!==file.bytes||hash(compressed)!==file.sha256) throw Error('Brotli file differs from receipt: '+file.source);
      if(input.length-compressed.length<4096||compressed.length>input.length*0.9) throw Error('Brotli compression does not meet savings policy');
      const restored=zlib.brotliDecompressSync(compressed,{maxOutputLength:file.sourceBytes});
      if(!restored.equals(input)) throw Error('Brotli payload does not restore its original: '+file.source);
    }
    if(JSON.stringify(actualBr)!==JSON.stringify(br.files.map(file=>file.file).sort())) throw Error('Missing or unexpected brotli file');
    canonicalBrotli=brotliReceipt(br.files,br.quality,br.packQuality);
  } else if(actualBr.length) {
    throw Error('Unregistered brotli file');
  }
  // A retained level-6 gzip-only build still has the same transport format and integrity checks.
  const canonical=receipt(expected.files,expected.level,canonicalBrotli);
  if(JSON.stringify(canonical)!==JSON.stringify(expected)) throw Error('Compression totals or policy differ');
  return canonical;
}
