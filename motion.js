// 압축해 둔 동작 데이터를 three.js 동작 클립으로 푼다. 만든 방법은 credits.txt에 있다.
import * as T from './lib/three.module.js';
/** 류진이나 세아의 동작을 뼈 방향이 다른 캐릭터로 옮긴다. fit.map: 뼈마다 앞뒤에 곱할 회전과 함께 합칠 어깨뼈. 모델에 없는 뼈(손가락, 옷자락)는 버린다. */
export function borrow(clips, fit) {
  const out = {}, a = new T.Quaternion(), b = new T.Quaternion(), pre = new T.Quaternion(), post = new T.Quaternion();
  for (const [name, c] of Object.entries(clips)) {
    const by = Object.fromEntries(c.tracks.map(k => [k.name, k])), tracks = [];
    for (const [bone, [p, q, up]] of Object.entries(fit.map)) {
      const s = by[bone + '.quaternion'], u = up && by[up + '.quaternion'], v = new Float32Array(s.values.length); pre.fromArray(p); post.fromArray(q);
      for (let i = 0; i < v.length; i += 4) { a.copy(pre); if (u) a.multiply(b.fromArray(u.values, i)); a.multiply(b.fromArray(s.values, i)).multiply(post).toArray(v, i); }
      tracks.push(new T.QuaternionKeyframeTrack(s.name, s.times, v));
    }
    const h = c.tracks.find(k => k.name.endsWith('.position')); tracks.push(new T.VectorKeyframeTrack(h.name, h.times, h.values.map((x, i) => fit.to[i % 3] + (x - fit.from[i % 3]) * fit.scale))); out[name] = new T.AnimationClip(name, c.duration, tracks);
  }
  return out;
}
export function clipsOf(meta, buf, who) {
  const m = meta[who], nb = m.bones.length, out = {};
  for (const [name, c] of Object.entries(m.clips)) {
    const q = new Int16Array(buf, c.o, c.n * nb * 4), h = new Int16Array(buf, c.o + c.n * nb * 8, c.n * 3), t = Float32Array.from({ length: c.n }, (_, i) => i / c.fps), tracks = [];
    for (let b = 0; b < nb; b++) { const v = new Float32Array(c.n * 4); for (let f = 0; f < c.n; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = q[(f * nb + b) * 4 + k] / 32767; tracks.push(new T.QuaternionKeyframeTrack(m.bones[b] + '.quaternion', t, v)); }
    tracks.push(new T.VectorKeyframeTrack(m.bones[0] + '.position', t, Float32Array.from(h, x => x / 8000))); out[name] = new T.AnimationClip(name, c.dur, tracks);
  }
  return out;
}
