/* 银河圣诞树 · 三维视觉预览
   32s journey: 深空 → 银河远景 → 金色星流 → 星流成树 → 树顶绽放 → 自由观察
*/
let THREE, EffectComposer, RenderPass, UnrealBloomPass, OutputPass;
// collect renderer/shader diagnostics when a debug query flag is present (harmless otherwise)
window.__dshLog = [];
if (new URLSearchParams(location.search).has('dump') || new URLSearchParams(location.search).has('dbg')) {
  const _e = console.error, _w = console.warn;
  console.error = function (...a) { const s = a.map(String).join(' '); if (/shader|webgl|program|material|uniform|attribute/i.test(s)) window.__dshLog.push('E:' + s.slice(0, 400)); return _e.apply(console, a); };
  console.warn = function (...a) { const s = a.map(String).join(' '); if (/shader|webgl|program|material|uniform|attribute/i.test(s)) window.__dshLog.push('W:' + s.slice(0, 400)); return _w.apply(console, a); };
}
try {
  THREE = await import('three');
  ({ EffectComposer } = await import('three/addons/postprocessing/EffectComposer.js'));
  ({ RenderPass } = await import('three/addons/postprocessing/RenderPass.js'));
  ({ UnrealBloomPass } = await import('three/addons/postprocessing/UnrealBloomPass.js'));
  ({ OutputPass } = await import('three/addons/postprocessing/OutputPass.js'));
} catch (error) {
  document.getElementById('fallback').classList.add('show');
  document.querySelector('#fallback p').textContent = '三维引擎加载失败。请联网后刷新页面。';
  throw error;
}

const canvas = document.getElementById('scene');
const mobile = () => innerWidth < 700 || innerHeight < 500;   // true in phone landscape too
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);
const STILL = params.has('t');
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (x, a, b) => THREE.MathUtils.smoothstep(x, a, b);
const smoother = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

let seed = 20261225;
function rand() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-6, rand()))) * Math.cos(TAU * rand());

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
} catch (e) {
  document.getElementById('fallback').classList.add('show');
  throw e;
}
const DPR_BASE = Math.min(devicePixelRatio || 1, mobile() ? 1.4 : 1.75);
let DPR = DPR_BASE;
renderer.setPixelRatio(DPR);
renderer.setClearColor(0x03050c, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1400);

const composer = new EffectComposer(renderer);
composer.setPixelRatio(DPR);
const BLOOM_BASE = 0.40;
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), BLOOM_BASE, 0.60, 0.82);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(bloom);
composer.addPass(new OutputPass());

const uniforms = {
  uTime: { value: 0 },
  uFocal: { value: 1200 },
  uArrival: { value: 0 },
  uWave: { value: 0 },
  uWaveAmp: { value: 0 }
};

/* =====================================================================
   Star point system
   ===================================================================== */
const STAR_VS = `
attribute vec3 aColor; attribute float aSize, aAlpha, aSeed, aOrder;
uniform float uTime, uFocal, uTwinkle, uArrival, uWave, uWaveAmp, uOrderReveal, uScale, uAlphaMul, uCap, uNear;
varying vec3 vColor; varying float vAlpha;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float depth = max(0.5, -mv.z);
  float size = aSize * uScale * uFocal / depth;
  float alpha = aAlpha * uAlphaMul;
  float tw = 0.74 + 0.26 * sin(uTime * (0.5 + aSeed * 2.4) + aSeed * 57.0);
  alpha *= mix(1.0, tw, uTwinkle);
  if (uOrderReveal > 0.5) {
    float r = smoothstep(0.0, 0.12, uArrival * 1.12 - aOrder);
    alpha *= r;
    size *= 0.55 + 0.45 * r;
    if (uWaveAmp > 0.001) {
      float d = (aOrder - (1.0 - uWave)) / 0.10;
      float w = exp(-d * d) * uWaveAmp;
      alpha *= 1.0 + 2.0 * w;
      size *= 1.0 + 0.55 * w;
    }
  }
  float dim = min(1.0, size / 1.15);
  alpha *= dim;
  if (uNear > 0.0) {
    // close-range stars: fade in gently, shrink to a pixel cap and dim by overflow so flying through does not white out
    alpha *= smoothstep(0.35 * uNear, uNear * 1.7, depth);
    float over = max(size / uCap, 1.0);
    alpha /= over * over;
    size = min(size, uCap);
  }
  gl_PointSize = clamp(size, 1.0, 96.0);
  vAlpha = alpha; vColor = aColor;
  gl_Position = projectionMatrix * mv;
}`;
const STAR_FS = `
varying vec3 vColor; varying float vAlpha; uniform float uKind;
void main(){
  vec2 q = gl_PointCoord - 0.5;
  float d2 = dot(q, q);
  if (d2 > 0.25) discard;
  float f;
  if (uKind < 0.5) {
    f = exp(-d2 * 44.0) + 0.30 * exp(-d2 * 8.5);
    f *= 1.0 - smoothstep(0.18, 0.25, d2);
  } else if (uKind < 1.5) {
    f = exp(-d2 * 8.5) * (1.0 - smoothstep(0.15, 0.25, d2));
  } else if (uKind < 2.5) {
    float core = exp(-d2 * 110.0);
    float halo = exp(-d2 * 10.0) * 0.22;
    float cross = exp(-abs(q.x) * 95.0) * exp(-abs(q.y) * 11.0) + exp(-abs(q.y) * 95.0) * exp(-abs(q.x) * 11.0);
    float diag = exp(-abs(q.x - q.y) * 72.0) * exp(-abs(q.x + q.y) * 15.0) + exp(-abs(q.x + q.y) * 72.0) * exp(-abs(q.x - q.y) * 15.0);
    f = core + halo + cross * 1.25 + diag * 0.25;
    f *= 1.0 - smoothstep(0.20, 0.25, d2);
  } else {
    f = exp(-d2 * 30.0) + 0.40 * exp(-d2 * 7.0);
    f *= 1.0 - smoothstep(0.19, 0.25, d2);
  }
  gl_FragColor = vec4(vColor * (f * vAlpha), 1.0);
}`;

function newData() { return { position: [], aColor: [], aSize: [], aAlpha: [], aSeed: [], aOrder: [] }; }
function push(d, x, y, z, c, size, alpha, order = 0) {
  d.position.push(x, y, z);
  d.aColor.push(c[0], c[1], c[2]);
  d.aSize.push(size);
  d.aAlpha.push(alpha);
  d.aSeed.push(rand());
  d.aOrder.push(order);
}
function makeStars(d, kind = 0, opts = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(d.position, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(d.aColor, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(d.aSize, 1));
  g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(d.aAlpha, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(d.aSeed, 1));
  g.setAttribute('aOrder', new THREE.Float32BufferAttribute(d.aOrder, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime, uFocal: uniforms.uFocal,
      uArrival: uniforms.uArrival, uWave: uniforms.uWave, uWaveAmp: uniforms.uWaveAmp,
      uKind: { value: kind }, uTwinkle: { value: opts.twinkle ?? 1 },
      uOrderReveal: { value: opts.orderReveal ? 1 : 0 },
      uScale: { value: 1 }, uAlphaMul: { value: 1 },
      uCap: { value: opts.cap ?? 96 }, uNear: { value: opts.near ?? 0 }
    },
    vertexShader: STAR_VS, fragmentShader: STAR_FS,
    transparent: true, depthWrite: false, depthTest: opts.depthTest ?? true,
    blending: THREE.AdditiveBlending
  });
  if (opts.uniforms) Object.assign(mat.uniforms, opts.uniforms);
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}

/* =====================================================================
   1. Deep space dome: faint Milky Way band + nebulae
   ===================================================================== */
const DOME_FS = `
varying vec3 vDir; uniform float uTime;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for(int i=0;i<4;i++){ s += a*noise3(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  vec3 n = normalize(vec3(-0.564, -0.784, 0.257));
  float lat = dot(d, n);

  // bright galactic bulge at the centre of the opening shot
  vec3 c0 = normalize(vec3(-0.66, 0.241, -0.711));
  float core = pow(max(dot(d, c0), 0.0), 60.0);
  float coreWide = pow(max(dot(d, c0), 0.0), 9.0);

  float bandWide = exp(-pow(lat / 0.26, 2.0));
  float band = exp(-pow(lat / (0.075 + 0.045 * core), 2.0));

  float cloud = fbm3(d * 11.0 + 1.7);
  float clump = smoothstep(0.34, 0.66, cloud);
  float dustN = fbm3(d * 22.0 + vec3(2.0, 5.0, 1.0));
  float dust = smoothstep(0.47, 0.57, dustN) * exp(-pow(lat / (0.035 + 0.04 * core), 2.0));

  float mw = band * (0.12 + 1.1 * clump) * (1.0 - 0.95 * dust);
  mw *= 0.62 + 0.80 * noise3(d * 48.0 + 3.0);      // fine granulation like unresolved star clouds

  vec3 col = vec3(0.0026, 0.0038, 0.0085);
  col += vec3(0.055, 0.085, 0.17) * bandWide * 0.10;
  vec3 cool = vec3(0.24, 0.37, 0.64);
  vec3 warm = vec3(0.88, 0.74, 0.52);
  vec3 bandCol = mix(cool, warm, clamp(core * 2.2 + 0.22 * coreWide, 0.0, 1.0));
  col += bandCol * mw * 0.46;
  col += warm * core * (0.20 + 0.50 * clump) * 0.35;

  float neb = smoothstep(0.56, 0.86, fbm3(d * 2.2 + 9.0));
  col += vec3(0.045, 0.09, 0.20) * neb * 0.35;

  gl_FragColor = vec4(col, 1.0);
}`;
// Procedural deep-space backdrop (no photographs).
const domeMat = new THREE.ShaderMaterial({
  uniforms: { uTime: uniforms.uTime },
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: DOME_FS, side: THREE.BackSide, depthWrite: false, depthTest: false
});
const dome = new THREE.Mesh(new THREE.SphereGeometry(620, 48, 32), domeMat);
dome.renderOrder = -100;
dome.frustumCulled = false;
scene.add(dome);

/* =====================================================================
   2. Galaxy
   ===================================================================== */
const GAL = { x: -26, y: -1, z: -92, R: 62 };
const galaxyGroup = new THREE.Group();
galaxyGroup.position.set(GAL.x, GAL.y, GAL.z);
galaxyGroup.rotation.set(-1.0, 0.32, -0.48);
const galaxySpin = new THREE.Group();
galaxyGroup.add(galaxySpin);
scene.add(galaxyGroup);
const G0 = new THREE.Vector3(GAL.x, GAL.y, GAL.z);

const GALAXY_FS = `
uniform float uBright;
uniform vec2 uSeed;
uniform float uArms;
uniform float uPitch;
uniform vec3 uTint;
uniform float uDust;
uniform float uCore;
uniform float uBlur;
varying vec2 vP;
const float PI = 3.14159265;
const float TAU = 6.2831853;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = hash(i), b = hash(i+vec2(1,0)), c = hash(i+vec2(0,1)), d = hash(i+vec2(1,1)); return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; mat2 m = mat2(0.8, 0.6, -0.6, 0.8); for(int i=0;i<5;i++){ s += a*noise(p); p = m*p*2.03 + 11.7; a *= 0.5; } return s; }
float wrapA(float d){ return mod(d + PI, TAU) - PI; }
float ridge(float d, float w){ float x = wrapA(d) / w; return exp(-x * x); }
void main(){
  vec2 p = vP;
  float r = length(p);
  float th = atan(p.y, p.x);

  // Irregular (flocculent) arms: multi-scale angular perturbation breaks the perfect spiral.
  float thW = th + (fbm(p * 1.7 + uSeed + 4.0) - 0.5) * 0.85 + (fbm(p * 4.4 + uSeed * 1.7 + 8.5) - 0.5) * 0.42;
  // keep the pitch identical to the particle layer (3.25 * log(1 + r*13)) so stars land on the arms
  float phase = uPitch * log(1.0 + max(r, 0.015) * 13.0);
  float w = (0.17 + 0.30 * r) * uBlur;
  float arms;
  if (uArms < 3.0) {
    arms = ridge(thW - phase, w) + ridge(thW - phase - PI, w)
         + 0.45 * ridge(thW - phase - PI * 0.5, w * 1.4) + 0.45 * ridge(thW - phase - PI * 1.5, w * 1.4);
  } else {
    arms = ridge(thW - phase, w * 1.15) + ridge(thW - phase - PI * 0.5, w * 1.15)
         + ridge(thW - phase - PI, w * 1.15) + ridge(thW - phase - PI * 1.5, w * 1.15);
  }
  float armFade = smoothstep(0.02, 0.12, r) * (1.0 - smoothstep(0.68, 1.04, r));
  float cl = fbm(p * 6.0 + uSeed * 2.3 + vec2(3.1, 7.7));
  float cl2 = fbm(p * 16.0 + uSeed * 3.1 + vec2(9.2, 1.3));
  float clump = 0.32 + 0.95 * cl + 0.45 * (cl2 - 0.5);
  arms *= armFade * clump;

  // Dark dust lanes hugging the inner edge of each arm.
  float dw = (0.075 + 0.13 * r) * uBlur;
  float dsum = ridge(thW - phase + 0.33, dw) + ridge(thW - phase - PI + 0.33, dw)
             + 0.45 * ridge(thW - phase - PI * 0.5 + 0.33, dw * 1.35) + 0.45 * ridge(thW - phase - PI * 1.5 + 0.33, dw * 1.35);
  float dustN = 0.42 + 0.80 * fbm(p * 11.0 + uSeed * 5.0 + 37.0);
  float dust = clamp(dsum * dustN * 1.6, 0.0, 1.0) * smoothstep(0.05, 0.16, r) * (1.0 - smoothstep(0.78, 0.98, r));

  vec3 cArm = vec3(0.44, 0.54, 0.88);
  vec3 cYoung = vec3(0.82, 0.88, 0.97);
  vec3 cDisk = vec3(0.48, 0.50, 0.62);
  vec3 cBulge = vec3(1.0, 0.70, 0.42);
  vec3 cCore = vec3(1.0, 0.86, 0.62);
  vec3 cHii = vec3(1.0, 0.42, 0.46);

  float disk = exp(-r * 3.4) * 0.09 * (0.55 + 0.65 * cl);
  vec3 col = cDisk * disk;
  col += cArm * arms * 0.30;
  col += cYoung * pow(arms, 2.0) * 0.16 * smoothstep(0.30, 0.78, cl2);
  float hii = smoothstep(0.60, 0.80, fbm(p * 13.0 + uSeed * 7.0 + 21.0)) * arms;
  col += cHii * hii * 0.10;

  // Elongated bar + warm bulge (no round halo).
  vec2 bp = mat2(0.86, -0.5, 0.5, 0.86) * p;
  float bar = exp(-pow(bp.x / 0.30, 2.0) - pow(bp.y / 0.085, 2.0)) * 0.5;
  float bulge = exp(-r / 0.16) * 0.30 + bar * 0.16;
  col += cBulge * bulge;

  // Compact core — placed BEFORE dust so the central lane can cross it; no overexposed blob.
  col += cCore * exp(-pow(r / (0.055 * uCore), 1.8)) * 0.5;

  // Dust absorbs all light (multiplicative).
  col *= 1.0 - uDust * dust;

  // Subtle warm inner glow, kept faint and contained.
  col += vec3(1.0, 0.82, 0.58) * exp(-pow(r / 0.09, 2.0)) * 0.05;

  float edge = 1.0 - smoothstep(1.02, 1.28, r);
  gl_FragColor = vec4(col * uTint * edge * uBright, 1.0);
}`;
const GALAXY_VS = `uniform float uR; varying vec2 vP; void main(){ vP = position.xy / uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Same full-quality galaxy shader for the main galaxy AND the distant ones — only the seed,
// arm count/pitch, tint, dust, core scale and inclination differ (no simplified blobs).
function galaxyMaterial(opts = {}) {
  const { bright = 1, seed = 0, arms = 2, pitch = 3.25, tint = [1, 1, 1], dust = 0.92, core = 1, blur = 1, radius = GAL.R } = opts;
  return new THREE.ShaderMaterial({
    uniforms: {
      uBright: { value: bright },
      uSeed: { value: new THREE.Vector2(seed * 13.7, seed * 7.3) },
      uArms: { value: arms }, uPitch: { value: pitch },
      uTint: { value: new THREE.Color(tint[0], tint[1], tint[2]) },
      uDust: { value: dust }, uCore: { value: core }, uBlur: { value: blur }, uR: { value: radius }
    },
    vertexShader: GALAXY_VS, fragmentShader: GALAXY_FS,
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
}
const galaxyMat = galaxyMaterial();
const galaxyPlane = new THREE.Mesh(new THREE.PlaneGeometry(GAL.R * 2.56, GAL.R * 2.56), galaxyMat);
galaxyPlane.frustumCulled = false;
galaxySpin.add(galaxyPlane);

function buildGalaxyParticles() {
  const pop = mobile() ? 0.62 : 1;
  const R = GAL.R;
  const d = newData();
  // spiral arm stars — flocculent (angular + radial noise), less white, less dense
  const nArms = Math.round(95000 * pop);
  for (let i = 0; i < nArms; i++) {
    const r = 0.06 + Math.pow(rand(), 0.82) * 0.97;
    const major = rand() < 0.66;
    const off = major ? (rand() < 0.5 ? 0 : Math.PI) : (rand() < 0.5 ? Math.PI * 0.5 : Math.PI * 1.5);
    const ph = 3.25 * Math.log(1 + r * 13);
    const th0 = ph + off;
    const th = th0 + gauss() * (0.10 + 0.19 * r) + (fbmJS(r * 5.0, th0 * 0.9) - 0.5) * 0.55;
    const rr = r * (1 + gauss() * 0.030);
    const x = Math.cos(th) * rr * R, y = Math.sin(th) * rr * R, z = gauss() * (0.006 + 0.018 * r) * R;
    let c;
    const k = rand();
    if (k < 0.52) c = mix([0.43, 0.58, 0.95], [0.66, 0.78, 0.98], rand());
    else if (k < 0.80) c = mix([0.76, 0.83, 0.98], [0.93, 0.95, 1.0], rand());
    else if (k < 0.94) c = mix([1.0, 0.80, 0.55], [1.0, 0.92, 0.80], rand());
    else c = mix([1.0, 0.60, 0.40], [1.0, 0.78, 0.52], rand());
    const mag = Math.pow(rand(), 4.0);
    push(d, x, y, z, c, 0.10 + mag * 0.42, 0.12 + rand() * 0.28 + mag * 0.20);
  }
  // bulge stars
  const nBulge = Math.round(26000 * pop);
  for (let i = 0; i < nBulge; i++) {
    const s = 0.030 + Math.pow(rand(), 1.7) * 0.115;
    const x = gauss() * s * R * 0.95, y = gauss() * s * R * 0.62, z = gauss() * s * R * 0.48;
    const c = mix([1.0, 0.72, 0.44], [1.0, 0.92, 0.80], rand());
    const mag = Math.pow(rand(), 3.0);
    push(d, x, y, z, c, 0.10 + mag * 0.34, 0.12 + rand() * 0.26 + mag * 0.16);
  }
  // smooth disk field
  const nDisk = Math.round(26000 * pop);
  for (let i = 0; i < nDisk; i++) {
    const r = Math.min(1.02, -0.36 * Math.log(Math.max(1e-5, rand())));
    const a = rand() * TAU;
    const c = mix([0.55, 0.66, 1.0], [0.92, 0.92, 0.9], rand());
    push(d, Math.cos(a) * r * R, Math.sin(a) * r * R, gauss() * 0.012 * R, c, 0.10 + rand() * 0.16, 0.10 + rand() * 0.24);
  }
  return makeStars(d, 0, { twinkle: 0.7, cap: 26, near: 2.2 });
}
function fbmJS(x, y) {
  let s = 0, a = 0.5;
  for (let i = 0; i < 5; i++) {
    s += a * Math.sin(x * 1.9 + i * 4.7 + Math.sin(y * 2.1 + i * 1.3)) * Math.sin(y * 1.4 + i * 2.9 + x * 0.7);
    x *= 2.05; y *= 2.05; a *= 0.5;
  }
  return clamp(0.5 + 0.42 * s, 0, 1);
}


// star layer for the galaxies we fly through (volumetric, own colour palette)
function buildTransitStars(R, warm, phaseShift, style = 'spiral', dens = 1) {
  const d = newData();
  const pop = mobile() ? 0.68 : 1;
  const pal = warm
    ? (k) => k < 0.45 ? mix([1.0, 0.78, 0.44], [1.0, 0.93, 0.74], rand())
           : k < 0.85 ? mix([1.0, 0.88, 0.66], [1.0, 0.96, 0.88], rand())
                     : mix([1.0, 0.60, 0.36], [1.0, 0.80, 0.55], rand())
    : (k) => k < 0.55 ? mix([0.34, 0.60, 1.0], [0.58, 0.80, 1.0], rand())
           : k < 0.86 ? mix([0.72, 0.83, 1.0], [0.92, 0.96, 1.0], rand())
                     : mix([1.0, 0.82, 0.58], [1.0, 0.93, 0.8], rand());
  const sizeK = R / GAL.R;
  const n = Math.round(24000 * pop * dens);
  if (style === 'elliptical') {
    // smooth ellipsoid — no arms
    for (let i = 0; i < n; i++) {
      const sc = 0.035 + Math.pow(rand(), 1.8) * 0.30;
      const x = gauss() * sc * R, y = gauss() * sc * R * 0.80, z = gauss() * sc * R * 0.62;
      const mag = Math.pow(rand(), 4.0);
      push(d, x, y, z, pal(rand()), (0.10 + mag * 0.42) * sizeK, 0.14 + rand() * 0.26 + mag * 0.20);
    }
  } else if (style === 'irregular') {
    const nC = 4 + Math.floor(rand() * 3);
    const clumps = [];
    for (let c = 0; c < nC; c++) clumps.push([gauss() * 0.26 * R, gauss() * 0.2 * R, gauss() * 0.12 * R, (0.05 + rand() * 0.12) * R]);
    for (let i = 0; i < n; i++) {
      const c = clumps[Math.floor(rand() * nC)];
      const x = c[0] + gauss() * c[3], y = c[1] + gauss() * c[3], z = c[2] + gauss() * c[3] * 0.7;
      const mag = Math.pow(rand(), 4.0);
      push(d, x, y, z, pal(rand()), (0.10 + mag * 0.42) * sizeK, 0.12 + rand() * 0.26 + mag * 0.20);
    }
  } else if (style === 'edgeon') {
    // thin disk, group rotation tilts it to be seen edge-on
    for (let i = 0; i < n; i++) {
      const r = Math.min(1.05, -0.30 * Math.log(Math.max(1e-5, rand())));
      const a = rand() * TAU;
      const x = Math.cos(a) * r * R, y = Math.sin(a) * r * R;
      const z = gauss() * 0.020 * R * (0.5 + r);
      const mag = Math.pow(rand(), 4.0);
      push(d, x, y, z, pal(rand()), (0.10 + mag * 0.42) * sizeK, 0.12 + rand() * 0.26 + mag * 0.20);
    }
  } else if (style === 'spiral4') {
    for (let i = 0; i < n; i++) {
      const r = 0.06 + Math.pow(rand(), 0.82) * 0.95;
      const arm = Math.floor(rand() * 4) * (Math.PI / 2);
      const ph = 3.25 * Math.log(1 + r * 13) + phaseShift + arm;
      const th = ph + gauss() * (0.10 + 0.19 * r) + (fbmJS(r * 5.0, ph * 0.9) - 0.5) * 0.55;
      const rr = r * (1 + gauss() * 0.030);
      const x = Math.cos(th) * rr * R, y = Math.sin(th) * rr * R, z = gauss() * (0.006 + 0.018 * r) * R;
      const mag = Math.pow(rand(), 4.0);
      push(d, x, y, z, pal(rand()), (0.10 + mag * 0.42) * sizeK, 0.12 + rand() * 0.28 + mag * 0.20);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const r = 0.06 + Math.pow(rand(), 0.82) * 0.95;
      const major = rand() < 0.66;
      const off = major ? (rand() < 0.5 ? 0 : Math.PI) : (rand() < 0.5 ? Math.PI * 0.5 : Math.PI * 1.5);
      const ph = 3.25 * Math.log(1 + r * 13) + phaseShift;
      const th0 = ph + off;
      const th = th0 + gauss() * (0.10 + 0.19 * r) + (fbmJS(r * 5.0, th0 * 0.9) - 0.5) * 0.55;
      const rr = r * (1 + gauss() * 0.030);
      const x = Math.cos(th) * rr * R, y = Math.sin(th) * rr * R, z = gauss() * (0.006 + 0.018 * r) * R;
      const mag = Math.pow(rand(), 4.0);
      push(d, x, y, z, pal(rand()), (0.10 + mag * 0.42) * sizeK, 0.12 + rand() * 0.28 + mag * 0.20);
    }
  }
  if (style !== 'elliptical') {
    const nBulge = Math.round(6000 * pop * dens);
    for (let i = 0; i < nBulge; i++) {
      const sc = 0.030 + Math.pow(rand(), 1.7) * 0.115;
      const x = gauss() * sc * R * 0.95, y = gauss() * sc * R * 0.62, z = gauss() * sc * R * 0.48;
      const mag = Math.pow(rand(), 3.0);
      push(d, x, y, z, pal(rand()), (0.10 + mag * 0.34) * sizeK, 0.12 + rand() * 0.26 + mag * 0.16);
    }
  }
  return makeStars(d, 0, { twinkle: 0.7, cap: 26, near: 2.2 });
}

// spherical star cluster — the camera actually flies through its volume
function buildStarCluster(R, warm) {
  const d = newData();
  const pop = mobile() ? 0.68 : 1;
  const pal = warm === 'violet'
    ? (k) => k < 0.5 ? mix([0.72, 0.52, 1.0], [0.9, 0.72, 1.0], rand())
           : k < 0.85 ? mix([0.95, 0.78, 1.0], [1.0, 0.9, 1.0], rand())
                     : mix([1.0, 0.62, 0.84], [1.0, 0.82, 0.95], rand())
    : warm
    ? (k) => k < 0.45 ? mix([1.0, 0.80, 0.46], [1.0, 0.94, 0.76], rand())
           : k < 0.85 ? mix([1.0, 0.88, 0.66], [1.0, 0.96, 0.88], rand())
                     : mix([1.0, 0.62, 0.38], [1.0, 0.82, 0.56], rand())
    : (k) => k < 0.55 ? mix([0.40, 0.62, 1.0], [0.62, 0.82, 1.0], rand())
           : k < 0.86 ? mix([0.76, 0.84, 1.0], [0.94, 0.97, 1.0], rand())
                     : mix([1.0, 0.84, 0.62], [1.0, 0.94, 0.82], rand());
  const sizeK = R / GAL.R;
  const n = Math.round(30000 * pop);
  for (let i = 0; i < n; i++) {
    const r = R * Math.pow(rand(), 1.45);       // dense core -> sparse halo
    const cz = rand() * 2 - 1, ph = rand() * TAU, ss = Math.sqrt(1 - cz * cz);
    const x = ss * Math.cos(ph) * r, y = cz * r, z = ss * Math.sin(ph) * r;
    const mag = Math.pow(rand(), 4.0);
    push(d, x, y, z, pal(rand()), (0.10 + mag * 0.42) * sizeK, 0.12 + rand() * 0.26 + mag * 0.22);
  }
  const nCore = Math.round(6000 * pop);
  for (let i = 0; i < nCore; i++) {
    const sc = 0.05 + 0.12 * rand();
    const x = gauss() * sc * R, y = gauss() * sc * R, z = gauss() * sc * R;
    const mag = Math.pow(rand(), 3.0);
    push(d, x, y, z, pal(rand()), (0.10 + mag * 0.34) * sizeK, 0.12 + rand() * 0.26 + mag * 0.18);
  }
  return makeStars(d, 0, { twinkle: 0.7, cap: 8, near: 10 });   // cap+dim very close stars: same count, far less fill-rate overdraw during fly-through
}
galaxySpin.add(buildGalaxyParticles());
// soft volumetric gas clouds inside the disk so flying through has real depth
{
  const mist = newData();
  for (let i = 0, n = mobile() ? 650 : 1500; i < n; i++) {
    const r = 0.08 + Math.pow(rand(), 0.8) * 0.95;
    const off = rand() < 0.7 ? (rand() < 0.5 ? 0 : Math.PI) : (rand() < 0.5 ? Math.PI * 0.5 : Math.PI * 1.5);
    const th = 3.25 * Math.log(1 + 13 * r) + off + gauss() * 0.22;
    const x = Math.cos(th) * r * GAL.R, y = Math.sin(th) * r * GAL.R, z = gauss() * (0.012 + 0.022 * r) * GAL.R;
    const c = rand() < 0.22 ? mix([1.0, 0.5, 0.42], [1.0, 0.8, 0.7], rand()) : mix([0.32, 0.46, 1.0], [0.8, 0.86, 1.0], rand());
    push(mist, x, y, z, c, (1.6 + rand() * 3.8) * (0.7 + r), 0.018 + rand() * 0.032);
  }
  galaxySpin.add(makeStars(mist, 1, { twinkle: 0, cap: 44, near: 5 }));
}

// soft halo / globular clusters around the galaxy
const halo = newData();
for (let i = 0; i < 120; i++) {
  const r = 0.35 + Math.pow(rand(), 0.7) * 1.05;
  const a = rand() * TAU, h = (rand() * 2 - 1) * 0.5;
  const x = Math.cos(a) * r * GAL.R * Math.sqrt(1 - h * h), y = Math.sin(a) * r * GAL.R * Math.sqrt(1 - h * h), z = h * r * GAL.R * 0.75;
  push(halo, x, y, z, mix([1.0, 0.82, 0.6], [0.72, 0.8, 1.0], rand()), 1.0 + rand() * 2.2, 0.035 + rand() * 0.07);
}
galaxySpin.add(makeStars(halo, 1, { twinkle: 0 }));

/* =====================================================================
   3. Deep-space starfield (满天繁星 + parallax)
   ===================================================================== */
function buildStarfield() {
  const d = newData();
  const pop = mobile() ? 0.5 : 1;
  const palette = [
    [[0.66, 0.78, 1.0], 0.42],
    [[0.92, 0.95, 1.0], 0.28],
    [[1.0, 0.90, 0.72], 0.16],
    [[1.0, 0.72, 0.50], 0.09],
    [[1.0, 0.58, 0.46], 0.05]
  ];
  function pickColor() {
    let k = rand(), acc = 0;
    for (const [c, p] of palette) { acc += p; if (k <= acc) return mix(c, [1, 1, 1], rand() * 0.25); }
    return palette[0][0];
  }
  // far sky shell
  for (let i = 0, n = Math.round(185000 * pop); i < n; i++) {
    const u = rand() * 2 - 1, a = rand() * TAU, s = Math.sqrt(1 - u * u);
    const r = 300 + rand() * 130;
    const mag = Math.pow(rand(), 2.7);
    push(d, s * Math.cos(a) * r, u * r, s * Math.sin(a) * r, pickColor(), (0.15 + 0.85 * mag) * r / 340, 0.16 + 0.84 * mag);
  }
  // bright star river hugging the Milky Way band — denser, more gorgeous star sea
  {
    const L0 = Math.hypot(-0.564, -0.784, 0.257);
    const nx = -0.564 / L0, ny = -0.784 / L0, nz = 0.257 / L0;
    let b1x = ny, b1y = -nx, b1z = 0; const L1 = Math.hypot(b1x, b1y, b1z); b1x /= L1; b1y /= L1;
    const b2x = ny * b1z - nz * b1y, b2y = nz * b1x - nx * b1z, b2z = nx * b1y - ny * b1x;
    for (let i = 0, n = Math.round(60000 * pop); i < n; i++) {
      const th = rand() * TAU;
      const lat = (rand() + rand() + rand() + rand() - 2) * 0.085;
      let dx = b1x * Math.cos(th) + b2x * Math.sin(th) + nx * lat;
      let dy = b1y * Math.cos(th) + b2y * Math.sin(th) + ny * lat;
      let dz = b1z * Math.cos(th) + b2z * Math.sin(th) + nz * lat;
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      const r = 300 + rand() * 125;
      const mag = Math.pow(rand(), 2.5);
      push(d, dx * r, dy * r, dz * r, pickColor(), (0.14 + 0.8 * mag) * r / 340, 0.16 + 0.82 * mag);
    }
  }
  // mid shell
  for (let i = 0, n = Math.round(14000 * pop); i < n; i++) {
    const u = rand() * 2 - 1, a = rand() * TAU, s = Math.sqrt(1 - u * u);
    const r = 80 + rand() * 170;
    const mag = Math.pow(rand(), 3.4);
    push(d, s * Math.cos(a) * r, u * r, s * Math.sin(a) * r, pickColor(), (0.045 + 0.16 * mag) * r / 160, 0.18 + 0.66 * mag);
  }
  // near stars for parallax along the flight corridor
  for (let i = 0, n = Math.round(2400 * pop); i < n; i++) {
    const x = (rand() - 0.5) * 100, y = (rand() - 0.5) * 64, z = -30 + rand() * 130;
    if (Math.hypot(x, y) < 5.5 && Math.abs(z) < 8) continue;
    const mag = Math.pow(rand(), 2.6);
    push(d, x, y, z, pickColor(), 0.010 + 0.04 * mag, 0.14 + 0.60 * mag);
  }
  // hero stars with soft 4-point flares — a touch of sparkle over the sea
  const hd = newData();
  for (let i = 0, n = Math.round(2600 * pop); i < n; i++) {
    const u = rand() * 2 - 1, a = rand() * TAU, s = Math.sqrt(1 - u * u);
    const r = 300 + rand() * 120;
    const bright = rand() < 0.35;
    push(hd, s * Math.cos(a) * r, u * r, s * Math.sin(a) * r,
      bright ? [1.0, 0.86, 0.68] : pickColor(), 0.5 + rand() * 1.1, 0.45 + rand() * 0.4);
  }
  const grp = new THREE.Group();
  grp.add(makeStars(d, 0, { twinkle: 1 }));
  grp.add(makeStars(hd, 2, { twinkle: 1 }));
  return grp;
}
scene.add(buildStarfield());

// Opening fly-through: near stars + streaks around the first camera move, so the
// Milky Way band opening feels like flying straight through a star field.
{
  const a0 = new THREE.Vector3(70, 34, 210), a1 = new THREE.Vector3(80.4, 21.0, 191.8);   // along the initial view/travel direction (matches the opening look)
  const vdir = a1.clone().sub(a0).normalize();
  const p0 = a0.clone().addScaledVector(vdir, -70);
  const p1 = a1.clone().addScaledVector(vdir, 70);
  const e1 = new THREE.Vector3().crossVectors(vdir, new THREE.Vector3(0, 1, 0)).normalize();
  const e2 = new THREE.Vector3().crossVectors(vdir, e1).normalize();
  const rnd = Math.random;
  const dd = newData();
  const N = Math.round(28000 * (mobile() ? 0.5 : 1));
  for (let i = 0; i < N; i++) {
    const u = rnd();
    const rad = 0.3 + 16 * Math.pow(rnd(), 1.9);
    const ang = rnd() * TAU;
    const off1 = Math.cos(ang) * rad, off2 = Math.sin(ang) * rad;
    const cx = p0.x + (p1.x - p0.x) * u, cy = p0.y + (p1.y - p0.y) * u, cz = p0.z + (p1.z - p0.z) * u;
    const mag = Math.pow(rnd(), 2.2);
    const cc = rnd() < 0.35 ? mix([1.0, 0.86, 0.64], [1.0, 0.96, 0.86], rnd()) : mix([0.68, 0.80, 1.0], [0.95, 0.97, 1.0], rnd());
    push(dd, cx + e1.x * off1 + e2.x * off2, cy + e1.y * off1 + e2.y * off2, cz + e1.z * off1 + e2.z * off2,
      cc, 0.012 + 0.045 * mag, 0.20 + 0.6 * mag);
  }
  scene.add(makeStars(dd, 0, { twinkle: 1, near: 7, cap: 3.2 }));

  // very faint short speed streaks — subtle "passing through" cue without scratch-like lines
  const lg = new THREE.BufferGeometry();
  const lpos = [], lcol = [];
  for (let i = 0; i < 420; i++) {
    const u = rnd();
    const rad = 1.5 + 20 * Math.pow(rnd(), 1.6);
    const ang = rnd() * TAU;
    const off1 = Math.cos(ang) * rad, off2 = Math.sin(ang) * rad;
    const cx = p0.x + (p1.x - p0.x) * u + e1.x * off1 + e2.x * off2;
    const cy = p0.y + (p1.y - p0.y) * u + e1.y * off1 + e2.y * off2;
    const cz = p0.z + (p1.z - p0.z) * u + e1.z * off1 + e2.z * off2;
    const L = 0.8 + rnd() * 2.4;
    lpos.push(cx, cy, cz, cx + vdir.x * L, cy + vdir.y * L, cz + vdir.z * L);
    const b = 0.10 + rnd() * 0.22;
    lcol.push(b * 0.72, b * 0.82, b, b * 0.72, b * 0.82, b);
  }
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
  lg.setAttribute('color', new THREE.Float32BufferAttribute(lcol, 3));
  scene.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false
  })));

}

/* =====================================================================
   3b. Multi-scale deep field: REAL galaxy photographs (NASA/ESA/STScI,
   public domain — see assets/SOURCES.json) serve as the distant galaxy
   billboards. Photographic galaxies read as a real universe; the procedural
   shader stays reserved for the main galaxy (and the flies-through ones).
   ===================================================================== */
const distantGalaxies = new THREE.Group();
scene.add(distantGalaxies);
const FAR_SPECS = [
  // x, y, z, R, rx, ry, rz, warm, phaseShift, style
  [-238, 122, -374, 59, -0.5, 0.3, 0.6, true, 0.7, 'spiral'],
  [238, 108, -403, 75, -1.25, 0.2, -0.4, false, 1.9, 'edgeon'],
  [-310, -50, -274, 42, -0.2, 0.9, 1.2, true, 2.3, 'elliptical'],
  [180, -137, -360, 53, -0.4, 0.4, 1.0, false, 3.1, 'spiral4'],
  [50, 173, -432, 66, -0.4, 0.5, -0.8, true, 4.2, 'irregular'],
  [-173, -166, -288, 40, -1.45, 0.1, 0.5, false, 5.0, 'edgeon'],
  [288, 43, -374, 48, -0.6, 0.6, -1.0, true, 5.8, 'elliptical'],
  [-79, 151, -302, 35, -1.35, 0.2, 0.3, false, 6.6, 'spiral4'],
  [209, -94, -238, 33, -1.5, 0.3, 0.7, true, 7.4, 'irregular'],
  [-390, 20, -560, 30, -0.7, 0.4, -0.6, false, 8.1, 'irregular'],
  // a full 360-degree spread so the universe never runs out around the tree
  [170, 180, 330, 50, -0.5, 0.4, 0.3, false, 9.1, 'spiral'],
  [-230, 120, 300, 45, -0.3, 0.8, 1.0, true, 9.9, 'spiral4'],
  [-60, -140, 420, 55, -0.6, 0.2, 0.4, true, 10.7, 'elliptical'],
  [250, -160, 280, 45, -1.3, 0.3, 0.6, false, 11.4, 'spiral4'],
  [420, 40, 60, 50, -0.4, 0.5, 0.2, true, 12.2, 'spiral'],
  [-420, 30, 80, 50, -0.6, 0.7, 0.8, false, 12.9, 'edgeon'],
  [-50, 380, 120, 45, -0.3, 0.4, 0.5, true, 13.6, 'irregular'],
  [120, -360, 150, 40, -1.2, 0.3, 0.2, false, 14.3, 'elliptical'],
  [330, 250, -140, 45, -0.5, 0.6, 0.9, true, 15.0, 'spiral'],
  [-330, -220, -120, 45, -0.4, 0.3, 0.6, false, 15.8, 'spiral4'],
  [60, 420, -100, 40, -1.4, 0.2, 0.4, true, 16.5, 'edgeon'],
  [-140, -380, -80, 40, -0.3, 0.5, 0.7, false, 17.1, 'irregular'],
  [0, 0, 430, 55, -0.6, 0.2, 0.3, true, 17.9, 'spiral4'],
  [0, 0, -480, 60, -0.4, 0.3, 0.5, false, 18.6, 'spiral'],
  [-321, -69, 34, 34, -0.35, 0.3, 0.5, true, 19.0, 'spiral', 0.45],
  [-379, -28, 123, 40, -0.35, 0.3, 0.5, false, 19.7, 'spiral4', 0.45],
  [-406, 33, 234, 46, -0.35, 0.3, 0.5, true, 20.4, 'elliptical', 0.45],
  [-240, 69, 216, 52, -0.35, 0.3, 0.5, false, 21.1, 'irregular', 0.45],
  [-230, -83, 317, 58, -1.35, 0.3, 0.5, true, 21.8, 'edgeon', 0.45],
  [-191, -33, 428, 34, -0.35, 0.3, 0.5, false, 22.5, 'spiral', 0.45],
  [-68, 23, 322, 40, -0.35, 0.3, 0.5, true, 23.2, 'spiral4', 0.45],
  [0, 83, 391, 46, -0.35, 0.3, 0.5, false, 23.9, 'elliptical', 0.45],
  [96, -98, 450, 52, -0.35, 0.3, 0.5, true, 24.6, 'irregular', 0.45],
  [134, -23, 301, 58, -1.35, 0.3, 0.5, false, 25.3, 'edgeon', 0.45],
  [235, 28, 323, 34, -0.35, 0.3, 0.5, true, 26.0, 'spiral', 0.45],
  [342, 98, 308, 40, -0.35, 0.3, 0.5, false, 26.7, 'spiral4', 0.45],
  [280, -69, 161, 46, -0.35, 0.3, 0.5, true, 27.4, 'elliptical', 0.45],
  [379, -28, 123, 52, -0.35, 0.3, 0.5, false, 28.1, 'irregular', 0.45],
  [466, 33, 49, 58, -1.35, 0.3, 0.5, true, 28.8, 'edgeon', 0.45],
  [321, 69, -34, 34, -0.35, 0.3, 0.5, false, 29.5, 'spiral', 0.45],
  [372, -83, -121, 40, -0.35, 0.3, 0.5, true, 30.2, 'spiral4', 0.45],
  [406, -33, -234, 46, -0.35, 0.3, 0.5, false, 30.9, 'elliptical', 0.45]
];
for (const [x, y, z, R, rx, ry, rz, warm, ps, style, dens = 1] of FAR_SPECS) {
  const grp = new THREE.Group();
  grp.position.set(x, y, z); grp.rotation.set(rx, ry, rz);
  grp.add(buildTransitStars(R, warm, ps, style, dens));
  distantGalaxies.add(grp);
}
// many tiny unresolved galaxies across the deep field
{
  const tiny = newData();
  for (let i = 0, n = 420; i < n; i++) {
    const u = rand() * 2 - 1, a = rand() * TAU, s = Math.sqrt(1 - u * u);
    const rr = 320 + rand() * 180;
    const warm = rand() < 0.55;
    const c = warm ? mix([1.0, 0.82, 0.6], [1.0, 0.94, 0.8], rand()) : mix([0.5, 0.64, 0.95], [0.8, 0.86, 1.0], rand());
    push(tiny, s * Math.cos(a) * rr, u * rr, s * Math.sin(a) * rr, c, 1.2 + rand() * 1.6, 0.05 + rand() * 0.10);
  }
  distantGalaxies.add(makeStars(tiny, 1, { twinkle: 0, cap: 4, near: 2 }));
}

// a few hero stars with flares near the flight path
const heroes = newData();
const heroPos = [[24, 12, 38], [-22, 9, 30], [16, -10, 24], [-14, 14, 52], [30, 3, 12], [-28, -6, 8], [10, 16, 20]];
for (const [x, y, z] of heroPos) {
  const c = rand() < 0.5 ? [0.72, 0.84, 1.0] : [1.0, 0.86, 0.68];
  push(heroes, x, y, z, c, 0.26 + rand() * 0.16, 0.9);
}
scene.add(makeStars(heroes, 2, { twinkle: 0.35 }));

/* =====================================================================
   4. The tree (spiral of starlight)
   ===================================================================== */
function spiral(t, offset = 0) {
  const a = t * TAU * 5.3 + offset;
  const r = 2.72 * Math.pow(t, 0.86) * (1 + 0.06 * Math.sin(t * 31));
  return [r * Math.cos(a), 3.55 - 6.25 * t + 0.12 * Math.sin(a), r * Math.sin(a)];
}
const orderOf = (y) => clamp((y + 2.75) / 6.4, 0, 1);

const tree = new THREE.Group();
scene.add(tree);
{
  const pop = mobile() ? 0.45 : 1;
  const needles = newData(), helix = newData(), garland = newData(), sparks = newData(), orbs = newData(), orbsCore = newData(), arch = newData();
  // cone foliage fill
  for (let i = 0, n = Math.round(40000 * pop); i < n; i++) {
    const t = Math.pow(rand(), 0.92);
    const Rr = 2.72 * Math.pow(t, 0.86) * (1 + 0.06 * Math.sin(t * 31));
    const r = Rr * (0.10 + 0.90 * Math.sqrt(rand()));
    const a = rand() * TAU;
    const x = r * Math.cos(a), z = r * Math.sin(a), y = 3.55 - 6.25 * t + gauss() * 0.11;
    let c = mix([0.42, 0.62, 1.0], [0.76, 0.85, 1.0], rand());
    if (rand() < 0.24) c = mix([1.0, 0.72, 0.38], [1.0, 0.92, 0.74], rand());
    push(needles, x, y, z, c, 0.011 + Math.pow(rand(), 3) * 0.028, 0.24 + rand() * 0.44, orderOf(y));
  }
  // helix dust
  for (let i = 0, n = Math.round(42000 * pop); i < n; i++) {
    const t = Math.pow(rand(), 0.8);
    const a = t * TAU * 5.3 + gauss() * 0.42 + (rand() < 0.12 ? Math.PI : 0);
    const Rr = 2.72 * Math.pow(t, 0.86);
    let r = Rr * (0.90 + gauss() * 0.13);
    if (rand() < 0.16) r *= rand();
    const x = r * Math.cos(a), z = r * Math.sin(a), y = 3.55 - 6.25 * t + gauss() * (0.05 + 0.15 * t) + 0.10 * Math.sin(a);
    let c = mix([0.42, 0.62, 1.0], [0.78, 0.86, 1.0], rand());
    if (rand() < 0.30) c = mix([1.0, 0.72, 0.38], [1.0, 0.92, 0.74], rand());
    push(helix, x, y, z, c, 0.014 + Math.pow(rand(), 3) * 0.040, 0.26 + rand() * 0.46, orderOf(y));
  }
  // golden garland along the spiral
  for (let i = 0, n = Math.round(15000 * pop); i < n; i++) {
    const t = rand();
    const p = spiral(t, 0.52 + gauss() * 0.018);
    const c = mix([1.0, 0.66, 0.30], [1.0, 0.92, 0.76], rand());
    push(garland, p[0] + gauss() * 0.012, p[1] + gauss() * 0.012, p[2] + gauss() * 0.012, c, 0.018 + rand() * 0.030, 0.28 + rand() * 0.40, orderOf(p[1]));
  }
  // bright sparks
  for (let i = 0, n = Math.round(210 * pop); i < n; i++) {
    const t = rand();
    const p = spiral(t, 0.52 + gauss() * 0.04);
    push(sparks, p[0], p[1], p[2], [1.0, 0.90, 0.72], 0.08 + Math.pow(rand(), 2) * 0.24, 0.55 + rand() * 0.4, orderOf(p[1]));
  }
  // ornaments
  for (let i = 0; i < 130; i++) {
    const t = Math.pow(rand(), 0.9);
    const p = spiral(t, 0.52 + gauss() * 0.14);
    const k = rand();
    const hue = k < 0.55 ? [1.0, 0.58, 0.22] : k < 0.85 ? [0.45, 0.70, 1.0] : [1.0, 0.48, 0.55];
    const o = orderOf(p[1]);
    push(orbs, p[0], p[1], p[2], hue, 0.30 + rand() * 0.40, 0.26, o);
    push(orbsCore, p[0], p[1], p[2], mix(hue, [1, 1, 1], 0.55), 0.08 + rand() * 0.08, 1.0, o);
  }
  // base ring
  for (let i = 0; i < Math.round(2600 * pop); i++) {
    const a = rand() * TAU, r = 3.3 + gauss() * 0.12;
    const y = -2.78 + gauss() * 0.08;
    push(arch, r * Math.cos(a), y, r * Math.sin(a), mix([0.55, 0.70, 1.0], [1.0, 0.82, 0.55], rand()), 0.012 + rand() * 0.020, 0.10 + rand() * 0.26, orderOf(y));
  }
  tree.add(
    makeStars(needles, 0, { orderReveal: true }),
    makeStars(helix, 0, { orderReveal: true }),
    makeStars(garland, 0, { orderReveal: true }),
    makeStars(sparks, 0, { orderReveal: true }),
    makeStars(orbs, 1, { orderReveal: true, twinkle: 0.6 }),
    makeStars(orbsCore, 0, { orderReveal: true }),
    makeStars(arch, 0, { orderReveal: true })
  );
}

// tree trunk: a slender warm column of stardust that appears once the tree is complete
const trunkAlpha = { value: 0 };
let trunkPoints;
{
  const trunk = newData();
  for (let i = 0, n = 2200; i < n; i++) {
    const v = rand();                         // 0 = top of trunk, 1 = bottom
    const y = -2.55 - v * 1.35;
    const rr = (0.26 + 0.10 * rand()) * (0.65 + 0.55 * v);
    const a = rand() * TAU;
    const c = mix([0.52, 0.33, 0.18], [0.95, 0.72, 0.44], rand());
    push(trunk, Math.cos(a) * rr, y, Math.sin(a) * rr, c, 0.016 + rand() * 0.02, 0.45 + rand() * 0.35, 0);
  }
  trunkPoints = makeStars(trunk, 0, { twinkle: 0.3 });
  trunkPoints.material.uniforms.uAlphaMul = trunkAlpha;
  tree.add(trunkPoints);
}

// top star + burst ring
const topU = { uScale: { value: 1 }, uAlphaMul: { value: 1 } };
const ringU = { uScale: { value: 1 }, uAlphaMul: { value: 1 } };
const topStar = new THREE.Group();
{
  const dFlare = newData(), dGlow = newData();
  push(dFlare, 0, 0, 0, [1.0, 0.94, 0.82], 1.55, 1.0);
  push(dGlow, 0, 0, 0, [1.0, 0.78, 0.50], 1.15, 0.08);
  topStar.add(makeStars(dFlare, 2, { uniforms: topU, twinkle: 0.15 }), makeStars(dGlow, 1, { uniforms: topU, twinkle: 0 }));
  topStar.position.set(0, 3.92, 0);
  topStar.visible = false;
  tree.add(topStar);
}
const ringData = newData();
push(ringData, 0, 0, 0, [1.0, 0.86, 0.62], 0.42, 0.30);
const ringBurst = makeStars(ringData, 1, { uniforms: ringU, twinkle: 0 });
ringBurst.position.set(0, 3.92, 0);
ringBurst.visible = false;
tree.add(ringBurst);

/* =====================================================================
   5. Golden star stream: galaxy arm → tree base → spiral to apex
   ===================================================================== */
galaxyGroup.updateMatrixWorld(true);
const gframe = new THREE.Object3D();
gframe.position.copy(G0);
gframe.rotation.copy(galaxyGroup.rotation);
gframe.updateMatrixWorld(true);
// galaxy-local point (r in galaxy radii, th angle, h height above the disk plane) → world
function galW(r, th, h) {
  return new THREE.Vector3(Math.cos(th) * r * GAL.R, Math.sin(th) * r * GAL.R, h).applyMatrix4(gframe.matrixWorld);
}
function pickOrigin() {
  let best = null;
  for (const off of [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5]) {
    for (let r = 0.40; r <= 0.86; r += 0.05) {
      const th = 3.25 * Math.log(1 + r * 13) + off;
      const v = galW(r, th, 0);
      if (!best || v.z > best.v.z) best = { v, r, th };
    }
  }
  return best;
}
const _o = pickOrigin();
const OR = _o.r, OTH = _o.th;
// The logarithmic arm the journey follows (found by pickOrigin above).
const armOff = OTH - 3.25 * Math.log(1 + OR * 13);
const armTh = (r) => 3.25 * Math.log(1 + r * 13) + armOff;
// The golden ribbon now leaves from the galactic core: the camera spirals down this arm into it.
const origin = galW(0.12, armTh(0.12), 0);
const treeBase = new THREE.Vector3(...spiral(1, 0.52));

const treeCurvePts = [];
for (let i = 0; i <= 240; i++) treeCurvePts.push(new THREE.Vector3(...spiral(1 - i / 240, 0.52)));
const treeCurve = new THREE.CatmullRomCurve3(treeCurvePts);

// Gentle, monotonic curve from the galactic core out toward the tree base — no winding
// loop, so the trailing camera never whips around when following the golden ribbon.
const approach = new THREE.CatmullRomCurve3([
  origin.clone(),
  new THREE.Vector3(-16.5, -9.1, -84.8),
  new THREE.Vector3(-13.3, -11.8, -77.2),
  new THREE.Vector3(-10.4, -13.0, -66.9),
  new THREE.Vector3(-7.8, -12.7, -53.8),
  new THREE.Vector3(-5.6, -10.9, -38.0),
  new THREE.Vector3(-5.5, -9.5, -28.8),
  new THREE.Vector3(-6.9, -7.7, -20.1),
  new THREE.Vector3(-7.9, -5.7, -12.0),
  new THREE.Vector3(-6.9, -3.9, -4.7),
  treeBase.clone()
]);

// On the ribbon's route after the main galaxy core: one full spiral galaxy to fly
// straight through (same disc shader + star volume as the main galaxy), then a
// spherical star cluster.
const routeClusters = [];
{
  const cA = approach.getPointAt(0.28);
  const gA = new THREE.Group();
  gA.position.copy(cA);
  gA.add(buildStarCluster(15, true));   // glowing star-cluster orb instead of a second spiral (no twin-core look)
  scene.add(gA);
  routeClusters.push(gA);

  const cB = approach.getPointAt(0.78);
  const gB = new THREE.Group();
  gB.position.copy(cB);
  gB.add(buildStarCluster(11, 'violet'));
  scene.add(gB);
  routeClusters.push(gB);
}

// combined polyline for ribbon + particles
const pathPts = [], pathU = [];
{
  const N1 = 260, N2 = 760;
  for (let i = 0; i <= N1; i++) pathPts.push(approach.getPointAt(i / N1));
  const baseIdx = pathPts.length - 1;
  for (let i = 1; i <= N2; i++) pathPts.push(treeCurve.getPointAt(i / N2));
  const cum = [0];
  for (let i = 1; i < pathPts.length; i++) cum.push(cum[i - 1] + pathPts[i].distanceTo(pathPts[i - 1]));
  const total = cum[cum.length - 1];
  for (let i = 0; i < cum.length; i++) pathU.push(cum[i] / total);
  var uBase = pathU[baseIdx];
  var pathTotal = total;
}
function pointAtU(u) {
  u = clamp(u, 0, 1);
  let lo = 0, hi = pathU.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pathU[mid] <= u) lo = mid; else hi = mid; }
  const f = (u - pathU[lo]) / Math.max(1e-9, pathU[hi] - pathU[lo]);
  return new THREE.Vector3().lerpVectors(pathPts[lo], pathPts[hi], f);
}

// ribbon (two crossed strips so it reads from any angle)
function buildRibbon() {
  const M = pathPts.length, W = 3;
  const pos = [], uv = [], idx = [];
  const widthFn = (u) => {
    if (u < uBase) return 0.05 + 0.9 * Math.pow(1 - smooth(u, 0, uBase * 0.97), 1.4);
    return 0.056 + 0.016 * Math.sin(u * 260);
  };
  for (let s = 0; s < 2; s++) {
    const base = pos.length / 3;
    const rotOff = s * Math.PI * 0.5;
    for (let i = 0; i < M; i++) {
      const a = pathPts[Math.max(0, i - 1)], b = pathPts[Math.min(M - 1, i + 1)];
      const T = new THREE.Vector3().subVectors(b, a).normalize();
      const Rv = new THREE.Vector3().crossVectors(T, new THREE.Vector3(0, 1, 0));
      if (Rv.lengthSq() < 1e-5) Rv.set(1, 0, 0);
      Rv.normalize();
      const Bv = new THREE.Vector3().crossVectors(T, Rv).normalize();
      const tw = pathU[i] * 85 + rotOff;
      const dir = new THREE.Vector3().addScaledVector(Rv, Math.cos(tw)).addScaledVector(Bv, Math.sin(tw));
      const w = widthFn(pathU[i]);
      for (let j = 0; j < W; j++) {
        const v = j / (W - 1) * 2 - 1;
        pos.push(pathPts[i].x + dir.x * v * w, pathPts[i].y + dir.y * v * w, pathPts[i].z + dir.z * v * w);
        uv.push(pathU[i], j / (W - 1));
        if (i < M - 1 && j < W - 1) { const k = base + i * W + j; idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const ribbonMat = new THREE.ShaderMaterial({
  uniforms: { head: { value: 0 }, clock: uniforms.uTime, uBase: { value: uBase }, uVisible: { value: 0 } },
  vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
varying vec2 v; uniform float head, clock, uBase, uVisible;
void main(){
  float edge = sin(v.y * 3.14159);
  float strands = 0.62 + 0.38 * cos(v.y * 26.0 + sin(v.x * 170.0 - clock * 2.2) * 1.7);
  float reveal = 1.0 - smoothstep(head - 0.003, head, v.x);
  float age = max(head - v.x, 0.0);
  float tail = exp(-age / 0.30);
  float onTree = smoothstep(uBase - 0.008, uBase + 0.02, v.x);
  float bright = reveal * mix(tail, max(tail, 0.36), onTree);
  float headGlow = exp(-age / 0.005) * 1.5;
  vec3 col = mix(vec3(1.0, 0.52, 0.16), vec3(1.0, 0.88, 0.62), edge);
  gl_FragColor = vec4(col * (edge * strands * (bright + headGlow * reveal) * uVisible * 1.05), 1.0);
}`,
  side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
const ribbon = new THREE.Mesh(buildRibbon(), ribbonMat);
ribbon.frustumCulled = false;
scene.add(ribbon);

// stream particles
const streamU = { uHead: { value: 0 }, uVisible: { value: 0 }, uTail: { value: 0.22 } };
const streamMat = new THREE.ShaderMaterial({
  uniforms: { uTime: uniforms.uTime, uFocal: uniforms.uFocal, uHead: streamU.uHead, uVisible: streamU.uVisible, uTail: streamU.uTail },
  vertexShader: `
attribute vec3 aColor; attribute float aSize, aAlpha, aSeed, aU, aSpread;
uniform float uTime, uFocal, uHead, uVisible, uTail;
varying vec3 vColor; varying float vAlpha;
void main(){
  float age = uHead - aU;
  float reveal = smoothstep(0.0, 0.0035, age);
  float tail = exp(-max(age, 0.0) / uTail);
  float live = reveal * tail * uVisible;
  vec3 p = position;
  float ph = aSeed * 43.0;
  p.x += (sin(uTime * 0.9 + ph) * 0.6 + sin(uTime * 2.1 + ph * 1.7) * 0.4) * aSpread;
  p.y += (sin(uTime * 1.1 + ph * 1.3) * 0.6 + cos(uTime * 1.9 + ph) * 0.4) * aSpread;
  p.z += (cos(uTime * 0.8 + ph * 0.7) * 0.6 + sin(uTime * 1.7 + ph * 2.3) * 0.4) * aSpread;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = max(0.5, -mv.z);
  float size = aSize * uFocal / depth;
  float dim = min(1.0, size / 1.15);
  float tw = 0.68 + 0.32 * sin(uTime * (2.0 + aSeed * 3.0) + ph);
  float cap = 26.0;
  dim *= min(1.0, cap / max(size, 1.0));
  gl_PointSize = clamp(size, 1.0, cap);
  vAlpha = aAlpha * live * tw * dim;
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}`,
  fragmentShader: STAR_FS.replace('uniform float uKind;', '').replace(/float f;[\s\S]*?gl_FragColor/, 'float f = exp(-d2 * 30.0) + 0.40 * exp(-d2 * 7.0); f *= 1.0 - smoothstep(0.19, 0.25, d2);\n  gl_FragColor'),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
});
{
  const N = mobile() ? 16000 : 38000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), sd = new Float32Array(N), au = new Float32Array(N), spread = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = rand();
    const p = pointAtU(u);
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
    const c = mix([1.0, 0.58, 0.22], [1.0, 0.94, 0.78], rand());
    col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    const k = smooth(u, uBase * 0.45, uBase);
    size[i] = lerp(0.13 + rand() * 0.24, 0.018 + rand() * 0.040, k) * (0.6 + Math.pow(rand(), 3) * 1.4);
    alpha[i] = 0.40 + rand() * 0.55;
    sd[i] = rand();
    au[i] = u;
    spread[i] = lerp(1.15 + rand() * 0.85, 0.045, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  g.setAttribute('aU', new THREE.BufferAttribute(au, 1));
  g.setAttribute('aSpread', new THREE.BufferAttribute(spread, 1));
  const pts = new THREE.Points(g, streamMat);
  pts.frustumCulled = false;
  scene.add(pts);
}

// glowing head of the stream
const headU = { uScale: { value: 1 }, uAlphaMul: { value: 1 } };
const headData = newData();
push(headData, 0, 0, 0, [1.0, 0.86, 0.58], 1.5, 1.0);
const headFlare = makeStars(headData, 2, { uniforms: headU, twinkle: 0, cap: 40 });
headFlare.visible = false;
scene.add(headFlare);

// beacon star sitting in the galaxy arm (ignites before the stream departs)
const beaconU = { uScale: { value: 0.8 }, uAlphaMul: { value: 1 } };
const beaconData = newData();
push(beaconData, 0, 0, 0, [1.0, 0.80, 0.46], 1.25, 1.0);
const beacon = makeStars(beaconData, 2, { uniforms: beaconU, twinkle: 0.2 });
beacon.position.copy(origin);
scene.add(beacon);

/* =====================================================================
   6. Camera choreography
   ===================================================================== */
const gc = new THREE.Vector3(GAL.x, GAL.y, GAL.z);
const treeLook = new THREE.Vector3(0, 0.82, 0);
const _up = new THREE.Vector3(0, 1, 0);
// camera chasing just behind the golden stream (back/up/side relative to the stream direction)
// Uses a finite-difference tangent over arc-length resampled points — far smoother than the raw
// Catmull-Rom analytic tangent, so the trailing camera never wobbles during the chase.
const trailPts = [];
for (let i = 0; i <= 400; i++) trailPts.push(approach.getPointAt(i / 400));
const RIBBON_GO = 11.4;        // ribbon leaves the galactic core
const RIBBON_ARRIVE = 14.0;    // ribbon reaches the tree base (climax)
function followCam(t, back, up, side) {
  const e = smoother((t - RIBBON_GO) / (RIBBON_ARRIVE - RIBBON_GO));
  const f = e * 400;
  const i0 = Math.min(399, Math.floor(f));
  const a = trailPts[i0], b = trailPts[i0 + 1];
  const T = b.clone().sub(a).normalize();
  const R = new THREE.Vector3().crossVectors(T, _up).normalize();
  const U = new THREE.Vector3().crossVectors(R, T).normalize();
  return a.clone().addScaledVector(T, -back).addScaledVector(U, up).addScaledVector(R, side);
}
// 0–2.4 深空远景 → 2.4–5.2 俯冲进入 → 5.2–11.5 沿旋臂盘旋下沉到核心 →
// 11.4 丝带从核心射出 → 12–13.6 追丝带飞出 → 14.4+ 环绕圣诞树。
// Keys are spaced so the Catmull-Rom tangent stays smooth (no dive / departure spikes).
const camKeys = [
  { t: 0,    p: new THREE.Vector3(70, 34, 210) },
  { t: 1.2,  p: new THREE.Vector3(76.5, 22.7, 189.8) },
  { t: 2.4,  p: new THREE.Vector3(40, 20, 120) },
  { t: 4.0,  p: new THREE.Vector3(10, 6, 40) },
  { t: 5.2,  p: galW(1.02, armTh(1.02) + 0.08, 0.10 * GAL.R) },
  { t: 6.4,  p: galW(0.84, armTh(0.84) + 0.03, 0.055 * GAL.R) },
  { t: 7.6,  p: galW(0.66, armTh(0.66), 0.040 * GAL.R) },
  { t: 8.8,  p: galW(0.50, armTh(0.50), 0.030 * GAL.R) },
  { t: 9.8,  p: galW(0.36, armTh(0.36), 0.026 * GAL.R) },
  { t: 10.6, p: new THREE.Vector3(-28.6, 5.0, -102.5) },
  { t: 11.4, p: followCam(11.4, 14.0, 3.2, 0) },
  { t: 11.8, p: followCam(11.8, 14.0, 3.2, 0) },
  { t: 12.2, p: followCam(12.2, 13.6, 3.2, 0.4) },
  { t: 12.6, p: followCam(12.6, 13.0, 3.1, 0.9) },
  { t: 13.0, p: followCam(13.0, 12.2, 3.0, 1.6) },
  { t: 13.4, p: followCam(13.4, 11.0, 2.8, 2.4) },
  { t: 13.8, p: followCam(13.8, 9.5, 2.6, 3.2) },
  { t: 14.4, p: new THREE.Vector3(-5.5, 2.2, 5.0) },
  { t: 17.5, p: new THREE.Vector3(0.5, 3.0, 11.5) },
  { t: 20.5, p: new THREE.Vector3(4.5, 2.2, 15.0) },
  { t: 23.5, p: new THREE.Vector3(7.18, 1.8, 15.41) },
  { t: 26.5, p: new THREE.Vector3(9.87, 1.4, 14.09) },
  { t: 29.5, p: new THREE.Vector3(12.43, 0.8, 11.59) },
  { t: 32.0, p: new THREE.Vector3(mobile() ? 16.36 : 13.92, 0.35, mobile() ? 10.62 : 9.04) }
];
// precompute non-uniform Catmull-Rom tangents
for (let i = 0; i < camKeys.length; i++) {
  const prev = camKeys[Math.max(0, i - 1)], next = camKeys[Math.min(camKeys.length - 1, i + 1)];
  camKeys[i].m = next.p.clone().sub(prev.p).multiplyScalar(1 / Math.max(1e-6, next.t - prev.t));
}
function camPosAt(t, out) {
  const K = camKeys;
  if (t <= K[0].t) return out.copy(K[0].p);
  if (t >= K[K.length - 1].t) return out.copy(K[K.length - 1].p);
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1].t) i++;
  const a = K[i], b = K[i + 1];
  const h = b.t - a.t, x = (t - a.t) / h;
  const x2 = x * x, x3 = x2 * x;
  const h00 = 2 * x3 - 3 * x2 + 1, h10 = x3 - 2 * x2 + x, h01 = -2 * x3 + 3 * x2, h11 = x3 - x2;
  out.set(
    h00 * a.p.x + h10 * h * a.m.x + h01 * b.p.x + h11 * h * b.m.x,
    h00 * a.p.y + h10 * h * a.m.y + h01 * b.p.y + h11 * h * b.m.y,
    h00 * a.p.z + h10 * h * a.m.z + h01 * b.p.z + h11 * h * b.m.z
  );
  return out;
}
window.__camDbg = { origin: origin.toArray(), OR, OTH, keys: camKeys.map(k => [k.t, ...k.p.toArray().map(n => Math.round(n * 10) / 10)]) };

/* =====================================================================
   7. Interaction / UI
   ===================================================================== */
let yaw = 0.995, targetYaw = 0.995, pitch = 0, targetPitch = 0, zoom = 1, targetZoom = 1;   // arrival orbit angle: puts the Milky Way band on the other side of the tree
if (params.has('yaw')) yaw = targetYaw = parseFloat(params.get('yaw')) || 0;   // debug: inspect the 360° field
let paused = reduced, started = false, drag = false, lastX = 0, lastY = 0, moved = false, pointers = new Map(), lastPinch = 0;
let journey = 0, elapsed = 0, last = performance.now(), frames = 0;

function size() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = mobile() ? 50 : 40;
  camera.updateProjectionMatrix();
  uniforms.uFocal.value = (h * DPR * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
}
window.addEventListener('resize', size);
size();

// Adaptive internal resolution: if frames start taking too long, drop the render scale a
// notch (and restore it when things are smooth again) so the journey never stutters.
let fpsAcc = 0, fpsN = 0;
function applyDPR() {
  renderer.setPixelRatio(DPR);
  composer.setPixelRatio(DPR);
  composer.setSize(innerWidth, innerHeight);
  renderer.setSize(innerWidth, innerHeight);
  uniforms.uFocal.value = (innerHeight * DPR * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
}

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  drag = true; lastX = e.clientX; lastY = e.clientY; moved = false;
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; lastPinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = true; }
});
canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (lastPinch) targetZoom = clamp(targetZoom * d / lastPinch, 0.7, 1.5);
    lastPinch = d; moved = true; return;
  }
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
  targetYaw += dx * 0.007;
  targetPitch = clamp(targetPitch + dy * 0.003, -0.32, 0.35);
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener('pointerup', e => {
  pointers.delete(e.pointerId); drag = pointers.size > 0; lastPinch = 0;
  if (drag) { const p = [...pointers.values()][0]; lastX = p[0]; lastY = p[1]; }
});
canvas.addEventListener('pointercancel', () => { pointers.clear(); drag = false; lastPinch = 0; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  targetZoom = clamp(targetZoom * Math.exp(-e.deltaY * 0.001), 0.7, 1.5);
}, { passive: false });

// soundtrack: Cornfield Chase (same file as 原版/)
const audio = new Audio('./Cornfield%20Chase.mp3');
audio.loop = false; audio.preload = 'auto'; audio.volume = 0.8;
// Cornfield Chase (Interstellar) — measured organ entry ("climax") at ~42.3 s:
// RMS loudness jumps ~+14 dB at 42.2→42.4 s, then the organ sustains through the track.
// Keep the ?climax= override for tuning, but never silently hardcode 45 s.
const climax = Math.max(8, Number(params.get('climax')) || 42.3);
let skipped = false, audioClock = false;
function musicToScene(seconds) { return seconds <= climax ? seconds * 14 / climax : 14 + (seconds - climax) * 18 / 24; }
const musicBtn = document.getElementById('music');
let musicFade = 0;
function syncMusic() {
  const on = !audio.paused;
  musicBtn.textContent = on ? 'Ⅱ' : '♪';
  musicBtn.title = on ? '暂停音乐' : '播放音乐';
  musicBtn.setAttribute('aria-label', musicBtn.title);
  musicBtn.setAttribute('aria-pressed', String(on));
  musicBtn.classList.toggle('playing', on);
}
function startMusic() {
  if (STILL) return;
  if (!audio.paused) return;
  audio.play().then(() => { audioClock = true; syncMusic(); }).catch(() => { audioClock = false; syncMusic(); });
}
audio.addEventListener('play', syncMusic);
audio.addEventListener('pause', syncMusic);
audio.addEventListener('error', () => { musicBtn.classList.add('failed'); });
musicBtn.addEventListener('click', e => { e.stopPropagation(); if (!started) begin(); else if (audio.paused) startMusic(); else audio.pause(); });
syncMusic();

function begin() {
  if (started) return;
  started = true;
  document.body.classList.add('journey');
  startMusic();
}

canvas.addEventListener('pointerup', begin, { once: true });

if (reduced) document.body.classList.add('journey');
window.__previewState = () => ({ t: journey, started, arrived: document.body.classList.contains('arrived'), ready: document.body.dataset.ready || '' });
if (STILL) {
  started = true; paused = true;
  journey = parseFloat(params.get('t')) || 0;
  elapsed = journey;
  document.body.classList.add('journey');
  if (journey >= 29) document.body.classList.add('skipped');
  if (journey >= 29.5) document.body.classList.add('finale');
  if (journey >= 32) document.body.classList.add('arrived');
}

// split the greeting into per-character spans (layout targets for the star-dust reveal)
{
  const split = (el) => {
    if (!el) return;
    const text = el.textContent; el.textContent = '';
    [...text].forEach((ch) => {
      const span = document.createElement('span');
      span.textContent = ch === ' ' ? '\u00a0' : ch;
      el.appendChild(span);
    });
  };
  split(document.querySelector('#greeting h1'));
  split(document.querySelector('#greeting p'));
}

// Star-dust greeting: sample the handwriting glyphs, let particles converge from left to
// right, then solidify into the DOM text (greet-solid).
let greetFxStarted = false;
let greetBurstAt = -1;
let greetFxGen = 0;
let greetBounds = null;
let greetClickBound = false;
function startGreetFx(force) {
  if (greetFxStarted && !force) return;
  greetFxStarted = true;
  const myGen = ++greetFxGen;
  const finishDom = () => {
    document.body.classList.add('greet-solid');
    document.querySelectorAll('#greeting h1 span, #greeting p span').forEach(sp => { sp.style.transition = 'none'; sp.style.opacity = '1'; });
    document.querySelectorAll('#greeting h1, #greeting p').forEach(el => { el.style.opacity = '1'; });
    const fxEl = document.getElementById('greetFx');
    if (fxEl) { fxEl.style.transition = 'none'; fxEl.style.opacity = '0'; }
    const ruleEl = document.querySelector('#greeting .rule');
    if (ruleEl) { ruleEl.style.transition = 'none'; ruleEl.style.transform = 'scaleX(1)'; }
  };
  if (reduced) { finishDom(); return; }
  document.fonts.ready.then(() => {
    try {
      const fx = document.getElementById('greetFx');
      if (!fx) { finishDom(); return; }
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const W = innerWidth, H = innerHeight;
      fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
      fx.style.width = W + 'px'; fx.style.height = H + 'px';
      const ctx = fx.getContext('2d');
      ctx.scale(dpr, dpr);
      ctx.globalCompositeOperation = 'lighter';
      // soft star sprite (radial glow) instead of blocky square pixels
      const SPR = document.createElement('canvas'); SPR.width = SPR.height = 24;
      const sctx = SPR.getContext('2d');
      const sg = sctx.createRadialGradient(12, 12, 0, 12, 12, 12);
      sg.addColorStop(0, 'rgba(255,250,236,1)');
      sg.addColorStop(0.22, 'rgba(255,241,212,0.9)');
      sg.addColorStop(0.5, 'rgba(255,226,170,0.22)');
      sg.addColorStop(1, 'rgba(255,220,160,0)');
      sctx.fillStyle = sg; sctx.fillRect(0, 0, 24, 24);

      // sample the glyph pixels of the (invisible) DOM handwriting
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const oc = off.getContext('2d');
      oc.fillStyle = '#fff'; oc.textAlign = 'center'; oc.textBaseline = 'middle';
      let gl = W, gt = H, gr = 0, gb = 0;
      document.querySelectorAll('#greeting h1 span, #greeting p span').forEach(sp => {
        const r = sp.getBoundingClientRect();
        if (!r.width) return;
        gl = Math.min(gl, r.left); gt = Math.min(gt, r.top); gr = Math.max(gr, r.right); gb = Math.max(gb, r.bottom);
        const cs = getComputedStyle(sp);
        oc.font = cs.fontSize + ' ' + cs.fontFamily;
        oc.fillText(sp.textContent, r.left + r.width / 2, r.top + r.height / 2);
      });
      const data = oc.getImageData(0, 0, W, H).data;
      const pts = [];
      const bx0 = Math.max(0, Math.floor(gl) - 2), bx1 = Math.min(W - 1, Math.ceil(gr) + 2);
      const by0 = Math.max(0, Math.floor(gt) - 2), by1 = Math.min(H - 1, Math.ceil(gb) + 2);
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++)
        if (data[(y * W + x) * 4 + 3] > 80 && Math.random() < 0.62) pts.push([x, y]);   // thin the star count ~half
      let minX = W, maxX = 0;
      for (const q of pts) { if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0]; }
      const rnd = Math.random;
      const P = pts.map(q => {
        const a = rnd() * 6.283;
        return {
          tx: q[0], ty: q[1],
          sx: q[0] + (rnd() * 2 - 1) * 90, sy: q[1] + (rnd() * 2 - 1) * 60,
          delay: 0.12 + ((q[0] - minX) / Math.max(1, maxX - minX)) * 1.35 + rnd() * 0.12,
          dur: 0.65 + rnd() * 0.45, tw: rnd() * 6.28,
          bx: Math.cos(a), by: Math.sin(a), bsp: 25 + rnd() * 130, big: rnd() < 0.07,
          sz: 3.2 + rnd() * 2.4, jx: rnd() - 0.5, jy: rnd() - 0.5
        };
      });
      const t0 = performance.now();
      const total = 2.9;
      // click inside the greeting → stardust bursts then re-forms (bound once; bounds refreshed on re-init)
      greetBounds = { x0: gl - 30, x1: gr + 30, y0: gt - 20, y1: gb + 20 };
      if (!greetClickBound) {
        greetClickBound = true;
        window.addEventListener('pointerdown', (e) => {
          const b = greetBounds;
          if (b && e.clientX >= b.x0 && e.clientX <= b.x1 && e.clientY >= b.y0 && e.clientY <= b.y1) greetBurstAt = performance.now();
        });
      }
      let frameNo = 0;
      const frame = (now) => {
        if (myGen !== greetFxGen) return;   // superseded by a re-init (orientation change)
        frameNo++;
        const el = (now - t0) / 1000;
        const bt = greetBurstAt >= 0 ? (now - greetBurstAt) / 1000 : -1;
        const bk = bt >= 0 && bt < 1.8 ? Math.sin(Math.PI * Math.min(1, bt / 1.8)) : 0;
        const active = el < total || bk > 0;
        if (!active && (frameNo % 3)) { requestAnimationFrame(frame); return; }
        ctx.clearRect(0, 0, W, H);
        for (const p of P) {
          const u = (el - p.delay) / p.dur;
          if (u <= 0) continue;
          const e = u >= 1 ? 1 : 1 - Math.pow(1 - u, 3);
          let px = p.sx + (p.tx - p.sx) * e + p.jx;
          let py = p.sy + (p.ty - p.sy) * e + p.jy;
          let a = u < 1 ? Math.min(1, u * 2.5) * (0.62 + 0.38 * Math.sin(now * 0.004 + p.tw))
                         : 0.62 + 0.38 * Math.sin(now * 0.0028 + p.tw);
          if (bk > 0) { px += p.bx * p.bsp * bk; py += p.by * p.bsp * bk; a = Math.min(1, a + bk * 0.25); }
          const sz = p.big ? 9.5 : p.sz;
          ctx.globalAlpha = Math.max(0, Math.min(1, a));
          ctx.drawImage(SPR, px - sz / 2, py - sz / 2, sz, sz);
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    } catch (err) { finishDom(); }
  });
}

// Star-dust "Tap to view": the opening prompt is drawn from starlight (same idea as the
// greeting), twinkling until the journey starts, then fading away.
let tapFxGen = 0;
function startTapFx(force) {
  if (reduced) return;
  const myGen = ++tapFxGen;
  const el = document.querySelector('#tapHint .th-text');
  const fx = document.getElementById('tapFx');
  if (!el || !fx) return;
  document.fonts.ready.then(() => {
    try {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const W = innerWidth, H = innerHeight;
      fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
      fx.style.width = W + 'px'; fx.style.height = H + 'px';
      const ctx = fx.getContext('2d'); ctx.scale(dpr, dpr);
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const oc = off.getContext('2d');
      oc.fillStyle = '#fff'; oc.textAlign = 'center'; oc.textBaseline = 'middle';
      oc.font = cs.fontSize + ' ' + cs.fontFamily;
      if ('letterSpacing' in oc) oc.letterSpacing = cs.letterSpacing || '0px';
      oc.fillText(el.textContent, r.left + r.width / 2, r.top + r.height / 2);
      const data = oc.getImageData(0, 0, W, H).data;
      const pts = [];
      const x0 = Math.max(0, Math.floor(r.left) - 2), x1 = Math.min(W - 1, Math.ceil(r.right) + 2);
      const y0 = Math.max(0, Math.floor(r.top) - 2), y1 = Math.min(H - 1, Math.ceil(r.bottom) + 2);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
        if (data[(y * W + x) * 4 + 3] > 90 && Math.random() < 0.5) pts.push([x, y]);
      const P = pts.map(q => ({ x: q[0], y: q[1], tw: Math.random() * 6.28, sp: 0.0028 + Math.random() * 0.002 }));
      const frame = (now) => {
        if (myGen !== tapFxGen) return;
        if (document.body.classList.contains('journey')) return;   // CSS fades the canvas out; keep last frame
        ctx.clearRect(0, 0, W, H);
        for (const p of P) {
          const a = 0.55 + 0.45 * Math.sin(now * p.sp + p.tw);
          ctx.fillStyle = 'rgba(245,232,207,' + a.toFixed(3) + ')';
          ctx.fillRect(p.x - 1.05, p.y - 1.05, 2.1, 2.1);
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    } catch (e) {}
  });
}
startTapFx();

/* =====================================================================
   8. Animate
   ===================================================================== */
const tmpPos = new THREE.Vector3();
const tmpLook = new THREE.Vector3();
const tmpAhead = new THREE.Vector3();
const tmpSea = new THREE.Vector3();
const tmpBandLook = new THREE.Vector3();
const bandLookDir = new THREE.Vector3(0.27, -0.47, -0.84).normalize();   // along the Milky Way band, away from the galaxy
const domeBandN = new THREE.Vector3(0.42, 0.80, 0.42).normalize();

function headState(t) {
  // returns head position + u along combined path
  if (t < RIBBON_GO) return { u: 0, pos: origin.clone(), vis: smooth(t, 3.5, 6.5) };
  if (t < RIBBON_ARRIVE) {
    const e = smoother((t - RIBBON_GO) / (RIBBON_ARRIVE - RIBBON_GO));
    return { u: uBase * e, pos: approach.getPointAt(e), vis: smooth(t, RIBBON_GO, RIBBON_GO + 0.7) };
  }
  if (t < 26.5) {
    const e = smoother((t - 14) / 12.5);
    return { u: uBase + (1 - uBase) * e, pos: treeCurve.getPointAt(e), vis: 1 };
  }
  return { u: 1, pos: treeCurve.getPointAt(1), vis: 1 };
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  fpsAcc += dt; fpsN++;
  if (fpsN >= 24) {
    const avg = fpsAcc / fpsN; fpsAcc = 0; fpsN = 0;
    if (avg > 1 / 30 && DPR > DPR_BASE * 0.55) { DPR = Math.max(DPR_BASE * 0.55, DPR * (avg > 1 / 20 ? 0.72 : 0.82)); applyDPR(); }
    else if (avg < 1 / 45 && DPR < DPR_BASE) { DPR = Math.min(DPR_BASE, DPR * 1.12); applyDPR(); }
  }
  if (!paused) { elapsed += dt; if (started && !skipped) { if (audioClock) journey = Math.min(32, musicToScene(audio.currentTime)); else journey = Math.min(32, journey + dt * (journey < 14 ? 14 / climax : 18 / 24)); } }
  uniforms.uTime.value = elapsed;
  
  const t = reduced ? 32 : journey;

  // galaxy slow spin + slight dim during finale
  galaxySpin.rotation.z = 0;
  galaxyGroup.position.copy(G0);
  const inside = smooth(t, 4.6, 6.0) * (1 - smooth(t, 10.8, 12.5));
  // Fade the galaxy strongly as the tree becomes the sole subject.
  const galaxyFade = 1 - 0.80 * smooth(t, 13, 24);
  galaxyMat.uniforms.uBright.value = galaxyFade * (1 - 0.78 * inside);
  for (const obj of galaxySpin.children) {
    if (obj.isPoints && obj.material && obj.material.uniforms && obj.material.uniforms.uAlphaMul) {
      obj.material.uniforms.uAlphaMul.value = galaxyFade * (1 - 0.78 * inside);
    }
  }

  // stream
  const hs = headState(t);
  ribbonMat.uniforms.head.value = hs.u;
  ribbonMat.uniforms.uVisible.value = hs.vis;
  streamU.uHead.value = hs.u;
  streamU.uVisible.value = hs.vis;
  headFlare.visible = hs.vis > 0.01 && t < 27.6;
  if (headFlare.visible) {
    headFlare.position.copy(hs.pos);
    const fade = 1 - smooth(t, 26.4, 27.4);
    headU.uScale.value = (0.75 + 0.25 * Math.sin(elapsed * 5.5)) * (0.6 + 0.4 * smooth(t, RIBBON_GO, RIBBON_GO + 1.0));
    headU.uAlphaMul.value = hs.vis * fade;
  }
  // beacon in the galaxy arm flares before the stream departs
  const ignite = smooth(t, 4.5, RIBBON_GO);
  beaconU.uScale.value = 0.65 + 0.55 * ignite + 0.18 * Math.sin(elapsed * 3.1) + 0.5 * Math.exp(-Math.pow((t - RIBBON_GO) / 0.5, 2));
  beaconU.uAlphaMul.value = 0.75 + 0.25 * Math.sin(elapsed * 2.3) + 0.4 * ignite;

  // tree lighting follows the stream up the spiral
  const arrival = smoother((t - 13.6) / 12.4);
  uniforms.uArrival.value = arrival;
  tree.visible = t >= 13.4;
  trunkAlpha.value = smooth(t, 24.5, 27.0);

  // apex star + light wave down the tree
  const starOn = smooth(t, 26.1, 26.6);
  topStar.visible = starOn > 0.001;
  const flash = Math.exp(-Math.pow((t - 27.0) / 0.55, 2));
  const grow = smoother((t - 26.1) / 0.9);
  topU.uScale.value = starOn * (0.25 + 0.75 * grow + 0.10 * flash + 0.03 * Math.sin(elapsed * 2.4));
  topU.uAlphaMul.value = starOn * (0.92 + 0.18 * flash);
  uniforms.uWave.value = smoother((t - 26.8) / 2.4);
  uniforms.uWaveAmp.value = smooth(t, 26.7, 27.1) * (1 - smooth(t, 29.3, 30.6));
  const ringT = (t - 26.6) / 1.7;
  ringBurst.visible = ringT > 0 && ringT < 1;
  if (ringBurst.visible) {
    ringU.uScale.value = 0.4 + ringT * 2.0;
    ringU.uAlphaMul.value = (1 - ringT) * (1 - ringT) * 0.30;
  }
  bloom.strength = BLOOM_BASE + 0.18 * flash - 0.28 * inside;

  // camera
  if (t >= 32) {
    if (!drag && !paused) targetYaw += dt * 0.035;
    const k = Math.min(1, dt * 4.0);
    yaw += (targetYaw - yaw) * k;
    pitch += (targetPitch - pitch) * k;
    zoom += (targetZoom - zoom) * k;
    const R0 = mobile() ? (innerHeight < 500 ? 22.5 : 19.5) : 16.6;
    camera.position.set(Math.sin(yaw) * R0 / zoom, 0.35 + pitch * 10, Math.cos(yaw) * R0 / zoom);
    camera.lookAt(0, 0.55, 0);
  } else {
    camPosAt(t, tmpPos);
    camera.position.copy(tmpPos);
    // Single smooth look target: tangent direction, eased from the galaxy to the tree.
    // (Removed the jittery per-frame stream-head tangent lerp that made the view swing.)
    const forward = camPosAt(Math.min(t + 0.8, 32), tmpAhead).clone().sub(tmpPos);
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();
    tmpLook.copy(tmpPos).addScaledVector(forward, 20);
    if (t < 5.8) {
      // opening: fly straight at the Milky Way band; the tangent-based look follows the path
      // as it curves round to the galaxy.
      tmpLook.lerp(gc, smooth(t, 3.4, 5.0));
    }
    // Spiral phase: keep the galactic core in frame while orbiting down the arm.
    tmpLook.lerp(gc, smooth(t, 4.6, 5.8) * (1 - smooth(t, 10.6, 11.4)));
    // Ribbon leaves the core -> lock onto the tree.
    tmpLook.lerp(treeLook, smoother((t - 11.4) / 3.8));
    camera.lookAt(tmpLook);
    // subtle banking while skimming the arm
    const roll = 0;
    if (Math.abs(roll) > 0.0005) camera.rotateZ(roll);
  }
  // speed-feel FOV: widen while diving inside and while chasing the stream out
  {
    const dive = smooth(t, 2.8, 4.6) * (1 - smooth(t, 6.6, 8.4));
    const chase = smooth(t, 11.4, 12.2) * (1 - smooth(t, 13.4, 14.6));
    const fov = (mobile() ? 50 : 40) + 3 * dive + 3 * chase;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov; camera.updateProjectionMatrix();
      uniforms.uFocal.value = (innerHeight * DPR * 0.5) / Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    }
  }

  document.body.classList.toggle('finale', t >= 29.5);
  document.body.classList.toggle('arrived', t >= 32);
  document.body.classList.toggle('greeted', t >= 27.4);
  if (t >= 27.4) startGreetFx();
  composer.render();
  if (++frames === 4) document.body.dataset.ready = 'true';
}
// hide the old page the instant it is unloaded, so its DOM text can never flash while the
// WebGL canvas is already black during a reload. (top-level: registered ONCE — earlier a
// misplaced insert put these inside animate(), leaking 3 listeners every frame → stutter)
window.addEventListener('pagehide', () => document.body.classList.add('leaving'));
window.addEventListener('pageshow', () => document.body.classList.remove('leaving'));
window.addEventListener('beforeunload', () => document.body.classList.add('leaving'));

// On rotation / viewport change, re-lay the star-dust text (canvas coords & layout changed).
let orientT = 0;
window.addEventListener('resize', () => {
  clearTimeout(orientT);
  orientT = setTimeout(() => {
    if (greetFxStarted && journey >= 27.4) startGreetFx(true);
    if (!started) startTapFx(true);
  }, 280);
});

requestAnimationFrame(animate);

canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  const n = document.getElementById('notice');
  n.textContent = '渲染已暂停，请刷新页面重试';
  n.classList.add('show');
});

// numeric diagnostics for headless verification (?dump=1): sample the camera path finely so
// continuity (velocity / acceleration) can be checked without a human eye. Placed at the end
// because it reads `climax` and `camPosAt`, which must already be initialized.
if (params.has('dump')) {
  const _p = new THREE.Vector3();
  const dump = { climax, origin: origin.toArray().map(n => +n.toFixed(2)), OR: +OR.toFixed(3), OTH: +OTH.toFixed(3), errors: window.__dshLog.slice(), keys: [], looks: [] };
  // probe candidate geometry so keyframes can be designed against real world positions
  const _v1 = new THREE.Vector3();
  dump.probe = {
    origin: origin.toArray().map(n => +n.toFixed(1)),
    treeBase: treeBase.toArray().map(n => +n.toFixed(1)),
    normal: galW(0, 0, 1).sub(galW(0, 0, 0)).toArray().map(n => +n.toFixed(2)),
    armProbe: [1.28, 1.02, 0.76, 0.52, 0.34, 0.22, 0.12, 0.06].map(r => [r, ...galW(r, armTh(r), 0).toArray().map(n => +n.toFixed(1))]),
    fcProbe: [11.5, 11.7, 12.0, 12.4, 13.0, 13.4].map(t => [t, ...followCam(t, 6.0, 2.2, 0).toArray().map(n => +n.toFixed(1))]),
    galW120: galW(1.20, OTH - 0.30, 0.15 * GAL.R).toArray().map(n => +n.toFixed(1)),
    galW100: galW(1.00, OTH - 0.26, 0.06 * GAL.R).toArray().map(n => +n.toFixed(1)),
    galW086: galW(0.86, OTH - 0.10, 0.02 * GAL.R).toArray().map(n => +n.toFixed(1)),
    trail86: followCam(8.6, 6.5, 2.4, 0).toArray().map(n => +n.toFixed(1)),
    trail94: followCam(9.4, 6.8, 2.5, 0).toArray().map(n => +n.toFixed(1)),
    trail112: followCam(11.2, 7.5, 2.7, 1.2).toArray().map(n => +n.toFixed(1)),
    trail132: followCam(13.2, 7.5, 2.2, 4.2).toArray().map(n => +n.toFixed(1)),
    trail102: followCam(10.2, 7.5, 2.7, 0.5).toArray().map(n => +n.toFixed(1)),
    trail134: followCam(13.4, 7.5, 2.2, 4.5).toArray().map(n => +n.toFixed(1))
  };
  for (let tt = 0; tt <= 32.0001; tt += 0.1) {
    camPosAt(tt, _p);
    dump.keys.push([+tt.toFixed(1), +_p.x.toFixed(4), +_p.y.toFixed(4), +_p.z.toFixed(4)]);
    // mirror the animate() look logic to sample the heading (for "no sudden turns" checks)
    const _fwd = new THREE.Vector3(); camPosAt(Math.min(tt + 0.8, 32), _fwd); _fwd.sub(_p);
    if (_fwd.lengthSq() < 0.001) _fwd.set(0, 0, -1);
    _fwd.normalize();
    const _look = _p.clone().addScaledVector(_fwd, 20);
    if (tt < 5.8) {
      _look.lerp(gc, smooth(tt, 3.4, 5.0));
    }
    _look.lerp(gc, smooth(tt, 4.6, 5.8) * (1 - smooth(tt, 10.6, 11.4)));
    _look.lerp(treeLook, smoother((tt - 11.4) / 3.8));
    _look.sub(_p).normalize();
    dump.looks.push([+tt.toFixed(1), +_look.x.toFixed(3), +_look.y.toFixed(3), +_look.z.toFixed(3)]);
  }
  document.body.dataset.dump = JSON.stringify(dump);
}
