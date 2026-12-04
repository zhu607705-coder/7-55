/* Standalone Godot content transport. This never reads or writes story state. */
(function () {
  'use strict';
  // Content identities come from the current release manifest. IndexedDB also
  // works on a plain-IP HTTP origin, where CacheStorage/WebCrypto do not.
  const BLOCK_BYTES = 1024 * 1024;
  const BACKGROUND_SLICE_BYTES = 64 * 1024;
  const NETWORK_IDLE_TIMEOUT_MS = 30000;
  const STORAGE_TIMEOUT_MS = 5000;
  const clockNow = () => globalThis.performance ? performance.now() : Date.now();
  function sha256() {
    const state = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
    const constants = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
    const pending = new Uint8Array(64), words = new Uint32Array(64);
    let used = 0, length = 0;
    const rotate = (value, count) => (value >>> count) | (value << (32 - count));
    function compress(bytes, offset) {
      for (let i=0; i<16; i++) { const at=offset+i*4; words[i]=((bytes[at]<<24)|(bytes[at+1]<<16)|(bytes[at+2]<<8)|bytes[at+3])>>>0; }
      for (let i=16; i<64; i++) { const a=words[i-15], b=words[i-2]; words[i]=(words[i-16]+(rotate(a,7)^rotate(a,18)^(a>>>3))+words[i-7]+(rotate(b,17)^rotate(b,19)^(b>>>10)))>>>0; }
      // This runs once per 64 bytes. Keep the working state scalar so verifying
      // a full engine does not allocate hundreds of thousands of iterators,
      // temporary arrays and callbacks on the browser's main thread.
      let a=state[0],b=state[1],c=state[2],d=state[3],e=state[4],f=state[5],g=state[6],h=state[7];
      for (let i=0; i<64; i++) {
        const t1=(h+(rotate(e,6)^rotate(e,11)^rotate(e,25))+((e&f)^(~e&g))+constants[i]+words[i])>>>0;
        const t2=((rotate(a,2)^rotate(a,13)^rotate(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
        h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      state[0]=(state[0]+a)>>>0;state[1]=(state[1]+b)>>>0;state[2]=(state[2]+c)>>>0;state[3]=(state[3]+d)>>>0;
      state[4]=(state[4]+e)>>>0;state[5]=(state[5]+f)>>>0;state[6]=(state[6]+g)>>>0;state[7]=(state[7]+h)>>>0;
    }
    return {
      update(bytes) {
        length+=bytes.byteLength;
        let at=0;
        if (used) { const take=Math.min(64-used,bytes.byteLength);pending.set(bytes.subarray(0,take),used);used+=take;at+=take;if(used===64){compress(pending,0);used=0;} }
        for (;at+64<=bytes.byteLength;at+=64) compress(bytes,at);
        if(at<bytes.byteLength){pending.set(bytes.subarray(at),0);used=bytes.byteLength-at;}
        return this;
      },
      hex() {
        const tail=new Uint8Array(used<56?64:128);tail.set(pending.subarray(0,used));tail[used]=128;
        const bits=length*8, view=new DataView(tail.buffer);view.setUint32(tail.length-8,Math.floor(bits/4294967296));view.setUint32(tail.length-4,bits>>>0);
        for(let at=0;at<tail.length;at+=64)compress(tail,at);
        return Array.from(state,value=>value.toString(16).padStart(8,'0')).join('');
      }
    };
  }
  const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 0));
  function abortError() { const error=new Error('Content transfer cancelled');error.name='AbortError';return error; }
  function checkSignal(signal) { if(signal && signal.aborted)throw abortError(); }
  function abortable(promise,signal) {
    if(!signal)return promise;
    checkSignal(signal);
    return new Promise((resolve,reject)=>{
      const abort=()=>{signal.removeEventListener('abort',abort);reject(abortError());};
      signal.addEventListener('abort',abort,{once:true});
      Promise.resolve(promise).then(value=>{signal.removeEventListener('abort',abort);resolve(value);},error=>{signal.removeEventListener('abort',abort);reject(error);});
    });
  }
  function bounded(promise,signal,milliseconds,message,onTimeout) {
    checkSignal(signal);
    return new Promise((resolve,reject)=>{
      let timer, settled=false;
      const finish=(error,value)=>{
        if(settled)return;settled=true;clearTimeout(timer);
        if(signal)signal.removeEventListener('abort',cancel);
        if(error)reject(error);else resolve(value);
      };
      const cancel=()=>finish(abortError());
      if(signal)signal.addEventListener('abort',cancel,{once:true});
      timer=setTimeout(()=>{
        const error=new Error(message);error.name='TimeoutError';
        finish(error);if(onTimeout)onTimeout();
      },milliseconds);
      Promise.resolve(promise).then(value=>finish(null,value),error=>finish(error));
    });
  }
  function transfer(parentSignal) {
    checkSignal(parentSignal);
    const controller=new AbortController(), cancel=()=>controller.abort();
    if(parentSignal)parentSignal.addEventListener('abort',cancel,{once:true});
    return {
      signal:controller.signal,
      // Only waiting for headers or the next body fragment consumes this
      // deadline. Deliberate background pacing and hashing happen outside it.
      wait:promise=>bounded(promise,controller.signal,NETWORK_IDLE_TIMEOUT_MS,'Content transfer timed out',cancel),
      close:()=>{
        if(parentSignal)parentSignal.removeEventListener('abort',cancel);
        // A rejected HTTP response may still own an unread body. Stop it
        // before detaching from the run; consumed successful bodies are inert.
        controller.abort();
      }
    };
  }
  async function optionalStorage(promise,signal) {
    try{return await bounded(promise,signal,STORAGE_TIMEOUT_MS,'Content cache timed out');}
    catch(error){checkSignal(signal);return null;}
  }
  function cancelBody(body) {
    // Cancellation itself may be waiting on a broken underlying stream. Do
    // not let cleanup retain the download slot or hide the original failure.
    try{Promise.resolve(body.cancel()).catch(()=>{});}catch(_){}
  }
  async function digestParts(parts,signal,sliceBytes=BLOCK_BYTES) {
    // Hash in order without concatenating WASM. On slow CPUs, yield after
    // about 4 ms rather than occupying the thread for a whole 1 MiB block.
    const hash=sha256();
    let began=clockNow(), processed=0;
    for(const bytes of parts)for(let offset=0;offset<bytes.byteLength;offset+=BACKGROUND_SLICE_BYTES) {
      checkSignal(signal);
      const slice=bytes.subarray(offset,offset+BACKGROUND_SLICE_BYTES);
      hash.update(slice);processed+=slice.byteLength;
      if(processed>=sliceBytes || clockNow()-began>=4) {
        await yieldToBrowser();began=clockNow();processed=0;
      }
    }
    checkSignal(signal);return hash.hex();
  }
  async function digestBytes(bytes,signal,cooperative=false) {
    checkSignal(signal);
    // Secure origins have the browser's asynchronous native implementation.
    // Plain-IP HTTP and restricted contexts keep the verified JS fallback.
    if (globalThis.crypto && globalThis.crypto.subtle) {
      try {
        const result = await abortable(globalThis.crypto.subtle.digest('SHA-256', bytes),signal);
        checkSignal(signal);
        return Array.from(new Uint8Array(result), value => value.toString(16).padStart(2, '0')).join('');
      } catch (error) { checkSignal(signal); /* A denied crypto capability must not disable loading. */ }
    }
    return digestParts([bytes],signal,cooperative ? BACKGROUND_SLICE_BYTES : BLOCK_BYTES);
  }
  // This budgets bytes consumed by JavaScript, not bytes on the wire. Fetch
  // and HTTP buffers may receive ahead; only a server can enforce a hard rate.
  function createBackgroundBudget() {
    const sliceBytes=BACKGROUND_SLICE_BYTES, targetBytesPerSecond=512*1024;
    const now=clockNow;
    let began=null, nextAt=0, quietUntil=0, lastFrame=0, consumedBytes=0, waits=0, waitMs=0;
    const sleepers=new Set();
    function wake() { for(const finish of [...sleepers])finish(); }
    function sleep(ms,signal) {
      checkSignal(signal);
      return new Promise((resolve,reject)=>{
        let timer;
        const cleanup=()=>{clearTimeout(timer);sleepers.delete(finish);signal.removeEventListener('abort',cancel);};
        const finish=()=>{cleanup();resolve();};
        const cancel=()=>{cleanup();reject(abortError());};
        sleepers.add(finish);signal.addEventListener('abort',cancel,{once:true});
        timer=setTimeout(finish,ms);
      });
    }
    return {
      sliceBytes, wake,
      frame(time) {
        const current=Number.isFinite(time)?time:now();
        if(lastFrame && current-lastFrame>40)quietUntil=now()+250;
        lastFrame=current;
      },
      async pace(bytes,signal,required) {
        checkSignal(signal);
        // A persistent low frame rate must reduce optional work, not postpone
        // it forever. Allow at most one bounded slice after one second of
        // pressure; subsequent calls start a new wait and cannot bank credit.
        const pressureDeadline=now()+1000;
        while(!required()) {
          const delay=Math.max(nextAt,Math.min(quietUntil,pressureDeadline))-now();
          if(delay<=0)break;
          waits++;const began=now();await sleep(Math.min(delay,250),signal);waitMs+=now()-began;checkSignal(signal);
        }
        if(required())return;
        const current=now();if(began===null)began=current;const age=current-began;
        const rate=age<2000?targetBytesPerSecond/4:age<4000?targetBytesPerSecond/2:targetBytesPerSecond;
        // Do not accumulate credit while idle or hidden, then burst on return.
        nextAt=current+1000*bytes/rate;consumedBytes+=bytes;
      },
      snapshot:()=>({targetBytesPerSecond,sliceBytes,consumedBytes,waits,waitMs,framePressure:now()<quietUntil})
    };
  }
  function identity(resource) {
    if (!resource || !Number.isSafeInteger(resource.bytes) || resource.bytes<1 || resource.bytes>1024*1024*1024 || !/^[a-f0-9]{64}$/.test(resource.sha256) || typeof resource.file!=='string') throw new Error('Invalid resource identity');
    const base=new URL('.',document.baseURI), url=new URL(resource.file,base);
    if(url.origin!==base.origin || !url.pathname.startsWith(base.pathname) || /[\\?#\x00-\x1f]/.test(resource.file) || resource.file.startsWith('/') || resource.file.split('/').some(part=>!part || part==='.' || part==='..')) throw new Error('Invalid resource path');
    return url.href;
  }
  function chunkTable(resource) {
    identity(resource);
    const deferred=resource.transportChunks!==undefined, chunks=deferred?resource.transportChunks:resource.chunks;
    if(deferred && (!/^[a-z0-9_]+$/.test(resource.id)||resource.file!==`content/${resource.id}-${resource.sha256.slice(0,16)}.pck`))throw new Error('Invalid content chunk owner');
    if(!Array.isArray(chunks) || chunks.length!==Math.ceil(resource.bytes/BLOCK_BYTES))throw new Error('Invalid resource chunks');
    chunks.forEach((chunk,index)=>{
      identity(chunk);
      const validPath=deferred?chunk.file===`content/chunks/${resource.id}-${String(index+1).padStart(4,'0')}-${chunk.sha256.slice(0,16)}.bin`:chunk.file.startsWith('boot/')&&chunk.file.includes(chunk.sha256.slice(0,16));
      if(chunk.offset!==index*BLOCK_BYTES || chunk.bytes!==Math.min(BLOCK_BYTES,resource.bytes-chunk.offset) || !validPath)throw new Error('Invalid resource chunk identity');
    });
    return chunks;
  }
  const chunkTransferFailures=new WeakSet();
  function createResourceCache() {
    let database, unavailable=false, writesPaused=false;
    let activeDownloads=0;
    const waitingDownloads=[];
    const stats={storage:'opening',reusedBytes:0,networkBytes:0,writtenBytes:0,cacheReadMs:0,cacheWriteMs:0,readTransactions:0,writeTransactions:0,verifyMs:0,reassemblyMs:0};
    async function verifyBytes(bytes,signal,cooperative) {
      const began=clockNow();try{return await digestBytes(bytes,signal,cooperative);}finally{stats.verifyMs+=clockNow()-began;}
    }
    function acquire(signal) {
      checkSignal(signal);
      return new Promise((resolve,reject)=>{
        const ticket={grant(){
          if(signal)signal.removeEventListener('abort',cancel);
          activeDownloads++;let released=false;
          resolve(()=>{if(released)return;released=true;activeDownloads--;if(waitingDownloads.length)waitingDownloads.shift().grant();});
        }};
        const cancel=()=>{const at=waitingDownloads.indexOf(ticket);if(at>=0)waitingDownloads.splice(at,1);reject(abortError());};
        if(activeDownloads<3)ticket.grant();else {waitingDownloads.push(ticket);if(signal)signal.addEventListener('abort',cancel,{once:true});}
      });
    }
    function chunkIntegrityError() {
      const error=new Error('Chunk digest or size differs');error.name='ChunkIntegrityError';return error;
    }
    async function fetchChunk(chunk,priority,signal,pace,cacheMode) {
      const release=await acquire(signal);
      let network;
      try {
        network=transfer(signal);
        checkSignal(signal);
        if(pace)await pace(0,signal);
        const response=await network.wait(fetch(identity(chunk),{cache:cacheMode,priority:priority||'high',signal:network.signal}));
        if(!response.ok || response.status!==200)throw new Error('Chunk HTTP '+response.status);
        const bytes=new Uint8Array(chunk.bytes);let received=0;
        async function append(part) {
          if(received+part.byteLength>bytes.byteLength)throw chunkIntegrityError();
          for(let offset=0;offset<part.byteLength;offset+=BACKGROUND_SLICE_BYTES) {
            const slice=part.subarray(offset,offset+BACKGROUND_SLICE_BYTES);
            if(pace)await pace(slice.byteLength,signal);checkSignal(signal);
            bytes.set(slice,received);received+=slice.byteLength;
          }
        }
        if(response.body && response.body.getReader) {
          const reader=response.body.getReader();
          try {while(true){const item=await network.wait(reader.read());if(item.done)break;await append(item.value);}}
          catch(error){cancelBody(reader);throw error;}
        } else await append(new Uint8Array(await network.wait(response.arrayBuffer())));
        if(received!==chunk.bytes)throw chunkIntegrityError();return bytes;
      } catch(error) {
        checkSignal(signal);
        if(error && typeof error==='object' && error.name!=='ChunkIntegrityError')chunkTransferFailures.add(error);
        throw error;
      } finally {if(network)network.close();release();}
    }
    function db() {
      if(!database)database=new Promise(resolve=>{
        if(typeof indexedDB==='undefined'){unavailable=true;stats.storage='unavailable';resolve(null);return;}
        let request;
        try{request=indexedDB.open('755-godot-resources-v1',1);}catch(_){unavailable=true;stats.storage='unavailable';resolve(null);return;}
        const failed=()=>{clearTimeout(timer);unavailable=true;stats.storage='unavailable';resolve(null);};
        const timer=setTimeout(failed,STORAGE_TIMEOUT_MS);
        request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('chunks'))request.result.createObjectStore('chunks');};
        request.onsuccess=()=>{clearTimeout(timer);if(unavailable){request.result.close();return;}stats.storage='indexeddb';request.result.onversionchange=()=>request.result.close();resolve(request.result);};
        request.onerror=request.onblocked=failed;
      });
      return unavailable?Promise.resolve(null):database;
    }
    async function operation(mode,run,{discard=false,signal}={}) {
      checkSignal(signal);
      const read=mode==='readonly';
      // A quota or write failure must not disable access to committed blocks.
      // Reopen on the next page load to try writes again.
      if(!read && writesPaused && !discard)return null;
      const began=clockNow(), connection=await abortable(db(),signal);
      checkSignal(signal);
      if(!connection)return null;
      return new Promise((done,reject)=>{
        stats[read?'readTransactions':'writeTransactions']++;
        let timer,settled=false,transaction,result=null;
        const finish=(value,error)=>{
          if(settled)return;settled=true;clearTimeout(timer);
          if(signal)signal.removeEventListener('abort',cancel);
          stats[read?'cacheReadMs':'cacheWriteMs']+=clockNow()-began;
          if(error)reject(error);else done(value);
        };
        const cancel=()=>{finish(null,abortError());try{transaction.abort();}catch(_){}};
        const failed=(timedOut=false)=>{
          if(settled)return;
          if(read || timedOut){unavailable=true;stats.storage='unavailable';}
          else if(!unavailable){writesPaused=true;stats.storage='indexeddb-readonly';}
          finish(null);
        };
        try {
          transaction=connection.transaction('chunks',mode);
          const request=run(transaction.objectStore('chunks'));
          if(Array.isArray(request))result=request;
          else if(request)request.onsuccess=()=>{result=request.result;};
        } catch(_) { failed();return; }
        if(signal)signal.addEventListener('abort',cancel,{once:true});
        timer=setTimeout(()=>{failed(true);try{transaction.abort();}catch(_){}},STORAGE_TIMEOUT_MS);
        transaction.oncomplete=()=>finish(Array.isArray(result)?result.map(request=>request.result):result===undefined?null:result);
        transaction.onabort=()=>failed();
      });
    }
    const key=(resource,index)=>resource.sha256+':'+index;
    const chunkKey=chunk=>'chunk:'+chunk.sha256;
    async function discard(resource,first=0,signal) {
      // A pack-level failure invalidates only its quarantined legacy records.
      // Independently verified SHA-addressed chunks may serve another release;
      // loadChunks removes a canonical record only when that block is corrupt.
      const count=Math.ceil(resource.bytes/BLOCK_BYTES)-first;
      if(count>0)await operation('readwrite',store=>Array.from({length:count},(_,offset)=>store.delete(key(resource,first+offset))),{discard:true,signal});
    }
    function completed(resource,options,output,reused,network,persisted) {
      stats.reusedBytes+=reused;
      const source=network?(reused?'resumed-network':'network'):'verified-cache';
      if(!options.response)return {buffer:output.buffer,source,reusedBytes:reused,indexedDBComplete:persisted===resource.bytes};
      let index=0;
      const stream=new ReadableStream({pull(controller){if(index===output.length){controller.close();return;}const bytes=output[index];output[index++]=null;controller.enqueue(bytes);},cancel(){output.length=0;}});
      return {response:new Response(stream,{headers:{'Content-Type':'application/wasm','Content-Length':String(resource.bytes)}}),source,reusedBytes:reused};
    }
    async function loadChunks(resource,options) {
      const chunks=chunkTable(resource), controller=new AbortController(), signal=controller.signal;
      checkSignal(options.signal);
      const cancel=()=>controller.abort();
      if(options.signal)options.signal.addEventListener('abort',cancel,{once:true});
      try {
      const output=options.response?[]:new Uint8Array(resource.bytes), missing=[];
      let received=0,reused=0,network=0,next=0,persisted=0;
      function accept(index,bytes) {
        checkSignal(signal);
        const began=clockNow();
        if(options.response)output[index]=bytes;else output.set(bytes,chunks[index].offset);
        stats.reassemblyMs+=clockNow()-began;
        received+=bytes.byteLength;
        if(options.onProgress)options.onProgress(received,resource.bytes,{reusedBytes:reused,networkBytes:network,storage:stats.storage});
      }
      let scanComplete=false, available, notify;
      function wakeWorkers() {
        if(!notify)return;
        const wake=notify;
        available=notify=null;
        wake();
      }
      async function scanCache() {
        let cached=[], legacyRows=[];
        for(let index=0;index<chunks.length;index++) {
          checkSignal(signal);
          if(index%8===0) {
            const batch=chunks.slice(index,index+8);
            cached=await operation('readonly',store=>batch.map(chunk=>store.get(chunkKey(chunk))),{signal})||[];
            const misses=batch.map((_,offset)=>offset).filter(offset=>!cached[offset]);
            legacyRows=[];
            if(misses.length) {
              const rows=await operation('readonly',store=>misses.map(offset=>store.get(key(resource,index+offset))),{signal})||[];
              misses.forEach((offset,position)=>{legacyRows[offset]=rows[position];});
            }
          }
          const chunk=chunks[index], canonical=chunkKey(chunk), slot=index%8;
          const saved=cached[slot]||legacyRows[slot], legacy=!!legacyRows[slot];
          cached[slot]=null;legacyRows[slot]=null;
          const bytes=saved && saved.bytes instanceof ArrayBuffer?new Uint8Array(saved.bytes):null;
          // Missing cache entries do not consume content bytes. Deferring each
          // miss would delay the first network request by the whole chunk count.
          if(bytes && options.pace)await options.pace(0,signal);
          if(bytes && bytes.byteLength===chunk.bytes && await verifyBytes(bytes,signal,!!options.pace)===chunk.sha256) {
            if(legacy) {
              const migrated=await operation('readwrite',store=>store.put({bytes:bytes.buffer,digest:chunk.sha256},canonical),{signal});
              if(migrated!==null)await operation('readwrite',store=>store.delete(key(resource,index)),{signal});
            }
            persisted+=bytes.byteLength;reused+=bytes.byteLength;accept(index,bytes);
          }
          else {if(saved)await operation('readwrite',store=>store.delete(legacy?key(resource,index):canonical),{discard:true,signal});missing.push(index);if(!options.pace)wakeWorkers();}
        }
        scanComplete=true;
        wakeWorkers();
      }
      // Start downloads as soon as a foreground miss is known. The remaining
      // IDB lookups and verification can overlap the network, with only chunk
      // indexes queued. Paced background transfers keep cache-first ordering.
      // The shared acquire() limit still bounds all requests across resources.
      async function worker() {
        while(true) {
          checkSignal(signal);
          if(next===missing.length) {
            if(scanComplete)return;
            if(!available)available=new Promise(resolve=>{notify=resolve;});
            await abortable(available,signal);
            continue;
          }
          const index=missing[next++], chunk=chunks[index];
          let bytes;
          for(const cacheMode of ['force-cache','reload']) {
            try {
              bytes=await fetchChunk(chunk,options.priority,signal,options.pace,cacheMode);
              network+=bytes.byteLength;stats.networkBytes+=bytes.byteLength;
              if(bytes.byteLength!==chunk.bytes || await verifyBytes(bytes,signal,!!options.pace)!==chunk.sha256)throw chunkIntegrityError();
              break;
            } catch(error) {
              // IDB deletion cannot evict Fetch's immutable HTTP cache. Give a
              // rejected response one fresh transfer; persistent corruption,
              // HTTP/network errors and cancellation still fail normally.
              if(cacheMode==='reload' || error.name!=='ChunkIntegrityError')throw error;
              checkSignal(signal);
            }
          }
          const saved=await operation('readwrite',store=>store.put({bytes:bytes.buffer,digest:chunk.sha256},chunkKey(chunk)),{signal});
          if(saved!==null){stats.writtenBytes+=bytes.byteLength;persisted+=bytes.byteLength;}
          accept(index,bytes);
        }
      }
      const scan=scanCache();
      const tasks=[scan];
      if(options.pace)tasks.push(scan.then(worker));
      else tasks.push(...Array.from({length:Math.min(3,chunks.length)},worker));
      try { await Promise.all(tasks); }
      catch(error){controller.abort();await Promise.allSettled(tasks);throw error;}
      const digest=options.response?await digestParts(output,signal):await verifyBytes(output,signal,!!options.pace);
      if(digest!==resource.sha256){await discard(resource,0,signal);throw new Error('Content digest differs');}
      return completed(resource,options,output,reused,network,persisted);
      } finally {if(options.signal)options.signal.removeEventListener('abort',cancel);}
    }
    async function load(resource,options={}) {
      const signal=options.signal;checkSignal(signal);
      if(resource && (resource.transportChunks!==undefined||resource.chunks!==undefined))return loadChunks(resource,options);
      const url=identity(resource), output=options.response?[]:new Uint8Array(resource.bytes);
      let received=0, reused=0, network=0, persisted=0;
      const progress=()=>{if(options.onProgress)options.onProgress(received,resource.bytes,{reusedBytes:reused,networkBytes:network,storage:stats.storage});};
      const accept=bytes=>{checkSignal(signal);const began=clockNow();if(options.response)output.push(bytes);else output.set(bytes,received);stats.reassemblyMs+=clockNow()-began;received+=bytes.byteLength;progress();};
      // Partial chunks are quarantined transport data: every byte, including
      // reused chunks, must pass the manifest's complete SHA before any caller
      // receives them. Their local digest detects a torn/corrupt IDB record.
      // Queue at most eight 1 MiB block reads per transaction. Await its commit
      // before trusting any result; retain the same block and whole-file hashes.
      let cached=[];
      for(let index=0;received<resource.bytes;index++) {
        checkSignal(signal);
        if(options.pace)await options.pace(0,signal);
        if(index%8===0)cached=await operation('readonly',store=>Array.from({length:Math.min(8,Math.ceil(resource.bytes/BLOCK_BYTES)-index)},(_,offset)=>store.get(key(resource,index+offset))),{signal})||[];
        const saved=cached[index%8];cached[index%8]=null;
        if(!saved)break;
        const bytes=saved.bytes instanceof ArrayBuffer?new Uint8Array(saved.bytes):null;
        if(!bytes || bytes.byteLength!==Math.min(BLOCK_BYTES,resource.bytes-received) || await verifyBytes(bytes,signal,!!options.pace)!==saved.digest) {await discard(resource,index,signal);break;}
        persisted+=bytes.byteLength;reused+=bytes.byteLength;accept(bytes);
      }
      if(received<resource.bytes) {
        const release=await acquire(signal);
        let networkTransfer;
        try {
        networkTransfer=transfer(signal);
        checkSignal(signal);
        // The core/WASM names are mutable on GitHub Pages. Never force reuse of
        // a stale HTTP response after its manifest has changed. Deferred URLs
        // already contain their content hash and may use normal HTTP reuse.
        if(options.pace)await options.pace(0,signal);
        const priority=options.priority||'high';
        async function fullGet() {
          const response=await networkTransfer.wait(fetch(url,{cache:'reload',priority,headers:{},signal:networkTransfer.signal}));
          if(!response.ok)throw new Error('HTTP '+response.status);
          if(response.status!==200){if(response.body)cancelBody(response.body);throw new Error('Content range differs');}
          return response;
        }
        let response;
        try {response=await networkTransfer.wait(fetch(url,{cache:resource.file.startsWith('content/')?'force-cache':'no-cache',priority,headers:received?{Range:'bytes='+received+'-'}:{},signal:networkTransfer.signal}));}
        catch(error) {
          checkSignal(signal);
          // Chromium can reject a gzip byte-range before exposing any Response
          // or encoding headers. Only a real resume attempt gets this single
          // complete retry. Errors from that complete GET remain visible.
          if(!received || error.name==='TimeoutError')throw error;
          response=await fullGet();
        }
        if(!response.ok)throw new Error('HTTP '+response.status);
        if(response.status===206) {
          const range=response.headers && response.headers.get('Content-Range');
          const encoding=response.headers && response.headers.get('Content-Encoding');
          if(range!=='bytes '+received+'-'+(resource.bytes-1)+'/'+resource.bytes || (encoding && encoding!=='identity')) {
            if(response.body)cancelBody(response.body);
            // Some proxies range over a compressed representation rather than
            // decoded manifest bytes. Try one complete identity-independent
            // GET instead of repeating that same unusable Range on every load.
            response=await fullGet();
          }
        } else if(response.status!==200)throw new Error('Unexpected content status');
        if(response.status===200 && received) {
          // A server may ignore Range (including gzip delivery). Consume its
          // complete decoded body without mixing it with a cached prefix.
          received=0;reused=0;persisted=0;if(options.response)output.length=0;
        }
        let block=new Uint8Array(Math.min(BLOCK_BYTES,resource.bytes-received)), filled=0;
        async function append(bytes) {
          network+=bytes.byteLength;stats.networkBytes+=bytes.byteLength;
          let at=0;
          while(at<bytes.byteLength) {
            checkSignal(signal);
            if(!block.byteLength){await discard(resource,0,signal);throw new Error('Content size differs');}
            const take=Math.min(block.byteLength-filled,bytes.byteLength-at,options.pace?BACKGROUND_SLICE_BYTES:BLOCK_BYTES);
            if(options.pace)await options.pace(take,signal);
            checkSignal(signal);block.set(bytes.subarray(at,at+take),filled);filled+=take;at+=take;
            if(filled===block.byteLength) {
              const index=received/BLOCK_BYTES;
              const digest=await verifyBytes(block,signal,!!options.pace);
              const saved=await operation('readwrite',store=>store.put({bytes:block.buffer,digest},key(resource,index)),{signal});
              if(saved!==null){stats.writtenBytes+=block.byteLength;persisted+=block.byteLength;}
              accept(block);block=new Uint8Array(Math.min(BLOCK_BYTES,resource.bytes-received));filled=0;
            }
          }
        }
        if(response.body && response.body.getReader) {
          const reader=response.body.getReader();
          try{while(true){const item=await networkTransfer.wait(reader.read());if(item.done)break;await append(item.value);}}
          catch(error){cancelBody(reader);throw error;}
        } else await append(new Uint8Array(await networkTransfer.wait(response.arrayBuffer())));
        if(received!==resource.bytes || filled)throw new Error('Incomplete content');
        } finally {if(networkTransfer)networkTransfer.close();release();}
      }
      const digest=options.response?await digestParts(output,signal):await verifyBytes(output,signal,!!options.pace);
      if(digest!==resource.sha256){await discard(resource,0,signal);throw new Error('Content digest differs');}
      // WASM is streamed to Godot's official fetch-based preloader. No second
      // whole-file concatenation or persistent override of browser fetch.
      return completed(resource,options,output,reused,network,persisted);
    }
    return {load,discard,hasChunkStore:async()=>!!(await db())&&!writesPaused,snapshot:()=>({...stats})};
  }
  function bootResources(build,manifest,executable) {
    if(!build || !Array.isArray(build.files) || typeof executable!=='string')throw new Error('Invalid boot manifest');
    if (((build.releasePolicy || {}).publicChapterLimit ?? null) !== (manifest.publicChapterLimit ?? null)) throw new Error('Release chapter policy differs between manifests');
    const file=executable+'.wasm', matches=build.files.filter(item=>item.path===file), cores=build.files.filter(item=>item.path===manifest.core.file);
    if(matches.length!==1 || cores.length!==1 || cores[0].bytes!==manifest.core.bytes || cores[0].sha256!==manifest.core.sha256)throw new Error('Release manifests differ');
    const wasm={file,bytes:matches[0].bytes,sha256:matches[0].sha256};identity(wasm);
    const chunks=build.bootChunks;
    if(!chunks || chunks.schema!=='755-boot-chunks-v1' || chunks.chunkBytes!==BLOCK_BYTES || !chunks.resources)throw new Error('Missing boot chunks');
    function attach(resource) {
      const table=chunks.resources[resource.file];
      if(!table || table.file!==resource.file || table.bytes!==resource.bytes || table.sha256!==resource.sha256)throw new Error('Boot resource versions differ');
      chunkTable(table);
      for(const chunk of table.chunks) {
        const declared=build.files.filter(item=>item.path===chunk.file);
        if(declared.length!==1 || declared[0].bytes!==chunk.bytes || declared[0].sha256!==chunk.sha256)throw new Error('Boot chunk versions differ');
      }
      return table;
    }
    return {wasm:attach(wasm),core:attach(manifest.core)};
  }
  async function initEngine(engine,executable,resource,response) {
    const url=identity(resource), original=globalThis.fetch;
    const scoped=function(input,init) {
      const requestUrl=typeof input==='string'?input:(input.url||String(input));
      const method=init&&init.method || (input&&input.method) || 'GET';
      if(method==='GET' && new URL(requestUrl,document.baseURI).href===url)return Promise.resolve(response);
      return original.call(globalThis,input,init);
    };
    globalThis.fetch=scoped;
    try{return await engine.init(executable);}finally{if(globalThis.fetch===scoped)globalThis.fetch=original;}
  }
  const families = new Set(['phone_bonsai', 'phone_tiyi', 'phone_zjuding', 'chapter2', 'chapter2_campus', 'chapter2_library', 'chapter3', 'chapter35', 'chapter4', 'flc_activity', 'campus_shared', 'campus_chaoyang', 'campus_haidian', 'campus_changping']);
  function validate(manifest) {
    if (!manifest || manifest.schema !== '755-web-content-v1' || !Array.isArray(manifest.packs) || manifest.packs.length > 100) throw new Error('Invalid content manifest');
    if (manifest.publicChapterLimit !== undefined && manifest.publicChapterLimit !== 2) throw new Error('Invalid public chapter limit');
    const lockedFamilies = manifest.publicChapterLimit === 2 ? ['chapter3', 'chapter35', 'chapter4'] : [];
    const ids = new Set();
    const paths = new Set();
    const base = new URL('.', document.baseURI);
    for (const pack of [manifest.core].concat(manifest.packs)) {
      if (!pack || !Number.isSafeInteger(pack.bytes) || pack.bytes < 1 || !/^[a-f0-9]{64}$/.test(pack.sha256) || typeof pack.file !== 'string') throw new Error('Invalid content identity');
      const url = new URL(pack.file, base);
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || /[?#]/.test(pack.file) || pack.file.startsWith('/') || pack.file.split('/').includes('..') || paths.has(pack.file)) throw new Error('Invalid content path');
      paths.add(pack.file);
      if (pack !== manifest.core) {
        if (!/^[a-z0-9_]+$/.test(pack.id) || ids.has(pack.id) || !families.has(pack.family) || lockedFamilies.includes(pack.family) || pack.bytes > 24000000) throw new Error('Invalid content group');
        ids.add(pack.id);
        if(pack.transportChunks!==undefined)for(const chunk of chunkTable(pack)) {
          if(paths.has(chunk.file))throw new Error('Duplicate content chunk path');
          paths.add(chunk.file);
        }
      }
    }
    if (!Array.isArray(manifest.backgroundOrder) || manifest.backgroundOrder.some(id => !families.has(id) || lockedFamilies.includes(id))) throw new Error('Invalid background order');
    return manifest;
  }
  function create(options) {
    const manifest = validate(options.manifest);
    const engine = options.engine;
    const resourceCache = options.resourceCache || createResourceCache();
    const records = new Map(manifest.packs.map(pack => [pack.id, { pack, status: 'idle', received: 0, error: '', attempts: 0, source: '' }]));
    const foreground = new Set();
    let receive = null;
    let active = null;
    let background = false;
    // Warm only the next chapter, not every remaining PCK into MEMFS. The
    // native availability coordinator advances this window after real entry.
    let prefetchFamilies = new Set(manifest.backgroundOrder.slice(0, 1));
    let disposed = false;
    let cachePromise;
    const budget=createBackgroundBudget();
    const touchFirst = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const saveData=()=>!!(navigator.connection && navigator.connection.saveData);
    const optionalAllowed=()=>!document.hidden && navigator.onLine!==false && !saveData();
    const cacheKey = pack => new URL('/.755-content-cache/' + pack.sha256 + '.pck', location.origin).href;
    function cache() {
      if (!cachePromise) cachePromise = optionalStorage(Promise.resolve().then(() => typeof caches === 'undefined' ? null : caches.open('755-godot-content-v1')));
      return cachePromise;
    }
    function selectIds(raw) {
      let ids;
      try { ids = JSON.parse(raw); } catch (_) { return []; }
      return Array.isArray(ids) && ids.length <= records.size ? ids.filter(id => typeof id === 'string' && records.has(id)) : [];
    }
    function next() {
      for (const id of foreground) if (records.get(id).status === 'idle') return records.get(id);
      if (background && optionalAllowed()) for (const family of manifest.backgroundOrder) if (prefetchFamilies.has(family)) for (const record of records.values()) if (record.pack.family === family && record.status === 'idle') return record;
      return null;
    }
    function notify(record, path, error) { if (receive && !disposed) receive(record.pack.id, path, error || ''); }
    function current(run) { checkSignal(run.controller.signal);if(disposed||active!==run)throw abortError(); }
    function preemptOptional() {
      if(!active || active.record.status!=='downloading' || foreground.has(active.record.pack.id))return;
      const required=[...foreground].some(id=>id!==active.record.pack.id&&records.get(id).status==='idle');
      if(!optionalAllowed() || !prefetchFamilies.has(active.record.pack.family) || required)active.controller.abort();
    }
    function mountDownloaded(run) {
      current(run);const record=run.record, after=resourceCache.snapshot();
      // Wall times include async waits; they are not CPU-time measurements.
      const timing={bytesReadyMs:clockNow()-run.startedAt,pacingWaitMs:budget.snapshot().waitMs-run.waitBefore,cacheLookupMs:run.cacheLookupMs,cacheStorageReadMs:run.cacheStorageReadMs||0};
      for(const key of ['cacheReadMs','cacheWriteMs','readTransactions','writeTransactions','verifyMs','reassemblyMs'])timing[key]=(after[key]||0)-(run.cacheBefore[key]||0);
      timing.verifyMs+=run.cacheStorageVerifyMs||0;
      const began=clockNow(), path='/755-content/'+record.pack.sha256+'.pck';
      engine.copyToFS(path,record.buffer);timing.copyToFsMs=clockNow()-began;
      if(record.indexedDBComplete || record.source==='verified-cache')record.buffer=null;
      record.timings=timing;record.status='mounting';run.ackStartedAt=clockNow();
      notify(record,path,'');
    }
    async function download(run) {
      const record=run.record, signal=run.controller.signal;
      const pace=run.optional ? (bytes,signal)=>budget.pace(bytes,signal,()=>foreground.has(record.pack.id)) : null;
      // Chunked PCKs normally live only in IDB. Keep whole-response caching
      // for legacy packs, denied storage, and recovery after a failed transfer.
      async function wholeResponse() {
        run.store=await abortable(cache(),signal);
        const began=clockNow();
        const hit=run.store && await optionalStorage(run.store.match(cacheKey(record.pack)),signal);
        current(run);run.cacheLookupMs+=clockNow()-began;
        return hit;
      }
      run.cacheLookupMs=0;
      const chunkStore=record.pack.transportChunks && resourceCache.hasChunkStore && await abortable(resourceCache.hasChunkStore(),signal);
      current(run);
      let response=record.attempts===1 && !chunkStore ? await wholeResponse() : null;
      record.source=response?'verified-cache':'network';
      let loaded;
      if(!response) {
        try {
          loaded=await resourceCache.load(record.pack, { signal, pace, priority: foreground.has(record.pack.id) ? 'high' : 'low', onProgress: count => { if(active===run&&!disposed&&!signal.aborted)record.received = count; } });
        } catch(error) {
          current(run);
          // A previous quota-limited session may have committed only a whole
          // response. It remains usable offline even if IDB now opens again.
          if(!chunkStore || record.attempts!==1 || !chunkTransferFailures.has(error))throw error;
          response=await wholeResponse();
          if(!response)throw error;
          record.source='verified-cache';
        }
      }
      if(loaded) {
        current(run);
        // Only completed IDB transactions count toward a complete cached pack.
        record.indexedDBComplete = loaded.indexedDBComplete;
        record.source = loaded.source;
        record.buffer = loaded.buffer;
        if(pace)await pace(0,signal);
        current(run);
        // A complete, SHA-verified IndexedDB pack needs no Godot allocation
        // until a scene asks for it. Where storage failed, keep the existing
        // mount/CacheStorage fallback so optional work is still reusable.
        if(run.optional && !foreground.has(record.pack.id) && loaded.indexedDBComplete) {
          record.status='prefetched';
          record.buffer=null;
          active=null;
          pump();
          return;
        }
        mountDownloaded(run);
        return;
      }
      if (!response.ok) throw new Error('HTTP ' + response.status);
      let bytes;
      if (response.body && response.body.getReader) {
        bytes = new Uint8Array(record.pack.bytes);
        const reader = response.body.getReader();
        let count = 0;
        try {
          while (true) {
            const began=clockNow();const chunk = await bounded(reader.read(),signal,STORAGE_TIMEOUT_MS,'Content cache read timed out');
            run.cacheStorageReadMs=(run.cacheStorageReadMs||0)+clockNow()-began;
            current(run);
            if (chunk.done) break;
            if (count + chunk.value.byteLength > bytes.byteLength) throw new Error('Content size differs');
            for(let offset=0;offset<chunk.value.byteLength;offset+=BACKGROUND_SLICE_BYTES) {
              const slice=chunk.value.subarray(offset,offset+BACKGROUND_SLICE_BYTES);
              if(pace)await pace(slice.byteLength,signal);current(run);
              bytes.set(slice,count);count+=slice.byteLength;record.received=count;
            }
          }
        } catch (error) { cancelBody(reader); throw error; }
        if (count !== record.pack.bytes) throw new Error('Incomplete content');
      } else {
        const began=clockNow();bytes = new Uint8Array(await bounded(response.arrayBuffer(),signal,STORAGE_TIMEOUT_MS,'Content cache read timed out'));
        run.cacheStorageReadMs=clockNow()-began;current(run);record.received = bytes.byteLength;
        if (bytes.byteLength !== record.pack.bytes) throw new Error('Content size differs');
      }
      const verifyBegan=clockNow(), digest=await digestBytes(bytes,signal,!!pace);run.cacheStorageVerifyMs=clockNow()-verifyBegan;
      if (digest !== record.pack.sha256) throw new Error('Content digest differs');
      current(run);
      record.buffer = bytes.buffer;
      if(pace)await pace(0,signal);
      mountDownloaded(run);
    }
    async function pump() {
      if (disposed || !receive || active) return;
      const record = next();
      if (!record) return;
      const run={record,controller:new AbortController(),optional:!foreground.has(record.pack.id),startedAt:clockNow(),cacheBefore:resourceCache.snapshot(),waitBefore:budget.snapshot().waitMs};
      active = run; record.status = 'downloading'; record.error = ''; record.received = 0; record.attempts++;
      try { await download(run); }
      catch (error) {
        if(active!==run)return;
        const cancelled=disposed||run.controller.signal.aborted||error.name==='AbortError';
        run.controller.abort(); // Stop sibling chunk workers after any failure.
        record.status = cancelled?'idle':'error'; record.error = cancelled?'':String(error.message || error); record.buffer = null;
        if(!cancelled && run.store)await optionalStorage(run.store.delete(cacheKey(record.pack)));
        if(active!==run)return;
        active = null;if(!cancelled)notify(record, '', record.error);pump();
      }
    }
    const onVisibility = () => { preemptOptional();budget.wake();if(optionalAllowed())pump(); };
    const frame=time=>{if(disposed)return;budget.frame(time);requestAnimationFrame(frame);};
    if(typeof window.addEventListener==='function')for(const name of ['online','offline'])window.addEventListener(name,onVisibility);
    if(navigator.connection && typeof navigator.connection.addEventListener==='function')navigator.connection.addEventListener('change',onVisibility);
    if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', onVisibility);
    const host = {
      manifest: () => JSON.stringify(manifest),
      install: callback => { receive = callback; },
      setPrefetchFamilies: raw => {
        if(disposed)return;
        let selected;
        try { selected = JSON.parse(raw); } catch (_) { return; }
        if (!Array.isArray(selected) || selected.length > 1 || selected.some(family => !manifest.backgroundOrder.includes(family))) return;
        prefetchFamilies = new Set(selected);preemptOptional();pump();
      },
      request: raw => {
        if(disposed)return;
        for(const id of selectIds(raw)) {
          foreground.add(id);
          const record=records.get(id);
          if(record.status==='prefetched')record.status='idle';
        }
        budget.wake();preemptOptional();pump();
      },
      retry: raw => {
        if(disposed)return;
        for (const id of selectIds(raw)) {
          const record = records.get(id); foreground.add(id);
          if (record.status === 'error' || record.status === 'prefetched') { record.status = 'idle'; record.error = ''; }
        }
        budget.wake();preemptOptional();pump();
      },
      acknowledge: async (id, accepted, message) => {
        const record = records.get(id);
        const run=active;
        if (disposed || !record || !run || record !== run.record || record.status !== 'mounting') return;
        record.timings.nativeAckMs=clockNow()-run.ackStartedAt;
        record.status = accepted ? 'mounted' : 'error'; record.error = accepted ? '' : String(message || 'Content verification failed');
        if (accepted && record.buffer) {
          const store = run.store || await cache();
          if(disposed||active!==run)return;
          if(store) {
            const response=new Response(record.buffer, { headers: { 'Content-Type': 'application/octet-stream' } });
            record.buffer=null;
            await optionalStorage(store.put(cacheKey(record.pack), response));
          }
        } else if (!accepted) {
          record.buffer=null;
          // A native rejection invalidates any older whole-response fallback
          // for this identity, even when this attempt came entirely from IDB.
          const store = run.store || await cache();
          if(disposed||active!==run)return;
          if(store)await optionalStorage(store.delete(cacheKey(record.pack)));
          await resourceCache.discard(record.pack);
        }
        record.buffer = null;if(active===run){active = null;pump();}
      },
      progress: () => {
        const record = active?.record;
        return JSON.stringify(record && foreground.has(record.pack.id)
          ? { id: record.pack.id, received: record.received } : {});
      },
      startPrefetch: () => {
        // Phones fetch only what the current interaction needs. Safari does
        // not expose Save-Data, so use the primary pointer capability here.
        if (touchFirst) return;
        // Two frames leave the first chapter's first paint and input ahead of
        // optional work. One paced background body; foreground keeps its three
        // boot/chunk workers. Whole-PCK copy/mount remains indivisible; native
        // SHA admission is separately sliced by the Godot content coordinator.
        requestAnimationFrame(() => requestAnimationFrame(() => { if(!disposed&&!background){background = true;requestAnimationFrame(frame);pump();} }));
      },
      snapshot: () => JSON.stringify({ background, saveData:saveData(), backgroundBudget:budget.snapshot(), prefetchFamilies: [...prefetchFamilies], active: active ? active.record.pack.id : '', resourceCache: resourceCache.snapshot(), packs: Array.from(records.values(), r => ({ id: r.pack.id, family: r.pack.family, status: r.status, received: r.received, bytes: r.pack.bytes, error: r.error, source: r.source, attempts: r.attempts, timings: r.timings || {} })) }),
      dispose: () => {
        disposed = true;receive = null;budget.wake();
        if(typeof window.removeEventListener==='function')for(const name of ['online','offline'])window.removeEventListener(name,onVisibility);
        if(navigator.connection && typeof navigator.connection.removeEventListener==='function')navigator.connection.removeEventListener('change',onVisibility);
        if(active){active.controller.abort();if(active.record.status==='downloading'||active.record.status==='mounting')active.record.status='idle';}
        active=null;for(const record of records.values())record.buffer=null;
        if (typeof document.removeEventListener === 'function') document.removeEventListener('visibilitychange', onVisibility);
      }
    };
    return host;
  }
  window.Godot755Content = Object.freeze({ create, validate, createResourceCache, bootResources, initEngine });
})();
