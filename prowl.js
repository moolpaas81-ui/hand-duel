// 기술 사이의 발놀림: 간격을 재는 짧은 걸음, 돌아 달리기, 구르기와 뒤공중제비, 골렘의 쫓아 걷기.
// 판정과 피해에는 영향이 없다. 손동작이 들어오면 그 자리에서 바로 기술로 넘어간다.
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = k => k * k * (3 - 2 * k);
const AREA = { hero: [-3.9, -1.4, -2.4, 1.4], foe: [1.7, 3.7, -2.0, 1.2] }, NEAR = 4.3; // 걸어 다닐 수 있는 자리 [x 최소, 최대, z 최소, 최대]와 유지할 간격
const LOOSE = /^(idle|step[FBLR]|jog|walk|roll|flip|back)$/;
export class Prowl {
  constructor(S) { this.S = S; this.a = [{ f: S.hero, k: 'hero', next: .5 }, { f: S.foe, k: 'foe', next: 1.4 }]; S.hero.rival = S.foe; S.foe.rival = S.hero; this.home(); }
  home() { for (const { f } of this.a) f.rx = f.rz = f.skip = f.yaw = 0; }
  /** 공중에 뜬 큰 동작. 이때만 화면 장수를 늘린다. */
  get airborne() { return this.a[0].go?.kind === 'flip'; }
  where(f) { return [f.home + f.rx, f.rz]; }
  /** free: 새로 움직여도 되는지. calm: 큰 동작까지 해도 되는지 */
  tick(dt, free, calm) {
    const [hero, foe] = this.a;
    for (const o of this.a) {
      const f = o.f, ok = free[o.k] && LOOSE.test(f.clip) && f.root.visible && Math.abs(f.push) < .08, now = o.go;
      if (now && !ok) { o.go = null; f.rest.hop[0] += f.skip; f.skip = 0; o.next = rnd(.25, .6); if (f.clip === 'jog' || f.clip === 'walk') f.play('idle', { fade: .16 }); }
      if (o.go) this.run(o, dt); else if (ok && (o.next -= dt) <= 0) this.start(o, calm);
      const r = f.rival, [x, z] = this.where(f), dx = r.root.position.x - f.root.position.x, dz = r.root.position.z - f.root.position.z; let want = f === hero.f ? Math.atan2(-dz, Math.max(.6, dx)) : Math.atan2(dz, Math.max(.6, -dx)); if (o.go?.face != null) want = o.go.face; // 늘 상대를 바라본다
      let d = want - f.yaw; d -= Math.round(d / 6.2832) * 6.2832; f.yaw += d * (1 - Math.exp(-dt * (o.go ? 16 : 11)));
    }
  }
  goal(o, dx, dz) { const [a, b, c, d] = AREA[o.k], [x, z] = this.where(o.f), r = this.where(o.f.rival), s = o.k === 'hero' ? 1 : -1; let X = clamp(x + dx, a, b), Z = clamp(z + dz, c, d); if ((r[0] - X) * s < NEAR) X = clamp(r[0] - s * NEAR, a, b); return [X, Z]; }
  start(o, calm) {
    const f = o.f, [x, z] = this.where(f), S = this.S;
    const m = o.k === 'hero' ? 1 : -1; // 상대 캐릭터는 앞뒤와 좌우가 거울처럼 바뀐다
    if (f.name === 'golem') { const [X, Z] = this.goal(o, rnd(-1.6, 1.2), (z > 0 ? -1 : 1) * rnd(.5, 1.9)), l = Math.hypot(X - x, Z - z); o.next = rnd(.3, 1.1); if (l < .35) return; f.play('walk', { fade: .2, speed: 1.35 }); o.go = { x, z, X, Z, t: 0, a: 0, b: l / 1.55, end: l / 1.55, kind: 'walk', beat: 0 }; return; }
    const q = Math.random() + (m < 0 ? .06 : 0), gap = Math.abs(f.rival.root.position.x - x); o.next = rnd(.12, .55);
    if (calm && q < .30) { // 크게 돌아 달리기
      const [X, Z] = this.goal(o, m * rnd(-1.2, 1.6), (z > .3 ? -1 : z < -.3 ? 1 : Math.random() < .5 ? -1 : 1) * rnd(1.4, 2.8)), l = Math.hypot(X - x, Z - z); if (l < 1) return; f.play('jog', { fade: .1, speed: 1.25 }); o.go = { x, z, X, Z, t: 0, a: 0, b: l / 4, end: l / 4, kind: 'jog', bow: rnd(-.5, .5) }; return; }
    if (calm && q < .44) { // 뒤공중제비로 물러나기
      const [X, Z] = this.goal(o, -m * rnd(1.2, 2), rnd(-.8, .8)); if ((x - X) * m > .7) { f.play(f.sword ? 'back' : 'flip', { fade: .06 }); o.go = { x, z, X, Z, t: 0, a: .08, b: .56, end: .80, kind: 'flip', arc: 1.25 }; f.gust = 3; S.sfx?.('leap', { gain: .45, pan: -.3 }); return; } }
    if (calm && q < .56) { const s = z > .4 ? -1 : z < -.4 ? 1 : Math.random() < .5 ? -1 : 1, [X, Z] = this.goal(o, m * rnd(-.3, .5), s * rnd(1.4, 2)); if (Math.abs(Z - z) > 1) { f.play('roll', { fade: .06 }); o.go = { x, z, X, Z, t: 0, a: .02, b: .56, end: .74, kind: 'roll', face: Math.atan2(-(Z - z) * m, (X - x) * m) }; f.gust = 3; return; } }
    const side = Math.random() < .55, s = side ? (z > .8 ? -1 : z < -.8 ? 1 : Math.random() < .5 ? -1 : 1) : gap > 6.4 ? 1 : gap < 5 ? -1 : Math.random() < .55 ? 1 : -1, [X, Z] = this.goal(o, side ? rnd(-.2, .2) : m * s * rnd(.5, 1), side ? s * rnd(.55, 1.1) : rnd(-.25, .25));
    if (Math.hypot(X - x, Z - z) < .25) return; f.play(side ? (s * m > 0 ? 'stepR' : 'stepL') : s > 0 ? 'stepF' : 'stepB', { fade: .06, speed: 1.3 }); o.go = { x, z, X, Z, t: 0, a: .06, b: .28, end: .34, kind: 'step', arc: .20 }; f.gust = Math.max(f.gust, 1);
  }
  run(o, dt) {
    const g = o.go, f = o.f, S = this.S; g.t += dt; const k = clamp((g.t - g.a) / (g.b - g.a), 0, 1), loop = g.kind === 'jog' || g.kind === 'walk', e = loop ? k : soft(k), w = (g.bow || 0) * Math.sin(k * Math.PI), nx = g.x + (g.X - g.x) * e + w, nz = g.z + (g.Z - g.z) * e;
    if (g.kind === 'jog' && k < .96) { const m = o.k === 'hero' ? 1 : -1; g.face = Math.atan2(-(nz - f.rz) * m, (nx - f.home - f.rx) * m || .001); } else if (g.kind === 'jog') g.face = null;
    f.rx = nx - f.home; f.rz = nz; f.skip = (g.arc || 0) * 4 * k * (1 - k);
    if (g.kind === 'walk') { g.beat += dt; if (g.beat > .49) { g.beat -= .49; S.shake = Math.max(S.shake, .12); S.sfx?.('step', { gain: .35, pan: .3 }); this.puff(f, '#8d8590', .30); } }
    if (g.kind === 'jog') { g.beat = (g.beat || 0) + dt; if (g.beat > .18) { g.beat = 0; this.puff(f, '#aaa4ac', .16); } }
    if (k >= 1 && !g.down) { g.down = true; f.skip = 0; if (g.kind !== 'walk' && g.kind !== 'jog') this.puff(f, '#aaa4ac', g.kind === 'step' ? .16 : .28, g.kind === 'step' ? 1 : 4); if (g.kind === 'flip') S.sfx?.('land', { gain: .4, pan: -.25 }); }
    if (g.t >= g.end) { o.go = null; if (loop) f.play('idle', { fade: .18 }); }
  }
  puff(f, c, size, n = 1) { if (this.S.level < 1) return; const p = f.root.getWorldPosition(this.p ||= f.root.position.clone()); for (let i = 0; i < n; i++) this.S.smoke.put({ x: p.x + rnd(-.15, .15), y: .07, z: p.z + rnd(-.1, .1) }, { x: rnd(-.5, .5), y: .22, z: rnd(-.4, .4) }, c, size, .6, 0, 1.4); }
}
