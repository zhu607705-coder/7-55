// An isolated art proof. All three treatments share one campus, one camera
// and one render target, so switching finishes does not move a single object.
import {readFile, writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {fileURLToPath} from "node:url";
import path from "node:path";
const require=createRequire(import.meta.url);
const folder=path.dirname(fileURLToPath(import.meta.url)), root=path.resolve(folder,"../..");
const controls=await readFile(path.join(folder,"switch.js"),"utf8");
const app=await readFile(path.join(root,"app.js"),"utf8");
export async function bundle(extra="") {
  const result=await require("esbuild").build({
    stdin:{contents:app+"\n"+controls+"\n"+extra,resolveDir:root,sourcefile:"daylight-study.js"},
    bundle:true,format:"iife",minify:true,write:false,loader:{".dat":"binary"}
  });
  return result.outputFiles[0].contents;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const css='<style>#finishStudy{position:fixed;z-index:20;top:max(12px,env(safe-area-inset-top,0px));right:max(12px,env(safe-area-inset-right,0px));height:36px;max-width:9em;padding:0 8px;color:#274136;background:#f6f3e9;border:1px solid #bcc3b3;border-radius:5px;font:14px system-ui,sans-serif}#finishStudy:focus-visible{outline:2px solid #356450;outline-offset:3px}</style>';
  const select='<select id="finishStudy" aria-label="比较画风"><option value="2">淡彩留线</option><option value="0">原版漫画</option><option value="1">仅去描边</option></select>';
  let html=await readFile(path.join(root,"index.html"),"utf8");
  html=html.replace('<head>','<head>\n    <base href="../../">')
    .replace('<title>浙江大学 · 紫金港校园</title>','<title>紫金港 · 街景试色</title>')
    .replace('</head>',css+'</head>').replace('<body>','<body>'+select)
    .replace(/src="atlas\.bundle\.js[^"]*"/,'src="studies/daylight/study.bundle.js"');
  await writeFile(path.join(folder,"study.bundle.js"),await bundle());
  await writeFile(path.join(folder,"index.html"),html);
}
