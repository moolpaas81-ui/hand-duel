// 검사의 기술: 칼 궤적, 검은 검기, 검은 기운에 뒤덮인 호랑이
import * as T from './lib/three.module.js';
import { NOISE, hues, Stream, halo, pillar, ground } from './fx.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), ease = k => 1 - (1 - k) ** 3, tri = (k, a, b) => Math.max(0, Math.min(1, k / a, (1 - k) / b)), D2R = Math.PI / 180;
/** 어둠 재질: 색은 빛처럼 더하고, 알파만큼 뒤를 가려 검게 만든다. */
const dark = o => (Object.assign(o.uniforms, hues()), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, ...o, vertexShader: o.vertexShader || 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: NOISE + o.fragmentShader.replaceAll('#include <colorspace_fragment>', 'gl_FragColor = toneDark(gl_FragColor);\n#include <colorspace_fragment>') }));
const strip = N => { const ix = []; for (let i = 0; i < N; i++) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } return ix; };

/** 날아가는 검기. 앞날은 희게 타고, 그 안쪽은 검고, 뒤로는 찢긴 기운이 흩날린다. */
export const nightmoon = (span = 2.5) => {
  const u = { uTime: { value: 0 }, uFade: { value: 1 } }, N = 72, pos = [], uv = []; for (let i = 0; i <= N; i++) { const s = i / N - .5, a = s * span, w = Math.cos(s * Math.PI) ** .7; for (const e of [0, 1]) { const r = e ? 1.02 + .10 * w : 1 - .74 * w; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); uv.push(i / N, e); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(strip(N));
  const m = new T.Mesh(g, dark({ uniforms: u, fragmentShader: `varying vec2 vUv; uniform float uTime, uFade; void main(){ float x = vUv.x, e = vUv.y, w = pow(max(0., sin(x * 3.1416)), .7), E = .88; float wisp = fbm(vec2(x * 15., e * 2.2 + uTime * 8.)), fine = n2(vec2(x * 46., e * 3. + uTime * 14.)), grain = n2(vec2(e * 38., x * 4. - uTime * 3.));
  float q = clamp((E - e) / E, 0., 1.), body = smoothstep(.95, .10, q + (wisp - .42) * 1.5 * smoothstep(.06, .5, q)) * step(e, E); float th = .010 + .030 * w * (.5 + grain), d = e - E, hot = exp(-d * d / (th * th)); float halo = exp(-max(0., -d) * 7.) * step(d, 0.), flame = d > 0. ? smoothstep(.85, .1, d / (1. - E) + (1. - wisp) * .7) : 0.;
  float echo = exp(-pow((e - .60 - .05 * wisp) * 26., 2.)) * smoothstep(.2, .8, w) * smoothstep(.35, .7, fine), lines = pow(fine, 3.) * smoothstep(.75, .0, q) * step(e, E);
  vec3 c = vec3(1., .90, 1.) * hot * 2.0 + vec3(.46, .10, 1.) * (halo * 1.15 + flame * .8 + echo * .9) + vec3(.72, .34, 1.) * lines * .8; float s = smoothstep(0., .07, x) * smoothstep(1., .93, x); gl_FragColor = vec4(c * s * uFade, min(1., body * .92 + hot * .3) * s * uFade);
#include <colorspace_fragment>
}` })); m.u = u; m.frustumCulled = false; m.renderOrder = 13; return m;
};
/** 베인 자국: 흰 선이 한쪽 끝에서 휙 그어지고, 벌어지며 검은 틈이 되었다가 보랏빛으로 타며 아문다. */
export const cutmark = (size, angle, wide = .075) => {
  const u = { uK: { value: 0 }, uA: { value: angle }, uS: { value: new T.Vector2(size * 1.12, size * .42) }, uW: { value: wide / .42 }, uSeed: { value: Math.random() * 40 } };
  const m = new T.Mesh(new T.PlaneGeometry(2, 2), dark({ uniforms: u, depthTest: false, vertexShader: 'varying vec2 vUv; uniform float uA; uniform vec2 uS; void main(){ vUv = position.xy; vec2 p = position.xy * uS; float c = cos(uA), s = sin(uA); vec4 o = modelViewMatrix * vec4(0., 0., 0., 1.); o.xy += mat2(c, s, -s, c) * p; gl_Position = projectionMatrix * o; }',
    fragmentShader: `varying vec2 vUv; uniform float uK, uW, uSeed; void main(){ float x = vUv.x, bow = (1. - x * x) * .16 - .08, y = vUv.y - bow, head = -1.1 + 2.4 * min(1., uK * 9.), on = smoothstep(head + .02, head - .12, x); float lens = pow(max(0., 1. - x * x), 1.2), n = n2(vec2(x * 9. + uSeed, y * 5. + uK * 5.)), fl = 1. - smoothstep(.10, .30, uK), open = smoothstep(.02, .20, uK) * (1. - smoothstep(.35, 1., uK));
  float w = uW * lens * (.20 + .85 * open * (1. - .65 * fl)) * (1. - smoothstep(.75, 1., uK)), d = abs(y) - w * (.35 + 1.0 * n + .45 * n2(vec2(x * 34. - uSeed, y * 9.)) * open); float slit = smoothstep(.02, -.03, d) * (1. - fl), edge = exp(-abs(d) * 34.), glow = exp(-max(d, 0.) * 9.); float ray = pow(n2(vec2(x * 30. + uSeed * 3., 2.)), 5.) * 2.6 * exp(-abs(y) * 5.) * lens * fl; float spark = exp(-abs(x - head) * 16.) * exp(-abs(y) * 22.) * step(uK, .13);
  float cool = 1. - smoothstep(.45, 1., uK); vec3 c = vec3(1., .94, 1.) * (smoothstep(.015, -.03, d) * fl * 1.25 + edge * fl * 1.2 + spark * 3.) + vec3(.78, .42, 1.) * edge * cool * 1.0 + vec3(.42, .08, 1.) * (glow * (.55 * cool + .5 * fl) + ray); float s = on * smoothstep(1., .86, abs(x)) * smoothstep(1., .55, abs(vUv.y)); gl_FragColor = vec4(c * lens * s, slit * s * .95);
#include <colorspace_fragment>
}` })); m.u = u; m.frustumCulled = false; m.renderOrder = 15; return m;
};

/** 칼이 지나간 자리. 자루와 칼날 방향을 따로 이어 칼끝이 그린 둥근 호를 그대로 따라간다.
 *  빠를 때만 나타나고, 막 지나간 곳은 두껍고 희게, 오래된 곳은 가늘어지며 붓자국처럼 찢겨 사라진다. */
export class Trail extends T.Mesh {
  constructor(n = 34, N = 104) {
    const g = new T.BufferGeometry(), uv = []; for (let i = 0; i <= N; i++) uv.push(i / N, 0, i / N, 1);
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('at', new T.BufferAttribute(new Float32Array((N + 1) * 6), 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(strip(N));
    const u = { uTime: { value: 0 }, uPower: { value: 0 } };
    super(g, dark({ uniforms: u, vertexShader: 'attribute vec3 at; varying vec2 vUv; varying vec3 vAt; void main(){ vUv = uv; vAt = at; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 vUv; varying vec3 vAt; uniform float uTime, uPower; void main(){ float a = clamp(vAt.x, 0., 1.), I = vAt.y, L = vAt.z, e = vUv.y, E = .84; if (I < .01) discard;
  float brush = n2(vec2(e * 30., L * .9)) * .62 + n2(vec2(e * 84., L * 1.7)) * .38, rag = fbm(vec2(L * 2.6, e * 4. - uTime * 1.2)); float lo = mix(.02, .66, pow(a, .75)) + (rag - .5) * .34, q = (e - lo) / max(.05, E - lo); float body = smoothstep(0., .30, q) * step(e, E); float wear = smoothstep(a * 1.25 - .28, a * 1.25 + .10, brush + .10 + .35 * q * (1. - a));
  float d = e - E, th = .010 + .034 * (1. - a) * (1. - a), hot = exp(-d * d / (th * th)), halo = exp(-max(0., -d) * (6. + 9. * a)) * step(d, 0.), out_ = d > 0. ? smoothstep(.9, .05, d / (1. - E) + (1. - rag) * .9 + a * .5) : 0.;
  float line = pow(brush, 3.5) * 3. * body; vec3 c = vec3(1., .92, 1.) * hot * 2.1 * pow(1. - a, .8) + vec3(.50, .12, 1.) * (halo * 1.2 * wear + out_ * .75) + vec3(.70, .30, 1.) * line * wear * (.55 + .5 * q); float f = I * uPower * smoothstep(1., .72, a); gl_FragColor = vec4(c * f, min(1., body * wear * .82 + hot * .35) * f);
#include <colorspace_fragment>
}` })); this.u = u; this.n = n; this.N = N; this.pts = []; this.frustumCulled = false; this.renderOrder = 12; this.visible = false; this.want = 0; this.life = .30;
  }
  tick(a, b, t, dt) {
    this.u.uTime.value = t; this.u.uPower.value += (this.want - this.u.uPower.value) * Math.min(1, dt * (this.want ? 40 : 7)); const P = this.pts;
    if (dt > 0) { const d = b.clone().sub(a), l = d.length(), p = { h: a.clone(), d: d.divideScalar(l), l, b: b.clone(), t, i: 0, s: 0 }, q = P[0] && t - P[0].t < .006 ? P[1] : P[0]; if (q) { const m = p.b.distanceTo(q.b), v = m / Math.max(.004, t - q.t), k = Math.min(1, Math.max(0, (v - 6) / 12)); p.i = this.want ? k * k * (3 - 2 * k) : 0; p.s = q.s + m; } if (P[0] && q !== P[0]) P[0] = p; else P.unshift(p); while (P.length > this.n || P.length > 4 && t - P.at(-1).t > this.life) P.pop(); }
    this.visible = this.u.uPower.value > .02 && P.length > 3 && P.some(p => p.i > .02); if (!this.visible) return; const m = P.length, N = this.N, o = this.geometry.attributes.position, w = this.geometry.attributes.at, h = V(), d = V();
    const cr = (j, f, k, out) => { const g = i => P[Math.min(m - 1, Math.max(0, i))][k], p0 = g(j - 1), p1 = g(j), p2 = g(j + 1), p3 = g(j + 2), f2 = f * f, f3 = f2 * f; for (const c of ['x', 'y', 'z']) out[c] = .5 * (2 * p1[c] + (p2[c] - p0[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * f3); };
    for (let i = 0; i <= N; i++) { const x = i / N * (m - 1), j = Math.min(m - 2, Math.floor(x)), f = x - j, A = P[j], B = P[j + 1], mix = k => A[k] + (B[k] - A[k]) * f, l = mix('l'), age = (t - mix('t')) / this.life, I = Math.max(0, mix('i')), s = mix('s'); cr(j, f, 'h', h); cr(j, f, 'd', d); d.normalize(); for (const [e, k] of [[0, .12], [1, 1.17]]) { const n = i * 2 + e; o.setXYZ(n, h.x + d.x * l * k, h.y + d.y * l * k, h.z + d.z * l * k); w.setXYZ(n, age, I, s); } } o.needsUpdate = w.needsUpdate = true;
  }
}

/** 검은 기운의 호랑이. 몸은 어둠, 줄무늬와 눈만 보랏빛으로 탄다. */
export class Tiger extends T.Group {
  constructor(gltf) {
    super(); this.model = gltf.scene; this.add(this.model); this.bones = {}; this.u = { uTime: { value: 0 }, uGone: { value: 1 }, uHot: { value: 1 } }; const u = this.u; this.visible = false;
    const N3 = `float q3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(q3(i), q3(i + vec3(1,0,0)), f.x), mix(q3(i + vec3(0,1,0)), q3(i + vec3(1,1,0)), f.x), f.y), mix(mix(q3(i + vec3(0,0,1)), q3(i + vec3(1,0,1)), f.x), mix(q3(i + vec3(0,1,1)), q3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
    const body = new T.MeshStandardMaterial({ color: '#1d1728', roughness: .55, metalness: .1, vertexColors: true });
    body.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uTime, uGone, uHot;\n' + N3).replace('#include <color_fragment>', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .90, .82), vColor.b);').replace('#include <opaque_fragment>', `
float g = n3(vRest * 6.) * .7 + n3(vRest * 17.) * .3 - uGone * 1.1 + .04; if (g < 0.) discard;
float e = 1. - saturate(dot(normal, normalize(vViewPosition))), fl = .55 + .75 * n3(vRest * 7. + vec3(0., -uTime * 2.6, uTime * 1.4));
outgoingLight += vec3(.40, .09, 1.) * vColor.r * vColor.r * fl * uHot * .95 + vec3(.80, .55, 1.) * pow(vColor.r, 6.) * fl * uHot * .32;
outgoingLight += vec3(1., .62, 1.) * vColor.g * 5. * uHot + vec3(.42, .20, 1.) * pow(e, 3.6) * .5 + vec3(.55, .25, 1.) * smoothstep(.10, 0., g) * 2.;
#include <opaque_fragment>`); };
    const veil = new T.MeshBasicMaterial({ color: '#000000', transparent: true, depthWrite: false, side: T.DoubleSide });
    veil.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vRim; uniform float uTime;\n' + N3).replace('#include <begin_vertex>', 'vRest = position; float w = n3(position * 5. + vec3(0., -uTime * 3., -uTime * 4.)); vec3 transformed = position + normal * (.02 + .15 * w * w) + vec3(0., .16, .26) * w * w;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uTime, uGone;\n' + N3).replace('#include <opaque_fragment>', 'float a = n3(vRest * 6.5 + vec3(0., -uTime * 3.2, -uTime * 4.4)) * .65 + n3(vRest * 15. - vec3(0., uTime * 4., 0.)) * .35; diffuseColor.a = smoothstep(.52, .76, a) * .85 * (1. - smoothstep(.5, 1., uGone)); outgoingLight = vec3(.012, .004, .024) + vec3(.22, .05, .55) * smoothstep(.60, .50, a) ;\n#include <opaque_fragment>'); };
    let me; this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) me = o; }); me.material = body; me.frustumCulled = false; me.castShadow = true;
    const v = new T.SkinnedMesh(me.geometry, veil); v.bind(me.skeleton, me.bindMatrix); v.frustumCulled = false; v.renderOrder = 7; me.parent.add(v);
    this.updateMatrixWorld(true); this.rest = {}; for (const [k, b] of Object.entries(this.bones)) this.rest[k] = { l: b.quaternion.clone(), w: b.getWorldQuaternion(new T.Quaternion()) }; this.qx = new T.Quaternion(); this.ax = V(1, 0, 0); this.ay = V(0, 1, 0);
  }
  /** 자세 이름들의 비율을 섞어 뼈를 돌린다. 양수면 코와 다리가 앞쪽 위로 간다. */
  pose(mix, t) {
    const P = {
      launch: { chest: 10, neck: -8, head: -26, jaw: -18, fa: 66, fb: 8, fc: -20, ha: -62, hb: 34, hc: -26, hd: -40 },
      roar: { spine: 5, chest: 8, neck: 6, head: -20, jaw: -36, fa: 52, fb: 44, fc: -46, ha: 6, hb: -34, hc: 34, hd: -10 },
      pounce: { spine: -4, chest: -8, neck: 14, head: 10, jaw: -38, fa: 96, fb: -6, fc: 38, ha: -46, hb: 14, hc: -10, hd: -30 },
    }, qx = this.qx; for (const k in this.bones) {
      const r = this.rest[k]; if (!r) continue; const key = k.replace(/[LR]$/, ''), side = k.endsWith('L') ? 1 : -1; let a = 0; for (const n in mix) a += (P[n][key] || 0) * mix[n];
      if (/^(fa|ha)/.test(k)) a += side * 9 * Math.sin(t * 5); let y = 0; const m = /^tail(\d)/.exec(k); if (m) { a += 10 * Math.sin(t * 6 - m[1] * .8) + 6; y = 12 * Math.sin(t * 4.3 - m[1] * .7); } if (k === 'jaw') a += 3 * Math.sin(t * 31);
      qx.setFromAxisAngle(this.ax, a * D2R); if (y) qx.multiply(new T.Quaternion().setFromAxisAngle(this.ay, y * D2R)); this.bones[k].quaternion.copy(r.l).multiply(r.w.clone().invert().multiply(qx).multiply(r.w));
    }
  }
  at(b, out = V()) { return this.bones[b].getWorldPosition(out); }
}

export function sword(S, K) {
  const { hero, foe, chest, fwd, feet, spray, puff, chips, wave, crack, dust, flash, ring, impact, react, lob, path, vary, free, leap, land, streak, sfx, mood, toss, absorb, shatter, guardStart, guardEnd } = K, aura = (b, time) => { K.aura(b * .6, time); S.runeOn = .75; }, INK = K.ink || '#07040d', VIO = ['#1650ff', '#2f8cff', '#7fdcff', '#d8f6ff'], PI2 = Math.PI * 2; // 푸른 값은 그릴 때 보랏빛으로 바뀐다(fx.js uTint)
  const tip = (o = V()) => hero.tip(1, o), mid = (o = V()) => hero.tip(.55, o), ink = (p, n, size, speed = .5, life = 1) => puff(p, n, INK, size, speed, life), yaw = () => { const f = fwd(); return -Math.atan2(f.z, f.x); };
  const trail = (from, to) => { S.at(from, () => { S.trail.want = 1; }); S.at(to, () => { S.trail.want = 0; }); };
  const smoke = (from, to, rate = .03) => { for (let t = from; t < to; t += rate) S.at(t, () => { const p = hero.tip(rnd(.1, 1)); S.smoke.put(p, V(rnd(-.2, .2), rnd(.1, .5), rnd(-.2, .2)), INK, rnd(.09, .17), rnd(.4, .8), 0, 1.6); if (Math.random() < .6) S.sparks.put(p, V(rnd(-.4, .4), rnd(.2, .9), rnd(-.4, .4)), VIO[1 + (Math.random() * 2 | 0)], .016, .5, -.3, .04); }); };
  const cut = (p, size, ang, wide) => { const m = cutmark(size, ang, wide); m.position.copy(p).addScaledVector(S.cam.position.clone().sub(p).normalize(), .6); S.show(m, .44, k => { m.u.uK.value = k; });
    const e = S.cam.matrixWorld.elements, d = V(e[0], e[1], e[2]).multiplyScalar(Math.cos(ang)).addScaledVector(V(e[4], e[5], e[6]), Math.sin(ang)); for (let i = 0; i < 12 + size * 10; i++) { const q = rnd(-1, 1); S.sparks.put(m.position.clone().addScaledVector(d, q * size * .8), d.clone().multiplyScalar(rnd(2, 7) * (Math.random() < .8 ? 1 : -1)).add(V(rnd(-.5, .5), rnd(-.4, 1), rnd(-.5, .5))), VIO[1 + (Math.random() * 3 | 0)], rnd(.012, .026), rnd(.25, .6), 2, .09); }
    if (size > .95) { const w = cutmark(size * .62, ang, .045), o = p.clone().sub(chest()); S.show(w, 1.05, k => { chest(w.position).add(o); w.position.addScaledVector(S.cam.position.clone().sub(w.position).normalize(), .6); w.u.uK.value = .34 + .66 * k; }, .10); } }; // 벤 자리는 골렘 몸에 붙어 잠시 타다 아문다
  const cutAt = (p, lv, ang, o = {}) => { cut(p, [0, .62, 1.05, 1.4, 1.9][lv] * (o.scale || 1), ang, o.wide); impact(p, lv, { smoke: INK, sound: ['', 'cut', 'cut', 'cut', 'finisher'][lv], ...o, scale: (o.scale || 1) * .88 }); ink(p, 3 + lv * 2, .22 * lv, 1, 1.1); };
  /** 검기를 날린다. roll: 초승달의 기울기(0이면 가로). lv 0이면 맞는 반응 없이 스쳐 터진다 */
  const fling = (delay, { size = 1, roll = 0, fly = .30, lv = 3, kind, span = 2.5, ang = 0, spin = 0 } = {}) => {
    const m = nightmoon(span), p0 = V(), f = V(); let on = false; S.show(m, fly + .16, (k, t) => { if (!on) { on = true; hero.at('J_Bip_C_Chest', p0); f.copy(fwd()); S.jolt(.4 * size, 0); hero.gust = 3; sfx('blade', .7 + .3 * size, -.1); } const q = Math.min(1, k * (fly + .16) / fly), goal = chest(V()).addScaledVector(f, -.15); m.u.uTime.value = t; m.u.uFade.value = k > .7 ? (1 - k) / .3 : 1;
      m.position.lerpVectors(p0.clone().addScaledVector(f, .15), goal, q ** 1.25 * .92 + (k > .7 ? .1 : 0)); m.scale.setScalar(size * (.62 + .38 * ease(q))); m.rotation.set(roll, yaw(), spin * q, 'YXZ'); S.glow(m.position, 20 * size);
      if (Math.random() < .95) { const a = rnd(-1, 1), d = V(-.2, 0, a).applyEuler(m.rotation).multiplyScalar(m.scale.x); S.smoke.put(m.position.clone().add(d), f.clone().multiplyScalar(-.5), INK, rnd(.16, .3) * size, rnd(.4, .8), 0, 1.3); spray(m.position.clone().add(d), 2, VIO, 1.1, .022, { dir: f, bias: -1.2, g: 0 }); } }, delay);
    S.at(delay + fly, () => { const p = chest(); if (!lv) { cutAt(p, 1, ang, { scale: 1.6 }); foe.knock(.8, 1.4, 1); return; } cutAt(p, lv, ang, { scale: .75 + .2 * size, sound: 'cut' }); react(lv, kind, Math.sign(ang) || rnd(-1, 1)); }); return delay + fly;
  };
  // ── 기본 공격: 내려 베기 / 뛰어올라 내리치기 / 엇갈려 두 번 베기
  const cast = () => {
    const how = vary('cast', ['cast', 'castB', 'castC']); hero.play(how, { fade: .07 }); mood({ angry: 1, open: .5 }, 1); aura(.6, .9); smoke(.02, .42);
    if (how === 'castB') { path(hero, { hop: [[.07, 0], [.28, 1.15, 'o'], [.40, 1.22, 'o'], [.62, .70, 'i'], [.84, 0, 'i']], slide: [[.07, 0], [.42, .5], [.84, .55], [1.1, .55], [1.45, 0]] }); S.at(.07, () => leap()); S.at(.84, () => land()); streak(.1, .4); trail(.36, .58); fling(.44, { size: 1.25, roll: Math.PI / 2 - .15, ang: Math.PI / 2, span: 2.7 }); }
    else if (how === 'castC') { path(hero, { slide: [[.10, 0], [.24, .22, 'o'], [.34, .22], [.46, .42, 'o'], [.9, .4], [1.3, 0]] }); trail(.16, .28); trail(.37, .54); fling(.23, { size: .95, roll: .85, fly: .40, lv: 0, ang: -.8 }); fling(.44, { size: 1.15, roll: -.85, ang: .8 }); }
    else { path(hero, { slide: [[.30, 0], [.48, .30, 'o'], [.95, .28], [1.3, 0]] }); trail(.36, .56); S.at(.48, () => { const p = tip().setY(.05); wave(p, 1.1, VIO[0], VIO[2], .5); crack(p, .9, VIO[1], 2.6, yaw()); chips(p, 5, 2, .05, 0); dust(p, .8, 6); }); fling(.44, { size: 1.05, roll: Math.PI / 2, ang: Math.PI / 2 }); }
    return 1.7; };
  /** 휘두르기: 크게 가로 베기 / 뛰어올라 한 바퀴 돌며 두 번 베기 */
  const swipe = () => {
    const how = vary('swipe', ['swipe', 'swipeB']); hero.play(how, { fade: .06 }); mood({ angry: 1, open: .4 }, .9); aura(.6, .8); smoke(.04, .36);
    if (how === 'swipeB') { path(hero, { turn: [[.08, 0], [.42, PI2, 's']], hop: [[.08, 0], [.30, .95, 'o'], [.44, .98, 'o'], [.62, .60, 'i'], [.82, 0, 'i']], slide: [[.08, 0], [.42, .45], [.95, .45], [1.4, 0]] }); S.at(.08, () => leap()); S.at(.82, () => land()); streak(.1, .42); trail(.14, .56); S.at(.18, () => sfx('slash', .9, -.2)); fling(.42, { size: 1.4, roll: .16, fly: .32, ang: .12, span: 2.8 }); fling(.36, { size: 1.0, roll: 1.05, fly: .36, lv: 0, ang: 1.0, span: 2.4 }); }
    else { path(hero, { slide: [[.26, 0], [.46, .34, 'o'], [.85, .32], [1.2, 0]] }); trail(.32, .56); fling(.42, { size: 1.45, roll: .16, fly: .32, lv: 3, ang: .12, span: 2.8 }); }
    return 1.6; };
  /** 속공: 찌르기 / 뽑아 베기 */
  const quick = () => {
    const how = vary('quick', ['quick', 'quickB']), iai = how === 'quickB'; hero.play(how, { fade: .05 }); path(hero, { slide: [[.05, 0], [.19, .28, 'o'], [.60, 0]] }); mood({ angry: .8 }, .6); hero.gust = 1.4; smoke(.0, .14); trail(.10, .24); S.at(iai ? .05 : .09, () => sfx(iai ? 'draw' : 'slash', .9, -.2));
    if (iai) { const m = nightmoon(1.9), p0 = V(); S.show(m, .20, (k, t) => { if (p0.y === 0) hero.at('J_Bip_C_Chest', p0); m.u.uTime.value = t; m.u.uFade.value = k > .7 ? (1 - k) / .3 : 1; m.position.lerpVectors(p0, chest(V()), ease(k)); m.scale.setScalar(.55 + .25 * k); m.rotation.set(-.2, yaw(), 0, 'YXZ'); S.glow(m.position, 12); }, .15); }
    else { const bolt = new Stream(9, '#2f8cff', '#e6fbff'); bolt.u.uWide.value = .03; bolt.u.uSpeed.value = 5; const f = V();
      S.show(bolt, .28, (k, t) => { bolt.tick(t * 2); if (k < .15 || f.y === 0) tip(f); bolt.u.uFrom.value.copy(f); chest(bolt.u.uTo.value); bolt.u.uR.value.set(.02, .05); bolt.u.uCut.value.set(Math.max(0, k * 1.7 - .7), Math.min(1.05, k * 3.4)); bolt.u.uPower.value = 2.2; }, .16);
      S.at(.17, () => { const a = tip(); spray(a, 16, VIO, 3.6, .02, { dir: fwd(), bias: 1.4, g: 0 }); ring(a, .35, fwd(), VIO[0], VIO[2], .18); for (let i = 0; i < 9; i++) S.smoke.put(a.clone().lerp(chest(), i / 9), V(0, .1, 0), INK, .13, .45, 0, 1.4); }); }
    S.at(.27, () => { cutAt(chest(), 1, iai ? .25 : 0, { wide: .05, gain: .7 }); react(1); }); return 1;
  };
  /** 육탄전: 날아올라 내려 베기 → 올려 베어 띄우기 → 공중에서 돌며 베기 → 내리꽂기 → 뒤로 공중제비 */
  const melee = () => {
    const a0 = hero.slide, gap = d => () => S.reach(d), up = { on: false }; hero.play('leap', { fade: .05, hold: true }); mood({ angry: 1, open: .7 }, 1.8); hero.gust = 2.5; sfx('dash', 1, -.35); smoke(.0, 1.3, .025); trail(.50, .74); trail(.76, .92); trail(.95, 1.16); trail(1.20, 1.38);
    path(hero, { slide: [[.10, a0], [.62, gap(1.5), 'o'], [.86, gap(1.25)], [1.30, gap(1.4)], [1.50, gap(1.45)], [2.04, 0, 's']],
      hop: [[.10, 0], [.32, 1.25, 'o'], [.44, 1.28], [.63, 0, 'i'], [.76, 0], [.98, .95, 'o'], [1.12, 1.15, 'o'], [1.18, 1.15], [1.30, 0, 'i'], [1.56, 0], [1.78, 1.0, 'o'], [2.02, 0, 'i']],
      turn: [[.90, 0], [1.08, PI2, 's']], flip: [[1.58, 0], [1.97, -PI2, 's']] });
    for (const t of [.22, .34, .46, .56, .86, .98, 1.10]) S.at(t, () => S.ghost?.(.32, .8)); S.at(.10, () => { leap(feet(hero), 1.2); ink(feet(hero).setY(.1), 7, .35, .8); }); streak(.12, .62); streak(.8, 1.3); for (let i = 0; i < 14; i++) S.at(.14 + i * .034, () => S.smoke.put(hero.at('J_Bip_C_Hips'), V(), INK, .30, .7, 0, 1.2)); S.at(.48, () => sfx('slash', 1.1, .1));
    const brk = () => { if (S.armor?.length) { shatter(); return true; } };
    S.at(.64, () => { brk(); cutAt(chest(), 3, 1.25, { stop: .08 }); react(2, 'stagger', .5); S.at(.02, () => land(feet(hero), 1.1)); });
    S.at(.68, () => hero.play('rising', { fade: .05, hold: true })); S.at(.80, () => { leap(feet(hero), .9); sfx('slash', 1, .1); });
    S.at(.85, () => { up.on = free(); cutAt(chest(), 2, 1.9, { dir: V(0, 1, 0).addScaledVector(fwd(), .3) }); react(2, up.on ? 'launch' : 'hit'); if (up.on) path(foe, { hop: [[0, 0], [.18, .74, 'o'], [.36, .84], [.45, .72, 'i'], [.53, 0, 'i']], push: [[0, foe.push], [.45, .12], [.53, .3], [1.1, 0]] }); });
    S.at(.93, () => hero.play('aerial', { fade: .04, hold: true })); S.at(.97, () => sfx('slash', 1, .1)); S.at(1.05, () => { cutAt(chest(), 2, -.12, { stop: .05 }); react(2, up.on ? 'launch' : 'hit2', -1); });
    S.at(1.12, () => { hero.play('plunge', { fade: .05, hold: true }); sfx('leap', .8, .1); });
    S.at(1.30, () => { const p = chest(); cutAt(p, 3, 1.45, { dir: V(0, -1, 0).addScaledVector(fwd(), .3) }); react(3, up.on ? 'launch' : null); crack(feet(hero).addScaledVector(fwd(), .8), 1.5, VIO[1], 4, yaw()); if (!up.on) return; S.as('air', () => S.at(.08, () => { const q = feet(foe).setY(.15); react(1, 'crash', 0); impact(q, 3, { dir: V(0, 1, 0), smoke: '#8a8590', sound: 'smash_0', gain: .75, stop: .05 }); ink(q, 8, .5, 1.3); })); });
    S.at(1.50, () => hero.play('back', { fade: .06 })); S.at(1.57, () => leap(feet(hero), .8)); S.at(2.02, () => land(feet(hero), .8)); return 3;
  };
  /** 연속기: 발도하며 꿰뚫고 지나가 → 등 뒤에서 되돌아 베고 → 띄워 올려 → 공중을 오가며 세 번 → 하늘에서 내리꽂는다 */
  const combo = () => {
    const a0 = hero.slide, gap = d => () => S.reach(d), up = { on: false }, PI = Math.PI; hero.play('quickB', { fade: .04, speed: .72 }); mood({ angry: 1, open: .6 }, 2.4); aura(1.2, 2.3); hero.gust = 3; sfx('draw', 1, -.3); S.dim(.42, 2.3); smoke(0, 2.1, .03); trail(.10, 2.16);
    path(hero, { slide: [[.13, a0], [.33, gap(-1.35), 'o'], [.50, gap(-1.45)], [.70, gap(1.35), 'o'], [.95, gap(1.15)], [1.22, gap(1.2)], [1.34, gap(1.25)], [1.50, gap(-1.15), 's'], [1.56, gap(-1.2)], [1.72, gap(1.2), 's'], [1.90, gap(1.0)], [2.04, gap(1.15)], [2.45, gap(1.3)], [2.95, 0, 's']],
      turn: [[.33, 0], [.45, PI, 'o'], [.68, PI], [.80, PI2, 'o'], [1.14, PI2], [1.29, PI2 * 2, 's'], [1.48, PI2 * 2], [1.56, PI2 * 2 + PI, 'l'], [1.70, PI2 * 2 + PI], [1.78, PI2 * 3, 'l']], hop: [[.86, 0], [1.08, .90, 'o'], [1.30, 1.0], [1.64, 1.05], [1.86, 1.62, 'o'], [1.93, 1.62], [2.04, 0, 'i']] });
    for (const t of [.16, .22, .28, .54, .60, .66, 1.00, 1.24, 1.39, 1.45, 1.61, 1.67, 1.94, 1.99]) S.at(t, () => { S.ghost?.(.36, 1); ink(hero.at('J_Bip_C_Hips'), 2, .26, .3, .7); }); S.at(.12, () => { dust(feet(hero), 1, 8); wave(feet(hero), 1.2, VIO[0], VIO[2], .4); sfx('dash', 1, -.2); });
    const hitAt = (t, lv, ang, o = {}, kind, roll) => S.at(t, () => { if (S.armor?.length) shatter(); cutAt(chest(), lv, ang, { stop: .045, ...o }); react(Math.min(lv, 2), up.on ? 'launch' : kind, roll); });
    hitAt(.28, 2, .10, { scale: 1.25 }, 'stagger', 1); S.at(.40, () => { cutAt(chest(), 1, -.35, { scale: 1.7, wide: .05, stop: .03 }); foe.knock(.6, 1.5, -1); });
    S.at(.42, () => { hero.play('aerial', { fade: .05, speed: .72, hold: true }); }); S.at(.50, () => { sfx('dash', .8, .3); sfx('slash', 1, .2); dust(feet(hero), .9, 6); }); hitAt(.62, 2, 2.85, { scale: 1.25 }, 'stagger', -1);
    S.at(.80, () => hero.play('rising', { fade: .05, hold: true })); S.at(.90, () => { leap(feet(hero), 1); sfx('slash', 1, .1); });
    S.at(.97, () => { up.on = free(); cutAt(chest(), 2, 1.9, { dir: V(0, 1, 0).addScaledVector(fwd(), .3), scale: 1.2 }); react(2, up.on ? 'launch' : 'hit'); if (up.on) path(foe, { hop: [[0, 0], [.18, .80, 'o'], [.60, .92, 'o'], [.98, .94], [1.05, .88], [1.13, 0, 'i']], push: [[0, foe.push], [.5, -.8, 's'], [1.05, -.75], [1.13, -.4], [1.9, 0, 's']] }); });
    [[1.27, -.12], [1.46, .7], [1.64, 2.4]].forEach(([t, g], i) => { S.at(t - .15, () => { hero.play('aerial', { fade: .04, hold: true }); sfx('slash', .95, .1); }); hitAt(t, 2, g, { scale: 1.15, stop: .035 }, i & 1 ? 'hit' : 'hit2', i & 1 ? 1 : -1); });
    S.at(1.78, () => { hero.play('plunge', { fade: .06, speed: .65, hold: true }); sfx('leap', .9, .1); streak(0, .22); }); S.at(1.90, () => { S.slow = .10; }); const m = nightmoon(2.7); S.show(m, .30, (k, t) => { const q = hero.at('J_Bip_C_Chest'); m.u.uTime.value = t; m.u.uFade.value = k > .6 ? (1 - k) / .4 : 1; m.position.copy(q).addScaledVector(fwd(), .25 + .5 * k); m.scale.setScalar(1.5 + .5 * k); m.rotation.set(PI / 2, yaw(), -.75, 'YXZ'); S.glow(m.position, 26); }, 1.92);
    S.at(2.02, () => { const p = chest(), g = feet(hero).addScaledVector(fwd(), .9); cutAt(p, 4, 1.5, { dir: V(0, -1, 0).addScaledVector(fwd(), .4), scale: 1.15 }); react(4, up.on ? 'launch' : null); crack(g, 2.3, VIO[1], 5, yaw()); wave(g, 3, VIO[0], VIO[3], .8); ink(g, 14, .6, 1.8, 1.4); for (const [d, n] of [[-.5, .05], [.5, .09]]) S.at(n, () => cut(chest(), 1.5, 1.5 + d, .05)); if (up.on) S.as('air', () => S.at(.09, () => { const q = feet(foe).setY(.15); react(1, 'crash', 0); impact(q, 3, { dir: V(0, 1, 0), smoke: '#8a8590', scale: 1.25, sound: 'smash_0', gain: .85, stop: .06 }); ink(q, 10, .5, 1.5); })); });
    S.at(2.05, () => land(feet(hero), 1.3)); S.at(2.55, () => hero.play('idle', { fade: .3 })); return 3.3;
  };
  const guard = (time = 2.6, hits = true) => { const id = guardStart(); smoke(.1, time, .06); S.at(time, () => guardEnd(id)); if (hits) S.at(.35, () => toss()); return time + .6; };
  const riposte = () => { hero.play('counter', { fade: .04 }); sfx('counter', .8, -.3); path(hero, { slide: [[.06, 0], [.24, .6, 'o'], [.7, .55], [1.05, 0]] }); smoke(0, .3, .015); trail(.12, .40); S.slow = .12; S.dim(.35, .5); fling(.24, { size: 1.55, roll: 1.15, fly: .24, ang: 1.0, lv: 3 }); S.at(.48, () => { S.jolt(1.5, .11); S.punch(chest(), .07); foe.knock(1.5, 2, 1); }); return 1.4; };
  const counter = () => { const id = guardStart(); mood({ angry: .9 }, 2.6); smoke(.1, 1.3, .06);
    toss(q => { absorb(q); S.at(.10, () => { guardEnd(id, true); riposte(); }); return true; }); return 3.6; };
  /** 솟구치기: 올려 베며 함께 뛰어오른다 */
  const lift = () => {
    hero.play('lift', { fade: .07 }); path(hero, { hop: [[.44, 0], [.66, 1.15, 'o'], [1.0, 1.22], [1.27, 0, 'i']], slide: [[.40, 0], [.60, .5, 'o'], [1.3, .5], [1.75, 0]] }); S.at(.44, () => leap()); S.at(1.27, () => land()); S.dim(.42, 1.5); aura(1.2, 1.6); mood({ angry: 1, open: .8 }, 1.6); hero.gust = 2; smoke(.05, .5, .015); trail(.40, .70); const p = foe.root.getWorldPosition(V()).setY(0); S.at(.36, () => sfx('blade', 1, -.2)); S.at(.54, () => sfx('geyser', .8, .3));
    const rune = ground('rune', '#1d63ff', '#9feaff'); rune.u.uMap.value = S.rune.u.uMap.value; rune.position.set(p.x, .03, p.z); S.show(rune, 1.9, (k, t) => { rune.u.uTime.value = -t * 3; rune.u.uPower.value = 1.3 * tri(k, .12, .25); rune.scale.setScalar(.4 + 1.25 * ease(Math.min(1, k * 4))); }, .1);
    const g = pillar(); g.position.set(p.x, 0, p.z); S.show(g, 1.1, (k, t) => { g.u.uTime.value = t; g.u.uPower.value = .55 * tri(k, .1, .3); g.scale.set(.7 + .3 * ease(k), .15 + .85 * ease(Math.min(1, k * 4)), .7 + .3 * ease(k)); S.glow(V(p.x, 1.3, p.z + 1.1), 14); }, .52);
    const m = nightmoon(2.6); S.show(m, .55, (k, t) => { m.u.uTime.value = t; m.u.uFade.value = 1 - k ** 3; m.position.set(p.x, .1 + 2.7 * ease(k), p.z).addScaledVector(fwd(), -.4); m.scale.setScalar(1.35); m.rotation.set(Math.PI / 2 - .35, yaw(), Math.PI / 2 - .25, 'YXZ'); }, .50);
    S.at(.54, () => { cutAt(p.clone().setY(.5), 3, 1.5, { dir: V(0, 1, 0), scale: 1.2 }); wave(p, 2.4, VIO[0], VIO[3]); lob(1.0); }); for (let i = 0; i < 44; i++) S.at(.52 + i * .018, () => { const a = rnd(0, 6.28), r = rnd(.2, .9); S.smoke.put(V(p.x + Math.cos(a) * r, rnd(0, .5), p.z + Math.sin(a) * r), V(-Math.sin(a), rnd(2.5, 5), Math.cos(a)), INK, rnd(.25, .5), rnd(.6, 1.1), 0, 1.2); });
    S.at(1.90, () => { impact(feet(foe).setY(.15), 3, { dir: V(0, 1, 0), smoke: '#8a8590', sound: 'smash_0', gain: .8 }); react(1, 'crash', 0); }); return 3.2;
  };
  /** 필살기: 올려 벤 칼끝에서 검은 호랑이가 솟아올라 하늘에서 포효하고, 내려 베면 덮친다 */
  const RISE = .90, ROAR = 1.42, DIVE = 2.05, HIT = 2.40;
  const special = () => {
    hero.play('special', { fade: .08 }); S.dim(.5, 2.7); sfx('charge', .8, -.35); S.at(RISE - .08, () => { sfx('blade', 1.1, -.2); sfx('geyser', .7, 0); }); S.at(ROAR - .05, () => sfx('tiger', 1, 0)); S.at(DIVE, () => sfx('dash', 1, .1)); path(hero, { hop: [[1.80, 0], [1.94, .42, 'o'], [2.08, 0, 'i']], slide: [[1.80, 0], [2.08, .35], [2.8, .35], [3.2, 0]] }); S.at(2.08, () => { const q = tip().setY(.02); crack(q, 1.2, VIO[1]); land(); }); aura(1.4, 2.7); mood({ angry: 1, open: .1 }, .85); S.at(.9, () => mood({ angry: 1, open: 1 }, 1.6)); smoke(.05, 2.1, .018); trail(.82, 1.04); trail(1.98, 2.20); const c = S.tiger, T0 = S.me, a = V(), f = V(), p = V();
    for (let i = 0; i < 70; i++) S.at(rnd(0, .85), () => { const h = mid(), d = V(rnd(-1, 1), rnd(-.7, 1), rnd(-1, 1)).normalize(); S.smoke.put(h.clone().addScaledVector(d, 1.1), d.multiplyScalar(-2.6), INK, .16, .5, 0, .2); S.sparks.put(h.addScaledVector(d, -.42), d.multiplyScalar(1.4), VIO[2], .018, .35, 0, .08); });
    S.at(.1, () => { S.sky = 1; }); S.at(HIT + .35, () => { S.sky = 0; });
    S.at(RISE - .05, () => { hero.root.getWorldPosition(p).addScaledVector(fwd(), .75); S.jolt(1.5, .05); hero.gust = 7; wave(p, 2.4, VIO[0], VIO[3]); wave(p, 1.8, '#0f4cff', '#6fd6ff', 2.6, 'crack'); chips(p, 12, 4.5, .09, 0); dust(p, 1.6, 12); flash(p.clone().setY(.5), 1.6, VIO[0], VIO[2], V(0, 1, 0)); ring(p.clone().setY(.4), 1.8, V(0, 1, 0), VIO[0], VIO[2], .5); S.punch(p, .04); for (let i = 0; i < 26; i++) S.smoke.put(p.clone().add(V(rnd(-.4, .4), .1, rnd(-.4, .4))), V(rnd(-1, 1), rnd(2, 5), rnd(-1, 1)), INK, rnd(.3, .6), rnd(.8, 1.5), 0, 1.3); });
    S.show(c, HIT + .55 - RISE, () => {
      const t = S.me - T0; if (f.lengthSq() === 0) { f.copy(fwd()); hero.root.getWorldPosition(a); } const goal = chest(p), base = a.clone().addScaledVector(f, .75), top = a.clone().lerp(goal, .46).setY(2.75); let y = 0, pitch = 0, mix, sc = 1.5;
      c.u.uTime.value = S.wall; const e = (q, w) => Math.min(1, Math.max(0, (t - q) / (w - q))), up = e(RISE, ROAR), hang = e(ROAR, DIVE), dv = e(DIVE, HIT), out = e(HIT, HIT + .5);
      if (up < 1) { const q = ease(up); c.position.lerpVectors(base, top, q).setY(-1.1 + (top.y + .95) * q); pitch = 74 - 52 * up * up; mix = { launch: 1 - up * .4, roar: up * .4 }; c.u.uGone.value = Math.max(0, .55 - up * 1.8); }
      else if (hang < 1) { const s = Math.sin(hang * Math.PI); c.position.copy(top); c.position.y += .0 + .22 * s - .15; pitch = 22 - 14 * hang; const r = hang < .15 ? .4 + hang * 4 : 1; mix = { launch: 1 - r, roar: r }; c.u.uGone.value = 0; }
      else { const q = Math.min(1, dv) ** 1.7; c.position.lerpVectors(top, goal, q).addScaledVector(f, -1.35 * q + 1.3 * ease(out)); c.position.y += -.15 * (1 - q) - .55 * q - .5 * out; pitch = 8 - 50 * Math.min(1, dv * 2.2) + 26 * out; mix = { pounce: Math.min(1, dv * 3), roar: 1 - Math.min(1, dv * 3) }; c.u.uGone.value = out; }
      c.u.uHot.value = 1 + 1.4 * Math.sin(Math.min(1, hang * 1.4) * Math.PI) + dv * .6; c.scale.setScalar(sc * (1 + .12 * hang)); c.position.y -= .9 * sc * Math.cos(pitch * D2R) * .9; c.rotation.set(pitch * D2R, Math.atan2(-f.x, -f.z) - .62 * Math.sin(Math.min(1, up) * Math.PI / 2) * (1 - Math.min(1, dv * 1.6)), 0, 'YXZ'); c.pose(mix, S.wall); c.updateMatrixWorld(true);
      for (let i = 0; i < 5; i++) { const b = ['hips', 'spine', 'chest', 'neck', 'tail2', 'tail4', 'faL', 'faR', 'haL', 'haR', 'hcL', 'fcR'][Math.random() * 12 | 0]; const q = c.at(b).add(V(rnd(-.12, .12), rnd(-.1, .15), rnd(-.12, .12))); const away = q.clone().sub(S.cam.position).normalize(); q.addScaledVector(away, .55); S.smoke.put(q, V(rnd(-.3, .3), rnd(.1, .7), rnd(-.3, .3)), INK, rnd(.26, .52), rnd(.55, 1.1), 0, 1.4); if (Math.random() < .7) S.sparks.put(q, V(rnd(-.5, .5), rnd(0, 1), rnd(-.5, .5)), VIO[1 + (Math.random() * 2 | 0)], .02, .7, -.2, .05); } S.glow(c.at('chest', V()).add(V(0, .3, .8)), 9);
    }, RISE); c.keep = true;
    S.at(ROAR + .12, () => { const h = c.at('head'); S.shake = Math.max(S.shake, 1.3); for (let i = 0; i < 3; i++) S.at(i * .10, () => { const r = halo('#2f8cff', .5, 1); S.show(r, .4, k => { c.at('jaw', r.position); r.u.uSize.value = .4 + 1.6 * k; r.u.uPower.value = .35 * (1 - k); }); }); spray(h.addScaledVector(fwd(), .5), 26, VIO, 6, .02, { dir: fwd(), bias: 1.6, g: 0 }); });
    S.at(DIVE + .02, () => { S.jolt(.5, 0); hero.gust = 5; }); S.at(HIT - .12, () => { S.slow = .16; });
    S.at(HIT, () => { const q = chest(); impact(q, 4, { smoke: INK, scale: 1.1 }); sfx('cut', 1.1, .2); for (const [d, s, n] of [[-.42, 1.7, 0], [0, 2.1, .02], [.42, 1.7, .04]]) S.at(n, () => { const w = chest(); w.x += d * .55; w.y += d * .2; cut(w, s, -1.05, .055); }); wave(q, 3.2, VIO[0], VIO[3], .9); wave(q.clone().setY(0), 2.4, '#0f4cff', '#8fe6ff', 2.6, 'crack'); spray(q, 90, VIO, 9, .036); ink(q, 18, .7, 2.2, 1.8); lob(.8); S.as('air', () => S.at(1.38, () => { const g = feet(foe).setY(.15); react(1, 'crash', 0); impact(g, 3, { dir: V(0, 1, 0), smoke: '#8a8590', sound: 'smash_0', gain: .8 }); })); });
    return 4.6;
  };
  return { cast, swipe, quick, melee, combo, guard, counter, riposte, lift, special, killAt: HIT + .06, blade: { cut, cutAt, fling } };
}
