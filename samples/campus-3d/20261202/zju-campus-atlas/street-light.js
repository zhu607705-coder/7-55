// A sun-depth map of nearby static architecture and trees, shared by all street views.
// The moving bicycle retains its own contact shadow. The map is reused while looking around.
import * as T from "three";
export const streetCasterLayer = 1;

export function streetLight(renderer) {
  const extent = 76, size = 1024, step = 18;
  const eye = new T.OrthographicCamera(-extent, extent, extent, -extent, 1, 310);
  eye.layers.set(streetCasterLayer);
  const caster = new T.MeshBasicMaterial({
    side: T.DoubleSide, colorWrite: false,
    polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
  });
  const center = new T.Vector3(), direction = new T.Vector3();
  const matrix = new T.Matrix4();
  let buffer, lastScene, lastX, lastZ;
  function update(scene, camera, sun) {
    if (!buffer) buffer = new T.WebGLRenderTarget(size, size, {
      depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
    });
    const x = Math.round(camera.position.x / step) * step;
    const z = Math.round(camera.position.z / step) * step;
    if (x !== lastX || z !== lastZ || lastScene !== scene) {
      center.set(x, 10, z);
      direction.subVectors(sun.position, sun.target.position).normalize();
      eye.position.copy(center).addScaledVector(direction, 160);
      eye.lookAt(center);
      eye.updateMatrixWorld();
      // Recentring the shadow map must not slide its texels across an unmoving
      // hedge or wall. Snap in the light's right/up plane, not the road grid.
      const pitch = 2 * extent / size, view = eye.matrixWorldInverse.elements;
      eye.translateX(view[12] - Math.round(view[12] / pitch) * pitch);
      eye.translateY(view[13] - Math.round(view[13] / pitch) * pitch);
      eye.updateMatrixWorld();
      matrix.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      const target = renderer.getRenderTarget(), override = scene.overrideMaterial;
      const automatic = renderer.shadowMap.autoUpdate;
      try {
        scene.overrideMaterial = caster;
        renderer.shadowMap.autoUpdate = false;
        renderer.setRenderTarget(buffer);
        renderer.render(scene, eye);
      } finally {
        renderer.setRenderTarget(target);
        renderer.shadowMap.autoUpdate = automatic;
        scene.overrideMaterial = override;
      }
      lastX = x; lastZ = z; lastScene = scene;
    }
    return buffer.depthTexture;
  }
  return {matrix, texel:1/size, update, reset() { lastScene = null; }, dispose() { caster.dispose(); buffer?.dispose(); }};
}
