// The sun's shadows are drawn through windows: rectangles of a depth map that look along the light at one
// group of objects. Every window has the same texel size, so shadows look the same whichever one they're in.
import * as THREE from 'three';

const TEXEL = 44 / 2048; // world units
const BIAS = 0.0476;     // world units a surface is brought towards the sun before comparing
const EDGE = 3;          // empty texels kept around the contents, so filtering never reads past a window

/** Right, up and back axes of a light shining from `dir`. */
export function sunAxes(dir) {
  const back = dir.clone().normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  return { right, up: back.clone().cross(right), back };
}

/** Bounds of some world-space points along those axes. */
export function boundsAlong({ right, up, back }, points, pad = 0) {
  const box = new THREE.Box3(), p = new THREE.Vector3();
  for (const q of points) box.expandByPoint(p.set(right.dot(q), up.dot(q), back.dot(q)));
  return box.expandByScalar(pad);
}

/** Texels [width, height] a window needs to hold those bounds. */
export const texelsFor = ({ min, max }) => [max.x - min.x, max.y - min.y].map((s) => Math.ceil(s / TEXEL) + 2 * EDGE + 1);

export class ShadowWindow {
  /** `size` texels, with its corner `at` this place in a map of `map` texels. */
  constructor(size, at = [0, 0], map = size) {
    this.slot = new THREE.Vector4(...at, ...size);
    this.read = { value: new THREE.Matrix4() }; // world → the window's texels, and depth 0 (near the sun) … 1
    this.draw = { value: new THREE.Matrix4() }; // world → clip space, to draw into the window
    this.place = new THREE.Matrix4().set(
      2 / map[0], 0, 0, (2 * at[0]) / map[0] - 1,
      0, 2 / map[1], 0, (2 * at[1]) / map[1] - 1,
      0, 0, 2, -1,
      0, 0, 0, 1,
    );
  }

  /** Point it at some bounds. Whole texels only, or the edges would crawl as a window follows something. */
  aim({ right: r, up: u, back: b }, { min, max }) {
    const x = Math.floor(min.x / TEXEL) - EDGE, y = Math.floor(min.y / TEXEL) - EDGE, t = 1 / TEXEL, d = 1 / (max.z - min.z);
    const read = this.read.value.set(
      r.x * t, r.y * t, r.z * t, -x,
      u.x * t, u.y * t, u.z * t, -y,
      -b.x * d, -b.y * d, -b.z * d, max.z * d,
      0, 0, 0, 1,
    );
    this.draw.value.multiplyMatrices(this.place, read);
    read.elements[14] -= BIAS * d;
  }
}

/** A depth map the GPU compares and filters by itself. */
export function shadowMap([width, height]) {
  const depthTexture = new THREE.DepthTexture(width, height, THREE.UnsignedShortType);
  depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
  depthTexture.compareFunction = THREE.LessEqualCompare;
  // three.js insists on a colour buffer: this is the smallest there is.
  return new THREE.WebGLRenderTarget(width, height, { format: THREE.RedFormat, depthTexture });
}

/** A stand-in for `mesh` that draws its depth into `window` and follows it around. */
export function caster(mesh, window) {
  const c = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({
    uniforms: { uDraw: window.draw },
    vertexShader: 'uniform mat4 uDraw; void main() { gl_Position = uDraw * modelMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() {}',
    // Solid things by their back faces, as three.js does it: their lit side can't shadow itself.
    side: mesh.material.side === THREE.DoubleSide ? THREE.DoubleSide : THREE.BackSide,
    colorWrite: false,
  }));
  c.matrixWorld = mesh.matrixWorld;
  c.matrixAutoUpdate = c.matrixWorldAutoUpdate = c.frustumCulled = false;
  return c;
}
