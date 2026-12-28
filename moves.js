// 기술 연출: 동작, 이펙트, 맞는 순간을 시간표로 묶는다.
import * as T from './lib/three.module.js';
import { sword } from './sword.js';
import { arts, PAINT } from './arts.js';
import { Orb, Stream, halo, ground, crescent, pillar, flare, shock, dome, scar, tint } from './fx.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a), ease = k => 1 - (1 - k) ** 3, tri = (k, a, b) => Math.min(1, k / a, (1 - k) / b), PI2 = Math.PI * 2;
const BLUE = ['#1650ff', '#2f8cff', '#7fdcff', '#d8f6ff'], FIRE = ['#ff3a08', '#ff7a1e', '#ffb648'], HAND = 'J_Bip_R_Middle1', HANDL = 'J_Bip_L_Middle1';
const HIGH = 1.38; // 뛰어오르는 높이 배율. 넓어진 경기장에 맞춰 둘 다 같은 비율로 높인다
const pick = a => a[Math.random() * a.length | 0], EASE = { l: k => k, s: k => k * k * (3 - 2 * k), o: k => 1 - (1 - k) ** 2, i: k => k * k };
const LEVEL = [null, { size: .75, shake: .30, stop: .035, zoom: .012 }, { size: 1.15, shake: .75, stop: .065, zoom: .03 }, { size: 1.65, shake: 1.35, stop: .10, zoom: .055 }, { size: 2.3, shake: 2.3, stop: .15, zoom: .09 }]; // 가벼움, 중간, 무거움, 마무리

export function moves(S, kind) {
  const hero = S.hero, foe = S.foe, chest = (o = V()) => foe.at(foe.name === 'golem' ? 'upper' : 'J_Bip_C_Chest', o), hand = (o = V()) => hero.at(HAND, o), mid = () => hand().lerp(hero.at(HANDL), .5), fwd = () => chest().sub(hero.at('J_Bip_C_Chest')).setY(0).normalize(), feet = f => f.root.getWorldPosition(V()).setY(.02);
  const sfx = (n, gain = 1, pan = 0, rate = 1) => S.sfx?.(n, { gain, pan, rate }), free = () => !S.armor?.length && !S.foeBusy;
  /** 여러 연출 중 직전과 다른 것을 고른다. */
  const vary = (k, list) => { const m = S.lastPick ||= {}, l = list.length > 1 ? list.filter(x => x !== m[k]) : list; return m[k] = S.force?.[k] || pick(l); };
  /** 몸의 높이(hop), 앞뒤(slide), 회전(turn, flip)을 시간표대로 움직인다. [초, 값, 완급] */
  const path = (who, o) => {
    if (who === foe && foe.name !== 'golem' && (S.foeBusy || S.braced?.())) return; // 막거나 기술을 쓰는 캐릭터는 띄우지 않는다
    if (o.hop) o = { ...o, hop: o.hop.map(([t, v, e]) => [t, v * HIGH, e]) };
    const clock = () => who === hero ? S.me : S.t, t0 = clock(), end = Math.max(...Object.values(o).map(k => k.at(-1)[0])), val = (k, t) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) { const [a, x] = k[i - 1], [b, y, e = 's'] = k[i], p = typeof x === 'function' ? x() : x, q = typeof y === 'function' ? y() : y; return p + (q - p) * EASE[e]((t - a) / (b - a)); } const y = k.at(-1)[1]; return typeof y === 'function' ? y() : y; };
    const set = () => { const t = clock() - t0; for (const k in o) who[k] = val(o[k], t); }; S.as(who === foe ? 'air' : S.owner, () => { S.show(new T.Object3D(), end + .02, set); S.at(end + .03, () => { set(); for (const k of ['turn', 'flip']) if (o[k]) who[k] = 0; }); });
  };
  const spray = (p, n, colors, speed, size = .03, o = {}) => { for (let i = 0; i < n; i++) { const d = V(rnd(-1, 1), rnd(-.6, 1), rnd(-1, 1)).normalize(); if (o.dir) d.addScaledVector(o.dir, o.bias ?? 1).normalize(); S.sparks.put(p, d.multiplyScalar(speed * rnd(.25, 1)), pick(colors), size * rnd(.5, 1.4), rnd(.35, o.life || .9), o.g ?? 3.2, o.long ?? .07); } };
  const puff = (p, n, c, size, speed = .6, life = 1.4) => { for (let i = 0; i < n; i++) S.smoke.put(V(p.x + rnd(-.25, .25), Math.max(.1, p.y + rnd(-.2, .2)), p.z + rnd(-.25, .25)), V(rnd(-1, 1), rnd(.1, .7), rnd(-1, 1)).multiplyScalar(speed), c, size * rnd(.7, 1.3), life * rnd(.7, 1.2), 0, 1.6); };
  const chips = (p, n, speed, size, heat, dir) => { for (let i = 0; i < n; i++) { const v = V(rnd(-1, 1), rnd(.1, 1.2), rnd(-1, 1)).multiplyScalar(speed * rnd(.4, 1)); if (dir) v.addScaledVector(dir, speed * .7); S.rubble.put(p.clone().add(V(rnd(-.2, .2), rnd(-.2, .2), rnd(-.2, .2))), v, size * rnd(.35, 1.2), heat * rnd(.2, 1), rnd(1.4, 2.8)); } };
  const wave = (p, size, a, b, life = .7, kind = 'wave') => { if (kind === 'crack') return crack(p, size, a, life * 1.6); const m = ground(kind, a, b); m.position.set(p.x, .025, p.z); m.scale.setScalar(size); m.rotation.y = rnd(0, 6); S.show(m, life, k => { m.u.uK.value = k; }); };
  const crack = (p, size, a = BLUE[1], life = 4, along) => { const m = scar(a); m.position.set(p.x, .03, p.z); m.scale.setScalar(size); m.rotation.y = rnd(0, 6); if (along != null) { m.scale.set(size * 1.7, size, size * .30); m.rotation.y = along; } S.show(m, life, k => { m.u.uK.value = k; }); };
  /** 바닥을 훑으며 번지는 먼지 고리 */
  const dust = (p, r, n = 10, c = '#8f8a93', size = .42) => { for (let i = 0; i < n; i++) { const a = i / n * PI2 + rnd(-.2, .2), d = V(Math.cos(a), 0, Math.sin(a)); S.smoke.put(V(p.x, rnd(.08, .2), p.z).addScaledVector(d, r * .25), d.multiplyScalar(r * rnd(1.3, 2.1)).setY(rnd(.05, .4)), c, size * rnd(.7, 1.2), rnd(.8, 1.4), 0, 1.5); } };
  const toCam = p => S.cam.position.clone().sub(p).normalize();
  const flash = (p, size, a, b, dir) => { const v = p.clone().project(S.cam), w = p.clone().addScaledVector(dir || fwd(), .4).project(S.cam), m = flare(size * 1.7, a, b, Math.atan2(w.y - v.y, (w.x - v.x) * (S.w / S.h || 1))); m.position.copy(p).addScaledVector(toCam(p), .45); S.show(m, .13 + size * .05, k => { m.u.uK.value = k; }); };
  const ring = (p, size, dir, a, b, life = .34, delay = 0) => { const m = shock(a, b); m.lookAt(dir); m.position.copy(p); S.show(m, life, k => { m.u.uK.value = k; m.scale.setScalar(size * (.35 + .65 * ease(k))); }, delay); };
  /** 맞는 순간. 섬광 → 충격파 → 불똥과 파편 → 연기 → 바닥 자국 → 남는 빛 차례로, 뒤와 앞에 나누어 놓는다. */
  const impact = (p, lv, o = {}) => {
    if (S.braced?.()) { lv = Math.min(lv, 2); o = { ...o, dry: true, scale: (o.scale || 1) * .7, gain: (o.gain || 1) * .5, stop: .03 }; } // 막힌 타격은 작게
    const L = LEVEL[lv], z = L.size * (o.scale || 1), [a, b] = o.colors || [BLUE[0], BLUE[2]], ember = o.ember || BLUE, dir = (o.dir || fwd()).clone().normalize(), cam = toCam(p), low = p.y < .7;
    flash(p, z, a, b, dir); ring(p, z * 1.05, dir, a, b, .22 + .06 * lv); if (lv > 1) ring(p.clone().addScaledVector(dir, .35 * z), z * 1.5, dir, a, b, .34 + .06 * lv, .05);
    spray(p, 14 + 16 * lv, ember, 4.5 + lv * 1.3, .02 + .003 * lv, { dir, bias: .9, long: .10 }); if (lv > 1) spray(p, 10 * lv, ['#fff2dc', ...ember], 2.4 + lv, .016, { g: 5, life: 1.5, long: .04 });
    S.glow(p.clone().addScaledVector(cam, .9), [0, 12, 22, 34, 58][lv] * (o.lit || 1), o.glow);
    if (lv > 1) { const n = [0, 0, 4, 7, 11][lv], c = o.smoke || '#77737f'; for (let i = 0; i < n; i++) { const d = V(rnd(-.8, .8), rnd(-.1, .9), rnd(-.8, .8)).addScaledVector(dir, 1.1); S.smoke.put(p.clone().add(V(rnd(-.15, .15), rnd(-.15, .15), rnd(-.15, .15))).addScaledVector(cam, -.25), d.multiplyScalar(z * rnd(.5, 1.3)), c, z * rnd(.24, .42), rnd(.7, 1.3) + lv * .12, -.25, 1.5); } }
    if (!o.dry) { chips(p, [0, 3, 6, 9, 14][lv], 2.6 + lv * .6, .05 + .015 * lv, o.heat ?? .9, dir); if (lv > 1) for (let i = 0; i < lv; i++) S.rubble.put(p.clone().addScaledVector(cam, .3), cam.clone().multiplyScalar(rnd(2.6, 4.6)).add(V(rnd(-1.6, 1.6), rnd(1.5, 3.4), rnd(-1, 1))), rnd(.03, .06) * (1 + lv * .2), rnd(.3, .9), 1.5); } // 몇 조각은 화면 앞으로 튀어 나온다
    if (lv > 2 || low && lv > 1) { const g = p.clone().setY(0); crack(g, z * (low ? 1.0 : .8), a, 3 + lv * .5); dust(g, z, 6 + lv * 2, o.dust); wave(g, z * 1.2, a, b, .36 + .06 * lv); if (lv > 2) S.at(.07, () => wave(g, z * 2.1, a, b, .55 + .08 * lv)); }
    if (lv > 2) { const m = dome(a, b); m.position.set(p.x, .02, p.z); S.show(m, .30 + .03 * lv, k => { m.u.uK.value = k; m.scale.setScalar(z * (.3 + .95 * ease(k))); }); S.dim(lv > 3 ? .55 : .30, lv > 3 ? .45 : .16); }
    S.jolt(L.shake * (o.shake ?? 1), o.stop ?? L.stop); S.punch(p, L.zoom); if (lv > 3 && !o.even) S.slow = Math.max(S.slow, .34); sfx(o.sound || ['', 'hit1', 'hit2', 'hit3', 'finisher'][lv], o.gain || 1, o.pan ?? .2); if (lv > 2) S.duck?.();
  };
  /** 골렘이 맞은 반응. 다른 동작 중이면 몸통만 젖혀지고, 아니면 세기에 따라 비틀거리거나 날아간다. */
  const react = (lv, kind, roll = rnd(-1, 1)) => {
    if (S.brace?.(lv)) return; // 막았거나 이미 끝난 대결이면 몸이 밀리지 않는다
    S.buzz = foe; if (S.armor?.length) { foe.knock(.5, 1.2, roll); spray(chest(), 26, ['#9fc0ff', '#ffffff'], 4, .02); sfx('block', .6, .3); return; }
    foe.flash([0, .3, .42, .6, .85][lv], kind === 'fire' ? '#ffb070' : undefined); foe.knock([0, 1.0, 2.6, 5.2, 6.6][lv] * (free() ? 1 : .55), [0, 1.8, 3.6, 5, 6][lv], roll * 2.4); if (lv > 1) S.at(.09, () => sfx(foe.name === 'golem' ? 'groan' : 'hurt', .5 + lv * .12, .35)); if (!free()) return;
    if (kind === 'launch') { foe.play('launch', { fade: .05, hold: true }); return; } if (kind === 'crash') { foe.play('crash', { fade: .04 }); return; } if (kind) { foe.play(kind, { fade: .05, speed: 1 }); return; }
    if (lv === 1) foe.play(roll > 0 ? 'hit2' : 'hit', { fade: .04, speed: 1.35 }); else if (lv === 2) foe.play('stagger', { fade: .05, speed: 1.05 });
    else { foe.play('blown', { fade: .04 }); path(foe, { hop: [[0, 0], [.11, .26 + .1 * (lv - 3), 'o'], [.27, 0, 'i']] }); S.as('air', () => { for (let i = 0; i < 9; i++) S.at(.27 + i * .04, () => { const p = feet(foe); puff(p.setY(.1), 1, '#8f8a93', .34, .5, 1); chips(p, 1, 1.4, .05, .1); }); S.at(.28, () => { sfx('step', 1.2, .4); S.shake = Math.max(S.shake, .4); }); S.at(.62, () => sfx('step', .7, .4)); }); }
  };
  const gather = (at, time, n, r = .9) => { for (let i = 0; i < n; i++) S.at(rnd(0, time * .8), () => { const c = at(), d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), l = rnd(.22, .4); S.sparks.put(c.clone().addScaledVector(d, r), d.multiplyScalar(-r * 1.7 / l * .62), pick(BLUE.slice(1)), .022, l, 0, .09); }); };
  const aura = (b, time) => { S.runeOn = 1.6; S.magic = b; hero.gust = 1.1; S.at(time, () => { S.runeOn = 0; S.magic = 0; }); };
  const mood = (o, time) => { Object.assign(hero.want, o); S.at(time, () => Object.assign(hero.want, { angry: .25, joy: 0, open: 0 })); };
  /** 발을 구르며 뛰어오르고 내려앉는 순간의 바닥 반응 */
  const leap = (p = feet(hero), k = 1) => { wave(p, 1.0 * k, BLUE[0], BLUE[2], .42); dust(p, .8 * k, 7, '#8d8797', .26); chips(p, 3, 1.8, .035, 0); hero.gust = 4; sfx('leap', .9, -.3); };
  const land = (p = feet(hero), k = 1) => { dust(p, .9 * k, 8, '#8d8797', .28); wave(p, .9 * k, BLUE[0], BLUE[2], .35); S.shake = Math.max(S.shake, .22 * k); hero.gust = 2.5; sfx('land', .8 * k, -.25); };
  /** 움직이는 몸 뒤로 빛이 길게 남는다. */
  const streak = (from, to, bones = ['J_Bip_C_Hips'], c = BLUE) => { for (let t = from; t < to; t += .022) S.at(t, () => { for (const b of bones) S.sparks.put(hero.at(b).add(V(rnd(-.06, .06), rnd(-.1, .1), rnd(-.06, .06))), V(rnd(-.2, .2), rnd(-.1, .3), rnd(-.2, .2)), pick(c), rnd(.02, .05), rnd(.25, .5), 0, .05); }); };

  // ── 기본 공격: 디뎌 쏘기 / 뛰어올라 내리꽂기 / 한 바퀴 돌아 쏘기
  const cast = (big = 1, wait = .50) => {
    const how = vary('cast', ['cast', 'castB', 'castC']), orb = new Orb(), life = 1.18, a = V(), b = V(), from = V(); hero.play(how, { fade: .08 }); aura(.8, wait + .9); mood({ angry: 1, open: .5 }, 1.1); gather(() => hand(), wait - .05, 34); sfx('cast', 1, -.35);
    if (how === 'castB') { path(hero, { hop: [[.10, 0], [.36, .98, 'o'], [.56, 1.12, 'o'], [.78, .86, 'i'], [1.0, 0, 'i']], slide: [[.1, 0], [.5, .35], [1.0, .2], [1.5, 0]] }); S.at(.10, () => leap()); S.at(1.0, () => land()); streak(.12, .5); }
    if (how === 'castC') { path(hero, { turn: [[.06, 0], [.48, PI2, 's']], hop: [[.08, 0], [.27, .34, 'o'], [.47, 0, 'i']], slide: [[.08, 0], [.5, .3], [1.0, .3], [1.4, 0]] }); streak(.08, .5, [HAND, HANDL]); S.at(.08, () => sfx('whoosh', .8, -.3)); S.at(.47, () => land(feet(hero), .7)); }
    if (how === 'cast') path(hero, { slide: [[.26, 0], [.56, .22, 'o'], [1.0, .2], [1.4, 0]] });
    const tail = new Stream(34); let shot = false; const t1 = wait / life, t2 = (wait + .20) / life;
    S.show(orb, life, (k, t) => {
      orb.tick(t * 1.15); hand(a);
      if (k < t1) { const q = k / t1; orb.position.copy(a).addScaledVector(fwd(), .10).add(V(0, .05, 0)); orb.scale.setScalar(.03 + .15 * ease(q) + .012 * Math.sin(t * 40)); S.glow(orb.position, 9 * q); }
      else if (k < t2) { const q = ease((k - t1) / (t2 - t1)); from.copy(a).addScaledVector(fwd(), .18 + .46 * q); orb.position.copy(from); orb.scale.setScalar((.18 + .32 * q) * big); S.glow(orb.position, 26 * big); if (!shot) { shot = true; spray(a, 40, BLUE, 5, .03, { dir: fwd(), bias: .8, g: 0 }); ring(from, .75, fwd(), BLUE[0], BLUE[3], .26); hero.gust = 3.2; S.jolt(.35, 0); } }
      else { const q = (k - t2) / (1 - t2), f = q * q * (1.6 - .6 * q); chest(b); orb.position.lerpVectors(from, b, f); orb.scale.setScalar(.5 * big); S.glow(orb.position, 30 * big); spray(orb.position, 3, BLUE, 1.6, .026, { dir: fwd(), bias: -1, g: 0 }); if (Math.random() < .5) S.smoke.put(orb.position, V(0, .1, 0), '#5d74b8', .16, .5, 0, 1.4); }
    });
    S.show(tail, life + .30, (k, t) => { const q = k * (life + .30); tail.tick(t); const p = (q - wait - .05) / .16; tail.visible = p > 0; if (shot) tail.u.uFrom.value.copy(from).addScaledVector(fwd(), -.2); else tail.u.uFrom.value.copy(hand()).addScaledVector(fwd(), .25); tail.u.uTo.value.copy(chest()); tail.u.uR.value.set(.42 * big, .07); tail.u.uCut.value.set(Math.max(0, (q - life) / .28), Math.min(1.05, Math.max(0, p) * 1.05)); tail.u.uPower.value = .30 + .55 * Math.min(1, Math.max(0, p)); });
    S.at(life, () => { const p = chest(); impact(p, 3, { scale: .9 * big, sound: 'hit2' }); sfx('splash', 1, .25); spray(p, 60, BLUE, 7, .034, { dir: fwd(), bias: .2 }); react(3, null, rnd(-.6, .6)); });
    return life + 1;
  };
  /** 속공: 오른손과 왼손을 번갈아 찌르듯 쏜다 */
  const quick = () => {
    const how = vary('quick', ['quick', 'quickB']), from = () => how === 'quick' ? hand() : hero.at(HANDL); hero.play(how, { fade: .05 }); path(hero, { slide: [[.04, 0], [.18, .16, 'o'], [.55, 0]] }); hero.gust = 1.2; mood({ angry: .8 }, .6); sfx('quick', 1, -.25); const h = halo('#5fb8ff', .32, 2.2); S.show(h, .24, k => { h.position.copy(from()).addScaledVector(fwd(), .12); h.u.uPower.value = 2.6 * tri(k, .3, .4); });
    const bolt = new Stream(7, '#2f8cff', '#e6fbff'); bolt.u.uWide.value = .035; bolt.u.uSpeed.value = 5; const f = V(), b = V();
    S.show(bolt, .30, (k, t) => { bolt.tick(t * 2); if (k < .1 || f.y === 0) f.copy(from()).addScaledVector(fwd(), .15); chest(b); bolt.u.uFrom.value.copy(f); bolt.u.uTo.value.copy(b); bolt.u.uR.value.set(.03, .05); bolt.u.uCut.value.set(Math.max(0, k * 1.7 - .7), Math.min(1.05, k * 3.2)); bolt.u.uPower.value = 2.6; }, .17);
    S.at(.18, () => { const p = from(); spray(p, 16, BLUE, 3.4, .022, { dir: fwd(), bias: 1.2, g: 0 }); ring(p.clone().addScaledVector(fwd(), .1), .32, fwd(), BLUE[0], BLUE[3], .18); S.glow(p, 12); }); S.at(.28, () => { impact(chest().add(V(rnd(-.15, .15), rnd(-.2, .15), 0)), 1); react(1); }); return .9;
  };
  /** 휘두르기: 디뎌 크게 가르기 / 뛰어올라 돌며 두 번 가르기 */
  const swipe = () => {
    const how = vary('swipe', ['swipe', 'swipeB']), two = how === 'swipeB'; hero.play(how, { fade: .06 }); aura(.6, .7); mood({ angry: 1, open: .4 }, .9); hero.gust = 2.4; const f = fwd(); sfx('swipe', 1, -.2);
    if (two) { path(hero, { turn: [[.06, 0], [.40, PI2, 's']], hop: [[.08, 0], [.28, .78, 'o'], [.42, .80, 'l'], [.72, 0, 'i']], slide: [[.08, 0], [.4, .4], [.9, .4], [1.2, 0]] }); S.at(.08, () => leap(feet(hero), .8)); S.at(.72, () => land(feet(hero), .8)); } else path(hero, { slide: [[.08, 0], [.32, .30, 'o'], [.8, .28], [1.15, 0]] });
    streak(.08, .42, two ? [HAND, HANDL] : [HAND], ['#3fe0ff', '#c9ffff', '#2f8cff']);
    const arc = (delay, fly, roll, size) => { const c = crescent(), p0 = V(); S.show(c, fly + .37, (k, t) => { if (p0.y === 0) hero.at('J_Bip_C_Chest', p0); c.u.uK.value = k; c.u.uTime.value = t; const q = ease(k); c.position.copy(p0).addScaledVector(f, .05 + q * (S.reach(0) - .9)); c.position.y = p0.y + (1.3 - p0.y) * q; c.scale.setScalar((.95 + q * .75) * size); c.rotation.set(.85 + (roll ? .1 : 0), -Math.atan2(f.z, f.x), .18 + roll, 'YXZ'); S.glow(c.position, 18); if (Math.random() < .7) spray(c.position, 2, ['#3fe0ff', '#c9ffff'], 1.6, .024, { dir: f, bias: -1, g: 1 }); }, delay); };
    arc(.27, .25, 0, 1); if (two) arc(.33, .22, 1.25, .85); S.at(.27, () => S.jolt(.35, 0));
    S.at(.52, () => { const p = chest(); impact(p, two ? 3 : 2, { colors: ['#1f8fff', '#9ffcff'], ember: ['#3fe0ff', '#c9ffff', '#2f8cff'], sound: 'hit2', scale: two ? .8 : 1.1 }); sfx('splash', .8, .25); spray(p, 40, ['#3fe0ff', '#c9ffff'], 6.5, .03, { dir: f, bias: .5 }); react(two ? 3 : 2, null, -1); }); return 1.4;
  };
  /** 육탄전: 날아 무릎차기 → 솟구치는 올려치기 → 공중 돌려차기 두 번 → 내려찍기 → 뒤로 공중제비 */
  const melee = () => {
    const a0 = hero.slide, gap = d => () => S.reach(d), up = { on: false }; hero.play('run', { fade: .05, speed: 1.35 }); mood({ angry: 1, open: .5 }, 1.6); hero.gust = 2.2; sfx('dash', 1, -.35); streak(0, .42); streak(.5, 1.3, ['J_Bip_R_Foot']);
    path(hero, { slide: [[0, a0], [.38, gap(.98), 'o'], [.66, gap(.86)], [1.24, gap(.98)], [1.44, gap(1.1)], [1.98, 0, 's']],
      hop: [[.16, 0], [.34, .42, 'o'], [.48, .10, 'i'], [.54, 0], [.60, .06], [.80, .85, 'o'], [1.02, .98, 'o'], [1.12, 1.08], [1.25, .10, 'i'], [1.30, 0], [1.50, 0], [1.72, 1.0, 'o'], [1.95, 0, 'i']],
      turn: [[.68, 0], [.80, PI2, 'l'], [.86, PI2, 'l'], [.99, PI2 * 2, 's']], flip: [[1.52, 0], [1.90, -PI2, 's']] });
    S.at(.10, () => leap(feet(hero), 1)); S.at(.14, () => hero.play('knee', { fade: .05, hold: true }));
    const knee = () => hero.at('J_Bip_R_LowerLeg').lerp(chest(), .45), foot = () => hero.at('J_Bip_R_Foot').lerp(chest(), .4), brk = () => { if (S.armor?.length) { shatter(); return true; } };
    S.at(.42, () => { brk(); impact(knee(), 2, { scale: .85 }); react(2, 'stagger'); });
    S.at(.47, () => hero.play('upper', { fade: .05, hold: true })); S.at(.56, () => { leap(feet(hero), .9); sfx('whoosh', 1, 0); });
    S.at(.64, () => { const p = hand().lerp(chest(), .3); up.on = free(); impact(p, 2, { dir: V(0, 1, 0).addScaledVector(fwd(), .35), scale: .95 }); react(2, up.on ? 'launch' : 'hit'); if (up.on) path(foe, { hop: [[0, 0], [.17, .66, 'o'], [.40, .76, 'o'], [.60, .68, 'i'], [.68, 0, 'i']], push: [[0, foe.push], [.6, .15], [.68, .35], [1.2, 0]] }); });
    S.at(.72, () => { hero.play('airkick', { fade: .05, hold: true }); sfx('whoosh', .9, .1); }); S.at(.80, () => { impact(foot(), 2, { scale: .9, stop: .045 }); react(2, up.on ? 'launch' : 'hit2', -1); });
    S.at(.90, () => { hero.play('airkick', { fade: .04, hold: true }); sfx('whoosh', 1, .1); }); S.at(.98, () => { impact(foot(), 2, { scale: 1, stop: .045 }); react(2, up.on ? 'launch' : 'hit', 1); });
    S.at(1.03, () => { hero.play('axe', { fade: .05, hold: true }); sfx('leap', .9, 0, 1.15); });
    S.at(1.24, () => { impact(foot(), 3, { dir: V(0, -1, 0).addScaledVector(fwd(), .4) }); react(3, up.on ? 'launch' : null); if (!up.on) return; S.as('air', () => S.at(.075, () => { const p = feet(foe).setY(.15); react(1, 'crash', 0); impact(p, 3, { dir: V(0, 1, 0), smoke: '#8a8590', sound: 'smash_0', gain: .75, stop: .05 }); })); });
    S.at(1.31, () => land()); S.at(1.44, () => { hero.play('flip', { fade: .06 }); }); S.at(1.52, () => leap(feet(hero), .8)); S.at(1.95, () => land(feet(hero), .8)); return 2.7;
  };
  /** 연속기: 파고들어 지르기 → 돌려치기 → 차기 → 올려치기 → 공중 세 번 차기 → 물러나며 물의 구체를 내리꽂는다 */
  const combo = (art) => {
    const a0 = hero.slide, gap = d => () => S.reach(d), up = { on: false }, brk = () => { if (S.armor?.length) shatter(); }; hero.play('run', { fade: .04, speed: 1.6 }); mood({ angry: 1, open: .5 }, 2.4); aura(1.1, 2.3); hero.gust = 3; sfx('dash', 1, -.35); streak(0, .30); streak(.9, 1.7, ['J_Bip_R_Foot', HAND]); S.dim(.28, 2.2);
    path(hero, { slide: [[0, a0], [.27, gap(1.02), 'o'], [.60, gap(1.0)], [.80, gap(1.12)], [1.10, gap(.95)], [1.56, gap(1.0)], [1.80, gap(2.5), 'o'], [2.10, gap(2.6)], [2.42, gap(2.7)], [2.95, 0, 's']],
      hop: [[.92, 0], [1.16, .95, 'o'], [1.56, 1.10, 'o'], [1.80, 1.34, 'o'], [2.12, 1.24], [2.42, 0, 'i']], turn: [[1.08, 0], [1.21, PI2, 'l'], [1.25, PI2, 'l'], [1.37, PI2 * 2, 'l'], [1.41, PI2 * 2, 'l'], [1.53, PI2 * 3, 's']] });
    for (const t of [.05, .13, .21, .72, .98, 1.14, 1.30, 1.46, 1.62, 1.72]) S.at(t, () => S.ghost?.(.34, .85));
    const fist = () => hand().lerp(chest(), .35), foot = () => hero.at('J_Bip_R_Foot').lerp(chest(), .4);
    S.at(.10, () => { hero.play('punch', { fade: .05, speed: 1.5, hold: true }); }); S.at(.32, () => { brk(); impact(fist(), 1, { scale: 1.2, stop: .045 }); react(1); spray(fist(), 18, BLUE, 5, .026, { dir: fwd() }); });
    S.at(.34, () => { hero.play('hook', { fade: .05, speed: 1.7, hold: true }); sfx('whoosh', .8, 0); }); S.at(.52, () => { impact(fist(), 1, { scale: 1.35, stop: .045 }); react(1, 'hit2', -1); });
    S.at(.55, () => { hero.play('kick', { fade: .05, hold: true }); sfx('whoosh', .9, .1); }); S.at(.80, () => { impact(foot(), 2, { scale: .95 }); react(2, 'stagger', 1); });
    S.at(.84, () => hero.play('upper', { fade: .05, hold: true })); S.at(.93, () => { leap(feet(hero), 1.1); sfx('whoosh', 1, 0); });
    S.at(1.01, () => { up.on = free(); impact(hand().lerp(chest(), .3), 2, { dir: V(0, 1, 0).addScaledVector(fwd(), .3), scale: 1.05 }); react(2, up.on ? 'launch' : 'hit'); if (up.on) path(foe, { hop: [[0, 0], [.18, .78, 'o'], [.55, .92, 'o'], [1.05, .96], [1.14, .92], [1.24, 0, 'i']], push: [[0, foe.push], [.55, -.75, 's'], [1.14, -.7], [1.24, -.3], [2.0, 0, 's']] }); });
    [1.22, 1.38, 1.54].forEach((t, i) => { S.at(t - .10, () => { hero.play('airkick', { fade: .04, hold: true }); sfx('whoosh', .9 + i * .1, .1, 1 + i * .08); }); S.at(t, () => { impact(foot(), 2, { scale: .85 + i * .1, stop: .035 }); react(2, up.on ? 'launch' : i & 1 ? 'hit2' : 'hit', i & 1 ? 1 : -1); }); });
    if (art) art.finish(); else {
    S.at(1.60, () => { hero.play('castB', { fade: .06, from: .14, hold: true }); sfx('cast', 1.1, -.2); ring(feet(hero), .8, V(0, 1, 0), BLUE[0], BLUE[3], .3); });
    const orb = new Orb(), a = V(), from = V(), b = V(), T0 = 1.62, FIRE_AT = 1.98, HIT = 2.16; let shot = false;
    S.show(orb, HIT - T0, (k, t) => { const s = k * (HIT - T0), c = FIRE_AT - T0; orb.tick(t * 1.4); hand(a); if (s < c) { const q = s / c; orb.position.copy(a).add(V(0, .12, 0)).addScaledVector(fwd(), .08); orb.scale.setScalar(.05 + .42 * ease(q)); from.copy(orb.position); S.glow(orb.position, 26 * q); for (let i = 0; i < 2; i++) { const d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); S.sparks.put(a.clone().addScaledVector(d, .9), d.multiplyScalar(-3.2), pick(BLUE.slice(1)), .024, .28, 0, .09); } }
      else { if (!shot) { shot = true; ring(from, 1.1, chest(b).sub(from).normalize(), BLUE[0], BLUE[3], .28); S.jolt(.6, .02); hero.gust = 5; } const q = Math.min(1, (s - c) / (HIT - FIRE_AT)); orb.position.lerpVectors(from, chest(b), q * q); orb.scale.setScalar(.56); S.glow(orb.position, 44); spray(orb.position, 5, BLUE, 2.4, .03, { g: 0 }); } }, T0);
    const tail = new Stream(40); S.show(tail, .42, (k, t) => { tail.tick(t * 1.3); tail.u.uFrom.value.copy(from.y ? from : hand()); tail.u.uTo.value.copy(chest()); tail.u.uR.value.set(.10, .42); tail.u.uCut.value.set(Math.max(0, k * 2 - 1), Math.min(1.05, k * 2.4)); tail.u.uPower.value = 1.1 * (1 - k * k); }, FIRE_AT);
    S.at(HIT, () => { const d = V(0, -1, 0).addScaledVector(fwd(), .7); impact(chest(), 4, { dir: d, smoke: '#66759f' }); sfx('splash', 1.1, .25); spray(chest(), 90, BLUE, 8.5, .036, { dir: d, bias: .4 }); react(4, up.on ? 'launch' : null); if (!up.on) return; S.as('air', () => S.at(.09, () => { const p = feet(foe).setY(.15); react(1, 'crash', 0); impact(p, 3, { dir: V(0, 1, 0), smoke: '#8a8590', scale: 1.25, sound: 'smash_0', gain: .85, stop: .06 }); wave(p, 2.8, BLUE[0], BLUE[3], .8); })); });
    }
    S.at(2.26, () => hero.play('axe', { fade: .1, from: .22, hold: true })); S.at(2.42, () => land(feet(hero), 1.1)); S.at(2.72, () => { hero.play('idle', { fade: .25 }); }); return 3.3;
  };
  let guarding = 0;
  const guard = (time = 2.6, hits = true) => {
    hero.base = 'guard'; hero.play('guardIn', { fade: .05, queue: ['guard'] }); S.shield.on = true; S.runeOn = 1; S.magic = .45; const id = ++guarding; gather(() => hero.at('J_Bip_C_Chest'), .3, 20, 1.2);
    S.at(time, () => { if (id !== guarding) return; S.shield.on = false; S.runeOn = 0; S.magic = 0; hero.base = 'idle'; hero.play('idle', { fade: .25 }); });
    if (hits) S.at(.35, () => toss()); return time + .6;
  };
  const absorb = (p) => { S.buzz = hero; S.shield.u.uAt.value.copy(S.shield.worldToLocal(p.clone())); S.shield.u.uHit.value = 0; const d = fwd(); impact(p, 2, { colors: ['#3f8cff', '#d6f4ff'], ember: [...BLUE, ...FIRE], dir: d, dry: true, smoke: '#6d7fae', sound: 'block', pan: -.35 }); chips(p, 9, 3.2, .10, .8, d); hero.play('block', { fade: .03, queue: ['guard'] }); hero.knock(2.2, 0); dust(feet(hero), .8, 5, '#8d8797', .24); hero.gust = 2; };
  /** 상대가 불붙은 바위를 던진다. 막고 있으면 방어막에, 아니면 세아에게 맞는다. */
  const toss = (then) => {
    foe.play('throw', { fade: .12 }); S.fire = 1.5; const rock = S.rock = S.rubble.put(V(0, -9, 0), V(), .30, 1, 9), h = halo('#ff5a14', .95, 1.2), f = V(), p = V(); let t0; S.at(.42, () => { chips(foe.at('haR').setY(.1), 6, 1.6, .06, .4); puff(foe.at('haR').setY(.1), 4, '#6b5f66', .3); });
    rock.held = (b, dt) => { if (S.t < T0 + .5) { b.p.set(0, -9, 0); return; } if (S.t < T0 + 1.12) { foe.at('haR', b.p).add(V(0, .12, 0)); b.h = 1; f.copy(b.p); t0 = S.t; } else { const goal = hero.at('J_Bip_C_Chest').addScaledVector(fwd(), S.shield.on ? 1.0 : .15), k = Math.min(1, (S.t - t0) / .34); b.p.lerpVectors(f, goal, k); b.p.y += Math.sin(k * Math.PI) * .22; b.r.x += dt * 14; S.glow(b.p, 18, '#ff6a22'); spray(b.p, 3, FIRE, 1, .035, { g: -.4 }); if (Math.random() < .5) S.smoke.put(b.p, V(0, .2, 0), '#3b2f33', .16, .6, 0, 1.5); if (k >= 1) { b.on = false; b.life = 0; b.s = .001; b.held = null; land(b.p.clone()); } } };
    const T0 = S.t; S.show(h, 1.55, k => { h.position.copy(rock.p); h.visible = rock.on && rock.p.y > -5; });
    const land = q => { S.fire = 1; if (then && then(q)) return; if (S.shield.on) absorb(q); else smitten(q); }; return 2.2;
  };
  const smitten = (q, lv = 2) => { S.buzz = hero; impact(q, lv, { colors: [FIRE[0], FIRE[2]], ember: FIRE, dir: fwd().negate(), sound: 'hurt', pan: -.35, glow: '#ff6a22', smoke: '#6b5f66' }); hero.flash(.6, '#ffb070'); mood({ angry: 0, open: 1 }, .8); hero.gust = 3; hero.knock(lv > 2 ? 4.6 : 3, 5, rnd(-2, 2)); hero.play('hit', { fade: .04, speed: .6 }); };
  const riposte = () => { S.shield.on = false; hero.base = 'idle'; hero.play('counter', { fade: .04 }); mood({ angry: 1 }, 1.2); sfx('counter', 1, -.3); path(hero, { slide: [[.08, 0], [.24, .45, 'o'], [.8, .4], [1.15, 0]] }); const glow = halo('#bfeaff', 1.3, 2.4); S.show(glow, .3, k => { glow.position.copy(mid()); glow.u.uPower.value = 2.6 * tri(k, .3, .5); }); S.slow = .22; S.dim(.35, .5);
      const orb = new Orb('#0f6cff', '#b4f4ff'), a = V(), b = V(); S.show(orb, .52, (k, t) => { orb.tick(t * 1.6); mid2(a); const s = Math.min(1, k / .4); if (k < .42 || b.y === 0) { orb.position.copy(a).addScaledVector(fwd(), .2 + .3 * s); b.copy(orb.position); } else orb.position.lerpVectors(b, chest(), ((k - .42) / .58) ** 1.4); orb.scale.setScalar(.12 + .54 * ease(s)); S.glow(orb.position, 38); spray(orb.position, 3, BLUE, 2, .03, { dir: fwd(), bias: -1, g: 0 }); }, .06);
      const tail = new Stream(40); S.show(tail, .62, (k, t) => { tail.tick(t); tail.u.uFrom.value.copy(mid2(V())).addScaledVector(fwd(), .3); tail.u.uTo.value.copy(chest()); tail.u.uR.value.set(.5, .1); tail.u.uCut.value.set(Math.max(0, k * 3 - 2), Math.min(1.05, k * 2.2)); tail.u.uPower.value = 1.2; }, .24);
      S.at(.58, () => { const p = chest(); S.runeOn = 0; S.magic = 0; impact(p, 3, { scale: 1.2, stop: .11 }); sfx('splash', 1.1, .25); spray(p, 80, BLUE, 8.5, .036, { dir: fwd(), bias: .4 }); react(4); });
    return 1.6; };
  const counter = () => {
    hero.base = 'guard'; ++guarding; hero.play('guardIn', { fade: .05, queue: ['guard'] }); S.shield.on = true; S.runeOn = 1; S.magic = .4; mood({ angry: .8 }, 2.6);
    toss(q => { absorb(q); S.at(.12, riposte); return true; }); return 3.6;
  };
  const mid2 = o => hand(o).lerp(hero.at(HANDL), .5);
  /** 필살기: 떠올라 물의 힘을 모으고, 공중에서 광선을 쏜다 */
  const special = () => {
    hero.play('special', { fade: .1 }); path(hero, { hop: [[.14, 0], [.60, .72, 'o'], [1.04, .86], [1.12, .80, 'o'], [2.12, .74], [2.36, 0, 'i']], slide: [[1.04, 0], [1.14, -.16, 'o'], [2.1, -.30], [2.6, 0]] }); S.at(.14, () => leap()); S.at(2.36, () => land()); S.dim(.5, 2.35); sfx('charge', 1, -.35);
    aura(1.5, 2.3); mood({ angry: 1, open: .2 }, .95); S.at(1, () => mood({ angry: 1, open: 1 }, 1.2)); gather(() => mid2(V()), .95, 90, 1.3); for (let i = 0; i < 16; i++) S.at(i * .06, () => { hero.gust = 1.8 + i * .1; const p = hero.at('J_Bip_C_Hips'), a = i * .9, r = .85; S.sparks.put(V(p.x + Math.cos(a) * r, .05, p.z + Math.sin(a) * r), V(-Math.sin(a) * 1.4, rnd(1.5, 3), Math.cos(a) * 1.4), pick(BLUE.slice(1)), .035, .8, 0, .14); if (i % 3 === 0) { chips(p.clone().setY(.05), 1, 1.2, .05, -.4); wave(p, .9 + i * .06, BLUE[0], BLUE[2], .5); } });
    const orb = new Orb(), core = new Stream(16, '#5fb4ff', '#ffffff'), beam = new Stream(64, '#0f48ff', '#6fd6ff'); core.u.uWide.value = .11; beam.u.uWide.value = .038;
    S.show(orb, 2.25, (k, t) => { const s = k * 2.25; orb.tick(t * 1.5); mid2(orb.position).addScaledVector(fwd(), s < 1.02 ? .06 : .36); const g = s < 1.02 ? .04 + .22 * (s / 1.02) ** .8 : .26 + .26 * ease(Math.min(1, (s - 1.02) / .15)); orb.scale.setScalar(g * Math.min(1, (2.25 - s) * 6) * (1 + .05 * Math.sin(t * 50)) + .001); S.glow(orb.position, s < 1 ? 14 * s : 44); });
    const T0 = 1.06, D = 1.12; for (const [m, r0, r1, p] of [[beam, .36, .40, 1.15], [core, .09, .12, 1.0]]) S.show(m, D, (k, t) => { m.tick(t * 1.3); m.u.uSpeed.value = 4.5; m.u.uFrom.value.copy(mid2(V())).addScaledVector(fwd(), .3); m.u.uTo.value.copy(chest()).addScaledVector(fwd(), .1); const w = tri(k, .1, .16); m.u.uR.value.set(r0 * w, r1 * w); m.u.uCut.value.set(k > .86 ? (k - .86) / .14 : 0, Math.min(1.1, k * 12)); m.u.uPower.value = p * (.8 + .2 * Math.sin(t * 60)); }, T0);
    S.at(T0, () => { const p = mid2(V()).addScaledVector(fwd(), .4), d = chest().sub(p).normalize(); S.jolt(1.2, .05); S.punch(p, .04); hero.gust = 6; sfx('beam', 1, -.1); for (let i = 0; i < 3; i++) ring(p.clone().addScaledVector(d, i * .5), .7 + .15 * i, d, BLUE[0], BLUE[3], .30, i * .05); dust(feet(hero), 1.2, 9); });
    S.at(T0 + .09, () => { if (free()) foe.play('burst', { fade: .06, hold: true, speed: .9 }); }); for (let i = 0; i < 9; i++) S.at(T0 + .1 + i * .11, () => { const p = chest(), f = fwd(), q = p.clone().add(V(rnd(-.2, .2), rnd(-.2, .2), .1)); S.shake = Math.max(S.shake, .75); flash(q, rnd(.7, 1.0), BLUE[0], BLUE[2], f); ring(p.clone().addScaledVector(f, .2), rnd(.9, 1.3), f, BLUE[0], BLUE[2], .28); spray(p, 22, BLUE, 7, .03, { dir: f, bias: .6 }); foe.flash(.55); foe.knock(.55, .9, rnd(-1.5, 1.5)); chips(p, S.armor?.length ? 0 : 2, 3.4, .08, .9, f); S.smoke.put(q, f.clone().multiplyScalar(rnd(1, 2)).add(V(0, rnd(.3, 1), rnd(-.6, .6))), '#66759f', rnd(.3, .5), 1.1, 0, 1.5); if (i % 3 === 1) sfx('hit1', .8, .3); });
    S.at(T0 + D, () => { const p = chest(); impact(p, 4, { smoke: '#66759f' }); sfx('splash', 1.1, .25); spray(p, 90, BLUE, 9, .038); react(4); }); return 3.6;
  };
  /** 솟구치기: 뛰어오르며 두 손을 들어 물기둥으로 상대를 띄운다 */
  const lift = () => {
    hero.play('lift', { fade: .08 }); path(hero, { hop: [[.36, 0], [.60, .92, 'o'], [1.08, 1.0], [1.34, 0, 'i']] }); S.at(.38, () => leap()); S.at(1.34, () => land()); S.dim(.42, 1.5); sfx('shield', .7, -.35); S.at(.5, () => sfx('geyser', 1, .3));
    aura(1.5, 1.7); mood({ angry: 1, open: .8 }, 1.7); hero.gust = 2; const p = foe.root.getWorldPosition(V()).setY(0); gather(() => mid2(V()), .35, 40, 1);
    const rune = ground('rune', '#1d63ff', '#9feaff'); rune.u.uMap.value = S.rune.u.uMap.value; rune.position.set(p.x, .03, p.z); S.show(rune, 2.0, (k, t) => { rune.u.uTime.value = -t * 3; rune.u.uPower.value = 1.5 * tri(k, .12, .25); rune.scale.setScalar(.4 + 1.25 * ease(Math.min(1, k * 4))); }, .1);
    const g = pillar(); g.position.set(p.x, 0, p.z); S.show(g, 1.15, (k, t) => { g.u.uTime.value = t; g.u.uPower.value = .55 * tri(k, .1, .3); g.scale.set(.7 + .35 * ease(k), .15 + .85 * ease(Math.min(1, k * 4)), .7 + .35 * ease(k)); S.glow(V(p.x, 1.3, p.z + 1.1), 15); }, .50);
    S.at(.52, () => { impact(p.clone().setY(.4), 3, { dir: V(0, 1, 0), scale: 1.25, smoke: '#7d86a8' }); wave(p, 2.6, BLUE[0], BLUE[3]); lob(1.0);
      for (let i = 0; i < 20; i++) { const a = rnd(0, 6.28), r = rnd(.5, 1.25), sp = rnd(2, 4), rise = rnd(1.6, 2.8), b = S.rubble.put(V(p.x, 0, p.z), V(), rnd(.05, .17), -.8, 2.4), s0 = S.t; b.held = (c, dt) => { const q = S.t - s0; if (q > 1.0) { c.held = null; c.v.set(Math.cos(a + q * sp) * 1.5, 1, Math.sin(a + q * sp) * 1.5); return; } c.p.set(p.x + Math.cos(a + q * sp * 1.6) * r, rise * ease(q), p.z + Math.sin(a + q * sp * 1.6) * r); c.r.x += dt * 5; c.r.y += dt * 4; }; } });
    for (let i = 0; i < 46; i++) S.at(.5 + i * .02, () => { const a = rnd(0, 6.28), r = rnd(.3, 1.1); S.sparks.put(V(p.x + Math.cos(a) * r, rnd(0, .8), p.z + Math.sin(a) * r), V(-Math.sin(a) * 2, rnd(3, 6), Math.cos(a) * 2), pick(BLUE.slice(1)), .034, rnd(.5, .9), -1, .09); if (i % 4 === 0) S.smoke.put(V(p.x + Math.cos(a) * r, .1, p.z + Math.sin(a) * r), V(-Math.sin(a), rnd(2, 4), Math.cos(a)), '#5a6f9f', .30, 1, 0, 1.4); });
    S.at(1.88, () => { impact(feet(foe).setY(.15), 3, { dir: V(0, 1, 0), smoke: '#8a8590', sound: 'smash_0', gain: .8 }); react(1, 'crash', 0); }); return 3.2;
  };
  /** 골렘을 띄웠다가 1.36초 뒤 떨어뜨린다. 묶여 있으면 몸만 젖힌다. */
  const lob = h => { react(3, 'launch'); if (!S.armor?.length) path(foe, { hop: [[0, 0], [.30, h, 'o'], [1.05, h * 1.12], [1.36, 0, 'i']] }); };
  // ---- 골렘
  const slam = (p, k = 1) => { impact(p.clone().setY(.2), 3, { colors: [FIRE[0], FIRE[2]], ember: FIRE, dir: V(0, 1, 0), smoke: '#6b6068', scale: 1.05 * k, glow: '#ff6a22', sound: k > 1 ? 'smash_1' : 'smash_0', stop: .05, dust: '#7d757c' }); wave(p, 2.3 * k, FIRE[0], FIRE[2]); spray(p.clone().setY(.15), 50, FIRE, 6, .032, { dir: V(0, 1, 0), bias: .8 }); chips(p.clone().setY(.15), 8, 4, .11, 1); hero.gust = 3; };
  /** 연속 내려찍기: 한 번 내리치고, 두 번째는 뛰어올라 덮친다 */
  const smash = () => {
    S.fire = 1.7; foe.play('smash', { fade: .12, speed: 1.12 }); S.at(.74, () => { S.fire = 1; const a = foe.at('haL').lerp(foe.at('haR'), .5), b = feet(hero); slam(a); for (let i = 1; i < 9; i++) S.at(i * .013, () => { const p = a.clone().lerp(b, i / 8.5).setY(.08); chips(p, 4, 3.2, .07, .9, V(0, 1, 0)); puff(p, 2, '#6b6068', .34, .7, 1); spray(p, 8, FIRE, 3.4, .024, { dir: V(0, 1, 0), bias: 1.2 }); if (i % 2) crack(p, .75, FIRE[0], 2.2); }); });
    S.at(1.05, () => { foe.play('leapslam', { fade: .12 }); S.fire = 2.2; const goal = Math.max(.2, S.reach(1.62)); S.as('foe', () => { const K = { hop: [[.19, 0], [.44, 1.75, 'o'], [.60, 1.75, 'l'], [.74, 0, 'i'], [1.42, 0], [1.60, .38, 'o'], [1.80, 0, 'i']], slide: [[.19, 0], [.70, goal, 's'], [1.42, goal], [1.80, 0, 's']] }; pathFoe(K); }); });
    S.at(1.05 + .19, () => { const p = feet(foe); dust(p, 1.3, 10, '#7d757c'); chips(p, 6, 2.6, .07, .4); S.shake = Math.max(S.shake, .5); sfx('step', 1.4, .35); sfx('throw', .8, .3); }); S.at(1.05 + .74, () => { S.fire = 1; slam(foe.at('haL').lerp(foe.at('haR'), .5), 1.25); }); S.at(1.05 + 1.80, () => { dust(feet(foe), 1, 8, '#7d757c'); sfx('step', 1.3, .35); S.shake = Math.max(S.shake, .4); }); return 2.9;
  };
  /** 골렘이 스스로 뛰는 움직임. 공격이 끊기면 함께 취소된다. */
  const pathFoe = o => { const t0 = S.t, end = 1.82; const at = (k, t) => { if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * EASE[k[i][2] || 's']((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])); return k.at(-1)[1]; }; S.show(new T.Object3D(), end, () => { for (const k in o) foe[k] = at(o[k], S.t - t0); }); S.at(end, () => { foe.slide = foe.hop = 0; }); };
  const roar = () => { foe.play('charge', { fade: .15 }); S.fire = 3.2; for (let i = 0; i < 50; i++) S.at(rnd(.1, 1.5), () => { const c = chest(), d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); S.sparks.put(c.clone().addScaledVector(d, 1.3), d.multiplyScalar(-4.6), pick(FIRE), .03, .4, 0, .09); });
    const h = halo('#ff5a14', 1.5, 1); S.show(h, 1.9, k => { chest(h.position).add(V(0, 0, .6)); h.u.uPower.value = 1.6 * tri(k, .7, .15); }); S.at(1.85, () => { foe.play('roar', { fade: .15 }); }); S.at(2.5, () => { const p = chest(), d = fwd().negate(); S.fire = 1.6; S.jolt(1.1, 0); S.punch(p, .05); S.dim(.35, .3); wave(p, 3, FIRE[0], FIRE[2], .9); for (let i = 0; i < 3; i++) ring(p.clone().addScaledVector(d, .4 + i * .7), 1.2 + i * .5, d, FIRE[0], FIRE[2], .4, i * .06); spray(p, 90, FIRE, 6, .034, { g: 0 }); dust(feet(foe), 1.8, 14, '#7d757c'); crack(feet(foe), 1.6, FIRE[0]); S.glow(p, 60, '#ff6a22'); hero.gust = 4; }); S.at(3.6, () => { S.fire = 1; }); return 4.4; };
  const scatter = () => { foe.play('scatter', { fade: .12 }); S.fire = 1.4; for (let i = 0; i < 6; i++) S.at(.45 + i * .08, () => { const p = foe.at('haR').setY(.08); spray(p, 8, FIRE, 2.4, .024); chips(p, 1, 1.2, .07, .3); puff(p, 1, '#6b6068', .26); });
    S.at(1.08, () => { const p = foe.at('haR'), f = fwd().multiplyScalar(-1); S.jolt(.5, 0); S.fire = 1; for (let i = 0; i < 18; i++) { const d = f.clone().multiplyScalar(rnd(10.5, 15.5)); d.y = rnd(.2, 2.2); d.x += rnd(-1, 1); d.z += rnd(-2, 2); S.rubble.put(p.clone().add(V(0, rnd(-.2, .3), rnd(-.2, .2))), d, rnd(.05, .13), 1, 1.6); } dust(p, 1.2, 8, '#7d757c'); }); return 2.4; };
  const armor = () => { if (S.armor?.length) return .4; foe.play('armor', { fade: .15 }); S.armor = []; S.fire = .45; const q = new T.Quaternion(), spots = [['upper', 5, .36], ['spine', 3, .3], ['uaL', 4, .28], ['uaR', 4, .28], ['laL', 4, .24], ['laR', 4, .24], ['ulL', 2, .24], ['ulR', 2, .24]];
    puff(foe.root.getWorldPosition(V()).setY(.1), 8, '#6b6068', .5, 1.3); let n = 0; for (const [b, c, r] of spots) for (let i = 0; i < c; i++) { const a = i / c * 6.28 + n, off = V(Math.cos(a) * r, b === 'upper' ? rnd(-.15, .25) : rnd(-.22, .08), Math.sin(a) * r); if (/a[LR]$/.test(b)) off.set((b.endsWith('L') ? -1 : 1) * rnd(.08, .4), Math.cos(a) * r, Math.sin(a) * r); const e = foe.bones[b], s0 = S.t + n * .018, g = V(off.x * 5 + rnd(-1, 1), 0, off.z * 5 + rnd(-1, 1)).add(foe.root.getWorldPosition(V())), p = S.rubble.put(g, V(), rnd(.18, .28), 0, 1e6), w = V(); p.held = c2 => { const k = Math.min(1, Math.max(0, (S.t - s0) / .5)); w.copy(off).applyQuaternion(e.getWorldQuaternion(q)).add(e.getWorldPosition(c2.w)); c2.p.lerpVectors(g, w, k * k * (3 - 2 * k)); c2.p.y += Math.sin(k * Math.PI) * .5; c2.life = 9; if (k < 1) c2.r.x += .1; }; S.armor.push(p); n++; }
    S.at(.8, () => { S.jolt(.7, .03); spray(chest(), 40, FIRE, 4, .025); wave(chest(), 1.6, FIRE[0], FIRE[2]); }); return 2.2; };
  const shatter = () => { const c = chest(); for (const b of S.armor) { b.held = null; b.life = rnd(1.4, 2.4); b.v.copy(b.p).sub(c).normalize().multiplyScalar(rnd(2.5, 5)).add(V(0, rnd(1, 3), 0)); b.w.set(rnd(-8, 8), rnd(-8, 8), 0); } S.armor = []; S.fire = 1; S.jolt(1.2, .09); flash(c, 1.7, '#7f9cff', '#ffffff'); ring(c, 1.9, V(0, 1, 0), '#7f9cff', '#ffffff', .45); dust(feet(foe), 1.5, 10); S.punch(c, .05); puff(c, 9, '#7a7482', .5, 1.4); };
  const kill = () => { const c = chest(), u = foe.u.uGone; foe.play('launch', { fade: .06, hold: true, speed: .5 }); S.as('air', () => path(foe, { hop: [[0, 0], [.35, .7, 'o'], [.8, .8]] })); impact(c, 4, { scale: 1.35, even: true }); S.slow = 1.5; S.stop = .18; S.dim(.65, 1.4); ring(c, 4.2, V(0, 1, 0), BLUE[0], BLUE[3], .9, .04); ring(c, 3.2, fwd(), BLUE[0], BLUE[3], .8, .10); crack(feet(foe), 2.8, BLUE[1], 6); spray(c, 160, BLUE, 10, .04, { life: 1.6 }); puff(c, 10, '#6474a4', .75, 1.6, 2.6); S.glow(c, 120);
      const q = V(), bones = ['head', 'upper', 'upper', 'chest', 'spine', 'uaL', 'uaR', 'laL', 'laR', 'haL', 'haR', 'ulL', 'ulR', 'llL', 'llR']; for (let i = 0; i < 84; i++) S.at((i / 84) * .35, () => { foe.at(bones[i % bones.length], q).add(V(rnd(-.25, .25), rnd(-.25, .25), rnd(-.25, .25))); const d = q.clone().sub(c).add(V(rnd(-.4, .4), rnd(.1, .7), rnd(-.4, .4))).normalize().multiplyScalar(rnd(2, 6)); S.rubble.put(q, d, rnd(.05, .22), rnd(-.7, 1), rnd(2.4, 4)); });
      S.show(new T.Object3D(), .75, k => { u.value = .001 + k; }); S.at(.74, () => { u.value = 1; foe.root.visible = false; }); };
  const finish = () => { // 필살기에 맞아 산산이 부서지고, 세아가 이긴 자세를 잡는다
    if (S.armor?.length) shatter(); const end = api.special(); S.at(api.killAt, kill);
    S.at(3.7, () => { hero.base = 'win'; hero.play('win', { fade: .35, hold: true }); Object.assign(hero.want, { joy: .7, angry: 0 }); S.runeOn = .8; S.magic = .7; });
    S.at(6.8, reset); return 7.8 + end * 0; };
  const reset = () => { hero.base = 'idle'; hero.play('idle', { fade: .3 }); foe.hop = foe.slide = 0; S.runeOn = 0; S.magic = 0; Object.assign(hero.want, { angry: .25, joy: 0, open: 0 }); if (!foe.root.visible) { foe.root.visible = true; foe.play('idle', { fade: 0 }); S.show(new T.Object3D(), .7, k => { foe.u.uGone.value = Math.max(0, 1 - k * 1.05); }); S.at(.72, () => { foe.u.uGone.value = 0; }); } };
  const halt = () => { guarding++; S.clear(); S.shield.on = false; S.armor = []; S.fire = 1; S.runeOn = S.magic = 0; for (const f of [hero, foe]) { f.settle(); f.push = f.pushV = 0; } S.foeBusy = false; S.sky = 0; if (S.trail) S.trail.want = 0; if (S.tiger) S.tiger.visible = false; hero.base = 'idle'; hero.play('idle', { fade: .15 }); foe.u.uGone.value = 0; foe.root.visible = true; foe.play('idle', { fade: .15 }); Object.assign(hero.want, { angry: .25, joy: 0, open: 0 }); };
  const guardStart = () => { hero.base = 'guard'; hero.play('guardIn', { fade: .05, queue: ['guard'] }); S.shield.on = true; S.runeOn = 1; S.magic = .45; return ++guarding; };
  const guardEnd = (id, quiet) => { if (id !== guarding) return; S.shield.on = false; S.runeOn = 0; S.magic = 0; hero.base = 'idle'; if (!quiet) hero.play('idle', { fade: .25 }); };
  const api = { cast, quick, swipe, melee, combo, guard, counter, special, lift, toss, smash, roar, scatter, armor, finish, halt, reset, kill, riposte, guardStart, guardEnd, absorb, smitten, shatter, chest, wave, chips, puff, spray, impact, crack, dust, feet, killAt: 2.16 };
  const K = { ink: (S.hue || PAINT[kind])?.ink, hero, foe, chest, fwd, feet, spray, puff, chips, wave, crack, dust, flash, ring, impact, react, lob, path, vary, free, leap, land, streak, sfx, mood, toss, absorb, shatter, aura, guardStart, guardEnd, hand, mid2, gather };
  if (hero.sword) Object.assign(api, sword(S, K)); // 검사는 같은 이름의 기술을 검술로 바꿔 쓴다
  K.blade = api.blade; Object.assign(api, arts(kind, S, K, { ...api })); // 고유 기술
  return api;
}
