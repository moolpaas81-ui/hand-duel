// 바닥 추적: 카메라 영상 속 바닥 무늬를 기억해 두고, 매 장면에서 그 무늬를 다시 찾아 카메라 위치를 구한다.
// 화면이나 카메라 API에 의존하지 않는다. 바닥은 y=0 평면, 처음 카메라 높이를 1로 둔다.
// 카메라 축: x 오른쪽, y 아래, z 앞. R은 바닥 좌표 → 카메라 좌표(행 우선 3x3), C는 카메라 위치.
export const mul = (a, b) => { const o = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; };
export const tr = a => Float64Array.of(a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]);
export const app = (R, x, y, z) => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
export function expm(x, y, z) { const a = Math.hypot(x, y, z); if (a < 1e-9) return Float64Array.of(1, -z, y, z, 1, -x, -y, x, 1); const s = Math.sin(a) / a, c = (1 - Math.cos(a)) / (a * a); return Float64Array.of(1 - c * (y * y + z * z), c * x * y - s * z, c * x * z + s * y, c * x * y + s * z, 1 - c * (x * x + z * z), c * y * z - s * x, c * x * z - s * y, c * y * z + s * x, 1 - c * (x * x + y * y)); }
export function logm(R) { const c = Math.min(1, Math.max(-1, (R[0] + R[4] + R[8] - 1) / 2)), a = Math.acos(c), k = a < 1e-6 ? .5 : a / (2 * Math.sin(a)); return [(R[7] - R[5]) * k, (R[2] - R[6]) * k, (R[3] - R[1]) * k]; }
/** 카메라 좌표로 본 위쪽 방향에서 처음 자세를 만든다. */
export function levelPose(up) {
  const n = Math.hypot(...up), u = up.map(v => v / n), d = u[2]; let b = [d * u[0], d * u[1], d * u[2] - 1]; const m = Math.hypot(...b) || 1; b = b.map(v => v / m); // b: 바닥의 +z(카메라 쪽)
  const r = [u[1] * b[2] - u[2] * b[1], u[2] * b[0] - u[0] * b[2], u[0] * b[1] - u[1] * b[0]]; return Float64Array.of(r[0], u[0], b[0], r[1], u[1], b[1], r[2], u[2], b[2]);
}
function solve(A, b, n) { // 대칭 양정치 연립방정식
  for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r * n + i]) > Math.abs(A[p * n + i])) p = r; if (Math.abs(A[p * n + i]) < 1e-12) return null; if (p !== i) { for (let c = 0; c < n; c++) [A[i * n + c], A[p * n + c]] = [A[p * n + c], A[i * n + c]];[b[i], b[p]] = [b[p], b[i]]; } for (let r = i + 1; r < n; r++) { const k = A[r * n + i] / A[i * n + i]; for (let c = i; c < n; c++) A[r * n + c] -= k * A[i * n + c]; b[r] -= k * b[i]; } }
  for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i * n + c] * b[c]; b[i] /= A[i * n + i]; } return b;
}
export function pyramid(g, w, h, levels = 4) {
  const out = [{ g, w, h }]; for (let l = 1; l < levels; l++) { const s = out[l - 1], W = s.w >> 1, H = s.h >> 1, d = new Uint8Array(W * H), a = s.g, sw = s.w; for (let y = 0; y < H; y++) for (let x = 0, i = y * W, j = 2 * y * sw; x < W; x++, i++, j += 2) d[i] = (a[j] + a[j + 1] + a[j + sw] + a[j + sw + 1] + 2) >> 2; out.push({ g: d, w: W, h: H }); } return out;
}
export const DEPTH = { prior: .08, w: .3, max: 4e4, free: .7, far: 4 }; // free: 바닥이 아닌 점(가구, 벽)의 처음 깊이 불확실도, far: 그 점의 처음 거리(카메라 높이의 배수)
const HALF = 4, SIDE = HALF * 2 + 1, N = SIDE * SIDE, T = new Float32Array(N), GX = new Float32Array(N), GY = new Float32Array(N), BIG = new Float32Array((SIDE + 2) ** 2);

export class FloorTracker {
  constructor(w, h, f) { this.w = w; this.h = h; this.f = f; this.cx = w / 2; this.cy = h / 2; this.pts = []; this.frames = []; this.state = 'off'; this.n = 0; this.max = 150; }
  project(P, R = this.R, C = this.C) { const [x, y, z] = app(R, P[0] - C[0], P[1] - C[1], P[2] - C[2]); return z > .02 ? [this.f * x / z + this.cx, this.f * y / z + this.cy, z] : null; }
  /** 화면 위 점이 가리키는 바닥 위치. 지평선 위면 null */
  hit(u, v, R = this.R, C = this.C) { const d = app(tr(R), (u - this.cx) / this.f, (v - this.cy) / this.f, 1); if (d[1] > -.08) return null; const k = -C[1] / d[1]; return [C[0] + d[0] * k, 0, C[2] + d[2] * k]; }
  start(g, imu, up, at) {
    this.R = levelPose(imu ? [imu[1], imu[4], imu[7]] : up); this.C = Float64Array.of(0, 1, 0); this.V = Float64Array.of(0, 0, 0); this.W = [0, 0, 0]; this.imu = imu; this.pts = []; this.frames = []; this.pyr = pyramid(g, this.w, this.h); this.state = 'on'; this.good = 0; this.lost = 0; this.usual = this.weak = 0; this.n = 0; this.mask = []; this.focus = this.hit(...(at || [this.cx, this.cy * 1.1])); this.grow(null); return this.pts.length;
  }
  /** 새 장면 하나를 넣는다. imu: 지구(y 위) → 카메라 회전. mask: 손이 가린 네모 [x0,y0,x1,y1]들 */
  push(g, imu, mask, dt = 1 / 30) {
    if (this.state === 'off') return null; this.n++; this.pyr = pyramid(g, this.w, this.h); this.mask = mask || [];
    let R = this.R; if (imu && this.imu) R = mul(mul(imu, tr(this.imu)), this.R); else if (!imu) R = mul(expm(...this.W), this.R);
    const back = { R: this.R, C: this.C }, keep = Math.min(1, dt * 30), pred = R; let C = Float64Array.from(this.C, (v, i) => v + this.V[i] * .8); if (this.lost > 3) C = Float64Array.from(this.C);
    let tries = [[R, C]], best = null; const usual = this.usual || 0; if (!this.lost) tries.push([R, Float64Array.from(this.C)], [R, Float64Array.from(this.C, (v, i) => v + this.V[i] * 1.8)], [R, Float64Array.from(this.C, (v, i) => v + this.V[i] * .8), true]); if (this.lost > 8 && this.frames.length) { const k = this.frames[this.lost % this.frames.length]; tries.push([imu && k.imu ? mul(mul(imu, tr(k.imu)), k.R) : k.R, k.C]); }
    for (const [r, c, firm] of tries) { const o = this.align(r, c, imu ? r : null, imu, firm); if (o && (!best || o.score > best.score)) best = o; if (best && best.ok && best.inliers > Math.max(Math.min(60, best.tried * .5), usual * .75)) break; }
    this.imu = imu;
    if (best?.ok) {
      const d = logm(mul(best.R, tr(back.R))); this.W = d.map(v => v * .8); for (let i = 0; i < 3; i++) this.V[i] = this.lost ? 0 : .5 * this.V[i] + .5 * (best.C[i] - back.C[i]);
      this.R = best.R; this.C = best.C; this.lost = 0; this.good++; this.inliers = best.inliers; this.err = best.err; const weak = best.inliers < usual * .6; this.weak = weak ? (this.weak || 0) + 1 : 0; this.usual = usual ? usual + (best.inliers - usual) * (weak ? .03 : .1) : best.inliers;
      if (!(this.weak && this.weak < 25)) if (best.inliers < 70 && this.n % 3 === 0 || this.n % 12 === 0 || this.view(back) > .35) this.grow(imu);
    } else { this.lost++; this.R = pred; this.V.fill(0); this.W = [0, 0, 0]; this.inliers = best?.inliers || 0; // 무늬를 놓치면 회전만 센서로 따라간다
      const seen = this.pts.reduce((n, p) => n + (p.seen && !(p.weak && p.trust < .3) ? 1 : 0), 0); if (seen < 12 && this.lost % 3 === 0 || this.lost > 45 && this.lost % 30 === 16) { if (this.lost > 45) this.pts = this.pts.filter(p => !p.seen); this.grow(imu); this.anew = (this.anew || 0) + 1; } } // 기억한 무늬가 거의 안 보이거나 오래 놓치면, 지금 보이는 것을 새 기준으로 삼아 그 자리에서부터 다시 고정한다 
    return { R: this.R, C: this.C, ok: this.lost === 0, lost: this.lost, inliers: this.inliers, points: this.pts.length };
  }
  view() { const k = this.frames.at(-1); if (!k) return 1; return Math.hypot(this.C[0] - k.C[0], this.C[1] - k.C[1], this.C[2] - k.C[2]) / this.C[1] + Math.hypot(...logm(mul(this.R, tr(k.R)))); }
  hidden(u, v) { for (const m of this.mask || []) if (u > m[0] && u < m[2] && v > m[1] && v < m[3]) return true; return false; }
  align(R, C, prior, imu, firm) {
    let vis = []; for (const p of this.pts) { const q = this.project(p.P, R, C); p.seen = !!q && q[0] > 6 && q[1] > 6 && q[0] < this.w - 6 && q[1] < this.h - 6 && !this.hidden(q[0], q[1]); if (p.seen) vis.push(p); }
    if (vis.length < 8) return { ok: false, score: 0, inliers: 0 };
    vis.sort(firm ? (a, b) => b.trust + b.info * 1e-3 - a.trust - a.info * 1e-3 : (a, b) => b.trust - a.trust + (this.sparse ? (Math.min(1, b.info / 150) - Math.min(1, a.info / 150)) * .25 : 0)); vis = vis.slice(0, this.max); let out, last;
    for (const [L, count, it] of [[2, 70, 10], [1, 110, 8], [0, this.max, 7]]) {
      const M = []; for (const p of vis.slice(0, count)) { const m = this.match(p, R, C, L, it); if (m) M.push(m); else if (L === 0) p.miss++; }
      if (M.length < 6) { if (L) continue; return { ok: false, score: 0, inliers: M.length }; }
      out = this.pose(M, R, C, prior, imu, L); if (!out) return null; R = out.R; C = out.C;
      if (L === 0) { for (const m of M) { const good = m.e2 < out.cut; m.p.trust += (good ? 1 - m.p.trust : -m.p.trust) * .1; if (good) m.p.miss = Math.max(0, m.p.miss - 1); else m.p.miss++; } out.tried = vis.slice(0, count).reduce((n, p) => n + (p.weak && p.trust < .3 ? 0 : 1), 0); last = M; }
    }
    if (!out) return null; out.score = out.inliers; out.ok = out.inliers >= Math.max(8, out.tried * .22) && C[1] > .15 && C[1] < 6;
    if (out.ok) { for (const m of last) this.lift(m, R, C, out.cut); this.pts = this.pts.filter(p => p.miss < (p.weak && p.trust < .3 ? 5 : 25)); }
    return out;
  }
  /** 기억한 무늬를 지금 시점에서 보일 모양으로 비튼 뒤 영상에서 위치를 찾는다. */
  match(p, R, C, L, iters) {
    const k = p.k, q = this.project(p.P, R, C); if (!q) return null; const e = .02 * q[2], px = this.project([p.P[0] + e, p.P[1], p.P[2]], R, C), pz = this.project([p.P[0], p.P[1], p.P[2] + e], R, C), kx = this.project([p.P[0] + e, p.P[1], p.P[2]], k.R, k.C), kz = this.project([p.P[0], p.P[1], p.P[2] + e], k.R, k.C); if (!px || !pz || !kx || !kz) return null;
    const a = px[0] - q[0], b = pz[0] - q[0], c = px[1] - q[1], d = pz[1] - q[1], det = a * d - b * c; if (Math.abs(det) < 1e-9) return null; const A = kx[0] - p.u, B = kz[0] - p.u, D = kx[1] - p.v, E = kz[1] - p.v;
    const s = 1 << L, m0 = (A * d - B * c) / det * s, m1 = (B * a - A * b) / det * s, m2 = (D * d - E * c) / det * s, m3 = (E * a - D * b) / det * s, sc = Math.sqrt(Math.abs(m0 * m3 - m1 * m2)); if (!(sc > .2 && sc < 14)) return null;
    const Lk = Math.min(3, Math.max(0, Math.round(Math.log2(sc)))), K = k.pyr[Lk], ks = 1 / (1 << Lk), u0 = (p.u + .5) * ks - .5, v0 = (p.v + .5) * ks - .5, S = SIDE + 2;
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) { const X = x - HALF - 1, Y = y - HALF - 1, fx = u0 + (m0 * X + m1 * Y) * ks, fy = v0 + (m2 * X + m3 * Y) * ks, ix = fx | 0, iy = fy | 0; if (fx < 0 || fy < 0 || ix >= K.w - 1 || iy >= K.h - 1) return null; const ax = fx - ix, ay = fy - iy, o = iy * K.w + ix, g = K.g; BIG[i] = (g[o] * (1 - ax) + g[o + 1] * ax) * (1 - ay) + (g[o + K.w] * (1 - ax) + g[o + K.w + 1] * ax) * ay; }
    let mean = 0, h0 = 0, h1 = 0, h2 = 0, va = 0; for (let y = 0, i = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, i++) { const o = (y + 1) * S + x + 1; T[i] = BIG[o]; mean += T[i]; GX[i] = (BIG[o + 1] - BIG[o - 1]) / 2; GY[i] = (BIG[o + S] - BIG[o - S]) / 2; } mean /= N;
    let mx = 0, my = 0; for (let i = 0; i < N; i++) { T[i] -= mean; va += T[i] * T[i]; mx += GX[i]; my += GY[i]; } mx /= N; my /= N; for (let i = 0; i < N; i++) { GX[i] -= mx; GY[i] -= my; h0 += GX[i] * GX[i]; h1 += GX[i] * GY[i]; h2 += GY[i] * GY[i]; } if (va < N * 2) return null;
    const lam = 40, H0 = h0 + lam, H2 = h2 + lam, dt = H0 * H2 - h1 * h1, I = this.pyr[L], is = 1 / s; let u = (q[0] + .5) * is - .5, v = (q[1] + .5) * is - .5; const us = u, vs = v; let err = 0;
    for (let n = 0; n < iters; n++) {
      const ix = Math.floor(u) - HALF, iy = Math.floor(v) - HALF; if (ix < 0 || iy < 0 || ix + SIDE >= I.w || iy + SIDE >= I.h) return null; const ax = u - Math.floor(u), ay = v - Math.floor(v), w0 = (1 - ax) * (1 - ay), w1 = ax * (1 - ay), w2 = (1 - ax) * ay, w3 = ax * ay, g = I.g, W = I.w; let mm = 0, bx = 0, by = 0, vv = 0, tv = 0;
      for (let y = 0, i = 0; y < SIDE; y++) { let o = (iy + y) * W + ix; for (let x = 0; x < SIDE; x++, i++, o++) { const z = g[o] * w0 + g[o + 1] * w1 + g[o + W] * w2 + g[o + W + 1] * w3; mm += z; vv += z * z; tv += z * T[i]; bx += z * GX[i]; by += z * GY[i]; } }
      vv -= mm * mm / N; const gain = Math.min(2.2, Math.max(.45, Math.sqrt((vv + 20) / (va + 20)))); err = vv > 0 ? tv / Math.sqrt(vv * va + 1) : 0; // T와 기울기는 평균이 0이라 밝기 차이는 저절로 빠진다
      let tx = 0, ty = 0; for (let i = 0; i < N; i++) { tx += T[i] * GX[i]; ty += T[i] * GY[i]; } bx = bx / gain - tx; by = by / gain - ty;
      const du = (H2 * bx - h1 * by) / dt, dv = (H0 * by - h1 * bx) / dt; u -= du; v -= dv; if (Math.abs(u - us) > 7 || Math.abs(v - vs) > 7) return null; if (du * du + dv * dv < 4e-4) break;
    }
    if (err < (L ? .6 : .7)) return null; const cap = 1 / (900 + .5 * (h0 + h2)); let ia = h0 * cap, ib = h1 * cap, ic = h2 * cap; if (p.sig > DEPTH.prior) { // 깊이를 아직 잘 모르는 점은, 깊이가 틀려서 생길 수 있는 방향의 어긋남을 믿지 않는다
      const d0 = p.P[0] - k.C[0], d1 = p.P[1] - k.C[1], d2 = p.P[2] - k.C[2], z = this.project([p.P[0] + d0 * .01, p.P[1] + d1 * .01, p.P[2] + d2 * .01], R, C); if (z) { const jx = (z[0] - q[0]) * 100, jy = (z[1] - q[1]) * 100, x = ia * jx + ib * jy, y = ib * jx + ic * jy, n = p.info + jx * x + jy * y; ia -= x * x / n; ib -= x * y / n; ic -= y * y / n; } }
    return { p, u: (u + .5) * s - .5, v: (v + .5) * s - .5, a: ia, b: ib, c: ic, A: h0 * cap, B: h1 * cap, D: h2 * cap, e2: 0 };
  }
  /** 찾은 위치들에 가장 잘 맞는 카메라 자세. 바닥에 있지 않은 점은 어긋나므로 힘을 잃는다. */
  pose(M, R, C, prior, imu, L) {
    const f = this.f, A = new Float64Array(36), b = new Float64Array(6); let cut = 0, inliers = 0, up = null; if (imu) up = [imu[1], imu[4], imu[7]]; const list = new Float64Array(M.length);
    for (let it = 0; it < 9; it++) {
      for (let i = 0; i < M.length; i++) { const m = M[i], q = this.project(m.p.P, R, C); if (!q) { m.e2 = 1e9; continue; } const x = m.u - q[0], y = m.v - q[1]; m.x = x; m.y = y; m.z = q[2]; m.qx = (q[0] - this.cx) / f; m.qy = (q[1] - this.cy) / f; m.e2 = m.a * x * x + 2 * m.b * x * y + m.c * y * y; list[i] = m.e2; }
      const sorted = Float64Array.from(list).sort(), lo = (L ? 1.2 : .7) ** 2; cut = Math.min(lo * 40, Math.max(lo * 2, sorted[M.length * .45 | 0] * 7)); if (it === 0) cut *= 3; A.fill(0); b.fill(0); inliers = 0; let sum = 0;
      for (const m of M) { if (m.e2 >= cut) continue; inliers++; sum += m.e2; const w = (1 - m.e2 / cut) ** 2 * (.3 + m.p.trust), x = m.qx, y = m.qy, z = m.z, J = [-f * x * y, f * (1 + x * x), -f * y, f / z, 0, -f * x / z], K = [-f * (1 + y * y), f * x * y, f * x, 0, f / z, -f * y / z], wa = w * m.a, wb = w * m.b, wc = w * m.c, rx = wa * m.x + wb * m.y, ry = wb * m.x + wc * m.y; for (let i = 0; i < 6; i++) { b[i] += J[i] * rx + K[i] * ry; const p0 = J[i] * wa + K[i] * wb, p1 = J[i] * wb + K[i] * wc; for (let j = 0; j < 6; j++) A[i * 6 + j] += p0 * J[j] + p1 * K[j]; } }
      if (inliers < 5) return { R, C, inliers, cut, ok: false, score: 0 };
      if (prior) { const k = (1 / .006) ** 2 * .5, e = logm(mul(prior, tr(R))); for (let i = 0; i < 3; i++) { A[i * 7] += k; b[i] += k * e[i]; } const kg = (1 / .02) ** 2 * .5, n = [R[1], R[4], R[7]], cr = [n[1] * up[2] - n[2] * up[1], n[2] * up[0] - n[0] * up[2], n[0] * up[1] - n[1] * up[0]]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i * 6 + j] += kg * ((i === j ? 1 : 0) - n[i] * n[j]); b[i] += kg * cr[i]; } }
      for (let i = 0; i < 3; i++) { A[i * 7] += 1; A[(i + 3) * 7] += .02; }
      const d = solve(A, b, 6); if (!d) return null; const dR = expm(d[0], d[1], d[2]), t = app(R, -C[0], -C[1], -C[2]), t2 = app(dR, ...t); R = mul(dR, R); C = Float64Array.from(app(tr(R), -(t2[0] + d[3]), -(t2[1] + d[4]), -(t2[2] + d[5]))); this.sum = sum;
      if (it > 1 && Math.hypot(...d) < 1e-5) break;
    }
    return { R, C, inliers, cut, err: Math.sqrt(this.sum / inliers) };
  }
  /** 점이 바닥보다 솟아 있으면(컵, 책) 움직이면서 생긴 어긋남으로 실제 깊이를 조금씩 고친다. */
  lift(m, R, C, cut) {
    const p = m.p, k = p.k, q = this.project(p.P, R, C); if (!q) return; const x = m.u - q[0], y = m.v - q[1], e2 = m.a * x * x + 2 * m.b * x * y + m.c * y * y; if (e2 > Math.max(cut * 6, 30)) return; const wide = p.sig > .2;
    const d = [p.P[0] - k.C[0], p.P[1] - k.C[1], p.P[2] - k.C[2]], q2 = this.project([p.P[0] + d[0] * .01, p.P[1] + d[1] * .01, p.P[2] + d[2] * .01], R, C); if (!q2) return; const jx = (q2[0] - q[0]) / .01, jy = (q2[1] - q[1]) / .01, jw = jx * m.A + jy * m.B, jv = jx * m.B + jy * m.D, info = (jw * jx + jv * jy) * DEPTH.w, g = (jw * x + jv * y) * DEPTH.w;
    p.info = Math.min(p.info + info, DEPTH.max); let s = Math.max(wide ? -.2 : -.06, Math.min(wide ? .25 : .06, (g - (Math.log(p.s) / p.sig ** 2) * .03) / p.info)); if (p.s * (1 + s) < (wide ? .1 : .3) || p.s * (1 + s) > (wide ? 8 : 1.6)) return; p.s *= 1 + s; p.P = [k.C[0] + d[0] * (1 + s), k.C[1] + d[1] * (1 + s), k.C[2] + d[2] * (1 + s)];
  }
  plain(found) { return found.filter(([e, x, y]) => { if (e < 160) return false; const P = this.hit(x, y); return P && Math.hypot(P[0] - this.C[0], P[2] - this.C[2]) <= 5 * this.C[1] && (!this.focus || Math.hypot(P[0] - this.focus[0], P[2] - this.focus[2]) <= 3.2); }).length; }
  /** 비어 있는 자리의 바닥 무늬를 새로 기억한다. */
  grow(imu) {
    const { w, h } = this, g = this.pyr[0].g, S = 20, cols = Math.ceil(w / S), rows = Math.ceil(h / S), full = new Uint8Array(cols * rows); for (const p of this.pts) { const q = this.project(p.P); if (q && q[0] >= 0 && q[1] >= 0 && q[0] < w && q[1] < h && p.miss < 2) full[(q[1] / S | 0) * cols + (q[0] / S | 0)]++; }
    if (this.pts.length > 330) { // 오래 못 찾은 점부터 버린다. 화면 밖의 점은 돌아올 때 쓰려고 되도록 남긴다.
      this.pts.sort((a, b) => (b.trust - b.miss * .1 - (b.seen ? 0 : .15)) - (a.trust - a.miss * .1 - (a.seen ? 0 : .15))); this.pts.length = 330; }
    const k = { R: this.R, C: this.C, pyr: this.pyr, imu }, back = tr(this.R), found = []; let added = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if (full[r * cols + c] || this.pts.length > 480) continue; let best = 0, bx = 0, by = 0;
      for (let y = Math.max(10, r * S); y < Math.min(h - 10, r * S + S); y += 3) for (let x = Math.max(10, c * S); x < Math.min(w - 10, c * S + S); x += 3) { let a = 0, b = 0, d = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const o = (y + j) * w + x + i, gx = g[o + 1] - g[o - 1], gy = g[o + w] - g[o - w]; a += gx * gx; b += gx * gy; d += gy * gy; } const tr2 = (a + d) / 2, e = tr2 - Math.sqrt(((a - d) / 2) ** 2 + b * b), s = e + .06 * tr2; if (s > best) { best = s; bx = x; by = y; } }
      if (best >= 30 && !this.hidden(bx, by)) found.push([best, bx, by]); }
    // 뚜렷한 무늬부터 쓰고, 모자라면 흐린 무늬도 쓴다. 바닥 밖의 가구나 벽도 깊이를 알아 가며 함께 쓴다.
    if (this.n === 0) this.sparse = (this.firm = this.plain(found)) < 8; if (this.sparse) found.sort((a, b) => b[0] - a[0]); // 바닥 무늬가 거의 없으면 흐린 무늬와 주변 물건까지 쓴다
    const good = this.pts.reduce((n, p) => n + (p.seen && p.miss < 2 && p.sig <= .2 ? 1 : 0), 0) + (this.pts.length ? 0 : found.filter(q => q[0] >= 160).length), enough = Math.max(0, 90 - good), alone = !this.sparse;
    for (const [best, bx, by] of found) { if (this.pts.length > 480) break; if (best < 160 && (alone || added >= enough)) continue;
      let P = this.hit(bx, by), sig = DEPTH.prior; const near = P && this.focus ? Math.hypot(P[0] - this.focus[0], P[2] - this.focus[2]) : 0, far = P ? Math.hypot(P[0] - this.C[0], P[2] - this.C[2]) : 99;
      if (P && far <= 5 * this.C[1] && near <= 3.2) sig += alone ? 0 : .12 * Math.max(0, near - 1.4); else if (alone) continue; else { const d = app(back, (bx - this.cx) / this.f, (by - this.cy) / this.f, 1), n = DEPTH.far / Math.hypot(...d); P = [this.C[0] + d[0] * n, this.C[1] + d[1] * n, this.C[2] + d[2] * n]; sig = DEPTH.free; }
      this.pts.push({ P, k, u: bx, v: by, trust: best < 160 ? .2 : this.n < 5 ? .6 : .3, weak: best < 160, miss: 0, s: 1, sig, info: 1 / sig ** 2 }); added++; }
    if (added) this.frames.push(k); const used = new Set(this.pts.map(p => p.k)); this.frames = this.frames.filter(f => used.has(f)); return added;
  }
}
