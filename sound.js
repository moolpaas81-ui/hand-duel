// Opus를 풀지 못하는 브라우저(옛 아이폰)는 같은 소리의 mp3 묶음을 받는다.
// 소리: CC0(저작권 없음) 녹음 음원을 겹쳐 만들었다(제작: make_sounds.py, 원본 목록: credits.txt). 끄기 상태는 이 브라우저에 기억한다.
let ctx, master, music, room, bufs = {}, kinds = {}, song, loading, off = false, last = {}, turn = {}, level = 0; try { off = localStorage.getItem('mute') === '1'; } catch {}
/** 사용자가 단추를 누른 순간에 불러야 소리가 켜진다. */
export function wakeSound() {
  try { if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -9; comp.ratio.value = 6; comp.attack.value = .004; comp.release.value = .16; master = ctx.createGain(); master.gain.value = off ? 0 : 1; music = ctx.createGain(); music.gain.value = 0; music.connect(master); master.connect(comp).connect(ctx.destination); } ctx.resume(); } catch { return Promise.resolve(); }
  const get = n => fetch(new URL(`snd/${n}.json`, import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }), bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
  return loading ||= get('sounds').then(async j => { try { await ctx.decodeAudioData(bytes(j.tick || Object.values(j).find(v => typeof v === 'string'))); return j; } catch { return get('sounds-mp3'); } }).then(async j => { bufs.loop = j._loop; delete j._loop; await Promise.all(Object.entries(j).map(async ([k, s]) => { bufs[k] = await ctx.decodeAudioData(bytes(s)); const m = /^(.+)_\d+$/.exec(k); if (m) (kinds[m[1]] ||= []).push(k); })); }).catch(e => { loading = null; console.warn('소리를 받지 못함', e); });
}
/** 같은 소리가 여러 벌 있으면 직전과 다른 것을 고른다. pan: -1 왼쪽 ~ 1 오른쪽 */
export function play(name, { gain = 1, pan = 0, rate = 1 } = {}) {
  if (!ctx || off || ctx.state !== 'running') return; const now = ctx.currentTime; if (now - (last[name] ?? -9) < .05) return; last[name] = now;
  const set = kinds[name]; let key = name; if (set) { let i = Math.random() * set.length | 0; if (set[i] === turn[name]) i = (i + 1) % set.length; key = turn[name] = set[i]; } if (!bufs[key]) return;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs[key]; s.playbackRate.value = rate * (.95 + Math.random() * .10); g.gain.value = gain; let end = g; if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = pan * .7; g.connect(end); } s.connect(g); end.connect(master); s.start();
}
/** 큰 타격 순간 배경음을 눌러 타격음이 앞으로 나오게 한다. */
export function duck() { if (!ctx || !song) return; const t = ctx.currentTime, g = music.gain; g.cancelScheduledValues(t); g.setTargetAtTime(level * .3, t, .015); g.setTargetAtTime(level, t + .28, .35); }
export function bgm(on, v = .42) {
  if (!ctx || !bufs.bgm) return; const t = ctx.currentTime; if (on && !song) { song = ctx.createBufferSource(); song.buffer = bufs.bgm; song.loop = true; song.loopStart = .1; song.loopEnd = .1 + bufs.loop; song.connect(music); song.start(); }
  level = on ? v : 0; music.gain.cancelScheduledValues(t); music.gain.setTargetAtTime(level, t, .35); if (!on && song) { song.stop(t + 1.6); song = null; }
}
export const muted = () => off;
export function mute(v) { off = v; try { localStorage.setItem('mute', v ? '1' : '0'); } catch {} if (master) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, .02); }
export const rest = v => { if (ctx) v ? ctx.suspend() : ctx.resume(); };
