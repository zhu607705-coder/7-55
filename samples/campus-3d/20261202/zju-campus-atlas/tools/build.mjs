import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const entry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (entry) await import("./build_commute.mjs");
const mapSources = new Map();
for (const name of [
  "details/qiushi-precinct.json", "details/main-library-grounds.json", "details/campus-lap.json", "details/ride-street-edges.json", "details/campus-cycle-links.json", "details/east-dining-plaza.json",
  "district-east-survey.json", "district-midwest-survey.json", "district-mideast-fronts.json", "district-mideast-wings.json",
  "atlas.json", "details/ground.json", "details/walkways.json", "details/commute-route.json", "details/physics-garden.json", "details/campus-planting.json", "details/guantong-south.json", "details/street-facilities.json", "details/building-streets.json", "details/building-approaches.json",
  "details/zijingang-campus-traces.json", "details/marine-court-walls.json", "details/basic-library-garden.json", "details/flc-river-road.json", "details/yuhu-forecourt.json",
  "details/qiushi-avenue.json", "details/zijingang-landscape.json", "details/west-teaching.json", "details/medical-quadrangle.json", "details/medical-shadows.json", "details/street-canopy.json",
]) {
  mapSources.set(name, await readFile(path.join(root, name)));
}
const digests = Object.fromEntries([...mapSources].map(([name, data]) => [name, sha256(data)]));
export async function bundle(observation = "") {
  const { outputFiles } = await require("esbuild").build({
    absWorkingDir: root,
    entryPoints: ["app.js"],
    outfile: "atlas.bundle.js",
    loader: { ".dat": "binary" },
    format: "iife",
    bundle: true,
    minify: true,
    legalComments: "eof",
    nodePaths: require.resolve.paths("three"),
    write: false,
    define: { __ATLAS_SOURCE_DIGESTS__: JSON.stringify(digests) },
    plugins: [{
      name: "atlas-source-snapshot",
      setup(build) {
        if (observation) build.onLoad({ filter: /[/\\]app\.js$/ }, async ({path: filename}) => {
          if (filename !== path.join(root, "app.js")) return;
          return {contents: await readFile(filename, "utf8") + "\n" + observation, loader: "js", resolveDir: root};
        });
        build.onLoad({ filter: /\.json$/ }, ({ path: filename }) => {
          const contents = mapSources.get(path.relative(root, filename).split(path.sep).join("/"));
          if (contents) return { contents, loader: "json" };
        });
      },
    }],
  });
  return outputFiles[0].contents;
}

if (entry) {
  const bytes = await bundle();
  const version = sha256(bytes);
  const index = await readFile(path.join(root, "index.html"), "utf8");
  const script = /src="atlas\.bundle\.js(?:\?v=[a-f0-9]{64})?"/g;
  const stylesheet = /href="style\.css(?:\?v=[a-f0-9]{64})?"/g;
  if (index.match(script)?.length !== 1) throw new Error("Expected one local atlas bundle in index.html");
  if (index.match(stylesheet)?.length !== 1) throw new Error("Expected one local stylesheet in index.html");
  const cssVersion = sha256(await readFile(path.join(root, "style.css")));
  for (const [name, contents] of [
    ["atlas.bundle.js", bytes],
    ["index.html", index.replace(script, `src="atlas.bundle.js?v=${version}"`)
      .replace(stylesheet, `href="style.css?v=${cssVersion}"`)],
  ]) {
    const dest = path.join(root, name);
    const temp = `${dest}.${process.pid}.tmp`;
    await writeFile(temp, contents);
    await rename(temp, dest);
  }
}
