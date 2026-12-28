// 캐릭터: 모델에 재질을 입히고, 동작을 섞고, 머리카락과 코트 자락을 흔든다.
import * as T from './lib/three.module.js';
import { tint, hueA } from './fx.js';

const ramp = (() => { // 만화풍 3단 명암. 경계는 살짝 부드럽게 둔다.
  const d = new Uint8Array(64); for (let i = 0; i < 64; i++) { const x = i / 63, s = (a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; d[i] = 255 * (.34 + .36 * s(.40, .50) + .30 * s(.62, .78)); }
  const t = new T.DataTexture(d, 64, 1, T.RedFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t;
})();

/** 테두리 빛, 피격 섬광, 부서지는 소멸을 재질에 더한다. 값은 캐릭터마다 u 하나로 공유한다. */
function dress(m, u, rim = 1, thin = false) { // thin: 안팎이 다 보이는 얇은 옷. 안쪽 면에는 테두리 빛을 넣지 않는다
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, { uRim: { value: rim } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRest; uniform float uRim, uFlash, uGone, uTime; uniform vec3 uRimColor, uFlashColor;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <opaque_fragment>', `
float edge = 1. - ${thin ? 'abs' : 'saturate'}(dot(normal, normalize(vViewPosition)));${thin ? ' if (!gl_FrontFacing) edge = 0.;' : ''}
outgoingLight += uRimColor * uRim * pow(edge, 3.) * (.35 + .65 * saturate(normal.y + .4));
outgoingLight = mix(outgoingLight, uFlashColor, uFlash * (.10 + .70 * edge));
if (uGone > 0.) { float g = n3(vRest * 7.) * .75 + n3(vRest * 19.) * .25 - uGone * 1.15 + .02; if (g < 0.) discard; outgoingLight += vec3(.45, .85, 1.6) * smoothstep(.12, 0., g) * 2.; }
#include <opaque_fragment>`);
  };
  if (thin) m.customProgramCacheKey = () => 'thin'; return m;
}
const outline = (u, w, color) => { // 뒤집힌 껍질로 그리는 얇은 외곽선
  const m = new T.MeshBasicMaterial({ color, side: T.BackSide });
  m.onBeforeCompile = s => {
    s.uniforms.uW = { value: w }; s.uniforms.uGone = u.uGone;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uW, uGone;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * uW * step(uGone, 0.);')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 far = projectionMatrix * (mvPosition - vec4(0., 0., .06, 0.)); gl_Position.z = far.z / far.w * gl_Position.w;');
  };
  return m;
};

/** 용암 빛의 번짐을 줄여 금만 밝게 남긴다. */
const lava = m => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'vec3 hot = texture2D(emissiveMap, vEmissiveMapUv).rgb; totalEmissiveRadiance *= hot * vec3(1.2, .40, .14) * (.30 + 1.3 * smoothstep(.10, .8, hot.r));'); }; return m; };
const std = o => new T.MeshStandardMaterial(o), toon = o => new T.MeshToonMaterial({ gradientMap: ramp, ...o });
/** 그림 한 장으로 색을 입힌 캐릭터(여전사, 무사). 그림에 이미 명암이 있어 그림자를 옅게 한다. */
const painted = (who, glow = .16, light = .92, tone = [1, 1, 1]) => (tex, u) => ({ sera_costume: dress(toon({ map: tex(who), side: T.DoubleSide, emissiveMap: tex(who), emissive: '#ffffff', emissiveIntensity: glow, color: new T.Color(...tone).multiplyScalar(light) }), u, .3, true) });
/** 칼 없이 물의 마법을 쓰는 사람. 나머지 주인공은 검술을 쓴다. */
export const MAGIC = new Set(['sera', 's1', 's2', 'g1', 'g2']);
const looks = {
  w2: painted('w2'), m1: painted('m1', .3, 1.6), m2: painted('m2'),
  ...Object.fromEntries(['s1', 's2', 'g1', 'g2'].map(k => [k, painted(k, .4, .24, [1, .9, .73])])), // 밝은 옷이 푸른 조명에 하얗게 날아가지 않게 한다
  sera: painted('sera', .42, 1.05, [1.05, 1, .88]), ryu: painted('ryu', .42, 1.2, [1, .92, .78]),
  golem: (tex, u) => ({ golem: lava(dress(std({ map: tex('golem'), normalMap: tex('golem_normal', true), normalScale: new T.Vector2(.85, .85), emissiveMap: tex('golem_glow'), emissive: '#ffffff', emissiveIntensity: 1.7, roughness: .92, metalness: 0, color: '#c9c4d6' }), u, .22)) }),
};

/** 한 줄로 이어진 뼈를 관성으로 흔든다. 몸통과 다리에는 캡슐을 두어 파고들지 않게 한다. */
class Sway {
  constructor(chains, o) {
    this.o = o; this.links = [];
    for (const chain of chains) chain.forEach((b, i) => {
      const next = chain[i + 1], axis = next ? next.position.clone() : new T.Vector3(0, 1, 0).multiplyScalar(chain[i].userData.len || .08);
      this.links.push({ b, rest: b.quaternion.clone(), axis: axis.clone().normalize(), len: axis.length(), tail: new T.Vector3(), prev: new T.Vector3(), d: i / chain.length, ready: false });
    });
  }
  update(dt, colliders, wind) {
    const { stiff, drag, gravity } = this.o, pq = new T.Quaternion(), p = new T.Vector3(), a = new T.Vector3(), n = new T.Vector3(), q = new T.Quaternion(), ab = new T.Vector3(), c = new T.Vector3();
    const h = Math.min(dt, 1 / 30);
    for (const l of this.links) {
      const b = l.b; b.parent.updateWorldMatrix(false, false); b.parent.getWorldQuaternion(pq); b.quaternion.copy(l.rest); b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix); p.setFromMatrixPosition(b.matrixWorld);
      const len = l.len * this.o.scale; a.copy(l.axis).applyQuaternion(l.rest).applyQuaternion(pq);
      if (!l.ready) { l.tail.copy(p).addScaledVector(a, len); l.prev.copy(l.tail); l.ready = true; }
      n.copy(l.tail).addScaledVector(c.subVectors(l.tail, l.prev), Math.pow(1 - drag, h * 60)).addScaledVector(a, stiff * h * (1.3 - l.d)); n.y -= gravity * h * (.5 + l.d);
      if (wind) n.addScaledVector(wind, h * (.4 + l.d));
      n.sub(p).setLength(len).add(p);
      if (colliders) for (const k of colliders) {
        ab.subVectors(k.b, k.a); const t = Math.min(1, Math.max(0, c.subVectors(n, k.a).dot(ab) / ab.lengthSq())); c.copy(k.a).addScaledVector(ab, t); const d = n.distanceTo(c);
        if (d < k.r) { n.sub(c).setLength(k.r).add(c); n.sub(p).setLength(len).add(p); }
      }
      if (this.o.bend) { // 옷자락이 뒤집히지 않게 꺾이는 각도와 들리는 높이를 제한한다.
        n.sub(p).normalize(); const k = n.dot(a); if (k < this.o.bend) n.addScaledVector(a, -k).setLength(Math.sqrt(1 - this.o.bend ** 2)).addScaledVector(a, this.o.bend);
        const up = this.o.up, y = n.dot(up); if (y > this.o.lift) { n.addScaledVector(up, -y).setLength(Math.sqrt(1 - this.o.lift ** 2)).addScaledVector(up, this.o.lift); } n.multiplyScalar(len).add(p);
      }
      l.prev.copy(l.tail); l.tail.copy(n);
      n.sub(p).normalize(); c.copy(l.axis).applyQuaternion(l.rest); n.applyQuaternion(pq.invert()); b.quaternion.setFromUnitVectors(c.normalize(), n).multiply(l.rest); b.updateMatrix(); b.matrixWorld.multiplyMatrices(b.parent.matrixWorld, b.matrix);
    }
  }
}

const Q = new T.Quaternion(), Q2 = new T.Quaternion(), V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3();
const rotvec = (q, o) => { const s = q.w < 0 ? -1 : 1, l = Math.hypot(q.x, q.y, q.z); return l < 1e-7 ? o.set(0, 0, 0) : o.set(q.x, q.y, q.z).multiplyScalar(s * 2 * Math.atan2(l, q.w * s) / l); };
const unvec = (v, q) => { const a = v.length(); if (a < 1e-7) return q.identity(); const k = Math.sin(a / 2) / a; return q.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2)); };
/** 골렘에게만 있는 맞는 동작을 사람 몸으로 바꿔 쓴다. [동작, 시작 초, 빠르기, 끝난 뒤 이어지는 동작] */
const HURT = { hit2: ['hit', 0, 1], stagger: ['hit', 0, .6], blown: ['hit', 0, .42], burst: ['hit', 0, .3], launch: ['death', .62, .42], crash: ['death', 1.15, 1.25, 'roll'] };
export class Fighter {
  up = new T.Vector3(0, 1, 0);
  constructor(name, gltf, clips, tex, x, dir) {
    this.name = name; this.sword = name !== 'golem' && !MAGIC.has(name); this.home = x; this.dir = dir; this.root = new T.Group(); this.model = gltf.scene; this.high = name === 'golem' ? 1.05 : .98; this.pivot = new T.Group(); this.pivot.position.y = this.high; this.pivot.rotation.order = 'YXZ'; this.model.position.y -= this.high; this.root.add(this.pivot); this.pivot.add(this.model); // 몸 가운데를 축으로 돌고 구른다
    this.root.position.x = x; this.root.rotation.y = -dir * Math.PI / 2; Object.assign(this, { slide: 0, hop: 0, turn: 0, flip: 0, base: 'idle', push: 0, pushV: 0, shiver: 0, lean: [0, 0, 0, 0], rx: 0, rz: 0, skip: 0, yaw: 0, rival: null }); this.rest = { slide: [0, 0], hop: [0, 0], turn: [0, 0], flip: [0, 0] };
    this.u = { uFlash: { value: 0 }, uGone: { value: 0 }, uTime: { value: 0 }, uRimColor: { value: new T.Color(name === 'golem' ? '#4d7dff' : this.sword ? '#a98cff' : '#9fc4ff').multiplyScalar(name === 'golem' ? .5 : .55) }, uFlashColor: { value: new T.Color('#bfe6ff') } };
    const mats = looks[name](tex, this.u), hull = name !== 'golem' ? outline(this.u, .0022, '#15131f') : null, shells = []; this.bones = {}; this.faces = []; this.shells = shells; this.mats = mats;
    this.model.traverse(o => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      const n = o.material.name; o.material = mats[n]; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = name === 'golem' || /body|costume/.test(n);
      if (o.morphTargetDictionary) this.faces.push(o);
      if (hull && /body|costume|metal|shoes/.test(n)) shells.push(o);
    });
    for (const o of shells.splice(0)) { const s = new T.SkinnedMesh(o.geometry, hull); s.bind(o.skeleton, o.bindMatrix); s.frustumCulled = false; o.parent.add(s); shells.push(s); }
    for (const s of 'LR') { const h = this.bones[`J_Bip_${s}_Hand`], k = `J_Bip_${s}_Middle1`; if (h && !this.bones[k]) { const o = this.bones[k] = new T.Object3D(); o.position.copy(h.position).setLength(.09); h.add(o); } } // 손가락 뼈가 없는 캐릭터도 손바닥에서 마법이 나가게 한다
    this.mixer = new T.AnimationMixer(this.model); this.acts = {};
    for (const [k, c] of Object.entries(clips)) { const a = this.acts[k] = this.mixer.clipAction(c); a.clampWhenFinished = true; }
    this.mixer.addEventListener('finished', e => { if (e.action === this.cur) this.ended = true; });
    this.core = Object.values(clips)[0].tracks.filter(k => k.name.endsWith('.quaternion')).map(k => ({ b: this.bones[k.name.slice(0, -11)], raw: new T.Quaternion(), seen: new T.Quaternion(), o: new T.Vector3(), v: new T.Vector3(), w: new T.Vector3() }));
    const hb = this.bones[Object.values(clips)[0].tracks.find(k => k.name.endsWith('.position')).name.slice(0, -9)]; this.hipB = { b: hb, raw: hb.position.clone(), seen: hb.position.clone(), o: new T.Vector3(), v: new T.Vector3(), w: new T.Vector3() }; this.soft = .05;
    this.spine = (name === 'golem' ? ['spine', 'upper', 'head'] : ['J_Bip_C_Spine', 'J_Bip_C_UpperChest', 'J_Bip_C_Head']).map(k => this.bones[k]);
    if (name !== 'golem') {
      const b = this.bones, chain = re => { const m = {}; for (const k in b) { const r = re.exec(k); if (r) (m[r[1]] ||= [])[+r[2]] = b[k]; } return Object.values(m); };
      const coat = chain(/^coat_(\d+)_(\d+)$/); coat.forEach(c => { c[3].userData.len = .16; });
      const hair = Object.values(b).filter(o => /^hair_/.test(o.name) && !/^hair_/.test(o.parent.name)).map(o => { const c = [o]; while (c.at(-1).children.find(k => k.isBone)) c.push(c.at(-1).children.find(k => k.isBone)); c.at(-1).userData.len = .04; return c; });
      this.coat = new Sway(coat, { stiff: .85, drag: .2, gravity: .55, scale: 1, bend: .8, lift: -.3 }); this.hair = new Sway(hair, { stiff: 1.5, drag: .3, gravity: .12, scale: 1 });
      this.cols = ['L', 'R'].flatMap(s => [{ a: new T.Vector3(), b: new T.Vector3(), r: this.sword ? .125 : .135, from: `J_Bip_${s}_UpperLeg`, to: `J_Bip_${s}_LowerLeg` }, { a: new T.Vector3(), b: new T.Vector3(), r: .085, from: `J_Bip_${s}_LowerLeg`, to: `J_Bip_${s}_Foot` }]);
      this.wind = new T.Vector3(); this.gust = 0;
    } else { this.bones.head.scale.setScalar(1.16); }
    this.blink = 2; this.mood = { angry: 0, joy: 0, open: 0 }; this.want = { angry: .25, joy: 0, open: 0 };
    this.play('idle', { fade: 0 });
  }
  /** 새 동작으로 바로 갈아타되, 직전 자세와 움직이던 속도를 차이값으로 남겨 서서히 없앤다. 끊김 없이 이어지고 타격 시점은 늦어지지 않는다. */
  play(name, { fade = .1, speed = 1, hold = false, queue = null, from = 0 } = {}) {
    if (!this.acts[name] && HURT[name]) { const [to, at, rate, then] = HURT[name]; name = to; from = at; speed = rate; hold = !then; queue = then ? [then] : null; if (then) speed = rate; }
    const a = this.acts[name], loop = ['idle', 'guard', 'run', 'jog', 'walk'].includes(name), was = this.cur; this.queue = queue; this.hold = hold; this.ended = false;
    a.reset().setLoop(loop ? T.LoopRepeat : T.LoopOnce).setEffectiveTimeScale(speed).setEffectiveWeight(1).play(); a.time = from; if (was && was !== a) was.stop(); this.cur = a; this.clip = name;
    if (this.shown) {
      this.unmix(); this.mixer.update(0); this.soft = Math.min(.16, Math.max(.03, fade * .5 + .02)); const h = this.hipB; this.keep();
      for (const c of this.core) { rotvec(Q.copy(c.raw).conjugate().premultiply(c.seen), c.o); c.v.copy(c.w).clampLength(0, 14); } h.o.subVectors(h.seen, h.raw); h.v.copy(h.w).clampLength(0, 3);
      for (const c of this.core) c.b.quaternion.copy(c.seen); h.b.position.copy(h.seen);
    }
    return a.getClip().duration / speed;
  }
  keep() { for (const c of this.core) c.raw.copy(c.b.quaternion); this.hipB.raw.copy(this.hipB.b.position); }
  unmix() { for (const c of this.core) c.b.quaternion.copy(c.raw); this.hipB.b.position.copy(this.hipB.raw); } // 섞기 전 값을 되돌려야 다음 계산이 어긋나지 않는다
  /** 차이값을 임계 감쇠 스프링으로 줄이며 뼈에 더한다. */
  mix(dt) {
    const y = 1.3863 / this.soft, e = Math.exp(-y * dt), h = this.hipB, step = c => { V1.copy(c.v).addScaledVector(c.o, y); c.o.addScaledVector(V1, dt).multiplyScalar(e); c.v.addScaledVector(V1, -y * dt).multiplyScalar(e); };
    for (const c of this.core) { if (c.o.lengthSq() + c.v.lengthSq() > 1e-8) { step(c); c.b.quaternion.premultiply(unvec(c.o, Q)); } if (dt > 1e-4) { rotvec(Q.copy(c.seen).conjugate().premultiply(c.b.quaternion), c.w).divideScalar(dt); } c.seen.copy(c.b.quaternion); }
    step(h); h.b.position.add(h.o); if (dt > 1e-4) h.w.subVectors(h.b.position, h.seen).divideScalar(dt); h.seen.copy(h.b.position); this.shown = true;
  }
  /** 기술이 끊겨도 몸의 위치와 회전이 튀지 않고 제자리로 흘러 돌아온다. */
  settle() { for (const k in this.rest) { const r = this.rest[k]; r[0] += this[k]; this[k] = 0; if (k === 'turn' || k === 'flip') r[0] -= Math.round(r[0] / 6.28319) * 6.28319; } }
  /** 맞은 힘: 뒤로 밀렸다가 버티며 돌아온다. 몸통은 어떤 동작 중에도 젖혀진다. */
  knock(v, pitch = 0, roll = 0) { this.pushV += v; this.lean[1] += pitch; this.lean[3] += roll; }
  place(dt) {
    const y = 1.3863 / .085, e = Math.exp(-y * dt), at = {}; for (const k in this.rest) { const r = this.rest[k], j = r[1] + r[0] * y; r[0] = (r[0] + j * dt) * e; r[1] = (r[1] - j * y * dt) * e; at[k] = this[k] + r[0]; }
    { const w = 4.6, j = this.pushV + this.push * w, f = Math.exp(-w * dt); this.push = (this.push + j * dt) * f; this.pushV = (this.pushV - j * w * dt) * f; }
    const x = this.home + this.rx, r = this.rival, far = r ? Math.max(1.5, Math.abs(r.root.position.x - x)) : 1; this.root.position.set(x + this.dir * (at.slide - this.push) + this.shiver, at.hop + this.skip, this.rz + (r && at.slide > 0 ? Math.min(1, at.slide / Math.max(1, far - 1)) * (r.root.position.z - this.rz) : 0)); // 파고들 때는 상대가 서 있는 줄로 비스듬히 들어간다
    this.pivot.rotation.set(-at.flip, at.turn + this.yaw, 0);
  }
  bend(dt) {
    const l = this.lean; for (let n = Math.ceil(dt / .012), h = dt / n; n-- > 0;) for (const i of [0, 2]) { l[i + 1] += (-190 * l[i] - 11 * l[i + 1]) * h; l[i] += l[i + 1] * h; } if (Math.abs(l[0]) + Math.abs(l[2]) < .002) return;
    this.model.getWorldQuaternion(Q); V1.set(1, 0, 0).applyQuaternion(Q); V2.set(0, 0, 1).applyQuaternion(Q); this.spine.forEach((b, i) => { b.parent.getWorldQuaternion(Q).invert(); const k = [.45, .4, .7][i], c = x => Math.max(-.7, Math.min(.7, x)) * k; V3.copy(V1).applyQuaternion(Q); b.quaternion.premultiply(Q2.setFromAxisAngle(V3, c(l[0]))); V3.copy(V2).applyQuaternion(Q); b.quaternion.premultiply(Q2.setFromAxisAngle(V3, c(l[2]))); b.updateMatrixWorld(true); });
  }
  /** 설 자리와 바라보는 쪽을 정한다. dir: 1이면 왼쪽에 서서 오른쪽을 본다. */
  face(x, dir) { this.home = x; this.dir = dir; this.mixer.timeScale = 1; delete this.play; delete this.play0; for (const r of Object.values(this.rest)) r[0] = r[1] = 0; Object.assign(this, { slide: 0, hop: 0, turn: 0, flip: 0, push: 0, pushV: 0, shiver: 0, base: 'idle' }); this.u.uGone.value = 0; for (const l of this.coat ? [...this.coat.links, ...this.hair.links] : []) l.ready = false; }
  /** 칼 메시에서 칼날의 시작과 끝을 손뼈 기준 좌표로 기억한다. */
  tip(k, out = new T.Vector3()) { return out.lerpVectors(this.hilt[0], this.hilt[1], k).applyMatrix4(this.bones.J_Bip_R_Hand.matrixWorld); }
  flash(v = 1, color = tint.value > 1 ? hueA.value : tint.value ? '#9a63ff' : '#6fbcff') { this.u.uFlash.value = v; this.u.uFlashColor.value.set(color); }
  at(bone, out = new T.Vector3()) { return this.bones[bone].getWorldPosition(out); }
  update(dt, real, t) {
    const own = dt * this.mixer.timeScale; if (this.shown) this.unmix(); this.mixer.update(dt); this.keep(); if (this.ended && !this.hold) { this.play(this.queue?.shift() || this.base, { fade: .2 }); this.unmix(); } this.mix(own);
    this.u.uTime.value = t; this.u.uFlash.value *= Math.exp(-9 * dt); this.place(dt); this.root.updateMatrixWorld(true); this.bend(dt); this.up.set(0, 1, 0).applyQuaternion(this.pivot.getWorldQuaternion(Q));
    if (this.name !== 'golem' && dt > 0) {
      for (const c of this.cols) { this.bones[c.from].getWorldPosition(c.a); this.bones[c.to].getWorldPosition(c.b); }
      this.gust *= Math.exp(-1.8 * dt); const g = .25 + this.gust; this.wind.set(-g * (.7 + .3 * Math.sin(t * 2.3)), .12 * g + this.gust * .25 * Math.sin(t * 17), .16 * Math.sin(t * 1.7));
      this.coat.o.up = this.up; this.coat.update(dt, this.cols, this.wind); this.hair.update(dt, null, this.wind.multiplyScalar(.6));
    }
    if (this.faces.length) {
      this.blink -= dt; if (this.blink < -.16) this.blink = 1.6 + Math.random() * 3; const b = this.blink < 0 ? Math.sin(-this.blink / .16 * Math.PI) : 0;
      for (const k in this.mood) this.mood[k] += (this.want[k] - this.mood[k]) * Math.min(1, dt * 12);
      for (const f of this.faces) { const d = f.morphTargetDictionary, m = f.morphTargetInfluences; m[d.blink] = b * (1 - this.mood.joy); m[d.angry] = this.mood.angry; m[d.joy] = this.mood.joy; m[d.open] = this.mood.open; }
    }
  }
}
