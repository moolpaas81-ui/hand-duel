// 마법 이펙트. 모두 빛을 더하는 방식이라 카메라 영상 위에 겹쳐도 그대로 보인다.
import * as T from './lib/three.module.js';

// 기운의 색은 편마다 따로 둔다. [0] 내 쪽, [1] 상대 캐릭터. tint가 0이면 푸른 마법, 1이면 검사의 보랏빛, 2면 그 사람의 짙은 빛(hueA)과 밝은 빛(hueB), 검기 속 색(hueInk). 붉은 불꽃 색은 바뀌지 않는다.
const SIDES = [0, 1].map(() => ({ uTint: { value: 0 }, uHueA: { value: new T.Color() }, uHueB: { value: new T.Color() }, uHueInk: { value: new T.Color(0, 0, 0) } })); let now = 0;
/** 지금부터 만드는 이펙트가 어느 편의 것인지 정하고, 앞의 편을 돌려준다. */
export const side = n => { const was = now; now = n; return was; };
export const tint = { get value() { return SIDES[now].uTint.value; } }, hueA = { get value() { return SIDES[now].uHueA.value; } };
/** 지금 편의 기운 색을 정한다. p가 없으면 세아(푸른색)나 류진(보라색) */
export const paint = (magic, p) => { const s = SIDES[now]; s.uTint.value = p ? 2 : magic ? 0 : 1; s.uHueInk.value.set(p?.ink || '#000000'); if (p) { s.uHueA.value.set(p.a); s.uHueB.value.set(p.b); } };
export const NOISE = `uniform float uTint; uniform vec3 uHueA, uHueB, uHueInk;
vec4 tone(vec4 c){ float k = min(uTint, 1.) * smoothstep(.02, .30, (c.b - c.r) / (c.b + .001)); if (uTint > 1.5) { float w = clamp(c.r / (c.b + .001), 0., 1.), g = clamp(c.g / (c.b + .001), 0., 1.); return vec4(mix(c.rgb, c.b * mix(mix(uHueA, uHueB, smoothstep(.05, .75, g)), vec3(1.), w * w), k), c.a); } return vec4(mix(c.rgb, vec3(.56 * c.b + .44 * c.r, .16 * c.g + .55 * c.r + .02 * c.b, c.b), k), c.a); }
vec4 toneDark(vec4 c){ if (uTint > 1.5) { float g = clamp(c.g / (c.b + .001), 0., 1.); c.rgb = c.b * mix(mix(uHueA, uHueB, smoothstep(.10, .45, g)), vec3(1.), smoothstep(.45, .95, g)) + uHueInk * c.a * .55; } return c; }
float h1(float n){ return fract(sin(n) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
`;
export const hues = () => ({ ...SIDES[now] });
/** 빛 더하기 재질. 투명도는 건드리지 않아 투명한 화면에서도 빛으로 합쳐진다. */
export const light = (o) => { Object.assign(o.uniforms, hues()); return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, ...o, vertexShader: o.vertexShader || `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: NOISE + o.fragmentShader.replaceAll('#include <colorspace_fragment>', 'gl_FragColor = tone(gl_FragColor);\n#include <colorspace_fragment>') }); };
const board = `varying vec2 vUv; uniform float uSize; void main(){ vUv = uv * 2. - 1.; vec4 c = modelViewMatrix * vec4(0,0,0,1); float s = length(modelMatrix[0].xyz) * uSize; gl_Position = projectionMatrix * (c + vec4(position.xy * 2. * s, 0., 0.)); }`;
const quad = new T.PlaneGeometry(1, 1), col = c => new T.Color(c);

/** 회전하는 구체: 구 표면을 도는 빛줄기 여러 가닥 + 소용돌이 구름 + 하얀 핵 + 바깥 궤도 */
export class Orb extends T.Group {
  constructor(a = '#1650ff', b = '#6fe0ff') {
    super();
    this.u = { uTime: { value: 0 }, uSize: { value: 1.75 }, uPower: { value: 1 }, uA: { value: col(a) }, uB: { value: col(b) } };
    this.ball = new T.Mesh(quad, light({ uniforms: this.u, vertexShader: board, fragmentShader: `
varying vec2 vUv; uniform float uTime, uPower; uniform vec3 uA, uB;
vec3 rot(vec3 p, float a, float b){ float c = cos(a), s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz; c = cos(b); s = sin(b); p.xy = mat2(c, -s, s, c) * p.xy; return p; }
float arcs(vec3 p){ float s = 0.; for (int i = 0; i < 8; i++) { float k = float(i), r = h1(k + 1.7), q = h1(k + 9.3);
  vec3 n = normalize(vec3(sin(k * 2.4 + uTime * .5), cos(k * 1.7), sin(k * 3.1 - uTime * .4)) + .001), u = normalize(cross(n, vec3(.31, .84, .22))), v = cross(n, u);
  float d = abs(dot(p, n) - (r - .5) * 1.1), a = atan(dot(p, v), dot(p, u)) / 6.2832, t = fract(a - uTime * (1.1 + q * 1.6) + r);
  s += smoothstep(.030 * (.35 + t), 0., d) * t * t * t * (.7 + r) + .22 * smoothstep(.11, 0., d) * t * t; } return s; }
void main(){
  vec2 p = vUv * 1.75; float r = length(p), a = atan(p.y, p.x); vec3 c = vec3(0.);
  float glow = exp(-max(r - 1., 0.) * 4.2) * smoothstep(1.75, 1.2, r);
  if (r < 1.) { float z = sqrt(1. - r * r); vec3 f = rot(vec3(p, z), uTime * 1.9, uTime * .8), k = rot(vec3(p, -z), uTime * 1.9, uTime * .8);
    float w = fbm(vec2(a * 1.6 + r * 5. - uTime * 5., r * 3.4 + uTime * 1.2)), cloud = smoothstep(.50, .78, w) * smoothstep(0., .5, r);
    c += uA * (.30 + .55 * r * r + .5 * w); c += uB * (arcs(f) * 1.25 + arcs(k) * .5); c += vec3(.75, .95, 1.) * (cloud * .75 + pow(arcs(f), 2.) * .5); }
  float ring = smoothstep(.055, 0., abs(r - .985)) * (.45 + .75 * fbm(vec2(a * 2. - uTime * 6., 3.)));
  float ring2 = smoothstep(.018, 0., abs(r - 1.06 - .035 * sin(a * 3. + uTime * 7.))) * smoothstep(.45, .75, n2(vec2(a * 1.4 + uTime * 5., 8.)));
  c += (vec3(.8, .96, 1.) * ring + uB * ring2) * 1.35;
  c += uA * glow * .55 * step(1., r);
  float core = exp(-r * 6.5) * 1.5 + exp(-abs(p.y) * 26.) * exp(-abs(p.x) * 2.2) * .8 + exp(-abs(p.x) * 30.) * exp(-abs(p.y) * 3.4) * .45; c += vec3(.86, .96, 1.) * core * (.85 + .15 * sin(uTime * 40.));
  gl_FragColor = vec4(c * uPower * smoothstep(1.75, 1.45, r), 1.);
  #include <colorspace_fragment>
}` })); this.add(this.ball);
    // 바깥 궤도: 카메라를 향하는 가는 리본
    const N = 9, S = 44, pos = [], at = [], sd = [], ix = [];
    for (let k = 0; k < N; k++) for (let i = 0; i <= S; i++) for (const e of [-1, 1]) { pos.push(0, 0, 0); at.push(i / S, e); sd.push(k); }
    for (let k = 0; k < N; k++) for (let i = 0; i < S; i++) { const q = (k * (S + 1) + i) * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new T.Float32BufferAttribute(at, 2)); g.setAttribute('sd', new T.Float32BufferAttribute(sd, 1)); g.setIndex(ix);
    this.rings = new T.Mesh(g, light({ uniforms: this.u, vertexShader: `attribute vec2 at; attribute float sd; uniform float uTime; varying vec2 vA; varying float vS;
float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 path(float t){ float r1 = h(sd + 1.), r2 = h(sd + 5.), a = (t * (.5 + .35 * r1) + uTime * (.9 + r2) * (r1 > .5 ? 1. : -1.)) * 6.2832; vec3 p = vec3(cos(a), sin(a) , 0.) * (1.10 + .38 * r2); float x = r1 * 3.14 + uTime * .3, y = r2 * 6.28; p.yz = mat2(cos(x), sin(x), -sin(x), cos(x)) * p.yz; p.xz = mat2(cos(y), sin(y), -sin(y), cos(y)) * p.xz; return p; }
void main(){ vA = at; vS = h(sd + 3.); vec4 a = modelViewMatrix * vec4(path(at.x), 1.), b = modelViewMatrix * vec4(path(at.x + .02), 1.); vec2 d = normalize(b.xy - a.xy + 1e-5); a.xy += vec2(-d.y, d.x) * at.y * .030 * length(modelMatrix[0].xyz) * sin(at.x * 3.1416); gl_Position = projectionMatrix * a; }`,
      fragmentShader: `varying vec2 vA; varying float vS; uniform vec3 uB; uniform float uPower; void main(){ float e = pow(1. - abs(vA.y), 1.5) * sin(vA.x * 3.1416); gl_FragColor = vec4(mix(uB, vec3(1.), e * .6) * e * uPower * (.6 + vS * .8), 1.); 
#include <colorspace_fragment>
}` })); this.rings.frustumCulled = false; this.add(this.rings);
  }
  tick(t) { this.u.uTime.value = t; }
}

/** 두 점을 잇는 빛줄기 다발. 구체의 꼬리와 필살기 광선에 쓴다. */
export class Stream extends T.Mesh {
  constructor(n = 34, a = '#1a5cff', b = '#8fe8ff') {
    const S = 26, at = [], sd = [], pos = [], ix = []; for (let k = 0; k < n; k++) for (let i = 0; i <= S; i++) for (const e of [-1, 1]) { pos.push(0, 0, 0); at.push(i / S, e); sd.push(k + .5); }
    for (let k = 0; k < n; k++) for (let i = 0; i < S; i++) { const q = (k * (S + 1) + i) * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new T.Float32BufferAttribute(at, 2)); g.setAttribute('sd', new T.Float32BufferAttribute(sd, 1)); g.setIndex(ix);
    const u = { uTime: { value: 0 }, uFrom: { value: new T.Vector3() }, uTo: { value: new T.Vector3() }, uR: { value: new T.Vector2(.45, .1) }, uCut: { value: new T.Vector2(0, 1) }, uPower: { value: 1 }, uSpeed: { value: 2.4 }, uWide: { value: .021 }, uA: { value: col(a) }, uB: { value: col(b) } };
    super(g, light({ uniforms: u, vertexShader: `attribute vec2 at; attribute float sd; uniform float uTime, uWide; uniform vec3 uFrom, uTo; uniform vec2 uR; varying vec2 vA; varying float vS;
float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
vec3 path(float t){ vec3 d = uTo - uFrom, z = normalize(d), x = normalize(cross(z, vec3(0., 1., .01))), y = cross(x, z); float s = h(sd), q = h(sd + 40.), a = q * 6.2832 + t * (3. + 4. * s) - uTime * (3. + 5. * s), r = mix(uR.x, uR.y, t) * (.25 + .75 * sqrt(s)) * (1. + .25 * sin(t * 9. + uTime * 13. + q * 6.)); return uFrom + d * t + (x * cos(a) + y * sin(a)) * r; }
void main(){ vA = at; vS = sd; vec4 a = viewMatrix * vec4(path(at.x), 1.), b = viewMatrix * vec4(path(at.x + .015), 1.); vec2 d = normalize(b.xy - a.xy + 1e-5); a.xy += vec2(-d.y, d.x) * at.y * uWide * (.35 + 1.3 * h(sd + 9.)); gl_Position = projectionMatrix * a; }`,
      fragmentShader: `varying vec2 vA; varying float vS; uniform float uTime, uPower, uSpeed; uniform vec2 uCut; uniform vec3 uA, uB; void main(){ float s = h1(vS), f = fract(vA.x * (1. + s) - uTime * uSpeed * (.6 + .8 * s) + s * 7.), e = pow(1. - abs(vA.y), 1.6), k = smoothstep(uCut.x - .02, uCut.x + .12, vA.x) * smoothstep(uCut.y + .02, uCut.y - .06, vA.x); float m = (.25 + .75 * smoothstep(0., .85, f) * smoothstep(1., .92, f)) * e * k; gl_FragColor = vec4((mix(uA, uB, s) + vec3(.6, .8, 1.) * e * e * m) * m * uPower, 1.);
#include <colorspace_fragment>
}` }));
    this.u = u; this.frustumCulled = false; this.visible = false;
  }
  tick(t) { this.u.uTime.value = t; }
}

/** 한 번에 그리는 입자. 위치는 그래픽 칩이 계산하므로 손 인식에 쓸 연산을 빼앗지 않는다. */
export class Sparks extends T.Mesh {
  constructor(max, smoke) {
    const g = new T.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv); const arr = n => new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage);
    const a = { iP: arr(3), iV: arr(3), iC: arr(4), iT: arr(4) }; for (const k in a) g.setAttribute(k, a[k]); g.instanceCount = max; a.iT.array.fill(-99);
    const vs = `attribute vec3 iP, iV; attribute vec4 iC, iT; uniform float uTime; varying vec2 vUv; varying vec4 vC; varying float vS;${smoke ? ' varying float vK, vA; varying vec3 vE;' : ''}
void main(){ float t = uTime - iT.x, k = t / iT.y; vUv = uv * 2. - 1.; vS = fract(iP.x * 7.3 + iT.x * 3.1 + iV.y); if (k < 0. || k > 1.) { gl_Position = vec4(2.); return; }
  float d = ${smoke ? '2.2' : '1.5'}, q = (1. - exp(-d * t)) / d; vec3 p = iP + iV * q; p.y -= .5 * iT.z * t * t; if (p.y < .03 && iT.z > 0.) p.y = .03; vec3 v = iV * exp(-d * t); v.y -= iT.z * t;
  vec4 c = viewMatrix * vec4(p, 1.); ${smoke ? `float a = vS * 6.28 + t * (vS - .5) * 1.4; vec2 o = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * iC.w * (1. + iT.w * sqrt(k)); vC = vec4(iC.rgb, smoothstep(0., .10, k) * smoothstep(1., .72, k)); vK = k; vA = a; vE = c.xyz;`
        : `vec3 vv = mat3(viewMatrix) * v; float l = length(vv.xy); vec2 x = l > .001 ? vv.xy / l : vec2(1., 0.); float s = iC.w * (1. - k * .7); vec2 o = x * position.x * (s + l * iT.w) + vec2(-x.y, x.x) * position.y * s; vC = vec4(mix(vec3(1.25, 1.2, 1.15) * max(.6, max(iC.r, max(iC.g, iC.b))), iC.rgb * (1. - .55 * k), smoothstep(0., .30, k)), pow(1. - k, .8));`}
  c.xy += o * ${smoke ? '1.' : '1.6'}; gl_Position = projectionMatrix * c; }`;
    const uniforms = { uTime: { value: 0 }, ...hues(), uHot: { value: new T.Color(0, 0, 0) }, uHotAt: { value: new T.Vector3(0, 0, -99) } };
    super(g, smoke ? new T.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, vertexShader: vs, fragmentShader: NOISE + `varying vec2 vUv; varying vec4 vC; varying float vS, vK, vA; varying vec3 vE; uniform vec3 uHot, uHotAt; void main(){ float r = length(vUv); if (r > 1.) discard; float ink0 = 1. - smoothstep(.004, .03, vC.r + vC.g + vC.b); float n = fbm(vUv * 1.5 + vS * 40.), m = fbm(vUv * 3.6 - vS * 23. + n * 1.4 - vK * .8); float dens = 1. - r * r + (n - .5) * 1.3 + (m - .5) * .8, th = .10 + .95 * vK, a = smoothstep(th, th + mix(.42, .75, ink0), dens) * smoothstep(1., .72, r) * vC.a;
  vec2 o = vUv * 1.15 + (vec2(n, m) - .5) * 1.7; float cs = cos(vA), sn = sin(vA); vec3 N = normalize(vec3(mat2(cs, sn, -sn, cs) * o, .75)); float key = .5 + .5 * dot(N, vec3(.12, .84, .53)); vec3 L = uHotAt - vE; float d = length(L); float lit = exp(-d * 1.15) * (.35 + .65 * max(0., dot(N, L / (d + .001))));
  float ink = 1. - smoothstep(.004, .03, vC.r + vC.g + vC.b); vec3 c = vC.rgb * (.28 + 1.05 * key * key) + uHot * lit * mix(.55, .05, ink) + vec3(.05, .015, .11) * ink * key; gl_FragColor = vec4(c, a * mix(.72, .86, ink));
#include <colorspace_fragment>
}` }) : light({ uniforms, vertexShader: vs, fragmentShader: `varying vec2 vUv; varying vec4 vC; varying float vS; void main(){ float e = max(0., 1. - length(vUv * vec2(1., 1.))); e = e * e; gl_FragColor = vec4((vC.rgb + e * e * .8) * e * vC.a * 1.6, 1.);
#include <colorspace_fragment>
}` }));
    this.a = a; this.max = max; this.i = 0; this.u = uniforms; this.frustumCulled = false; this.now = 0; this.c = new T.Color(); if (smoke) this.renderOrder = 8; else this.renderOrder = 12;
  }
  put(p, v, color, size, life, gravity = 0, extra = .05, delay = 0) {
    const i = this.i = (this.i + 1) % this.max, { iP, iV, iC, iT } = this.a; this.c.set(color);
    iP.setXYZ(i, p.x, p.y, p.z); iV.setXYZ(i, v.x, v.y, v.z); iC.setXYZW(i, this.c.r, this.c.g, this.c.b, size); iT.setXYZW(i, this.now + delay, life, gravity, extra); this.dirty = true;
  }
  tick(t) { this.now = this.u.uTime.value = t; if (this.dirty) { for (const k in this.a) this.a[k].needsUpdate = true; this.dirty = false; } }
}

/** 튀어 오르는 바위 조각 */
export class Rubble extends T.InstancedMesh {
  constructor(max, map, normalMap) {
    const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new T.Vector3(), cuts = Array.from({ length: 8 }, (_, i) => new T.Vector3(Math.sin(i * 2.4) * Math.sqrt(1 - ((i + .5) / 4 - 1) ** 2), (i + .5) / 4 - 1, Math.cos(i * 2.4) * Math.sqrt(1 - ((i + .5) / 4 - 1) ** 2)));
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); cuts.forEach((c, k) => { const d = v.dot(c) - (.52 + .06 * (k % 4)); if (d > 0) v.addScaledVector(c, -d); }); p.setXYZ(i, v.x, v.y * .85, v.z * 1.12); } g.computeVertexNormals();
    super(g, new T.MeshStandardMaterial({ map, normalMap, roughness: .9, color: '#8f88a0', flatShading: true }), max);
    this.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float heat; varying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = heat;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (vH > 0. ? vec3(1.6, .34, .03) : vec3(.10, .45, 1.5)) * abs(vH) * (.04 + 1.3 * smoothstep(.075, .012, diffuseColor.r));'); };
    this.heat = new T.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('heat', this.heat);
    this.max = max; this.i = 0; this.list = Array.from({ length: max }, () => ({ on: false, p: new T.Vector3(), v: new T.Vector3(), r: new T.Euler(), w: new T.Vector3(), s: 0, h: 0, life: 0 })); this.frustumCulled = false; this.castShadow = true; this.o = new T.Object3D(); this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < max; i++) this.setMatrixAt(i, this.o.matrix);
  }
  put(p, v, s, heat = 0, life = 2.4) { const b = this.list[this.i = (this.i + 1) % this.max]; b.on = true; b.p.copy(p); b.v.copy(v); b.s = s; b.h = heat; b.life = life; b.held = null; b.r.set(Math.random() * 6, Math.random() * 6, 0); b.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6); return b; }
  tick(dt) {
    const o = this.o; this.list.forEach((b, i) => {
      if (!b.on) return; b.life -= dt;
      if (b.held) b.held(b, dt); else { b.v.y -= 9 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; const in_ = b.p.x ** 2 + b.p.z ** 2 < 41.8; if (in_ && b.p.y < b.s * .6 && b.v.y < 0) { b.p.y = b.s * .6; b.v.y *= -.32; b.v.x *= .6; b.v.z *= .6; b.w.multiplyScalar(.5); } else if (this.low !== undefined && !in_ && b.p.y < this.low + b.s * .6 && b.v.y < 0) { b.p.y = this.low + b.s * .6; b.v.y *= -.3; b.v.x *= .6; b.v.z *= .6; b.w.multiplyScalar(.5); } b.h *= Math.exp(-dt * 2.2); }
      const k = Math.min(1, b.life * 2.5); if (b.life <= 0) b.on = false; o.position.copy(b.p); o.rotation.copy(b.r); o.scale.setScalar(Math.max(0, b.s * k)); o.updateMatrix(); this.setMatrixAt(i, o.matrix); this.heat.array[i] = b.h;
    }); this.instanceMatrix.needsUpdate = true; this.heat.needsUpdate = true;
  }
}

const face = (frag, size = 1, extra = {}) => { const u = { uK: { value: 0 }, uTime: { value: 0 }, uSize: { value: size }, uPower: { value: 1 }, uA: { value: col('#2a7bff') }, uB: { value: col('#a8ecff') }, ...extra }; const m = new T.Mesh(quad, light({ uniforms: u, vertexShader: board, fragmentShader: `varying vec2 vUv; uniform float uK, uTime, uPower; uniform vec3 uA, uB;\n` + frag })); m.u = u; m.frustumCulled = false; m.renderOrder = 14; return m; };
/** 부드러운 빛 덩어리 */
export const halo = (c, size, power = 1) => { const m = face(`void main(){ float r = length(vUv), e = max(0., 1. - r); gl_FragColor = vec4(uA * e * e * e * uPower, 1.);
#include <colorspace_fragment>
}`, size); m.u.uA.value.set(c); m.u.uPower.value = power; m.renderOrder = 9; return m; };
/** 폭발: 하얀 섬광, 방사형 빛살, 퍼지는 고리 */
export const blast = (size, a, b) => { const m = face(`void main(){ float r = length(vUv), g = atan(vUv.y, vUv.x), k = uK, o = 1. - pow(1. - k, 3.); vec3 c = vec3(0.);
  float ray = pow(n2(vec2(g * 7., k * 2.)), 3.) * 2.4 + pow(n2(vec2(g * 19., 4.)), 5.) * 3.; c += mix(uA, uB, .45) * ray * smoothstep(o * .98 + .06, o * .25, r) * smoothstep(o * .35 - .25, o * .35 + .2, r + .15) * pow(1. - k, 1.6);
  c += mix(uB, vec3(1.), .45) * exp(-r * (6. + k * 18.)) * 1.9 * pow(1. - k, 1.3); c += uA * exp(-r * 4.5) * 1.1 * (1. - k) * smoothstep(1., .3, r);
  float w = .03 + .09 * k, q = abs(r - o * .86); c += uB * smoothstep(w, 0., q) * (.5 + n2(vec2(g * 5., k * 6.))) * pow(1. - k, 1.4) * 1.5; float q2 = abs(length(vUv * vec2(1., 1.7) + vec2(0., .02)) - o * .7); c += uB * smoothstep(.022, 0., q2) * (1. - k) * .9;
  gl_FragColor = vec4(c * uPower * pow(smoothstep(1., .3, r), 1.5), 1.);
#include <colorspace_fragment>
}`, size); m.u.uA.value.set(a); m.u.uB.value.set(b); return m; };

/** 바닥에 퍼지는 고리와 갈라지는 용암 금 */
export const ground = (kind, a, b) => { const u = { uK: { value: 0 }, uTime: { value: 0 }, uPower: { value: 1 }, uA: { value: col(a) }, uB: { value: col(b) }, uMap: { value: null } };
  const m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), light({ uniforms: u, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: `varying vec2 vUv, vAt; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: `varying vec2 vUv, vAt; uniform float uK, uTime, uPower; uniform vec3 uA, uB; uniform sampler2D uMap; void main(){ vec2 p = vUv * 2. - 1.; float r = length(p), g = atan(p.y, p.x); vec3 c = vec3(0.);
${kind === 'wave' ? `float o = 1. - pow(1. - uK, 2.6); float d = r - o * .92; c = (uA * smoothstep(.30, 0., -d) * step(d, 0.) * .8 + uB * smoothstep(.035, 0., abs(d)) * 1.6) * (.55 + .7 * n2(vec2(g * 9., uK * 5.))) * pow(1. - uK, 1.3);`
    : kind === 'crack' ? `float w = n2(p * 5.) * .9, k = abs(fract(g * 1.1141 + w * .45 + sin(r * 9.) * .04) - .5), l = smoothstep(.05 * (1.1 - r) + .004, 0., k * (.35 + r)) * smoothstep(min(1., uK * 6.) , min(1., uK * 6.) - .25, r); float fade = pow(1. - uK, .8); c = (uA * l * 1.8 + uB * pow(l, 4.) * 1.2 + uA * exp(-r * 5.) * .8) * fade * smoothstep(1., .55, r);`
    : `float s = uTime * .5, cs = cos(s), sn = sin(s); vec2 q = mat2(cs, -sn, sn, cs) * p; vec2 at = .5 + q * .1593; float ru = texture2D(uMap, at).g; float o = smoothstep(.02, 0., abs(r - .95)) + .6 * smoothstep(.012, 0., abs(r - .72)); float tick = step(.5, fract(g * 9.549 + s * 4.)) * smoothstep(.02, 0., abs(r - .87)); c = (uB * (ru * 1.5 + o) + uA * (tick + .35 * exp(-abs(r - .95) * 14.) + .18)) * step(r, 1.) * uPower;`}
gl_FragColor = vec4(c * smoothstep(6.42, 5.95, length(vAt)), 1.);
#include <colorspace_fragment>
}` })); m.u = u; m.renderOrder = 3; m.position.y = .02; return m; };

/** 방어막: 육각 무늬 반구. 맞은 자리에서 물결이 번진다. */
export class Shield extends T.Mesh {
  constructor() { const u = { uTime: { value: 0 }, uOn: { value: 0 }, uHit: { value: 9 }, uAt: { value: new T.Vector3(1, .1, 0) } };
    super(new T.SphereGeometry(1, 48, 32), light({ uniforms: u, side: T.FrontSide, vertexShader: `varying vec3 vP, vN, vV; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec3 vP, vN, vV; uniform float uTime, uOn, uHit; uniform vec3 uAt;
vec2 hex(vec2 p){ vec2 s = vec2(1., 1.7320508); vec4 c = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5; vec4 h = vec4(p - c.xy * s, p - (c.zw + .5) * s); vec2 g = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? h.xy : h.zw; vec2 q = abs(g); return vec2(.5 - max(dot(q, s * .5), q.x), h2(dot(h.xy, h.xy) < dot(h.zw, h.zw) ? c.xy : c.zw + .5)); }
void main(){ float f = pow(1. - abs(dot(vN, vV)), 2.2), a = atan(vP.z, vP.x), e = asin(clamp(vP.y, -1., 1.)); vec2 h = hex(vec2(a * 4.2, e * 4.6)); float line = smoothstep(.055, .0, h.x), d = acos(clamp(dot(normalize(vP), normalize(uAt)), -1., 1.)), w = exp(-pow((d - uHit * 3.2) * 5., 2.)) * exp(-uHit * 2.6), born = smoothstep(uOn * 3.6 - .5, uOn * 3.6 - .9, acos(clamp(vP.x, -1., 1.)) ), hot = exp(-d * 2.6) * exp(-uHit * 3.);
  float pulse = .5 + .5 * sin(uTime * 2. + h.y * 6.28); vec3 c = vec3(.10, .42, 1.) * (f * 1.15 + .05 + .10 * pulse * h.y) + vec3(.40, .85, 1.) * line * (.22 + .5 * f + 1.8 * w + .25 * smoothstep(.96, 1., sin(e * 3. - uTime * 2.6))) + vec3(.7, .92, 1.) * (w * .55 + hot * 1.5 + pow(f, 4.) * .7);
  gl_FragColor = vec4(c * born * smoothstep(-.42, -.30, vP.y) * step(.001, uOn), 1.);
#include <colorspace_fragment>
}` })); this.u = u; this.on = false; this.renderOrder = 10; this.frustumCulled = false; }
  tick(t, dt) { this.u.uTime.value = t; this.u.uOn.value += ((this.on ? 1 : 0) - this.u.uOn.value) * Math.min(1, dt * (this.on ? 9 : 7)); this.u.uHit.value += dt; this.visible = !this.mute && this.u.uOn.value > .01; }
}
/** 휘두르기: 날이 선 초승달 */
export const crescent = () => { const u = { uTime: { value: 0 }, uK: { value: 0 } }; const N = 60, pos = [], uv = [], ix = []; for (let i = 0; i <= N; i++) { const a = (i / N - .5) * 2.7; for (const e of [0, 1]) { const w = Math.cos((i / N - .5) * Math.PI), r = 1 - (1 - e) * .46 * w; pos.push(Math.cos(a) * r - .35 * (1 - e) * 0, Math.sin(a) * .16 + (e ? 0 : .02), Math.sin(a) * r); uv.push(i / N, e); } if (i < N) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const m = new T.Mesh(g, light({ uniforms: u, fragmentShader: `varying vec2 vUv; uniform float uTime, uK; void main(){ float n = fbm(vec2(vUv.x * 9., vUv.y * 2.5 - uTime * 5.)), e = vUv.y, s = smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x); float blade = pow(e, 9.) * 2.4 + pow(e, 2.5) * smoothstep(.25, .75, n) * 1.3 + e * .18; float st = smoothstep(.75, 1., n2(vec2(vUv.y * 26., vUv.x * 2. - uTime * 3.))) * e; vec3 c = mix(vec3(.04, .30, .95), vec3(.45, 1., .98), e) * blade + vec3(1.) * pow(e, 22.) * 1.6 + vec3(.4, .9, 1.) * st * .7; gl_FragColor = vec4(c * s * (1. - smoothstep(.55, 1., uK)), 1.);
#include <colorspace_fragment>
}` })); m.u = u; m.frustumCulled = false; m.renderOrder = 13; return m; };
/** 빛기둥과 소용돌이 */
export const pillar = () => { const g = new T.Group(), u = { uTime: { value: 0 }, uK: { value: 0 }, uPower: { value: 1 } }; g.u = u;
  const shell = (r1, r2, h, tw, seed) => { const m = new T.Mesh(new T.CylinderGeometry(r2, r1, h, 48, 1, true).translate(0, h / 2, 0), light({ uniforms: { ...u, uSeed: { value: seed }, uTw: { value: tw } }, vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }`, fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform float uTime, uPower, uSeed, uTw; void main(){ float x = vUv.x * 6.2832, y = vUv.y; vec2 q = vec2(vUv.x * 6. + y * uTw - uTime * 1.6, y * 2.2 - uTime * 2.4 + uSeed); float a = n2(vec2(fract(q.x / 6.) * 6., q.y)) , w = mix(a, n2(vec2(fract(q.x / 6.) * 6. - 6., q.y)), smoothstep(.8, 1., fract(q.x / 6.))); float s = pow(w, 3.) * 2.6, l = pow(.5 + .5 * sin((vUv.x * 5. + y * uTw * .8 - uTime * 2.2) * 6.2832), 14.); vec3 c = vec3(.05, .28, 1.) * (s + .10) + vec3(.55, .92, 1.) * (l * .9 + pow(w, 7.) * 3.); gl_FragColor = vec4(c * uPower * pow(1. - y, 1.3) * smoothstep(.02, .75, abs(dot(normalize(vN), normalize(vV)))) * smoothstep(0., .03, y), 1.);
#include <colorspace_fragment>
}` })); m.renderOrder = 11; m.frustumCulled = false; g.add(m); }; shell(.95, 1.35, 3.6, 2.4, 0); shell(.62, .8, 4.4, -3.2, 3); shell(.25, .3, 5, 5, 6); return g; };

// ── 타격: 한 장짜리 원형 섬광 대신, 공간에 놓인 여러 겹으로 만든다
const lens = (geo, uniforms, frag, order, vert) => { const m = new T.Mesh(geo, light({ uniforms, vertexShader: vert || 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: frag })); m.u = uniforms; m.frustumCulled = false; m.renderOrder = order; return m; };
/** 순간 섬광: 때린 방향으로 길게 찢어지는 날카로운 빛살. 몇 장면만 보인다. */
export const flare = (size, a, b, angle = 0) => { const u = { uK: { value: 0 }, uSize: { value: size }, uG: { value: angle }, uSeed: { value: Math.random() * 50 }, uA: { value: col(a) }, uB: { value: col(b) } }; return lens(quad, u, `varying vec2 vUv; uniform float uK, uG, uSeed; uniform vec3 uA, uB; void main(){ float cs = cos(uG), sn = sin(uG); vec2 p = mat2(cs, -sn, sn, cs) * vUv; float r = length(p), g = atan(p.y, p.x), o = 1. - pow(1. - uK, 4.); float al = pow(abs(cos(g)), 3.); float cell = g * 3.3 + uSeed, id = floor(cell), f = abs(fract(cell) - .5) * 2., len = (.22 + .78 * h1(id + floor(uSeed))) * mix(.55, 1., al) * (.35 + .65 * o); float ray = smoothstep(1., 0., f + pow(r / len, 1.4)) * step(r, len) * (.45 + .55 * h1(id * 3.1));
  float hole = smoothstep(o * .75 - .35, o * .75, r + .05), core = exp(-r * (15. + 40. * uK)) * 2.4 * (1. - uK); vec3 c = mix(uA, vec3(1.), pow(ray, 2.)) * ray * 2.2 * hole + uB * ray * .6 + vec3(1., .98, .94) * core; c += uB * exp(-abs(p.y) * (30. + 60. * uK)) * exp(-abs(p.x) * 2.6) * 1.5; gl_FragColor = vec4(c * pow(1. - uK, 1.2) * smoothstep(1., .7, r), 1.);
#include <colorspace_fragment>
}`, 15, board); };
/** 충격파 고리: 때린 방향에 수직으로 서서 앞뒤로 캐릭터를 감싸고 지나간다. */
export const shock = (a, b) => { const u = { uK: { value: 0 }, uSeed: { value: Math.random() * 50 }, uA: { value: col(a) }, uB: { value: col(b) } }; return lens(new T.PlaneGeometry(2, 2), u, `varying vec2 vUv; uniform float uK, uSeed; uniform vec3 uA, uB; void main(){ float r = length(vUv), g = atan(vUv.y, vUv.x) / 6.2832 + .5, o = .16 + .76 * (1. - pow(1. - uK, 2.6)), n = mix(n2(vec2(g * 14. + uSeed, uK * 3.)), n2(vec2(g * 14. - 14. + uSeed, uK * 3.)), smoothstep(.85, 1., g)), w = .012 + .10 * (1. - uK) * (.4 + n), d = r - o; float edge = smoothstep(.018, 0., abs(d)) , body = smoothstep(-w * 2.6, 0., d) * step(d, 0.); vec3 c = (uB * edge * 1.8 + vec3(1.) * edge * edge * .8 + uA * body * body * 1.1) * smoothstep(.12, .5, n + .35 * (1. - uK)) * pow(1. - uK, 1.5); gl_FragColor = vec4(c, 1.);
#include <colorspace_fragment>
}`, 13); };
/** 바닥에서 부풀어 오르는 얇은 충격파 돔 */
export const dome = (a, b) => { const u = { uK: { value: 0 }, uA: { value: col(a) }, uB: { value: col(b) } }; return lens(new T.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), u, `varying vec3 vN, vV, vP; uniform float uK; uniform vec3 uA, uB; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))), rim = pow(f, 5.), n = n2(vP.xz * 5. + vP.y * 7.); vec3 c = (uB * rim * .6 + uA * pow(f, 2.2) * .22 * n) * smoothstep(.35, .7, n + .25) * pow(1. - uK, 2.4) * smoothstep(1., .5, vP.y) + uB * smoothstep(.10, 0., vP.y) * pow(1. - uK, 2.) * .22; gl_FragColor = vec4(c, 1.);
#include <colorspace_fragment>
}`, 12, 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }'); };
/** 바닥에 남는 상처: 검게 그을리고 패인 금. 금 속만 달아올랐다 식는다. */
export const scar = (a) => { const u = { uK: { value: 0 }, uSeed: { value: Math.random() * 40 }, uA: { value: col(a) }, ...hues() }; const m = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, vertexShader: 'varying vec2 vUv, vAt; void main(){ vUv = uv * 2. - 1.; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: NOISE + `varying vec2 vUv, vAt; uniform float uK, uSeed; uniform vec3 uA;
float cracks(vec2 p, float r){ float g = atan(p.y, p.x), w = n2(p * 4. + uSeed) * 1.1, c = g * 1.4324 + w + uSeed, k = abs(fract(c) - .5), len = .45 + .55 * h1(floor(c)); float l = smoothstep(.20 * (len - r) + .008, 0., k * (.25 + r)) * step(r, len); vec2 q = p * 3.2 + uSeed; vec2 i = floor(q), f = fract(q); float d1 = 9., d2 = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); float d = length(o + vec2(h2(i + o), h2(i + o + 31.)) - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return max(l, smoothstep(.13, .02, d2 - d1) * smoothstep(.72, .22, r)); }
void main(){ float r = length(vUv); if (r > 1. || length(vAt) > 6.3) discard; float open = smoothstep(0., .02, uK), c = cracks(vUv, r / max(.05, open)), lit = cracks(vUv + vec2(.012, -.018), r / max(.05, open)) * (1. - c), fade = smoothstep(1., .7, uK), soot = smoothstep(.85, .0, r + (fbm(vUv * 3. + uSeed) - .5) * .7) * .86; float heat = exp(-uK * 13.); float a = clamp(max(c * .92, soot) * fade, 0., 1.); vec3 glow = tone(vec4(uA, 1.)).rgb * c * heat * 2.6 * smoothstep(1., .2, r) + vec3(1.) * c * heat * heat * smoothstep(.4, 0., r); gl_FragColor = vec4(vec3(.012, .011, .014) * a + (glow + vec3(.16) * lit * .5) * fade, a);
#include <colorspace_fragment>
}` })); m.u = u; m.renderOrder = 1; m.position.y = .015; m.frustumCulled = false; return m; };
/** 실제 바닥까지 번지는 빛. 경기장 밖 카메라 영상 위에 더해진다. */
export const pool = (y, size) => { const u = { uP: { value: 0 }, uAt: { value: new T.Vector2() }, uC: { value: col('#ffffff') } }; const m = lens(new T.PlaneGeometry(size * 2, size * 2).rotateX(-Math.PI / 2), u, `varying vec2 vUv; uniform float uP; uniform vec2 uAt; uniform vec3 uC; void main(){ float d = length(vUv * ${size.toFixed(1)} - uAt); gl_FragColor = vec4(uC * uP * exp(-d * .55) * smoothstep(1., .55, length(vUv)), 1.);
#include <colorspace_fragment>
}`, -1, 'varying vec2 vUv; void main(){ vUv = position.xz / ' + size.toFixed(1) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'); m.position.y = y; return m; };
