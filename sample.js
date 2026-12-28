// 그림으로 그린 손. 손 인식이 제대로 되는 기기인지 시작할 때 시험하는 데 쓴다.
const JOINTS = [[.50, .93], [.37, .85], [.27, .74], [.20, .64], [.14, .56], [.38, .55], [.35, .40], [.335, .31], [.325, .22], [.49, .53], [.49, .36], [.49, .26], [.49, .165], [.59, .55], [.615, .40], [.625, .305], [.635, .215], [.68, .60], [.73, .49], [.755, .42], [.78, .35]];
/** 손을 그린다. x, y: 가운데, size: 그림 크기(화소) */
function drawHand(g, x, y, size) {
  const p = JOINTS.map(([a, b]) => [x + (a - .5) * size, y + (b - .55) * size]), line = (ids, w, color) => { g.strokeStyle = color; g.lineWidth = w * size; g.lineCap = g.lineJoin = 'round'; g.beginPath(); ids.forEach((i, k) => g[k ? 'lineTo' : 'moveTo'](...p[i])); g.stroke(); };
  g.fillStyle = '#c9cdd1'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  for (const [grow, color] of [[.012, '#a8694c'], [0, '#e0a684']]) {
    g.fillStyle = color; g.strokeStyle = color; g.lineJoin = 'round'; g.lineWidth = (.085 + grow) * size; g.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, k) => g[k ? 'lineTo' : 'moveTo'](...p[i])); g.closePath(); g.fill(); g.stroke(); line([0, 0], .17 + grow, color); g.lineCap = 'butt'; g.strokeStyle = color; g.lineWidth = (.19 + grow) * size; g.beginPath(); g.moveTo(...p[0]); g.lineTo(p[0][0] + size * .02, p[0][1] + size * .6); g.stroke();
    line([1, 2, 3, 4], .085 + grow, color); line([5, 6, 7, 8], .075 + grow, color); line([9, 10, 11, 12], .08 + grow, color); line([13, 14, 15, 16], .075 + grow, color); line([17, 18, 19, 20], .062 + grow, color);
  }
  for (const f of [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]]) { line([f[1], f[3]], .028, '#ecbb9c'); for (const i of [f[1], f[2]]) { const [a, b] = [p[i], p[f[3]]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l * size * .028, -(b[0] - a[0]) / l * size * .028]; g.strokeStyle = '#b67a5b'; g.lineWidth = size * .006; g.beginPath(); g.moveTo(a[0] - n[0], a[1] - n[1]); g.lineTo(a[0] + n[0], a[1] + n[1]); g.stroke(); } }
  g.strokeStyle = '#b67a5b'; g.lineWidth = size * .008; for (const c of [[.36, .64, .47, .66, .60, .61], [.37, .67, .50, .72, .62, .72], [.40, .62, .46, .74, .43, .88]]) { const q = c.map((v, i) => i % 2 ? y + (v - .55) * size : x + (v - .5) * size); g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo(q[2], q[3], q[4], q[5]); g.stroke(); }
  return p;
}
