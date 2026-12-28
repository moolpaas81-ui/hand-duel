// 상대가 캐릭터일 때의 대결. 상대는 내 캐릭터와 똑같은 기술을 쓰고, 컴퓨터가 고른다.
// 규칙은 골렘과 같다: 닿기 1초 넘게 전에 자세와 글로 예고하고, 손동작으로 막거나 쳐내거나 끊을 수 있다.
import { Battle, RULE, TIMES, CALL } from './battle.js';
import { moves } from './moves.js';
import { MAGIC } from './fighter.js';
import { play } from './sound.js';
export const RIVAL = {
  power: { attack: 11, swipe: 11, melee: 17, combo: 21, special: 28 }, // 전부 맞았을 때의 피해
  leak: { attack: 0, swipe: .5, melee: 0, combo: .15, special: .5 },   // 막았을 때 새는 비율
  reach: { attack: 1.55, swipe: 1.7, melee: 1.4, combo: 1.4, special: 2.7 }, // 예고부터 첫 타가 닿을 때까지(초)
  gauge: 20, gain: { hit: 14, hurt: 7, block: 5 }, comboRest: 14, guard: 2.4, guardLeak: .2, open: 1.5, stop: 1.2,
};
/** 예고 글: 대응하는 손동작 */
export const ANSWER = { attack: '{fist} 막고 바로 {palm} 펴기', swipe: '{palm} 옆으로 휘둘러 쳐내기', melee: '{fist} 끝까지 쥐고 막기', combo: '{fist} 끝까지 쥐고 막기', special: '{palm} 공격해서 끊기', guard: '{three} 세 개로 깨기' };

export class Duel extends Battle {
  constructor(S, kind, say, foeKind) {
    S.versus(foeKind, kind); super(S, kind, say); this.foeKind = foeKind; this.foeStyle = MAGIC.has(foeKind) ? 'sera' : 'ryu'; const V = this.V = S.view; this.N = moves(V, foeKind);
    // 기술 코드가 때린 순간에 묻는 것: 지금 막혔는가, 막혔다면 그 모습을 보여 주고 참을 돌려준다
    S.braced = () => this.foeGuard; S.brace = () => { if (this.state === 'end') return true; if (!this.foeGuard) return false; this.parry(V, this.N, S.foe, .35); return true; };
    V.braced = () => this.shut(); V.brace = () => { if (this.state === 'end') return true; if (!this.shut()) return false; this.parry(S, this.M, S.hero, -.35); return true; };
    Object.defineProperty(S.viewOwn, 'foeBusy', { configurable: true, get: () => this.guardFrom != null || !!this.move && S.me < this.moveEnd, set() {} });
  }
  fresh() { super.fresh(); Object.assign(this, { foeGauge: RIVAL.gauge, foeGuard: false, foeFrom: 0, foeHit: false, foeTold: false, foeCombo: -99, parryAt: -9 }); }
  start() { super.start(); this.V.rest(); this.S.foe.base = 'idle'; }
  /** 지금 들어오는 공격을 막고 있는가. 휘두르기는 마주 휘둘러서도 쳐낼 수 있다. */
  shut() { return this.guardFrom != null || this.busyFoe === 'swipe' && this.swept_(); }
  swept_() { return (this.swept || -9) > this.foeFrom || this.move === 'swipe' && this.moveFrom > this.foeFrom; }
  /** 막은 순간의 모습. 여러 번 이어 맞으면 첫 번만 크게 보여 준다. */
  parry(view, M, who, pan) {
    const t = this.now, first = t - this.parryAt > 1.2; if (t - this.parryAt < .1) return; this.parryAt = t; const p = who.at('J_Bip_C_Chest').lerp((who === this.S.hero ? this.S.foe : this.S.hero).at('J_Bip_C_Chest'), .16);
    view.as(null, () => { const on = view.shield.on; if (first && on) return M.absorb(p); view.shield.u.uAt.value.copy(view.shield.worldToLocal(p.clone())); view.shield.u.uHit.value = 0; M.spray(p, 14, ['#2f8cff', '#d8f6ff'], 4, .022); play('block', { gain: .6, pan }); this.S.buzz = who; who.knock(1.3, 0); if (on) who.play('block', { fade: .03, queue: ['guard'] }); });
  }
  stopHero() { this.S.cancel('hit'); super.stopHero(); }

  // ── 상대가 고르는 기술
  pick() {
    if (this.foeGauge >= 100) return 'special'; const list = ['attack', 'attack', 'attack', 'swipe', 'swipe', 'melee', 'melee']; if (this.now - this.foeCombo > RIVAL.comboRest && this.left < 50) list.push('combo', 'combo'); if (this.foeHp < 90) list.push('guard', 'guard');
    let k; do k = list[Math.random() * list.length | 0]; while (k === this.lastFoe); return k;
  }
  act(k) {
    const S = this.S, V = this.V, N = this.N, t = this.now, foe = S.foe; if (this.move && S.me < this.moveEnd && /special|lift|combo/.test(this.move)) { this.nextFoe = t + .3; return; } // 내 큰 기술과 겹치지 않는다. 폰의 부담도 줄어든다
    this.busyFoe = this.lastFoe = k; this.foeFrom = t; this.foeHit = this.foeTold = false; S.foeBusy = true; this.say('warn', k); play('warn', { pan: .35 }); foe.settle();
    if (k === 'guard') { V.as('foe', () => { S.at(.25, () => { this.foeGuard = true; this.foeHold = N.guardStart(); play('shield', { pan: .35 }); }); S.at(.25 + RIVAL.guard, () => { this.lower(); this.rest(); }); }); return; }
    const [hits, end] = TIMES[this.foeStyle][k], lead = Math.max(.3, RIVAL.reach[k] - hits[0][0]); if (k === 'combo') this.foeCombo = t; if (k === 'special') this.foeGauge = 0;
    V.as('foe', () => { this.stance(lead, k); V.at(lead, () => { V.runeOn = 0; foe.settle(); N[CALL[k]](); hits.forEach(([at, part], i) => V.at(at, () => this.struck(k, part, i === hits.length - 1))); V.at(end + .15, () => this.rest()); }); });
  }
  /** 예고 자세: 몸을 낮추고 물러서며 기운을 모은다. 발밑에 주황 고리가 좁혀 든다. */
  stance(time, k) {
    const { S, V, N } = this, foe = S.foe, big = k === 'special'; V.runeOn = big ? 1.8 : 1.2; foe.play('special', { fade: .14, speed: .42 / time, hold: true }); foe.gust = 1.6;
    V.show(S.warnRing(), time, (q, t, dt) => { const m = S.warnRing(); foe.root.getWorldPosition(m.position).setY(.035); m.scale.setScalar((big ? 2.1 : 1.6) * (1 - .62 * q)); m.material.uniforms.uP.value = Math.min(1, q * 6); foe.slide = -.34 * Math.sin(Math.min(1, q * 1.3) * Math.PI / 2); if (Math.random() < dt * 34) { const c = foe.at('J_Bip_C_Spine'), a = Math.random() * 6.28, r = 1.1; V.sparks.put({ x: c.x + Math.cos(a) * r, y: c.y + Math.random() * 1.2 - .5, z: c.z + Math.sin(a) * r }, { x: -Math.cos(a) * 3, y: 0, z: -Math.sin(a) * 3 }, '#7fdcff', .026, .36, 0, .09); } });
    for (let i = 1; i <= 2; i++) V.at(time * i / 2.4, () => foe.flash(.34, '#ffb070'));
  }
  /** 상대 기술의 한 타가 닿는 순간. 맞는 모습은 기술 코드가 이미 보여 주었고, 여기서는 피해만 센다. */
  struck(k, part, last) {
    if (this.state !== 'fight') return; const S = this.S, n = RIVAL.power[k] * part, leak = RIVAL.leak[k]; this.foeHit = true;
    if (this.guardFrom != null) { this.blocked = this.now; if (!this.foeTold) { this.foeTold = true; this.stats.block++; this.charge(RULE.gaugeBlock); this.say('block', leak); } if (leak) this.wound(n * leak); if (last) this.stir(RIVAL.gain.block); return; }
    if (this.shut()) { if (!this.foeTold) { this.foeTold = true; this.charge(RULE.gaugeBlock); this.say('note', '공격을 쳐냈습니다!'); } return; }
    if (this.move === 'melee' && S.me < this.moveEnd && !this.landed) { this.stopHero(); this.moveEnd = S.me + .3; S.hero.play('hit', { fade: .04, speed: .7 }); }
    if (last) this.stir(RIVAL.gain.hit); this.wound(n);
  }
  stir(n) { this.foeGauge = Math.min(100, this.foeGauge + n); }
  /** 상대의 공격이 들어오는 동안에는 주먹을 쥐고 있는 한 방어가 풀리지 않는다. */
  tickGuard(t) { if (this.guardFrom != null && this.fist != null && this.busyFoe && this.busyFoe !== 'guard') this.guardFrom = Math.max(this.guardFrom, t - RULE.guardMax + .35); super.tickGuard(t); }

  // ── 내 기술이 닿을 때
  lower() { if (!this.foeGuard) return; this.foeGuard = false; this.V.as('foe', () => this.N.guardEnd(this.foeHold)); }
  open(k) {
    if (this.state !== 'fight') return; if (this.foeGuard && /melee|combo|special|lift|counter/.test(k)) { this.breakFoe(RIVAL.stop); this.openTo = this.now + RIVAL.open; play('shatter', { pan: .3 }); this.say('note', '방어를 깼습니다!'); }
    else if (this.busyFoe === 'special' && !this.foeHit) { this.breakFoe(RIVAL.stop); this.say('note', '필살기를 끊었습니다!'); } super.open(k);
  }
  soak(k, n, last, t) { if (last) this.stir(RIVAL.gain.hurt); if (this.foeGuard) { if (last && k !== 'quick') this.deny('방어 자세! 손가락 세 개로 깨세요'); return n * RIVAL.guardLeak; } return n * (t < this.openTo ? 1.3 : 1); }
  crumble() {}
  breakFoe(time) { const S = this.S; if (this.busyFoe) { S.cancel('foe'); this.foeGuard = false; this.N.guardEnd(this.foeHold, true); this.V.rest(); S.foe.base = 'idle'; S.foe.settle(); S.foe.play('idle', { fade: .12 }); this.busyFoe = null; S.foeBusy = false; } this.stunned = Math.max(this.stunned, this.now + time); this.nextFoe = Math.max(this.nextFoe, this.stunned + .8); }

  // ── 끝
  calm() { const S = this.S; S.cancel('foe'); this.foeGuard = false; this.V.rest(); S.foe.base = 'idle'; S.foe.settle(); S.foeBusy = false; this.busyFoe = null; }
  win() { this.calm(); this.state = 'end'; this.dropGuard(true); const { S, M } = this, foe = S.foe; S.as('end', () => { const c = M.chest(); M.impact(c, 4, { scale: 1.2, even: true }); S.slow = 1.1; S.stop = .16; S.dim(.6, 1.2); M.wave(M.feet(foe), 3, '#1650ff', '#d8f6ff', .9); foe.play('death', { fade: .06, hold: true }); play('finisher', { pan: .2 }); }); this.pose('win', 1.6); }
  lose() { this.state = 'end'; const S = this.S, h = S.hero; S.cancel('hit'); this.dropGuard(true); S.cancel('hero'); this.stopHero(); S.as('end', () => { S.slow = 1; h.base = 'idle'; h.play('death', { fade: .06, hold: true }); }); this.cheer(1.5); this.finish('lose', 2.6); }
  over(r) { this.calm(); this.state = 'end'; this.dropGuard(true); if (r === 'win') this.pose('win', .4); else { if (r === 'lose') this.cheer(.3); this.finish(r, .8); } }
  cheer(d) { const S = this.S; S.as('end', () => S.at(d, () => { this.calm(); S.foe.base = 'win'; S.foe.play('win', { fade: .35, hold: true }); this.V.runeOn = .8; })); }
}
