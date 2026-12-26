// The one shader behind every lit surface. Lambert, Phong and Standard materials keep their settings and
// three.js's own formulas; what's left out is everything this scene never uses, which three.js would
// evaluate on every pixel. lighting.js fills in the uniforms that start with u.
//
// Supported: colour, vertex and instance colours, map, emissive, emissiveMap, opacity, roughness, metalness,
// specular, shininess and fog. Any other map has to be added here first.

const VERTEX = /* glsl */`
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
uniform vec3 diffuse, uSkyColor, uGroundColor;
varying vec3 vAmbient;
#ifdef GGX
  uniform float metalness;
  varying vec3 vF0;
#endif
#ifdef BACKDROP
  #include <colorspace_pars_fragment>
  uniform vec3 emissive, uSunDir, uSunColor;
#else
  uniform mat4 uStillMatrix, uMoverMatrix, uCarMatrix;
  varying vec3 vAlbedo, vFacing, vWorld;
  varying vec3 vStill, vMover, vCar; // where this is in each shadow window: xy in texels, z depth
#endif

void main() {
  #include <uv_vertex>
  vec3 albedo = diffuse;
  #ifdef USE_COLOR
    albedo *= color;
  #endif
  #ifdef USE_INSTANCING_COLOR
    albedo *= instanceColor;
  #endif
  #ifdef GGX
    vF0 = mix(vec3(0.04), albedo, metalness);
    albedo *= 1.0 - metalness;
  #endif
  albedo *= RECIPROCAL_PI;

  mat4 place = modelMatrix;
  #ifdef USE_INSTANCING
    place *= instanceMatrix;
  #endif
  vec4 world = place * vec4(position, 1.0);
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;

  // Rotation and scale only, so dividing by the squared scale gives the inverse transpose.
  mat3 turn = mat3(place);
  vec3 outward = normalize(turn * (normal / vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]))));
  vec3 facing = outward;
  #ifdef FLIP_SIDED
    facing = -facing;
  #endif
  #ifdef DOUBLE_SIDED
    if (dot(facing, cameraPosition - world.xyz) < 0.0) facing = -facing;
  #endif

  vAmbient = albedo * mix(uGroundColor, uSkyColor, 0.5 * facing.y + 0.5);
  #ifdef BACKDROP
    // Nothing varies across the face, so even the finished colour can be worked out here.
    vec3 light = vAmbient + albedo * uSunColor * max(dot(facing, uSunDir), 0.0) + emissive;
    vAmbient = sRGBTransferOETF(vec4(light, 1.0)).rgb;
  #else
    vAlbedo = albedo;
    vFacing = facing;
    vWorld = world.xyz;
    vec4 lifted = vec4(world.xyz + outward * 0.03, 1.0); // off the surface, so it doesn't shadow itself
    vStill = (uStillMatrix * lifted).xyz;
    vMover = (uMoverMatrix * lifted).xyz;
    vCar = (uCarMatrix * lifted).xyz;
  #endif
  #include <fog_vertex>
}`;

const BACKDROP = /* glsl */`
#include <common>
#include <fog_pars_fragment>
uniform float opacity;
varying vec3 vAmbient;
void main() {
  gl_FragColor = vec4(vAmbient, opacity);
  #include <fog_fragment>
}`;

const FRAGMENT = /* glsl */`
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <emissivemap_pars_fragment>
#include <fog_pars_fragment>
uniform float opacity;
uniform vec3 emissive, uSunDir, uSunColor;
varying vec3 vAmbient, vAlbedo, vFacing, vWorld, vStill, vMover, vCar;

vec3 light, shine; // what this pixel has collected so far: diffuse and highlights
vec3 facing;

#if defined( GGX ) || defined( BLINN )
  vec3 toEye;
  vec3 schlick(vec3 f0, float dotVH) {
    float f = exp2((-5.55473 * dotVH - 6.98316) * dotVH);
    return f0 * (1.0 - f) + f;
  }
#endif
#ifdef GGX
  uniform float roughness;
  varying vec3 vF0;
  float rough;
  vec3 gloss(vec3 dir) { // BRDF_GGX
    vec3 h = normalize(dir + toEye);
    float a2 = pow4(rough), nl = saturate(dot(facing, dir)), nv = saturate(dot(facing, toEye)), nh = saturate(dot(facing, h));
    float vis = 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nv * nv) + nv * sqrt(a2 + (1.0 - a2) * nl * nl), EPSILON);
    return schlick(vF0, saturate(dot(toEye, h))) * (vis * RECIPROCAL_PI * a2 / pow2(nh * nh * (a2 - 1.0) + 1.0));
  }
#endif
#ifdef BLINN
  uniform vec3 specular;
  uniform float shininess;
  vec3 gloss(vec3 dir) { // BRDF_BlinnPhong
    vec3 h = normalize(dir + toEye);
    float d = RECIPROCAL_PI * (shininess * 0.5 + 1.0) * pow(saturate(dot(facing, h)), shininess);
    return schlick(specular, saturate(dot(toEye, h))) * (0.25 * d);
  }
#endif

void addLight(vec3 dir, vec3 color) {
  light += vAlbedo * color;
  #if defined( GGX ) || defined( BLINN )
    shine += color * gloss(dir);
  #endif
}

uniform sampler2DShadow uStill, uMoving;
uniform vec4 uStillSlot, uMoverSlot, uCarSlot; // each window's place in its map: xy corner, zw size, in texels
/** How much sun gets past what's drawn in a window; all of it outside the window. */
float sunThrough(sampler2DShadow map, vec3 at, vec4 slot) {
  if (any(lessThan(at.xy, vec2(2.0))) || any(greaterThan(at.xy, slot.zw - 2.0))) return 1.0;
  // A 3×3 box over bilinear texels, as in PCFSoftShadowMap. Per axis the weights are (1−f, 1, 1, f), which
  // is two reads when the hardware does the comparing and blending.
  vec2 p = at.xy + slot.xy + 0.5, i = floor(p), f = p - i, wa = 2.0 - f, wb = 1.0 + f;
  vec2 texel = 1.0 / vec2(textureSize(map, 0));
  vec2 a = (i - 1.5 + 1.0 / wa) * texel, b = (i + 0.5 + f / wb) * texel;
  return (wa.x * wa.y * textureLod(map, vec3(a, at.z), 0.0) + wb.x * wa.y * textureLod(map, vec3(b.x, a.y, at.z), 0.0)
    + wa.x * wb.y * textureLod(map, vec3(a.x, b.y, at.z), 0.0) + wb.x * wb.y * textureLod(map, vec3(b, at.z), 0.0)) / 9.0;
}

#ifdef LAMPS
  // Separate uniforms, not arrays: some phone drivers shrink an array they think is partly unused, then
  // reject its upload.
  uniform vec4 uLampAt0, uLampAt1, uSpotAt;          // xyz position, w cutoff distance
  uniform vec4 uLampColor0, uLampColor1, uSpotColor; // rgb × intensity, w decay
  uniform vec3 uSpotDir;
  uniform vec2 uSpotCone;
  void addLamp(vec4 at, vec4 color, vec3 axis, vec2 cone) {
    vec3 to = at.xyz - vWorld;
    float d2 = dot(to, to), towards = dot(facing, to), cutoff2 = at.w * at.w;
    if (towards <= 0.0 || d2 >= cutoff2) return;
    float near = inversesqrt(d2), fade = pow2(1.0 - pow2(d2 / cutoff2)) / max(pow(d2, 0.5 * color.a), 0.01);
    vec3 dir = to * near;
    addLight(dir, color.rgb * (towards * near * fade * smoothstep(cone.x, cone.y, dot(dir, axis))));
  }
#endif

void main() {
  light = vAmbient;
  shine = vec3(0.0);
  facing = normalize(vFacing);
  #if defined( GGX ) || defined( BLINN )
    toEye = normalize(cameraPosition - vWorld);
  #endif
  #ifdef GGX
    vec3 bend = max(abs(dFdx(facing)), abs(dFdy(facing)));
    rough = min(max(roughness, 0.0525) + max(max(bend.x, bend.y), bend.z), 1.0);
  #endif

  float sunny = dot(facing, uSunDir);
  if (sunny > 0.0) {
    float lit = sunThrough(uStill, vStill, uStillSlot) * sunThrough(uMoving, vMover, uMoverSlot) * sunThrough(uMoving, vCar, uCarSlot);
    addLight(uSunDir, uSunColor * (sunny * lit));
  }
  #ifdef LAMPS
    const vec2 ALL_ROUND = vec2(-2.0, -1.0);
    addLamp(uLampAt0, uLampColor0, vec3(0.0), ALL_ROUND);
    addLamp(uLampAt1, uLampColor1, vec3(0.0), ALL_ROUND);
    addLamp(uSpotAt, uSpotColor, uSpotDir, uSpotCone);
  #endif

  vec4 diffuseColor = vec4(1.0, 1.0, 1.0, opacity);
  vec3 totalEmissiveRadiance = emissive;
  #include <map_fragment>
  #include <emissivemap_fragment>
  vec3 outgoingLight = light * diffuseColor.rgb + shine + totalEmissiveRadiance;
  #include <opaque_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export const isLit = (m) => m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardMaterial;

/**
 * A copy of a lit material that draws with the shader above. The geometry must carry its own facets
 * (see faceted() in kit.js). `lamps`: include the rooftop's lamps. `backdrop`: sun and sky only, no shadows.
 */
export function sunlit(source, uniforms, { lamps = false, backdrop = false, side = source.side } = {}) {
  const m = source.clone();
  m.side = side;
  m.flatShading = false;
  m.defines = {};
  if (lamps) m.defines.LAMPS = '';
  if (backdrop) m.defines.BACKDROP = '';
  if (m.isMeshStandardMaterial) m.defines.GGX = '';
  if (m.isMeshPhongMaterial) m.defines.BLINN = '';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX;
    shader.fragmentShader = backdrop ? BACKDROP : FRAGMENT;
  };
  m.customProgramCacheKey = () => 'sunlit';
  return m;
}
