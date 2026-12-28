// 무대: 격투장, 조명, 카메라, 시간 흐름(정지·느린 동작), 화질 조절.
import * as T from './lib/three.module.js';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { clone } from './lib/utils/SkeletonUtils.js';
import { clipsOf, borrow } from './motion.js';
import { Fighter, MAGIC } from './fighter.js';
import { Sparks, Rubble, Shield, halo, ground, pool, tint, paint } from './fx.js';
import { PAINT, ready, pictures } from './arts.js';
import { Trail, Tiger } from './sword.js';

export const HOME = { hero: -3.40, foe: 3.20 }, WIDE = 1.22, ROOM = 1.5; // 서는 자리, 돌과 기둥의 크기 배율, 경기장 넓이 배율(모델 자체가 1.5배 넓다)
const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
export class Stage {
  constructor(canvas) {
    const gl = this.gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(30, 1, .1, 60);
    this.t = 0; this.rate = 1; this.stop = 0; this.slow = 0; this.jobs = []; this.fx = []; this.shake = 0; this.level = 2; this.magic = 0; this.fire = 1; this.cover = 0; // cover: 아래 단추가 가리는 높이(px)
    this.view = { yaw: 0, pitch: .40, dist: 1, look: new T.Vector3(0, .75, 0), shot: 'all' }; this.now = { yaw: 0, pitch: .40, dist: 12, look: new T.Vector3(0, .75, 0) };
  }
  async load(progress) {
    let done = 0; const total = 20, tick = () => progress(Math.min(1, ++done / total)), json = async n => { const r = await fetch(`models/${n}.json`); if (!r.ok) throw new Error(`${n} ${r.status}`); const j = await r.json(); tick(); return j; };
    const cache = {}, wait = [], tl = new T.TextureLoader(), PNG = /hair|iris|brow|lash|line|light|leaf|banner/;
    const tex = (n, data) => cache[n] ||= (() => { let t; wait.push(new Promise((ok, no) => { t = tl.load(`tex/${n}.${PNG.test(n) ? 'png' : 'jpg'}`, () => { tick(); ok(); }, undefined, () => no(new Error(n))); })); t.flipY = false; t.anisotropy = 4; t.wrapS = t.wrapT = T.RepeatWrapping; if (!data) t.colorSpace = T.SRGBColorSpace; return t; })();
    const G = new GLTFLoader(), model = async n => G.parseAsync(bytes((await json(n)).glb), '');
    const [arena, seraJ, golemJ, mo, ryuJ, tiger] = await Promise.all([model('arena'), json('sera'), json('golem'), json('motion'), json('ryu'), json('tiger')]), buf = bytes(mo.bin);
    this.lights(); this.setting(arena.scene, tex);
    this.duel = new T.Group(); this.duel.rotation.y = .17; this.scene.add(this.duel);
    this.extra = { json, tex, wait, parse: j => G.parseAsync(bytes(j.glb), ''), moves: k => clipsOf(mo.meta, buf, MAGIC.has(k) ? 'sera' : 'ryu') };
    this.heroes = { sera: await this.build('sera', seraJ), ryu: await this.build('ryu', ryuJ) }; for (const h of Object.values(this.heroes)) { this.duel.add(h.root); h.root.rotation.y -= .12; }
    this.foe = new Fighter('golem', await G.parseAsync(bytes(golemJ.glb), ''), clipsOf(mo.meta, buf, 'golem'), tex, HOME.foe, -1); this.foe.lod = golemJ.lod; this.duel.add(this.foe.root); this.foe.root.rotation.y += .60; this.golem = this.foe; this.foeKind = 'golem'; this.twins = {}; // golem: 바위 상대, twins: 주인공과 같은 캐릭터를 상대로 세울 때 쓰는 한 벌
    this.sparks = new Sparks(1100); this.smoke = new Sparks(420, true); this.trail = new Trail(); const tg = await this.slim(tiger, G); this.tigerRaw = clone(tg.scene); this.tiger = new Tiger(tg); this.sky = this.skyNow = 0; this.scene.add(this.trail); this.rubble = new Rubble(110, tex('rock'), tex('rock_n', true)); this.shield = new Shield(); this.shield.scale.set(1.12, 1.12, 1.12); this.scene.add(this.sparks, this.smoke, this.rubble, this.shield);
    this.rune = ground('rune', '#1d63ff', '#8fe6ff'); this.rune.u.uMap.value = tex('floor_e', true); this.rune.u.uPower.value = 0; this.rune.scale.setScalar(1.15); this.scene.add(this.rune);
    this.heat = [['upper', 1.5, .55], ['spine', 1.0, .38], ['laL', .8, .32], ['laR', .8, .32], ['llL', .8, .22], ['llR', .8, .22], ['head', .55, .4]].map(([b, s, p]) => { const h = halo('#ff4a0c', s, p); h.userData = { b, p }; this.scene.add(h); return h; });
    this.cast('sera'); await Promise.all(wait); progress(1);
  }
  /** 처음에 받지 않은 주인공을 고를 때 받아 온다. 동작은 류진의 검술이나 세아의 마법을 몸에 맞게 옮겨 쓴다. */
  async need(kind) {
    if (this.heroes[kind]) return; const x = this.extra; x.busy ||= {};
    return x.busy[kind] ||= (async () => { const [j] = await Promise.all([x.json(kind), ready(kind)]), f = await this.build(kind, j); await Promise.all(x.wait); this.enter(kind, f); if (this.stock?.[kind]) { for (const t of pictures(kind)) this.gl.initTexture(t); await this.gl.compileAsync?.(this.stock[kind], this.cam, this.scene); } })().finally(() => { x.busy[kind] = null; });
  }
  /** 호랑이는 점은 그대로 두고 삼각형만 줄인 모양으로 쓴다. 원래 모양은 파일에 남아 있다. */
  async slim(j, G) { const g = await G.parseAsync(bytes(j.glb), ''); if (j.lod) g.scene.traverse(o => { if (o.isSkinnedMesh) o.geometry.setIndex(new T.BufferAttribute(new Uint16Array(bytes(j.lod)), 1)); }); return g; }
  /** 받은 파일로 한 사람을 만든다. 칼 위치가 적혀 있으면 검사다. */
  async build(kind, j) { const x = this.extra, g = await x.parse(j); (x.raw ||= {})[kind] = { scene: clone(g.scene), fit: { ...j, glb: null } }; return this.body(kind, g, j); }
  body(kind, g, j) { const x = this.extra, f = new Fighter(kind, g, borrow(x.moves(kind), j), x.tex, HOME.hero, 1); f.lod = j.lod; if (j.hilt.length) f.hilt = j.hilt.map(p => new T.Vector3(...p)); return f; }
  /** 같은 캐릭터끼리 붙을 때 한 명을 더 만든다. 모양과 그림은 원래 것을 함께 쓴다. */
  twin(kind) { if (this.twins[kind]) return; const { scene, fit } = this.extra.raw[kind], f = this.body(kind, { scene: clone(scene) }, fit); this.enter(kind, f, true); }
  enter(kind, f, twin) { (twin ? this.twins : this.heroes)[kind] = f; f.root.visible = false; this.duel.add(f.root); f.root.rotation.y -= .12; f.shells.forEach(s => { s.visible = this.level > 0; }); }
  /** 싸울 주인공을 고른다. pair면 두 사람을 앞에 나란히 세우고 골렘은 숨긴다. */
  cast(kind, pair = false) {
    const p = PAINT[kind]; paint(MAGIC.has(kind), p); this.shield.mute = kind === 'g2'; this.lit = p ? p.lit : tint.value ? '#8a3cff' : '#2f86ff'; this.blue.color.set(this.lit); this.floor.uTone.value = tint.value; this.floor.uToneC.value.set(p ? p.a : '#000'); if (!p) this.floor.uToneC.value.setRGB(.30, .07, .62); this.trail.want = 0; this.trail.u.uPower.value = 0; this.hero = this.heroes[kind]; this.pair = pair; this.foe = this.foeKind === 'golem' ? this.golem : this.foeKind === kind ? this.twins[kind] : this.heroes[this.foeKind]; this.golem.root.visible = !pair && this.foe === this.golem; for (const [k, f] of Object.entries(this.twins)) f.root.visible = f === this.foe;
    Object.values(this.heroes).forEach((h, i) => { h.root.visible = pair || h === this.hero || h === this.foe; if (h === this.foe) return; if (!pair) h.dir = 1; h.home = pair ? (i ? .52 : -.52) : HOME.hero; for (const r of Object.values(h.rest)) r[0] = r[1] = 0; h.root.rotation.y = pair ? Math.PI - .17 + (i ? -.12 : .12) : -Math.PI / 2 - .12; h.coat.links.concat(h.hair.links).forEach(l => { l.ready = false; }); });
    if (this.foe !== this.golem) this.foe.root.rotation.y = Math.PI / 2 + .12;
  }
  lights() {
    const s = this.scene; s.add(new T.HemisphereLight('#a9b6e6', '#4a3226', 1.25));
    const sun = this.sun = new T.DirectionalLight('#ffd9ab', 2.5); sun.position.set(.4, 6.4, 5.8); sun.castShadow = true; sun.shadow.mapSize.set(1600, 1600); Object.assign(sun.shadow.camera, { left: -5.9, right: 5.9, top: 4.7, bottom: -4.1, near: 1, far: 15 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; sun.shadow.radius = 3; s.add(sun);
    const back = new T.DirectionalLight('#6f8dff', 1.5); back.position.set(3, 3.4, -5); s.add(back);
    this.blue = new T.PointLight('#2f86ff', 0, 7, 1.5); this.red = new T.PointLight('#ff5a1a', 3, 4.5, 1.6); s.add(this.blue, this.red); this.pool = pool(-1, 9); s.add(this.pool); this.hot = new T.Color(); this.blueAt = new T.Vector3(0, 1.2, 0); this.bluePower = 0;
    // 금속에 비칠 간단한 방 풍경
    const env = new T.Scene(); env.background = new T.Color('#1c1a24'); const card = (c, x, y, z, w, h, p) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(p), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    card('#ffd9a8', -4, 4, 3, 4, 3, 7); card('#7fa6ff', 4, 3, -4, 5, 3, 4); card('#ffb070', 0, -4, 0, 9, 9, .5); card('#ffffff', 2, 5, 3, 1.4, 1.4, 9); const pm = new T.PMREMGenerator(this.gl); s.environment = pm.fromScene(env, .04).texture; s.environmentIntensity = .55; pm.dispose();
  }
  setting(a, tex) {
    const std = o => new T.MeshStandardMaterial({ roughness: .9, metalness: 0, vertexColors: true, ...o }), u = this.floor = { uTime: { value: 0 }, uMagic: { value: 0 }, uTone: { value: 0 }, uToneC: { value: new T.Color(.30, .07, .62) }, uGlow: { value: tex('floor_e', true) } }, sway = m => { m.onBeforeCompile = s => { s.uniforms.uTime = u.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `vec3 transformed = position; ${m.name === 'banner' ? 'float d = 1. - uv.y; d = uv.y; transformed.z += sin(uTime * 1.7 + d * 5. + position.x * 2.) * .10 * d; transformed.x += sin(uTime * 1.1 + d * 3.) * .03 * d;' : 'transformed += vec3(sin(uTime * 1.3 + position.x * 3.), sin(uTime * 1.7 + position.z * 4.) * .6, cos(uTime * 1.1 + position.y * 3.)) * .018;'}`); }; return m; };
    const leafy = m => { sway(m); const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), normalize(vViewPosition))) < .34) discard;'); }; return m; }; // 옆으로 누운 잎 카드는 줄무늬로 보여 지운다
    const floor = std({ color: '#b3aebb', map: tex('floor'), normalMap: tex('floor_n', true), normalScale: new T.Vector2(1.1, 1.1), roughness: .74 });
    floor.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uMagic, uTone; uniform vec3 uToneC; uniform sampler2D uGlow;').replace('#include <emissivemap_fragment>', 'vec3 e = texture2D(uGlow, vMapUv).rgb; float w = .75 + .25 * sin(uTime * 1.6 - length(vMapUv - .5) * 26.); totalEmissiveRadiance += vec3(.04, .42, 1.) * (e.r * (.55 + 1.3 * uMagic) * w + e.b * (.03 + .55 * uMagic) + e.g * (.12 + .9 * uMagic)) + vec3(.5, .8, 1.) * pow(e.r, 3.) * (.2 + .6 * uMagic); totalEmissiveRadiance = mix(totalEmissiveRadiance, uToneC * totalEmissiveRadiance.b, min(1., max(0., uTone - 1.) + uTone * uMagic * 1.6));'); };
    const M = { floor, rock: std({ map: tex('rock'), normalMap: tex('rock_n', true), color: '#c4bfcc' }), wood: std({ color: '#3b2a24' }), leaf: leafy(new T.MeshStandardMaterial({ name: 'leaf', map: tex('leaf'), alphaTest: .5, side: T.DoubleSide, roughness: .8, emissive: '#ff3a10', emissiveMap: tex('leaf'), emissiveIntensity: .28 })), banner: sway(new T.MeshStandardMaterial({ name: 'banner', map: tex('banner'), alphaTest: .5, side: T.DoubleSide, roughness: .85, emissive: '#ffffff', emissiveMap: tex('banner'), emissiveIntensity: .12 })) };
    a.traverse(o => { if (!o.isMesh) return; const n = o.material.name; o.material = M[n]; o.receiveShadow = true; o.castShadow = n === 'rock' || n === 'leaf'; }); a.scale.set(WIDE, 1.1, WIDE); this.scene.add(a); this.arena = a;
    // 식탁과 흐린 거실: 카메라 영상이 없을 때만 쓰는 배경
    const wood = tex('wood'); const table = new T.Mesh(new T.PlaneGeometry(34, 24, 17, 12).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: wood, roughness: .85, metalness: 0, envMapIntensity: .3, color: '#ffc070' })); { const uv = table.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 3); } table.position.set(0, -1.12, 4.6); table.receiveShadow = false;
    table.material.onBeforeCompile = s => { s.uniforms.uMagic = u.uMagic; s.uniforms.uTone = u.uTone; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = position.xz + vec2(0., 4.6);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ; uniform float uMagic, uTone;').replace('#include <opaque_fragment>', 'float r = length(vXZ); outgoingLight *= .16 + .84 * smoothstep(2.6, 5.2, r); outgoingLight += mix(vec3(.03, .16, .5), vec3(.14, .03, .30), uTone) * uMagic * exp(-abs(r - 4.4) * .8) * .28;\n#include <opaque_fragment>'); };
    const room = new T.Mesh(new T.CylinderGeometry(20, 20, 17, 40, 1, true, Math.PI * .42, Math.PI * 1.16), new T.MeshBasicMaterial({ map: tex('room'), side: T.BackSide, toneMapped: false })); { const uv = room.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 1.35 - uv.getX(i) * 1.7, 1 - uv.getY(i)); room.material.map.wrapS = T.MirroredRepeatWrapping; } room.position.y = -1.5; this.place = [table, room]; this.scene.add(table, room);
  }
  // ---- 시간
  at(delay, fn) { this.jobs.push({ t: this.t + delay, fn }); }
  /** life초 동안 매 프레임 step(0..1)을 부르고 끝나면 치운다. */
  show(obj, life, step, delay = 0) { obj.visible = false; this.scene.add(obj); this.fx.push({ obj, t0: this.t + delay, life, step }); return obj; }
  clear() { this.jobs = []; for (const f of this.fx) this.drop(f.obj); this.fx = []; this.stop = this.slow = this.zoom = this.dimTo = 0; this.rubble.list.forEach(b => { if (b.on) b.life = 0; }); }
  drop(o) { this.scene.remove(o); if (o.keep) return; o.traverse(m => { if (m.isMesh) { if (m.geometry.type !== 'PlaneGeometry' || m.geometry.parameters.width !== 1) m.geometry.dispose(); m.material.dispose(); } }); }
  /** 타격 지점으로 화면이 순간 다가간다. 경기장만이 아니라 화면 전체를 움직이므로 바닥에서 떨어져 보이지 않는다. */
  punch(p, z) { if (z < (this.zoom || 0) * .7) return; this.zoom = z; (this.hitAt ||= new T.Vector3()).copy(p); }
  /** 뒤의 카메라 영상만 잠깐 어둡게 해 기술과 캐릭터가 앞으로 나와 보이게 한다. */
  dim(v, hold = .1) { this.dimTo = Math.max(v, this.dimTo > .02 ? this.dimTo : 0); this.dimEnd = Math.max(this.dimEnd || 0, (this.wall || 0) + hold); }
  /** 두 캐릭터 사이의 지금 거리. 밀려난 상대에게도 주먹과 칼이 닿게 한다. */
  reach(gap) { return Math.max(0, this.foe.root.position.x - this.hero.home - this.hero.rx - gap); }
  jolt(shake, stop = .06) { this.shake = Math.max(this.shake, shake); this.stop = Math.max(this.stop, stop); }
  glow(p, power, color) { this.blueAt.copy(p); this.bluePower = power * .28; this.blue.color.set(color || this.lit); }
  // ---- 카메라
  resize(w, h) { this.w = w; this.h = h; this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, [1, 1.35, 1.8][this.level])); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.setViewOffset(w, h, 0, this.cover * .18, w, h); }
  quality(n) { if (n === this.level) return; this.level = n; this.gl.shadowMap.enabled = n > 0; this.sun.castShadow = n > 0; for (const h of Object.values(this.heroes)) h.shells.forEach(s => s.visible = n > 0); this.resize(this.w, this.h); }
  shot(name) { const v = this.view; v.shot = name; v.yaw = { all: 0, hero: .55, foe: -.62, pair: 0 }[name]; v.pitch = { all: .44, hero: .10, foe: .12, pair: .06 }[name]; v.dist = 1; }
  frame(dt) {
    const v = this.view, n = this.now, a = this.cam.aspect, tan = Math.tan(this.cam.fov * Math.PI / 360); let half, tall;
    if (v.shot === 'all') { half = a > 1.2 ? 5.3 : 2.75; tall = 2.05; v.look.set(0, a > 1.2 ? .72 : 1.0, 0); } else if (v.shot === 'pair') { half = 1.12; tall = 1.05; v.look.set(0, .99, 0); } else { const f = v.shot === 'hero' ? this.hero : this.foe; half = v.shot === 'hero' ? .72 : 1.5; tall = v.shot === 'hero' ? 1.0 : 1.6; f.root.getWorldPosition(v.look); v.look.y = v.shot === 'hero' ? .92 : 1.25; }
    this.skyNow += ((v.shot === 'pair' ? 0 : this.sky) - this.skyNow) * (1 - Math.exp(-dt * 3.2)); const wide = v.shot === 'all' ? .06 : 1.1; v.look.y += this.skyNow * (v.shot === 'all' ? .55 : .75); // 호랑이가 솟을 때 하늘까지 보이게 물러난다
    const d = Math.max(half / (tan * a), tall / tan) * v.dist * (1 + wide * this.skyNow), k = 1 - Math.exp(-dt * 6); n.yaw += (v.yaw - n.yaw) * k; n.pitch += (v.pitch - n.pitch) * k; n.dist += (d - n.dist) * k; n.look.lerp(v.look, k);
    const c = Math.cos(n.pitch), s = this.shake * .09, q = this.wall * 47; this.cam.position.set(n.look.x + Math.sin(n.yaw) * c * n.dist, n.look.y + Math.sin(n.pitch) * n.dist, n.look.z + Math.cos(n.yaw) * c * n.dist); this.cam.lookAt(n.look); this.cam.position.x += Math.sin(q) * s; this.cam.position.y += Math.sin(q * 1.31 + 1) * s; this.shake *= Math.exp(-dt * 6);
  }
  step(real) {
    this.wall = (this.wall || 0) + real; let dt = real * this.rate; if (this.stop > 0) { this.stop -= real; dt *= .04; } else if (this.slow > 0) { this.slow -= real; dt *= .3; }
    this.t += dt; const t = this.t, { hero, foe } = this;
    for (const j of this.jobs.filter(j => j.t <= t)) { const i = this.jobs.indexOf(j); if (i < 0) continue; this.jobs.splice(i, 1); j.fn(); } // 같은 순간에 취소된 예약은 건너뛴다
    const buzz = this.stop > 0 ? Math.sin(this.wall * 190) * .035 : 0; foe.shiver = this.buzz === hero ? 0 : buzz; hero.shiver = this.buzz === hero ? buzz : 0; hero.update(dt, real, t); foe.update(dt, real, t); if (this.pair) for (const h of Object.values(this.heroes)) if (h !== hero) h.update(dt, real, t);
    for (const f of [...this.fx]) { const k = (t - f.t0) / f.life; if (k < 0) continue; if (k >= 1) { this.drop(f.obj); this.fx.splice(this.fx.indexOf(f), 1); continue; } f.obj.visible = true; f.step(k, t, dt); }
    this.view?.tick(t, dt); if (hero.hilt) this.trail.tick(hero.tip(0), hero.tip(1), t, dt); else this.trail.visible = false;
    this.sparks.tick(t); this.smoke.tick(t); this.rubble.tick(dt); hero.at('J_Bip_C_Hips', this.shield.position); this.shield.position.y = .98; this.shield.rotation.y = this.duel.rotation.y; this.shield.tick(t, dt);
    hero.at('J_Bip_C_Hips', this.rune.position); this.rune.position.y = .02; this.rune.u.uTime.value = t; this.rune.u.uPower.value += ((this.runeOn || 0) - this.rune.u.uPower.value) * Math.min(1, dt * 7); this.rune.visible = this.rune.u.uPower.value > .01;
    this.floor.uTime.value = this.wall; this.floor.uMagic.value += (this.magic - this.floor.uMagic.value) * Math.min(1, dt * 6);
    this.blue.position.copy(this.blueAt); this.blue.intensity += (this.bluePower - this.blue.intensity) * Math.min(1, dt * 16); this.bluePower *= Math.exp(-dt * 4);
    { const u = this.smoke.u, i = Math.min(3, this.blue.intensity * .11), pu = this.pool.u; this.hot.copy(this.blue.color).multiplyScalar(i); u.uHot.value.copy(this.hot); u.uHotAt.value.copy(this.blueAt).applyMatrix4(this.cam.matrixWorldInverse); pu.uP.value = Math.min(.55, this.blue.intensity * .022); this.pool.visible = pu.uP.value > .01; pu.uC.value.copy(this.blue.color); pu.uAt.value.set(this.blueAt.x, this.blueAt.z); }
    this.zoom = (this.zoom || 0) * Math.exp(-real * 11); if (this.wall > (this.dimEnd || 0)) this.dimTo = 0; this.dimNow = (this.dimNow || 0) + ((this.dimTo || 0) - (this.dimNow || 0)) * (1 - Math.exp(-real * (this.dimTo ? 18 : 5)));
    this.heatNow = (this.heatNow || 1) + (this.fire - (this.heatNow || 1)) * Math.min(1, dt * 5); const pulse = this.heatNow * (1 + .12 * Math.sin(t * 2.1)), rock = foe === this.golem, alive = !rock || foe.u.uGone.value > 0 || this.pair ? 0 : 1; if (rock) { foe.mats.golem.emissiveIntensity = 1.25 * pulse; foe.at('upper', this.red.position); this.red.position.z += .7; this.red.position.y = .45; } this.red.intensity = 1.1 * pulse * alive;
    for (const h of this.heat) { h.visible = rock; if (!rock) continue; foe.at(h.userData.b, h.position); h.position.addScaledVector(this.cam.position.clone().sub(h.position).normalize(), -.55); h.u.uPower.value = h.userData.p * .9 * pulse * alive; }
    this.ember = (this.ember || 0) + dt * 14 * alive * this.heatNow; while (this.ember > 1) { this.ember--; const p = foe.at(['laL', 'laR', 'upper', 'spine', 'llL', 'llR'][Math.random() * 6 | 0]); p.x += Math.random() * .7 - .35; p.z += Math.random() * .7 - .35; this.sparks.put(p, { x: Math.random() * .4 - .2, y: .5 + Math.random() * .7, z: Math.random() * .4 - .2 }, Math.random() < .5 ? '#ff7a22' : '#ff4a12', .012 + Math.random() * .016, .9 + Math.random() * .9, -.2, .03); }
    this.mist = (this.mist || 0) + dt * 3.2; while (this.mist > 1) { this.mist--; const a = (Math.random() < .75 ? Math.PI : 0) + Math.random() * Math.PI, r = 5.3 + Math.random() * 1.1; this.smoke.put({ x: Math.cos(a) * r, y: .12 + Math.random() * .3, z: Math.sin(a) * r }, { x: Math.random() * .3 - .15, y: .05, z: Math.random() * .2 }, '#59607a', .42, 4, 0, .8); }
    this.frame(real); this.gl.render(this.scene, this.cam);
  }
}
