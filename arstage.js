// 카메라 영상 위에 겹치는 무대. 카메라는 바닥 추적이 정하고, 격투장은 제자리에 있다.
import * as T from './lib/three.module.js';
import { Stage, HOME, WIDE, ROOM } from './stage.js';
import { NOISE, light, Orb, Stream, halo, ground, crescent, pillar, flare, shock, dome, scar, tint, hues, side, paint, Shield, Sparks } from './fx.js';
import { clone } from './lib/utils/SkeletonUtils.js';
import { MAGIC } from './fighter.js';
import { nightmoon, cutmark, Trail, Tiger } from './sword.js';
import { placeCamera } from './floor.js';
import { PAINT, keep } from './arts.js';
const RATIO = [.75, 1, 1.25, 1.5];
const BIG = { sera: 1.26, ryu: 1.26, w2: 1.26, m1: 1.2, m2: 1.2, s1: 1.2, s2: 1.2, g1: 1.26, g2: 1.26, golem: 1.1 }; // 폰 화면에서 알아보기 쉽게 캐릭터만 키운다
export const GLOW = { sera: '#5fe6ff', ryu: '#c58bff', ...Object.fromEntries(Object.entries(PAINT).map(([k, p]) => [k, p.lit])), golem: '#ff9a3c' }; // 편을 알리는 색: 내 쪽은 푸른색·보라색, 상대는 주황색
/** 같은 캐릭터끼리 붙을 때 상대가 쓰는 기운 색 */
const TWIN = { lit: '#ff9a3c', a: '#f04a00', b: '#ffd08a', ink: '#2a1206' };
/** 상대 쪽 예약과 이펙트의 주인 이름. foe 상대의 기술, hit 그 기술에 맞아 움직이는 내 몸, foe0 취소하지 않는 것 */
const OWNER = { hero: 'foe', foe: 'foe', air: 'hit', hit: 'hit' }, THEIRS = new Set(['foe', 'hit', 'foe0']);
const flat = (geo, u, frag, order) => { const m = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, polygonOffset: order > 0, polygonOffsetFactor: -3, vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: NOISE + 'varying vec2 vAt;' + frag })); m.renderOrder = order; m.frustumCulled = false; return m; };
export const FOOT = -.46; // 무대에서 실제 바닥과 만나는 높이. 이 아래는 바닥 속이므로 그리지 않는다
const RIM = 6.60; // 그 높이에서 경기장 가장자리의 반지름
/** 실제 바닥에 드리우는 그림자: 가장자리 틈의 짙은 그늘, 빛의 반대쪽으로 번지는 옅은 그림자, 무게에 눌려 갈라진 금.
 *  폰에서 캔버스로 만든 반투명 그림이 초록·자주색 얼룩으로 깨져, 색을 셰이더에서 바로 계산한다. */
const shade = () => flat(new T.RingGeometry(RIM * .72, RIM * 1.75, 72, 3).rotateX(-Math.PI / 2), {}, `
float seam(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); float d = length(o + vec2(h2(i + o), h2(i + o + 31.)) - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
void main(){ float r = length(vAt) + (n2(vAt * 1.3) - .5) * .22, e = r - ${RIM.toFixed(2)}, away = length(vAt - vec2(-.45, -1.3)) - ${RIM.toFixed(2)};
  float a = .62 * exp(-max(e, 0.) * 5.5) + .20 * exp(-max(e, 0.) * 1.3), far = .30 * smoothstep(2.2, -.6, away); a = 1. - (1. - a) * (1. - far);
  if (e < 1.7) { float k = smoothstep(1.7, .1, e + n2(vAt * .7 + 9.) * .9); a = max(a, k * .62 * smoothstep(.05, .012, seam(vAt * .8))); }
  a *= smoothstep(${(RIM * 1.75).toFixed(2)}, ${(RIM * 1.4).toFixed(2)}, length(vAt)); gl_FragColor = vec4(vec3(.010, .010, .013) * a, a); }`, -2);
/** 경기장 둘레의 실제 바닥에 반쯤 박힌 돌. 한 번에 그린다. */
const debris = (map, y) => { const n = 60, m = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ map, color: '#b9b2ae', roughness: .95, flatShading: true }), n), o = new T.Object3D(); let q = 7; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = RIM - .05 + rnd() ** 2 * 1.5, s = .09 + rnd() ** 2 * .30 * (1.4 - (d - RIM) * .5); o.position.set(Math.cos(a) * d, y + s * .18, Math.sin(a) * d); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); o.scale.set(s * (1 + rnd() * .5), s * .8, s * (1 + rnd() * .4)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.frustumCulled = false; return m; };
/** 캐릭터를 두르는 빛 테두리. 거리와 관계없이 화면에서 같은 굵기로 보인다. */
const aura = (color, gone) => {
  const m = new T.MeshBasicMaterial({ color, side: T.BackSide, toneMapped: false }); m.onBeforeCompile = s => {
    s.uniforms.uWide = aura.wide; s.uniforms.uGone = gone;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWide, uGone;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal;').replace('#include <project_vertex>', `#include <project_vertex>
vec3 on = normal;
#ifdef USE_SKINNING
on = (bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW) * bindMatrix * vec4(on, 0.)).xyz;
#endif
vec2 dir = (projectionMatrix * modelViewMatrix * vec4(on, 0.)).xy; gl_Position.xy += dir / (length(dir) + 1e-5) * uWide * gl_Position.w * step(uGone, 0.) * vec2(1. / projectionMatrix[1][1] * projectionMatrix[0][0], 1.);
vec4 far = projectionMatrix * (mvPosition - vec4(0., 0., .14, 0.)); gl_Position.z = far.z / far.w * gl_Position.w;`);
  }; return m; };
aura.wide = { value: .006 };
/** 같은 점을 쓰고 삼각형만 줄인 모양들. [원래, 가까이, 보통, 윤곽] 윤곽은 그림자와 둘레 빛, 잔상에만 쓴다. */
const lighter = (geo, list) => [geo, ...list.map(b => { const g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(new T.BufferAttribute(new Uint16Array(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer), 1)); return g; })];
/** 잔상: 빠르게 움직인 순간의 자세를 얼려 두고 가장자리만 빛나게 남긴다. */
class Ghost {
  constructor(f, color) {
    const bones = new Map(); this.u = { uP: { value: 0 }, uC: { value: new T.Color(color) }, uSeed: { value: 0 } }; this.pairs = []; this.group = new T.Group(); this.group.visible = false; this.life = 1; this.age = 9;
    const m = light({ uniforms: this.u, side: T.FrontSide, vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN, vV, vP; void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 m = modelViewMatrix * vec4(transformed, 1.); vN = normalMatrix * objectNormal; vV = -m.xyz; vP = position; gl_Position = projectionMatrix * m; }`, fragmentShader: `varying vec3 vN, vV, vP; uniform float uP, uSeed; uniform vec3 uC; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))), n = n2(vP.xy * 9. + uSeed) * .6 + n2(vP.yz * 21. - uSeed) * .4; gl_FragColor = vec4(uC * (.10 + 1.15 * f * f) * smoothstep(1. - uP * 1.25, 1.15 - uP * 1.1, n + .12) * uP, 1.);
#include <colorspace_fragment>
}` });
    for (const o of f.solid) { let s = bones.get(o.skeleton); if (!s) { s = new T.Skeleton(o.skeleton.bones, o.skeleton.boneInverses); s.update = () => {}; s.computeBoneTexture(); bones.set(o.skeleton, s); this.pairs.push([o.skeleton, s]); } const g = new T.SkinnedMesh(f.shapes?.get(o)?.at(-1) || o.geometry, m); g.bind(s, o.bindMatrix); g.frustumCulled = false; g.renderOrder = 6; this.group.add(g); }
  }
  take(life, power) { for (const [a, b] of this.pairs) { b.boneMatrices.set(a.boneMatrices); b.boneTexture.needsUpdate = true; } this.life = life; this.power = power; this.age = 0; this.u.uSeed.value = Math.random() * 30; this.group.visible = true; }
  tick(dt) { if (!this.group.visible) return; this.age += dt; const k = this.age / this.life; if (k >= 1) { this.group.visible = false; return; } this.u.uP.value = this.power * (1 - k) ** 1.4; }
}
/** 발밑 표시: 진한 원판으로 바닥 무늬를 누르고 가장자리에 편 색을 두른다. */
const mark = color => flat(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), { uC: { value: new T.Color(color).convertLinearToSRGB() } }, `uniform vec3 uC; void main(){ float r = length(vAt), a = .55 * (1. - smoothstep(0., 1., r)) + .10 * smoothstep(1., .5, r), l = smoothstep(.05, .025, abs(r - .78)), g = .45 * exp(-abs(r - .78) * 13.) * step(r, 1.); float k = max(l, g); gl_FragColor = vec4(mix(vec3(.03, .04, .06) * a, uC, k), max(a, k)) * smoothstep(1., .93, r); }`, 2);

export class ARStage extends Stage {
  constructor(canvas) { super(canvas); this.level = 2; this.spot = null; this.owner = null; }
  async load(progress) {
    await super.load(progress); for (const m of this.place) m.visible = false;
    this.ground = FOOT; this.rim = RIM; this.gl.localClippingEnabled = true; const under = [new T.Plane(new T.Vector3(0, 1, 0), -FOOT + .02)]; this.arena.traverse(o => { if (o.material) o.material.clippingPlanes = under; }); this.radius = 3.4 * WIDE * ROOM; this.pool.position.y = this.ground + .02; this.rubble.low = this.ground;
    this.contact = [shade(), debris(this.rubble.material.map, FOOT)]; this.contact[0].position.y = FOOT + .01; this.scene.add(...this.contact); this.sun.shadow.autoUpdate = false; this.rubble.castShadow = false; this.base = { sky: this.scene.children.find(o => o.isHemisphereLight), look: this.gl.toneMappingExposure };
    if (this.base.sky) { this.base.color = this.base.sky.color.clone(); this.base.power = this.base.sky.intensity; }
    this.repaint(); this.standOut();
  }
  /** 경기장: 보랏빛을 빼고 밝은 회색 돌로 바꿔 어두운 캐릭터가 앞에 떠 보이게 한다. */
  repaint() {
    const wash = (m, gray, gain) => { const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f?.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(diffuseColor.rgb, l * vec3(1.02, 1., .95), ${gray}) * ${gain}; }`); }; m.customProgramCacheKey = () => m.name + gray + gain; m.needsUpdate = true; };
    const seen = new Set(); this.arena.traverse(o => { const m = o.material; if (!m || seen.has(m)) return; seen.add(m); if (m.name === 'leaf') { m.color.set('#a8584e'); m.emissiveIntensity = .05; } else if (m.name === 'banner') { m.color.set('#b8a8a8'); m.emissiveIntensity = .05; } else if (m.normalScale?.x > 1.05) { m.color.set('#ffffff'); wash(m, '.82', '1.55'); } else if (m.map) { m.color.set('#ffffff'); wash(m, '.80', '1.25'); } });
  }
  standOut() {
    for (const [k, f] of Object.entries({ ...this.heroes, golem: this.foe })) this.stand(k, f);
    this.shield.scale.multiplyScalar(1.24); this.rune.scale.multiplyScalar(1.2); this.foe.mats.golem.color.set('#fff6ee').multiplyScalar(1.25);
  }
  /** 한 명씩: 크기, 둘레 빛, 잔상, 발밑 표시 */
  stand(k, f) {
    const b = BIG[k]; f.root.scale.setScalar(b); if (f.coat) { f.coat.o.scale = f.hair.o.scale = b; for (const c of f.cols) c.r *= b; }
    const m = aura(GLOW[k], f.u.uGone), parts = []; f.model.traverse(o => { if (o.isSkinnedMesh && !f.shells.includes(o) && !/Face|Eye/.test(o.material.name || '') && !o.material.transparent && o.material !== f.mats.sera_Face_00_SKIN && o.material !== f.mats.sera_FaceMouth && o.material !== f.mats.sera_EyeWhite) parts.push(o); });
    f.solid = parts; f.shapes = new Map(parts.map(o => [o, lighter(o.geometry, f.lod?.[0]?.index || [])])); for (const o of parts) o.castShadow = false; m.shadowSide = T.DoubleSide; if (k !== 'golem') { f.ghosts = Array.from({ length: 3 }, () => new Ghost(f, f === this.twins[k] ? TWIN.a : PAINT[k]?.a || (f.sword ? '#9a4dff' : '#2fb4ff'))); this.scene.add(...f.ghosts.map(g => g.group)); }
    f.halo = parts.filter(o => !/metal/i.test(o.name)).map(o => { const s = new T.SkinnedMesh(f.shapes.get(o).at(-1), m); s.bind(o.skeleton, o.bindMatrix); s.frustumCulled = false; s.renderOrder = -1; s.castShadow = true; o.parent.add(s); return s; });
    f.wear = c => { m.color.set(c); f.u.uRimColor.value.set(c).multiplyScalar(k === 'golem' ? .28 : .75); f.mark.material.uniforms.uC.value.set(c).convertLinearToSRGB(); }; this.scene.add(f.mark = mark(GLOW[k])); f.wear(GLOW[k]); this.shape(f, this.near ?? 2); // 편이 바뀌면 둘레 빛과 발밑 표시의 색도 바꾼다
  }
  /** n: 0 원래 모델, 1 가까이, 2 보통. 화면에서 작을수록 삼각형이 적은 모양을 쓴다. */
  shape(f, n) { for (const [o, l] of f.shapes) { const g = l[Math.min(n, l.length - 1)]; o.geometry = g; for (const s of f.shells) if (s.skeleton === o.skeleton) s.geometry = g; } for (const s of f.halo) for (const [o, l] of f.shapes) if (s.skeleton === o.skeleton) s.geometry = n ? l.at(-1) : l[Math.min(1, l.length - 1)]; }
  enter(k, f, twin) { super.enter(k, f, twin); this.stand(k, f); if (twin) { for (const m of Object.values(f.mats)) m.color.multiply(new T.Color(1.05, .60, .46)); f.shells.forEach(o => { o.visible = !!this.inked; }); return; } const g = new T.Group(); g.visible = false; g.add(...keep(k)); this.scene.add(g); (this.stock ||= {})[k] = g; f.shells.forEach(o => { o.visible = !!this.inked; }); }
  /** 카메라에 비친 방의 밝기와 색을 무대 조명에 조금 옮긴다. rgb: 영상 평균(0~1) */
  room(rgb) {
    const l = Math.max(.02, rgb[0] * .3 + rgb[1] * .59 + rgb[2] * .11), k = Math.min(1.12, Math.max(.72, .62 + .85 * l)); this.look = (this.look ?? k) + (k - (this.look ?? k)) * .35; this.gl.toneMappingExposure = this.base.look * this.look;
    if (this.base.sky) { const t = (this.hue ||= new T.Color(1, 1, 1)); t.lerp(new T.Color(...rgb.map(v => Math.min(1.35, Math.max(.7, v / l)))), .3); this.base.sky.color.copy(this.base.color).lerp(t, .55); this.base.sky.intensity = this.base.power * (.8 + .25 * this.look); }
  }
  resize(w, h) { this.w = w; this.h = h; this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, RATIO[this.level])); this.gl.setSize(w, h, false); aura.wide.value = 3.4 / h; }
  quality(n) { n = Math.max(0, Math.min(3, n)); if (n === this.level) return; this.level = n; const rich = n > 1; this.gl.shadowMap.enabled = rich; this.sun.castShadow = rich; this.inked = null; this.look0 = 0; this.scene.traverse(o => { if (o.receiveShadow && o.material) o.material.needsUpdate = true; }); this.resize(this.w, this.h); }
  /** 지금 자세를 잔상으로 남긴다. */
  ghost(life = .34, power = 1) { if (this.level < 2) return; const g = this.hero.ghosts, i = this.ghostAt = ((this.ghostAt || 0) + 1) % g.length; g[i].take(life, power); }
  // ── 상대가 캐릭터일 때
  get people() { return [...Object.values(this.heroes), ...Object.values(this.twins)]; }
  /** 상대를 정한다. 대결을 새로 만들기 전에 부른다. 받지 않은 캐릭터는 need로 먼저 받아 둔다. */
  versus(kind, me) {
    this.view = null; this.brace = this.braced = null; this.foeKind = kind; for (const f of [...this.people, this.golem]) f.face(f === this.golem ? HOME.foe : HOME.hero, f === this.golem ? -1 : 1); for (const [k, f] of Object.entries(this.heroes)) f.wear(GLOW[k]); const hue = (f, n) => { const was = side(n); for (const g of f.ghosts) Object.assign(g.u, hues()); side(was); }; this.people.forEach(f => hue(f, 0));
    if (this.kit) { const k = this.kit; k.shield.on = k.shield.visible = k.rune.visible = k.trail.visible = k.tiger.visible = false; k.trail.want = 0; }
    if (kind === 'golem') return; if (kind === me) this.twin(kind); const f = kind === me ? this.twins[kind] : this.heroes[kind]; f.face(HOME.foe, -1); f.wear(GLOW.golem); this.mirror(kind, f, kind === me); hue(f, 1);
  }
  /** 상대 캐릭터의 눈으로 본 무대. 기술 코드(moves, sword, arts)가 나와 상대를 바꿔 그대로 쓸 수 있게, 편마다 다른 것만 따로 두고 나머지(시간, 흔들림, 연기, 돌)는 함께 쓴다. */
  mirror(kind, f, twin) {
    const base = this, was = side(1), p = twin ? TWIN : PAINT[kind]; paint(MAGIC.has(kind), p);
    const k = this.kit ||= { shield: new Shield(), rune: ground('rune', '#1d63ff', '#8fe6ff'), trail: new Trail(), tiger: new Tiger({ scene: clone(this.tigerRaw) }), sparks: new Sparks(700) };
    if (!k.on) { k.on = true; k.shield.scale.copy(this.shield.scale); k.shield.rotation.y = Math.PI; k.rune.u.uMap.value = this.rune.u.uMap.value; k.rune.scale.copy(this.rune.scale); k.rune.u.uPower.value = 0; this.scene.add(k.shield, k.rune, k.trail, k.sparks); } side(was); k.shield.mute = kind === 'g2';
    const own = { ...k, hero: f, get foe() { return base.hero; }, lit: p ? p.lit : MAGIC.has(kind) ? '#2f86ff' : '#8a3cff', hue: twin ? TWIN : null, runeOn: 0, magic: 0, sky: 0, armor: [], foeBusy: false, fire: 1, rock: null, lastPick: null, force: null, wake: null, ahead: 0, rush: null, slow: 0, brace: null, braced: null,
      as: (o, fn) => base.as(OWNER[o] || 'foe0', fn), hurry() {}, reach: gap => Math.max(0, f.home + f.rx - base.hero.root.position.x - gap), sfx: (n, o = {}) => base.sfx?.(n, { ...o, pan: -(o.pan || 0) }),
      tick(t, dt) { k.sparks.tick(t); if (f.hilt) k.trail.tick(f.tip(0), f.tip(1), t, dt); f.at('J_Bip_C_Hips', k.shield.position); k.shield.position.y = .98; k.shield.rotation.y = base.duel.rotation.y + Math.PI; k.shield.tick(t, dt); const r = k.rune; f.at('J_Bip_C_Hips', r.position); r.position.y = .02; r.u.uTime.value = t; r.u.uPower.value += (own.runeOn - r.u.uPower.value) * Math.min(1, dt * 7); r.visible = r.u.uPower.value > .01; },
      rest() { own.runeOn = own.magic = own.sky = 0; k.trail.want = 0; k.shield.on = false; k.tiger.visible = false; } };
    this.viewOwn = own; this.view = new Proxy(own, { get: (o, n, me) => n in o ? o[n] : Reflect.get(base, n, me), set: (o, n, v) => { if (n in o) o[n] = v; else base[n] = v; return true; } });
  }
  /** 상대가 공격을 준비할 때 발밑에서 좁혀 드는 주황 고리 */
  warnRing() { if (this.ringW) return this.ringW; const m = this.ringW = flat(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), { uP: { value: 0 } }, 'uniform float uP; void main(){ float r = length(vAt), l = smoothstep(.05, .015, abs(r - .90)), g = .55 * exp(-abs(r - .90) * 12.) * step(r, 1.); float k = max(l, g) * uP; gl_FragColor = vec4(vec3(1., .46, .10) * k, k) * smoothstep(1., .96, r); }', 3); m.keep = true; return m; }
  // ── 주인공과 골렘이 동시에 기술을 쓰므로, 예약과 이펙트에 주인을 적어 한쪽만 취소할 수 있게 한다
  as(owner, fn) { const was = this.owner, s = side(this.view && THEIRS.has(owner) ? 1 : 0); this.owner = owner; try { return fn(); } finally { this.owner = was; side(s); } }
  at(delay, fn) { const o = this.owner; super.at(delay, () => this.as(o, fn)); this.jobs.at(-1).owner = o; }
  show(obj, life, step, delay = 0) { const o = this.owner; super.show(obj, life, (...a) => this.as(o, () => step(...a)), delay); this.fx.at(-1).owner = o; return obj; }
  /** 빠르게 날아가는 기술의 바로 아래 바닥에 빛줄기와 먼지를 남겨, 두 캐릭터 사이를 가로지르는 것이 보이게 한다. */
  glow(p, power, color) {
    super.glow(p, power, color); const w = this.wake ||= { x: p.x, z: p.z, t: -9 }, d = Math.hypot(p.x - w.x, p.z - w.z), dt = this.t - w.t;
    if (dt > 0 && dt < .09 && d / dt > 7 && d < 2.5 && p.y < 2.4) this.skid(w, p, color === '#ff6a22' ? ['#ff7a1e', '#ffb648'] : tint.value === 1 ? ['#6a2dff', '#a566ff'] : ['#1650ff', '#2fb4ff'], d);
    w.x = p.x; w.z = p.z; w.t = this.t;
  }
  skid(a, b, colors, d) {
    const n = Math.min(7, Math.ceil(d / .16)), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
    for (let i = 0; i < n; i++) { const k = (i + Math.random()) / n, s = Math.random() - .5, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k; this.sparks.put({ x: x - uz * s * .5, y: .05, z: z + ux * s * .5 }, { x: ux * 2.2 - uz * s * 3, y: Math.random() * .5, z: uz * 2.2 + ux * s * 3 }, colors[Math.random() < .5 ? 0 : 1], .02 + Math.random() * .022, .45 + Math.random() * .5, .4, .16); }
    if (this.level > 0) this.smoke.put({ x: b.x, y: .1, z: b.z }, { x: ux * .8, y: .25, z: uz * .8 }, '#8d8797', .26, .8, 0, 1.6);
  }
  /** 먼 거리를 한 번에 파고들 때: 잔상, 발밑의 빛줄기, 바닥을 비추는 빛 */
  dash() {
    const x = this.hero.root.position.x, w = this.lane ||= { x, t: this.t, last: -9 }, dt = this.t - w.t, v = dt > 0 ? (x - w.x) / dt : 0;
    if (dt > 0 && dt < .1 && Math.abs(v) > 7 && this.hero.root.visible) { const p = this.hero.root.getWorldPosition(this.laneAt ||= new T.Vector3()), q = this.laneWas ||= p.clone(), d = Math.hypot(p.x - q.x, p.z - q.z), ryu = tint.value === 1; if (d > .02 && d < 2.5) this.skid(q, p, ryu ? ['#6a2dff', '#a566ff'] : ['#1650ff', '#2fb4ff'], d); if (this.t - w.last > .06) { w.last = this.t; this.ghost(.40, .75); } if (this.bluePower < 4) super.glow(p.setY(.7), 20); q.copy(p).setY(0); } else if (this.laneWas) this.hero.root.getWorldPosition(this.laneWas).setY(0);
    w.x = x; w.t = this.t;
  }
  cancel(owner, keep) { this.jobs = this.jobs.filter(j => j.owner !== owner); if (!keep) this.fx = this.fx.filter(f => { if (f.owner !== owner) return true; this.drop(f.obj); return false; }); }
  /** 주인공의 시계. 준비 동작만 빨리 감아 손동작에서 타격까지의 시간을 줄이고, 맞은 뒤의 이펙트는 원래 속도로 보여 준다. */
  get me() { return this.t + (this.ahead || 0); }
  hurry(rate, span) { this.rush = { rate, to: this.me + span }; }
  step(real) {
    const on = this.rush && this.me < this.rush.to; if (on) { const dt = real * this.rate * (this.stop > 0 ? .04 : this.slow > 0 ? .3 : 1), more = Math.min(dt * (this.rush.rate - 1), this.rush.to - this.me); this.ahead = (this.ahead || 0) + more; for (const j of this.jobs) if (j.owner === 'hero') j.t -= more; for (const f of this.fx) if (f.owner === 'hero') f.t0 -= more; }
    if (this.hero) this.hero.mixer.timeScale = on ? this.rush.rate : 1; super.step(real);
  }
  /** 이펙트 재질을 하나씩 만들어 계속 둔다. 다 쓰고 버릴 때 셰이더까지 지워져 다음 기술에서 다시 만드느라 멈칫하던 것을 막는다. */
  warm() { if (this.kept) return; const g = this.kept = new T.Group(); g.visible = false; g.add(new Orb(), new Stream(2), halo('#fff', 1), ground('wave', '#fff', '#fff'), ground('rune', '#fff', '#fff'), crescent(), pillar(), flare(1, '#fff', '#fff'), shock('#fff', '#fff'), dome('#fff', '#fff'), scar('#fff'), nightmoon(), cutmark(1, 0)); this.scene.add(g, this.tiger); }
  /** 보이지 않거나 알아볼 수 없는 것은 그리지 않는다: 날아다니는 돌이 없을 때의 돌 묶음, 작게 보일 때의 가는 먹선. */
  thrift(dt) {
    this.rubble.visible = this.rubble.list.some(b => b.on); if ((this.look0 = (this.look0 || 0) - dt) > 0 || !this.pose || !this.spot) return; this.look0 = .5;
    const p = this.pose, s = this.spot, tall = 1.9 * s.size * p.f * (this.vw / p.w) * Math.max(this.w / this.vw, this.h / this.vh) / Math.max(.05, Math.hypot(p.C[0] - s.at.x, p.C[1], p.C[2] - s.at.z)), ink = this.level > 0 && tall > (this.inked ? 150 : 175); // 화면에서의 키(px)
    const was = this.near ?? 2, near = tall > (was < 1 ? 230 : 260) ? 0 : tall > (was < 2 ? 95 : 110) ? 1 : 2; if (near !== this.near) { this.near = near; for (const f of [...this.people, this.golem]) this.shape(f, near); }
    const s2 = tall > (this.fine ? 150 : 175), size = s2 ? 1600 : 1024, sh = this.sun.shadow; this.fine = s2; if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; sh.needsUpdate = true; } // 작게 보일 때는 그림자 그림도 작게
    if (ink !== this.inked) { this.inked = ink; for (const h of this.people) h.shells.forEach(o => { o.visible = ink; }); }
  }
  /** 자세가 정한 카메라. 흔들림은 무대가 아니라 화면 전체에 주어 바닥에서 떨어져 보이지 않게 한다. */
  frame(dt) {
    this.thrift(dt); if (!this.between && (!this.calm || (this.beat = !this.beat))) this.sun.shadow.needsUpdate = true; // 그림자는 카메라 영상이 새로 올 때만 다시 만든다
    this.dash(); for (const h of this.people) for (const g of h.ghosts) g.tick(dt); this.skyNow = 0; for (const f of [...this.people, this.golem]) { const m = f.mark; m.visible = f.root.visible && f.u.uGone.value <= 0; f.root.getWorldPosition(m.position).setY(.018); m.scale.setScalar((f === this.golem ? 1.15 : .72) * (1 - .28 * Math.min(1, Math.max(0, f.root.position.y) / 1.4))); }
    if (this.pose && this.spot) placeCamera(this.cam, this.pose, this.spot, this.ground, this.w, this.h, this.vw, this.vh); this.shake *= Math.exp(-dt * 6);
  }
}
