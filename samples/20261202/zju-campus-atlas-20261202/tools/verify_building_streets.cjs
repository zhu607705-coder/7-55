// Chromium renders the normal atlas cameras and the same geometry into an ID mask.
// The diagnostic hook exists only in this in-memory test build.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { build } = require("esbuild");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const probes = `
import * as streetQAThree from "three";
import streetQADataset from "./details/building-streets.json";
window.inspectBuildingStreets = async function() {
  const T=streetQAThree, renderer=world.renderer, scene=world.scene;
  const black=new T.MeshBasicMaterial({color:0x000000,side:T.DoubleSide,toneMapped:false,fog:false});
  const white=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,toneMapped:false,fog:false});
  const size=96, target=new T.WebGLRenderTarget(size,size);
  const pixels=new Uint8Array(size*size*4);
  const materials=new Map(), rows=[], allBuildings=area.objects.filter(f=>f.kind==="building");
  const flag=(g,material)=>g.traverse(o=>{if(o.isMesh)o.material=material});
  function density() {
    const background=scene.background, target0=renderer.getRenderTarget();
    scene.background=new T.Color(0);
    renderer.setRenderTarget(target);
    renderer.render(scene,world.camera);
    renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
    renderer.setRenderTarget(target0);scene.background=background;
    let count=0,middle=0;
    for(let y=0;y<size;y++)for(let x=0;x<size;x++) {
      if(pixels[4*(size*y+x)]<245)continue;
      count++;
      if(Math.abs(x-size/2)<5&&Math.abs(y-size/2)<5)middle++;
    }
    return {coverage:count/(size*size),center:middle};
  }
  function inspect(id,side) {
    const station=streetQADataset[id][side], pos=walk.surface(station.edge);
    const offset=world.controls.target.distanceTo(pos.clone().add(new T.Vector3(0,1.64,0)));
    const look=new T.Vector3(...station.look);
    const error=world.camera.getWorldDirection(new T.Vector3()).angleTo(look.sub(world.camera.position).normalize());
    return {...density(),offset,error};
  }
  try {
    if(walk.active)toggleWalk(false);
    world.root.traverse(o=>{if(o.material){materials.set(o,o.material);o.material=black;}});
    for(const f of allBuildings) {
      const id=f.id, g=world.modelObjects.get(id), sites=streetQADataset[id], graph=walk.network;
      const route=graph.route(graph.places["1222"],sites.near.edge);
      if(!route) throw Error("Missing main-campus walk "+id);
      // Normal place selection and street entry, with the same controls used by touch.
      choose(f,false);toggleWalk();
      flag(g,white);
      const near=inspect(id,"near");
      const finish=g.children.find(o=>o.userData.streetFinish);
      if(!finish?.children.length) throw Error("Missing street geometry "+id);
      document.getElementById("buildingStation").click();
      if(!walk.legs) throw Error("View transition did not start "+id);
      const metres=walk.remaining;
      // Advance along the submitted route, then let the ordinary last tick and
      // arrival callback place the actor and orient the camera in their usual order.
      walk.advance(Math.max(0,walk.remaining-.035));
      cancelAnimationFrame(walk.frame);walk.tick(walk.last+70);
      await Promise.resolve();
      if(walk.legs || walk.streetStop!=="street") throw Error("View transition did not arrive "+id);
      const street=inspect(id,"street");
      rows.push({id,name:f.name,metres,near,street});
      flag(g,black);toggleWalk();
    }
    return rows;
  } finally {
    for(const [o,m] of materials)o.material=m;
    black.dispose();white.dispose();target.dispose();world.invalidate();
  }
};
window.checkTrainingTrail = async function() {
  const annex = area.objects.find(f => f.id === "813");
  choose(annex, false);
  toggleWalk();
  const legs = [];
  for (const id of ["zjg-field-bars", "zjg-field-climb"]) {
    const next = document.getElementById("trainingNext");
    if (next.hidden) throw Error("Missing trail sign at " + walk.streetId);
    next.click();
    if (!walk.legs || walk.streetId !== id) throw Error("Missing field route to " + id);
    const length = walk.remaining;
    let ticks = 0;
    while (walk.legs && ++ticks < 6000) {
      cancelAnimationFrame(walk.frame);
      walk.tick(walk.last + 60);
    }
    await Promise.resolve();
    const arrival = walk.surface(walk.network.places[id]);
    const eye = arrival.clone().add(new streetQAThree.Vector3(0, 1.64, 0));
    const offset = world.controls.target.distanceTo(eye);
    if (walk.legs || offset > .03) throw Error("Missed training stop " + id + " at " + offset);
    legs.push({id,metres:length});
  }
  toggleWalk();
  return legs;
};
`;

async function main() {
  const files = await build({
    stdin: { contents: fs.readFileSync(path.join(root, "app.js"), "utf8") + probes, resolveDir: root },
    nodePaths: require.resolve.paths("three"),
    bundle: true,
    minify: true,
    write: false,
    format: "iife",
    loader: { ".dat": "binary" },
  });
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), "zju-atlas-streets-"));
  fs.writeFileSync(path.join(staging, "atlas.bundle.js"), files.outputFiles[0].contents);
  for (const name of ["index.html", "style.css"]) fs.copyFileSync(path.join(root, name), path.join(staging, name));
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=metal"],
  });
  try {
    for (const [mode, viewport] of [
      ["desktop", { width: 1280, height: 720 }],
      ["portrait", { width: 390, height: 844 }],
    ]) {
      const page = await browser.newPage({
        viewport,
        offline: true,
        isMobile: mode === "portrait",
        hasTouch: mode === "portrait",
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(pathToFileURL(path.join(staging, "index.html")).href+"?tools=1", { timeout: 120000 });
      console.log(mode, "field trail", await page.evaluate(() => checkTrainingTrail()));
      console.log(mode, "checking street cameras");
      const rows = await page.evaluate(() => inspectBuildingStreets());
      const output = process.env.ATLAS_STREET_RESULTS;
      if (output) fs.writeFileSync(path.join(output, mode + "-views.json"), JSON.stringify(rows));
      assert.deepEqual(errors, []);
      const expected = JSON.parse(fs.readFileSync(path.join(root, "atlas.json"))).zjg.objects.filter(
        (f) => f.kind === "building",
      );
      assert.deepEqual(
        rows.map((r) => r.id),
        expected.map((f) => f.id),
      );
      const failures = rows.flatMap((row) =>
        ["near", "street"]
          .filter((k) => {
            const view = row[k];
            return (
              view.center === 0 || view.coverage < 0.007 || view.offset > 0.02 || view.error > 0.022 || row.metres < 3
            );
          })
          .map((k) => [row.id, k, row[k]]),
      );
      console.log(
        mode,
        rows.length + " buildings, " + rows.length * 2 + " rendered views; " + failures.length + " failed views",
        JSON.stringify(failures),
      );
      if (failures.length) process.exitCode = 1;
      await page.close();
    }
  } finally {
    await browser.close();
    fs.rmSync(staging, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
