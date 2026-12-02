/* Fener 3D — İÇ MEKÂN modülü (F.IcMekan)
 * Lojmanın içi: ana oda (soba, tabure, telsiz masası, pencere, mutfak köşesi, dış kapı + yağmurlu eşik),
 * Rıza'nın odası (harita, dolap, oyma ceviz sandık + tahta + zarf, yatak), arka oda kapısı.
 * Ayrı bir set olarak dünyada (300, 0, 0) noktasında durur. three.js r128, global THREE.
 *
 * API (ARAYUZ2.md) + ek:
 *   ic.zemin(x, z) -> 0 | null   yürünebilir taban (dünya koordinatı). Duvarlardan 0.22 m, eşyalardan ~0.18 m pay.
 *       Odalar YALNIZ kapı açıklıklarından birbirine bağlanır:
 *       - ana oda her zaman; Rıza'nın odası + geçit yalnız 'riza' kapısı açıkken (açılma animasyonu %60'ı geçince);
 *       - arka oda: 'arka' kapısı açıkken kapının hemen içinde dar bir şerit (x 302.22..302.72, z -3.5..-2.53);
 *         karakter oraya girip karanlıkta kaybolabilir. Kapı kapanınca şerit yeniden null olur.
 *       - dış kapının ötesi (eşik/veranda) hiçbir zaman yürünebilir değildir.
 *   ic.kapiNoktalari(ad) -> { ic:{x,y,z}, dis:{x,y,z}, merkez:{x,y,z}, genislik, yon, acik }   (ad: 'dis' | 'riza' | 'arka')
 *       Kapı orta çizgisinin iki yanında, açıklığın ortasından dik geçen doğru üzerinde 0.45 m'deki iki nokta.
 *       'ic' her zaman ana odada (yürünebilir). 'dis': 'riza' için Rıza'nın odası (kapı açıkken yürünebilir),
 *       'arka' için arka oda şeridi (kapı açıkken yürünebilir), 'dis' için veranda (yürünebilir DEĞİL; ziyaretçiler
 *       kapiDis1/kapiDis2'den buraya düz yürür). Yol bulma: hedef başka bir odadaysa ic -> dis (ya da tersi) düz
 *       geçilir; duvarın içinden asla düz çizgi çekilmez. genislik = kanat hariç net açıklık (m), yon = ic'den dis'e bakış açısı.
 */
(function () {
  'use strict';
  var F = window.F = window.F || {};
  var T = THREE;
  var PI = Math.PI, TAU = PI * 2;
  var OX = 300; // dünya x kaydırması

  /* ---------------- yardımcılar ---------------- */
  function hash2(ix, iz) {
    var h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }
  function vn(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function rnd(seed) { var s = seed | 0; return function () { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6D2B79F5 | 0; s = Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function kanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  var _e = new T.Euler(), _q = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3();
  function MX(x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _v.set(x, y, z);
    if (sx === undefined) sx = 1; if (sy === undefined) sy = sx; if (sz === undefined) sz = sx;
    _s.set(sx, sy, sz);
    return new T.Matrix4().compose(_v, _q, _s);
  }

  /* statik geometri birleştirici (malzeme başına tek çizim çağrısı) */
  function Birlestir() { this.p = []; }
  Birlestir.prototype.ekle = function (geo, m, renk, opt) {
    opt = opt || {};
    var g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    if (opt.duz || !g.attributes.normal) { if (g.attributes.normal) g.deleteAttribute('normal'); g.computeVertexNormals(); }
    var n = g.attributes.position.count, c = new Float32Array(n * 3), pos = g.attributes.position.array, nor = g.attributes.normal.array, col = new T.Color();
    for (var i = 0; i < n; i++) {
      if (typeof renk === 'function') renk(col, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
      else col.set(renk);
      c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
    }
    if (opt.uv) {
      var uv = new Float32Array(n * 2), s = opt.uv;
      for (i = 0; i < n; i++) {
        var ax = Math.abs(nor[i * 3]), ay = Math.abs(nor[i * 3 + 1]), az = Math.abs(nor[i * 3 + 2]), X = pos[i * 3], Y = pos[i * 3 + 1], Z = pos[i * 3 + 2], u, v;
        if (ay > ax && ay > az) { u = X; v = Z; } else if (ax > az) { u = Z; v = Y; } else { u = X; v = Y; }
        uv[i * 2] = u * s; uv[i * 2 + 1] = v * s;
      }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    }
    if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new T.BufferAttribute(c, 3));
    this.p.push(g);
  };
  Birlestir.prototype.mesh = function (mat) {
    var tot = 0, i;
    for (i = 0; i < this.p.length; i++) tot += this.p[i].attributes.position.count;
    var P = new Float32Array(tot * 3), N = new Float32Array(tot * 3), C = new Float32Array(tot * 3), U = new Float32Array(tot * 2), o = 0;
    for (i = 0; i < this.p.length; i++) {
      var g = this.p[i], n = g.attributes.position.count;
      P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); U.set(g.attributes.uv.array, o * 2);
      o += n; g.dispose();
    }
    var bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(P, 3)); bg.setAttribute('normal', new T.BufferAttribute(N, 3));
    bg.setAttribute('color', new T.BufferAttribute(C, 3)); bg.setAttribute('uv', new T.BufferAttribute(U, 2));
    bg.computeBoundingSphere(); this.p = [];
    return new T.Mesh(bg, mat);
  };

  /* tek yüzlü dörtgen: normal 'n' yönüne bakar */
  function dortgen(a, b, c, d, n) {
    var g = new T.BufferGeometry(), P = [a, b, c, a, c, d];
    var e1 = new T.Vector3().subVectors(b, a), e2 = new T.Vector3().subVectors(c, a), fn = e1.cross(e2);
    if (fn.dot(n) < 0) P = [a, c, b, a, d, c];
    var arr = []; P.forEach(function (p) { arr.push(p.x, p.y, p.z); });
    var nn = []; for (var i = 0; i < 6; i++) nn.push(n.x, n.y, n.z);
    g.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3));
    return g;
  }
  /* boşluklu duvar: (x0,z0)->(x1,z1), yükseklik h, içe bakan normal n, delikler [[u0,u1,v0,v1],...] */
  function duvar(B, x0, z0, x1, z1, h, n, delikler, renk, uvs) {
    var L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    var us = [0, L], vs = [0, h], adim = (renk && renk.izgara) || 0;
    (delikler || []).forEach(function (d) { us.push(d[0], d[1]); vs.push(d[2], d[3]); });
    if (adim) { // köşe-başı renk değişimi (rutubet, is, köşe gölgesi) için seyrek ızgara
      for (var uu = adim; uu < L - 0.05; uu += adim) us.push(+uu.toFixed(3));
      [0.12, 0.45, 1.0, 1.6, 2.15].forEach(function (vv) { if (vv < h - 0.05) vs.push(vv); });
    }
    us = us.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
    vs = vs.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
    var nv = new T.Vector3(n[0], 0, n[1]);
    for (var i = 0; i < us.length - 1; i++) for (var j = 0; j < vs.length - 1; j++) {
      var um = (us[i] + us[i + 1]) / 2, vm = (vs[j] + vs[j + 1]) / 2, ic = false;
      (delikler || []).forEach(function (d) { if (um > d[0] && um < d[1] && vm > d[2] && vm < d[3]) ic = true; });
      if (ic) continue;
      var p = function (u, v) { return new T.Vector3(x0 + dx * u, v, z0 + dz * u); };
      B.ekle(dortgen(p(us[i], vs[j]), p(us[i + 1], vs[j]), p(us[i + 1], vs[j + 1]), p(us[i], vs[j + 1]), nv), null, renk, { uv: uvs || 0.2 });
    }
  }
  function zeminDortgen(B, x0, z0, x1, z1, y, asagi, renk, uvs) {
    var n = new T.Vector3(0, asagi ? -1 : 1, 0);
    B.ekle(dortgen(new T.Vector3(x0, y, z0), new T.Vector3(x1, y, z0), new T.Vector3(x1, y, z1), new T.Vector3(x0, y, z1), n), null, renk, { uv: uvs || 0.5 });
  }

  /* ---------------- dokular ---------------- */
  function sivaDoku() { // 1024² ≈ 5 m'de bir tekrar; düşük frekanslı lekeler + ince çatlaklar, taş yaması yok
    var N = 1024, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(31), img = ctx.createImageData(N, N);
    function pv(x, y, P) { // döşenebilir değer gürültüsü (periyot P hücre)
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      function h(a, b) { return hash2(((a % P) + P) % P, ((b % P) + P) % P); }
      var a = h(ix, iy), b = h(ix + 1, iy), cc = h(ix, iy + 1), d = h(ix + 1, iy + 1);
      return a + (b - a) * ux + (cc - a) * uy + (a - b - cc + d) * ux * uy;
    }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var n = pv(x / 128, y / 128, 8) * 0.45 + pv(x / 43 + 7, y / 43, 24) * 0.3 + pv(x / 11, y / 11 + 3, 93) * 0.25;
      var v = 0.74 + (n - 0.5) * 0.34 + (hash2(x, y) - 0.5) * 0.045;
      var k = (y * N + x) * 4; img.data[k] = v * 198; img.data[k + 1] = v * 202; img.data[k + 2] = v * 192; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    for (var i = 0; i < 70; i++) { // sarımsı rutubet/el lekeleri (döşenebilir)
      var ex = R() * N, ey = R() * N, rx = 20 + R() * 70, ry = 30 + R() * 90, a = R() * 0.1;
      for (var ox = -N; ox <= N; ox += N) for (var oy = -N; oy <= N; oy += N) { ctx.fillStyle = 'rgba(70,58,34,' + a + ')'; ctx.beginPath(); ctx.ellipse(ex + ox, ey + oy, rx, ry, R() * 3, 0, TAU); ctx.fill(); }
    }
    for (i = 0; i < 36; i++) { // kılcal çatlaklar
      ctx.strokeStyle = 'rgba(34,32,28,' + (0.2 + R() * 0.25) + ')'; ctx.lineWidth = 0.8 + R() * 0.8; ctx.beginPath();
      var x0 = R() * N, y0 = R() * N; ctx.moveTo(x0, y0);
      for (var kk = 0; kk < 6; kk++) { x0 += (R() - 0.5) * 40; y0 += R() * 34; ctx.lineTo(x0, y0); if (R() < 0.3) { ctx.moveTo(x0, y0); } }
      ctx.stroke();
    }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function tasYamaDoku() { // 2×2 atlas: dökülmüş sıva altından görünen taş; kenarlar alfa ile kırık
    var N = 512, H = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(57);
    ctx.clearRect(0, 0, N, N);
    for (var q = 0; q < 4; q++) {
      var ox = (q % 2) * H, oy = (q >> 1) * H, cx = ox + H / 2, cy = oy + H / 2;
      // kırık sıva kenarı: düzensiz çokgen
      var pts = [], M = 22;
      for (var i = 0; i < M; i++) { var a = i / M * TAU, r = H * (0.3 + R() * 0.12 + 0.07 * Math.sin(a * 2 + q * 1.7) + 0.04 * Math.sin(a * 5 + q)); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * (0.8 + q * 0.05)]); }
      // kenar çevresinde yarı kopmuş sıva halkası (yumuşak geçiş)
      ctx.fillStyle = 'rgba(150,148,136,0.55)'; ctx.beginPath(); pts.forEach(function (p, i) { var x = cx + (p[0] - cx) * 1.1, y = cy + (p[1] - cy) * 1.1; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.clip();
      ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.clip();
      ctx.fillStyle = '#48443b'; ctx.fillRect(ox, oy, H, H); // harç
      var rowY = oy - R() * 20;
      while (rowY < oy + H) { // yatay sıralı moloz taş: düzensiz çokgenler
        var rh = 22 + R() * 16, x = ox - R() * 30;
        while (x < ox + H) {
          var w = 28 + R() * 30, g = 100 + R() * 42 | 0, tt = R() * 14 | 0, sx = x + 2, sy = rowY + 2 + R() * 4, ex = x + w - 3, ey = rowY + rh - 2;
          ctx.fillStyle = 'rgb(' + (g + tt) + ',' + (g - 1) + ',' + (g - 9 - tt) + ')';
          ctx.beginPath(); ctx.moveTo(sx + R() * 8, sy); ctx.lineTo(ex - R() * 8, sy + R() * 4); ctx.lineTo(ex, (sy + ey) / 2 + (R() - 0.5) * 8); ctx.lineTo(ex - R() * 10, ey); ctx.lineTo(sx + R() * 10, ey - R() * 3); ctx.lineTo(sx, (sy + ey) / 2 + (R() - 0.5) * 8); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,245,225,0.07)'; ctx.fillRect(sx + 6, sy + 3, w * 0.5, 5);
          ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(sx + 4, ey - 6, w * 0.7, 4);
          x += w;
        }
        rowY += rh;
      }
      ctx.restore();
      // kırık sıva kenarı: ince açık çizgi + iç gölge
      ctx.strokeStyle = 'rgba(190,188,174,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.stroke();
      ctx.strokeStyle = 'rgba(25,22,18,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    var t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  function tahtaDoku(koyu) {
    var N = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(koyu ? 5 : 8);
    var rows = 8, rh = N / rows;
    for (var r = 0; r < rows; r++) {
      var l = 0.7 + R() * 0.35, br = koyu ? 0.65 : 1;
      ctx.fillStyle = 'rgb(' + (120 * l * br | 0) + ',' + (84 * l * br | 0) + ',' + (56 * l * br | 0) + ')';
      ctx.fillRect(0, r * rh, N, rh);
      for (var g = 0; g < 14; g++) {
        ctx.strokeStyle = 'rgba(40,24,12,' + (0.12 + R() * 0.2) + ')'; ctx.lineWidth = 1;
        var y = r * rh + R() * rh; ctx.beginPath(); ctx.moveTo(0, y);
        for (var x = 0; x <= N; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.05 + g) * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(15,8,4,0.85)'; ctx.fillRect(0, r * rh, N, 2);
      var cut = R() * N; ctx.fillRect(cut, r * rh, 2, rh);
      ctx.fillStyle = 'rgba(30,18,8,0.6)'; ctx.beginPath(); ctx.ellipse(R() * N, r * rh + rh / 2, 4, 2.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(20,20,20,0.8)'; ctx.fillRect(cut - 6, r * rh + 5, 2, 2); ctx.fillRect(cut - 6, r * rh + rh - 7, 2, 2);
    }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function haritaDoku() {
    var W = 512, H = 360, c = kanvas(W, H), ctx = c.getContext('2d'), R = rnd(1962);
    var g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 320);
    g.addColorStop(0, '#e4d6a8'); g.addColorStop(1, '#a8925e'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    function kara(pts, renk) { ctx.fillStyle = renk || '#c9b67e'; ctx.strokeStyle = '#5b4a2a'; ctx.lineWidth = 1.5; ctx.beginPath(); pts.forEach(function (p, i) { var x = p[0] * W + (R() - 0.5) * 4, y = p[1] * H + (R() - 0.5) * 4; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    // Yunanistan (batı), Anadolu (doğu), Girit (güney) — kaba
    kara([[0, 0.05], [0.42, 0.05], [0.4, 0.15], [0.3, 0.22], [0.34, 0.3], [0.27, 0.36], [0.3, 0.45], [0.22, 0.5], [0.28, 0.6], [0.2, 0.68], [0.24, 0.75], [0.12, 0.78], [0.08, 0.66], [0, 0.6]]);
    kara([[0.55, 0], [1, 0], [1, 0.85], [0.86, 0.82], [0.78, 0.72], [0.74, 0.62], [0.68, 0.58], [0.72, 0.5], [0.65, 0.44], [0.7, 0.36], [0.63, 0.3], [0.66, 0.22], [0.58, 0.16], [0.6, 0.08]]);
    kara([[0.3, 0.88], [0.52, 0.86], [0.6, 0.9], [0.45, 0.93], [0.3, 0.92]]);
    for (var i = 0; i < 26; i++) { var x = 0.35 + R() * 0.3, y = 0.2 + R() * 0.6; kara([[x, y], [x + 0.02, y - 0.01], [x + 0.03, y + 0.015], [x + 0.005, y + 0.02]]); }
    ctx.strokeStyle = 'rgba(80,60,30,0.35)'; ctx.lineWidth = 1;
    for (i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(i * W / 6, 0); ctx.lineTo(i * W / 6, H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * H / 6); ctx.lineTo(W, i * H / 6); ctx.stroke(); }
    ctx.strokeStyle = '#2a2420'; ctx.lineWidth = 2.5;
    [[0.42, 0.3], [0.5, 0.42], [0.46, 0.55], [0.56, 0.62], [0.38, 0.7], [0.62, 0.35], [0.33, 0.48]].forEach(function (p) { var x = p[0] * W, y = p[1] * H; ctx.beginPath(); ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y + 7); ctx.moveTo(x + 7, y - 7); ctx.lineTo(x - 7, y + 7); ctx.stroke(); });
    ctx.strokeStyle = '#4a3a20'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, W - 12, H - 12);
    for (i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(90,60,20,' + R() * 0.15 + ')'; ctx.beginPath(); ctx.arc(R() * W, R() * H, 4 + R() * 26, 0, TAU); ctx.fill(); }
    return new T.CanvasTexture(c);
  }
  function disDoku(fener) { // fırtınalı gece manzarası (kapı ve pencereden)
    var W = 512, H = 256, c = kanvas(W, H), ctx = c.getContext('2d'), R = rnd(fener ? 3 : 4);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0c1a1e'); g.addColorStop(0.55, '#24464c'); g.addColorStop(0.62, '#2d5257'); g.addColorStop(0.64, '#0e2226'); g.addColorStop(1, '#06100f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(' + (R() < 0.5 ? '10,25,28' : '70,100,104') + ',' + (0.15 + R() * 0.25) + ')'; ctx.beginPath(); ctx.ellipse(R() * W, R() * H * 0.5, 40 + R() * 90, 8 + R() * 18, 0, 0, TAU); ctx.fill(); }
    for (i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(150,180,180,' + R() * 0.25 + ')'; ctx.fillRect(R() * W, H * 0.64 + R() * H * 0.3, 10 + R() * 30, 1.5); }
    if (fener) {
      var fx = W * 0.62, fy = H * 0.63;
      var bg = ctx.createLinearGradient(fx, 0, fx - 250, 0); bg.addColorStop(0, 'rgba(255,210,140,0.5)'); bg.addColorStop(1, 'rgba(255,210,140,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(fx, fy - 58); ctx.lineTo(fx - 260, fy - 80); ctx.lineTo(fx - 260, fy - 50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#081214'; ctx.beginPath(); ctx.moveTo(fx - 7, fy); ctx.lineTo(fx - 4.5, fy - 52); ctx.lineTo(fx + 4.5, fy - 52); ctx.lineTo(fx + 7, fy); ctx.fill();
      ctx.fillRect(fx - 6, fy - 55, 12, 3); ctx.fillRect(fx - 3.5, fy - 62, 7, 7);
      var lg = ctx.createRadialGradient(fx, fy - 58, 0, fx, fy - 58, 22); lg.addColorStop(0, 'rgba(255,230,170,1)'); lg.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = lg; ctx.fillRect(fx - 22, fy - 80, 44, 44);
      ctx.fillStyle = '#0a1614'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, fy + 6); ctx.quadraticCurveTo(W * 0.4, fy - 6, W * 0.75, fy + 4); ctx.lineTo(W, fy + 10); ctx.lineTo(W, H); ctx.fill();
    }
    var t = new T.CanvasTexture(c); return t;
  }
  function parilti() {
    var c = kanvas(64, 64), ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,200,120,0.55)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  }

  /* ---------------- yerleşim (yerel koordinat; dünya x = 300 + x) ---------------- */
  var ANA = { x0: -3.5, x1: 3.5, z0: -2.75, z1: 2.75, h: 2.6 };
  var RIZA = { x0: -6.9, x1: -3.65, z0: -0.9, z1: 2.75, h: 2.5 };
  var KAPI = {
    dis: { x0: 0.3, x1: 1.3, h: 2.05 },          // güney duvar z = 2.75
    riza: { z0: 0.45, z1: 1.35, h: 2.0 },          // batı duvar x = -3.5
    arka: { x0: 2.0, x1: 2.9, h: 2.0 }             // kuzey duvar z = -2.75
  };
  var PEN = { z0: 0.85, z1: 1.65, y0: 0.95, y1: 1.75 }; // doğu duvar
  var WPEN = { z0: -1.85, z1: -1.15, y0: 1.0, y1: 1.68 }; // 3. perde: batı duvarında mutfak penceresi (koya bakar)
  var RPEN = { x0: -5.55, x1: -4.95, y0: 1.0, y1: 1.65 }; // Rıza güney duvar
  var SOBA = { x: 0.6, z: -2.3 };
  var BORU = { y0: 1.04, y1: 1.7 }; // 3. perde: koparılabilir boru bölümü
  var TABURE = { x: -0.3, z: -1.4 };
  var MASA = { x0: 2.85, x1: 3.5, z0: -1.65, z1: -0.35, h: 0.76 };
  var SANDIK = { x: -4.6, z: -0.6, w: 1.05, d: 0.5, h: 0.55 };
  /* 2. perde ekleri (ARAYUZ3): arka oda artık küçük, gerçek bir oda; ikinci tabure, bank, kahve köşesi */
  var ARKA = { x0: 1.3, x1: 3.5, z0: -4.75, z1: -2.75, h: 2.3 };       // arka oda (≈ 2.2 × 2.0 m)
  var KARYOLA = { x0: 1.45, x1: 3.3, z0: -4.72, z1: -3.97, y: 0.4 };    // kuzey duvarı boyunca portatif karyola
  var KASA2 = { x: 3.15, z: -3.55, w: 0.5, d: 0.45, h: 0.42 };           // arka odada sandık/kasa
  var TABURE2 = { x: 1.1, z: -2.12 };                                     // sobanın doğusunda ikinci tabure (merkezi boruya yatayda ≈ 0.62 m, sağ omuzdan ≈ 0.45 m)
  var BANK = { x0: -3.25, x1: -2.05, z0: 2.37, z1: 2.75, h: 0.45 };      // güney duvarı önünde bank

  /* yürünemez dikdörtgenler (yerel) */
  var MARJ = 0.22;
  var ENGEL = [
    [SOBA.x - 0.36, SOBA.z - 0.5, SOBA.x + 0.36, SOBA.z + 0.32],   // soba
    [MASA.x0, MASA.z0, MASA.x1, MASA.z1],                          // telsiz masası
    [-3.5, -2.75, -1.7, -2.18],                                     // mutfak tezgâhı
    [-1.95, 0.32, -0.85, 1.08],                                     // masa
    [-1.68, 1.2, -1.12, 1.68], [-2.62, 0.45, -2.12, 0.95],          // sandalyeler
    [TABURE.x - 0.2, TABURE.z - 0.2, TABURE.x + 0.2, TABURE.z + 0.2], // tabure
    [1.0, -2.75, 1.5, -2.35],                                       // odun sepeti
    [-6.9, -0.9, -5.75, -0.05],                                     // dolap (+ aralık duran sağ kanat)
    [SANDIK.x - 0.55, -0.9, SANDIK.x + 0.55, SANDIK.z + 0.28],      // sandık
    [-6.9, 0.72, -5.92, 2.75],                                      // yatak
    [-4.6, 2.08, -3.85, 2.75],                                      // Rıza masası
    [-5.65, 2.28, -5.3, 2.75],                                      // Rıza'nın çizmeleri
    [TABURE2.x - 0.2, TABURE2.z - 0.2, TABURE2.x + 0.2, TABURE2.z + 0.2], // ikinci tabure
    [BANK.x0, BANK.z0, BANK.x1, BANK.z1],                           // bank
    [KARYOLA.x0, KARYOLA.z0, KARYOLA.x1, KARYOLA.z1],               // arka oda: karyola
    [KASA2.x - KASA2.w / 2, KASA2.z - KASA2.d / 2, KASA2.x + KASA2.w / 2, KASA2.z + KASA2.d / 2] // arka oda: kasa
  ];
  /* arka oda: kapı açıkken kapının hemen içindeki dar yürünebilir şerit (karakter girip karanlıkta kaybolur).
     Açık kanat x ≈ 2.0..2.07'de içeri (−z) döner; şerit onun dışında kalır. */
  var ARKA_SERIT = { x0: 2.22, x1: 2.72, z0: -3.5 };

  function create(opts) {
    var scene = opts.scene, renderer = opts.renderer, camera = opts.camera;
    var root = new T.Group(); root.name = 'icmekan'; root.position.set(OX, 0, 0); root.visible = false; scene.add(root);
    var ic = { root: root };
    var aktif = false;

    /* malzemeler */
    var sivaTex = sivaDoku(), tahtaTex = tahtaDoku(false), tavanTex = tahtaDoku(true);
    var matSiva = new T.MeshLambertMaterial({ vertexColors: true, map: sivaTex });
    var matTahta = new T.MeshLambertMaterial({ vertexColors: true, map: tahtaTex });
    var matTavan = new T.MeshLambertMaterial({ vertexColors: true, map: tavanTex });
    var matVC = new T.MeshLambertMaterial({ vertexColors: true });
    var matIsik = new T.MeshBasicMaterial({ vertexColors: true });
    var glowTex = parilti();

    var BS = new Birlestir(), BF = new Birlestir(), BC = new Birlestir(), BB = new Birlestir(), BI = new Birlestir(), BW = new Birlestir();
    var sivaRenk = function (col, X, Y, Z) {
      var rz = X < ANA.x0 - 0.05, o = rz ? RIZA : ANA;
      var kose = Math.max(Math.min(Math.abs(X - o.x0), Math.abs(X - o.x1)), Math.min(Math.abs(Z - o.z0), Math.abs(Z - o.z1)));
      var k = 0.8 + 0.2 * sstep(0.0, 1.0, Y);                        // dipte rutubet
      k *= 0.82 + 0.18 * sstep(0.0, 0.7, kose);                       // köşe gölgesi
      k *= 1 - 0.12 * sstep(o.h - 0.5, o.h, Y);                       // tavan altı is
      var lek = vn(X * 0.9 + Z * 0.7 + 11, Y * 1.3); k *= 0.9 + 0.2 * lek;
      if (!rz) k *= 1 - 0.32 * Math.exp(-((X - SOBA.x) * (X - SOBA.x) + (Z - SOBA.z) * (Z - SOBA.z)) / 0.8) * sstep(0.9, 2.2, Y); // soba borusunun isi
      var r = 0.86, g = 0.89, b = 0.84;
      if (rz) { // Rıza'nın odası: fenerli köşe ısıtır, soğuk mavilik azalır
        var lf = Math.exp(-((X + 4.05) * (X + 4.05) + (Z - 2.35) * (Z - 2.35)) / 6.0);
        r = 0.92 + 0.12 * lf; g = 0.86 + 0.06 * lf; b = 0.74; k *= 0.95 + 0.25 * lf;
      }
      col.setRGB(r * k, g * k, b * k);
    };
    sivaRenk.izgara = 0.55;
    var tahtaRenk = function (col, X, Y, Z) { var n = vn(X * 0.8, Z * 0.8); col.setRGB(0.78 + n * 0.15, 0.74 + n * 0.12, 0.7 + n * 0.1); };

    /* ---------- duvarlar, zemin, tavan ---------- */
    // ana oda
    var dk = KAPI.dis, rk = KAPI.riza, ak = KAPI.arka;
    duvar(BS, ANA.x0, ANA.z1, ANA.x1, ANA.z1, ANA.h, [0, -1], [[dk.x0 - ANA.x0, dk.x1 - ANA.x0, 0, dk.h]], sivaRenk);
    duvar(BS, ANA.x0, ANA.z0, ANA.x1, ANA.z0, ANA.h, [0, 1], [[ak.x0 - ANA.x0, ak.x1 - ANA.x0, 0, ak.h]], sivaRenk);
    duvar(BS, ANA.x1, ANA.z0, ANA.x1, ANA.z1, ANA.h, [-1, 0], [[PEN.z0 - ANA.z0, PEN.z1 - ANA.z0, PEN.y0, PEN.y1]], sivaRenk);
    duvar(BS, ANA.x0, ANA.z0, ANA.x0, ANA.z1, ANA.h, [1, 0], [[rk.z0 - ANA.z0, rk.z1 - ANA.z0, 0, rk.h], [WPEN.z0 - ANA.z0, WPEN.z1 - ANA.z0, WPEN.y0, WPEN.y1]], sivaRenk);
    zeminDortgen(BF, ANA.x0, ANA.z0, ANA.x1, ANA.z1, 0, false, tahtaRenk, 0.62);
    zeminDortgen(BC, ANA.x0, ANA.z0, ANA.x1, ANA.z1, ANA.h, true, 0x9a8a78, 0.55);
    // Rıza'nın odası
    duvar(BS, RIZA.x1, RIZA.z0, RIZA.x1, RIZA.z1, RIZA.h, [-1, 0], [[rk.z0 - RIZA.z0, rk.z1 - RIZA.z0, 0, rk.h]], sivaRenk);
    duvar(BS, RIZA.x0, RIZA.z0, RIZA.x1, RIZA.z0, RIZA.h, [0, 1], [], sivaRenk);
    duvar(BS, RIZA.x0, RIZA.z0, RIZA.x0, RIZA.z1, RIZA.h, [1, 0], [], sivaRenk);
    duvar(BS, RIZA.x0, RIZA.z1, RIZA.x1, RIZA.z1, RIZA.h, [0, -1], [[RPEN.x0 - RIZA.x0, RPEN.x1 - RIZA.x0, RPEN.y0, RPEN.y1]], sivaRenk);
    zeminDortgen(BF, RIZA.x0, RIZA.z0, RIZA.x1, RIZA.z1, 0, false, function (c, X, Y, Z) { tahtaRenk(c, X, Y, Z); c.multiplyScalar(0.85); }, 0.62);
    zeminDortgen(BF, RIZA.x1, rk.z0, ANA.x0, rk.z1, 0.005, false, tahtaRenk, 0.62); // eşik
    zeminDortgen(BC, RIZA.x0, RIZA.z0, RIZA.x1, RIZA.z1, RIZA.h, true, 0x8a7a68, 0.55);
    // elle yerleştirilmiş taş yamaları (köşeler, kapı ve pencere çevresi) — tek çizim çağrısı
    var BY = new Birlestir();
    function yama(x, y, z, n, w, h, q, rot) {
      var g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, ox = (q % 2) * 0.5, oy = (q >> 1) * 0.5;
      for (var i = 0; i < uv.count; i++) uv.setXY(i, ox + uv.getX(i) * 0.5, 1 - (oy + (1 - uv.getY(i)) * 0.5));
      BY.ekle(g, MX(x + n[0] * 0.006, y, z + n[1] * 0.006, 0, Math.atan2(n[0], n[1]), rot || 0), function (c, X, Y, Z) { sivaRenk(c, X, Y, Z); c.multiplyScalar(1.05); });
    }
    yama(-0.05, 1.3, ANA.z0, [0, 1], 1.45, 1.1, 0, 0.1);      // soba arkası (isli)
    yama(2.85, 2.2, ANA.z0, [0, 1], 1.05, 0.75, 1, -0.15);    // kuzey-doğu üst köşe
    yama(-0.25, 1.7, ANA.z1, [0, -1], 1.0, 0.95, 2, 0.25);     // dış kapı solu
    yama(1.75, 2.3, ANA.z1, [0, -1], 1.05, 0.6, 1, -0.1);      // dış kapı sağ üst
    yama(-2.9, 0.5, ANA.z1, [0, -1], 1.2, 0.8, 3, 0);          // güney-batı dip köşe
    yama(ANA.x1, 0.5, 1.3, [-1, 0], 1.1, 0.7, 0, 0.12);        // pencere altı
    yama(ANA.x1, 2.0, 2.2, [-1, 0], 0.9, 0.9, 2, -0.3);        // güney-doğu üst köşe
    yama(ANA.x1, 1.6, -2.15, [-1, 0], 0.85, 0.8, 3, 0.2);      // telsiz masası üstü köşe
    yama(ANA.x0, 1.45, 2.0, [1, 0], 0.85, 1.0, 1, 0.1);        // Rıza kapısı yanı
    yama(ANA.x0, 2.2, -0.5, [1, 0], 1.2, 0.6, 0, 0);           // batı duvar üst
    yama(-4.05, 0.5, RIZA.z0, [0, 1], 0.8, 0.7, 2, 0);         // Rıza: sandık yanında dip
    yama(RIZA.x0, 1.75, 2.15, [1, 0], 1.05, 0.85, 3, -0.2);    // Rıza: yatak başı köşe
    yama(-6.35, 1.3, RIZA.z1, [0, -1], 0.75, 0.9, 1, 0.3);     // Rıza: pencere yanı
    // kapı aralıklarının iç yüzeyleri (duvar kalınlığı)
    var esik = function (x0, z0, x1, z1, h, n) { BS.ekle(dortgen(new T.Vector3(x0, 0, z0), new T.Vector3(x1, 0, z1), new T.Vector3(x1, h, z1), new T.Vector3(x0, h, z0), new T.Vector3(n[0], 0, n[1])), null, 0x8a8a80, { uv: 0.5 }); };
    esik(RIZA.x1, rk.z0, ANA.x0, rk.z0, rk.h, [0, 1]); esik(RIZA.x1, rk.z1, ANA.x0, rk.z1, rk.h, [0, -1]);
    BS.ekle(dortgen(new T.Vector3(RIZA.x1, rk.h, rk.z0), new T.Vector3(ANA.x0, rk.h, rk.z0), new T.Vector3(ANA.x0, rk.h, rk.z1), new T.Vector3(RIZA.x1, rk.h, rk.z1), new T.Vector3(0, -1, 0)), null, 0x8a8a80, { uv: 0.5 });

    // tavan kirişleri
    [-2.3, -0.6, 1.1, 2.7].forEach(function (x) { BB.ekle(new T.BoxGeometry(0.16, 0.18, 5.5), MX(x, ANA.h - 0.09, 0), 0x2c1e14); });
    [-5.3].forEach(function (x) { BB.ekle(new T.BoxGeometry(0.14, 0.16, 3.65), MX(x, RIZA.h - 0.08, (RIZA.z0 + RIZA.z1) / 2), 0x2a1c12); });
    // süpürgelik
    function supurge(x0, z0, x1, z1, nx, nz) { var L = Math.hypot(x1 - x0, z1 - z0); BB.ekle(new T.BoxGeometry(L, 0.1, 0.03), MX((x0 + x1) / 2 + nx * 0.015, 0.05, (z0 + z1) / 2 + nz * 0.015, 0, Math.atan2(-(z1 - z0), x1 - x0), 0), 0x24180f); }
    supurge(ANA.x0, ANA.z0, dk.x0 - 3, ANA.z0, 0, 1); supurge(-3.5, -2.75, 2.0, -2.75, 0, 1); supurge(2.9, -2.75, 3.5, -2.75, 0, 1);
    supurge(-3.5, 2.75, 0.3, 2.75, 0, -1); supurge(1.3, 2.75, 3.5, 2.75, 0, -1);

    /* ---------- kapı çerçeveleri ---------- */
    var ahsap = 0x3a2818, koyuAhsap = 0x24170e;
    function cerceveZ(x0, x1, z, h, s) { // z duvarındaki açıklık (s: içe doğru işaret)
      BB.ekle(new T.BoxGeometry(0.1, h + 0.1, 0.36), MX(x0 - 0.05, (h + 0.1) / 2, z - s * 0.1), ahsap);
      BB.ekle(new T.BoxGeometry(0.1, h + 0.1, 0.36), MX(x1 + 0.05, (h + 0.1) / 2, z - s * 0.1), ahsap);
      BB.ekle(new T.BoxGeometry(x1 - x0 + 0.3, 0.12, 0.36), MX((x0 + x1) / 2, h + 0.06, z - s * 0.1), ahsap);
    }
    cerceveZ(dk.x0, dk.x1, ANA.z1, dk.h, -1);
    cerceveZ(ak.x0, ak.x1, ANA.z0, ak.h, 1);
    // Rıza kapısı (x duvarı, iki yüz)
    [ANA.x0 + 0.02, RIZA.x1 - 0.02].forEach(function (x) {
      BB.ekle(new T.BoxGeometry(0.08, rk.h + 0.1, 0.1), MX(x, (rk.h + 0.1) / 2, rk.z0 - 0.05), ahsap);
      BB.ekle(new T.BoxGeometry(0.08, rk.h + 0.1, 0.1), MX(x, (rk.h + 0.1) / 2, rk.z1 + 0.05), ahsap);
      BB.ekle(new T.BoxGeometry(0.08, 0.1, rk.z1 - rk.z0 + 0.2), MX(x, rk.h + 0.05, (rk.z0 + rk.z1) / 2), ahsap);
    });
    // kapı üstündeki not (ana oda tarafı)
    BB.ekle(new T.PlaneGeometry(0.2, 0.15), MX(ANA.x0 + 0.012, rk.h + 0.28, (rk.z0 + rk.z1) / 2, 0, PI / 2, 0.08), 0xd8cfb0);
    BB.ekle(new T.BoxGeometry(0.03, 0.02, 0.02), MX(ANA.x0 + 0.02, rk.h + 0.34, (rk.z0 + rk.z1) / 2), 0x202020);
    for (var nl = 0; nl < 4; nl++) BB.ekle(new T.PlaneGeometry(0.14, 0.008), MX(ANA.x0 + 0.014, rk.h + 0.3 - nl * 0.025, (rk.z0 + rk.z1) / 2, 0, PI / 2, 0.08), 0x3a3a48);

    /* ---------- pencereler ---------- */
    function pencereCerceve(B, cx, cy, cz, ry, w, h) {
      var m = function (x, y, z, sx, sy, sz) { var v = new T.Vector3(x, y, z).applyAxisAngle(new T.Vector3(0, 1, 0), ry); return [MX(cx + v.x, cy + v.y, cz + v.z, 0, ry, 0), new T.BoxGeometry(sx, sy, sz)]; };
      var parts = [m(0, h / 2 + 0.04, 0, w + 0.16, 0.08, 0.12), m(0, -h / 2 - 0.05, 0.04, w + 0.24, 0.07, 0.24), m(-w / 2 - 0.04, 0, 0, 0.08, h, 0.12), m(w / 2 + 0.04, 0, 0, 0.08, h, 0.12), m(0, 0, -0.01, 0.04, h, 0.05), m(0, 0, -0.01, w, 0.04, 0.05)];
      parts.forEach(function (p) { B.ekle(p[1], p[0], 0x2a2a26); });
    }
    pencereCerceve(BB, ANA.x1 - 0.06, (PEN.y0 + PEN.y1) / 2, (PEN.z0 + PEN.z1) / 2, -PI / 2, PEN.z1 - PEN.z0, PEN.y1 - PEN.y0);
    pencereCerceve(BB, (RPEN.x0 + RPEN.x1) / 2, (RPEN.y0 + RPEN.y1) / 2, RIZA.z1 - 0.06, PI, RPEN.x1 - RPEN.x0, RPEN.y1 - RPEN.y0);
    pencereCerceve(BB, ANA.x0 + 0.06, (WPEN.y0 + WPEN.y1) / 2, (WPEN.z0 + WPEN.z1) / 2, PI / 2, WPEN.z1 - WPEN.z0, WPEN.y1 - WPEN.y0);
    (function () { // batı penceresi girintisi
      var x0 = ANA.x0, x1 = ANA.x0 - 0.3, W_ = WPEN;
      BS.ekle(dortgen(new T.Vector3(x0, W_.y0, W_.z0), new T.Vector3(x1, W_.y0, W_.z0), new T.Vector3(x1, W_.y0, W_.z1), new T.Vector3(x0, W_.y0, W_.z1), new T.Vector3(0, 1, 0)), null, 0x9a9a90, { uv: 0.5 });
      BS.ekle(dortgen(new T.Vector3(x0, W_.y1, W_.z0), new T.Vector3(x1, W_.y1, W_.z0), new T.Vector3(x1, W_.y1, W_.z1), new T.Vector3(x0, W_.y1, W_.z1), new T.Vector3(0, -1, 0)), null, 0x9a9a90, { uv: 0.5 });
      BS.ekle(dortgen(new T.Vector3(x0, W_.y0, W_.z0), new T.Vector3(x1, W_.y0, W_.z0), new T.Vector3(x1, W_.y1, W_.z0), new T.Vector3(x0, W_.y1, W_.z0), new T.Vector3(0, 0, 1)), null, 0x9a9a90, { uv: 0.5 });
      BS.ekle(dortgen(new T.Vector3(x0, W_.y0, W_.z1), new T.Vector3(x1, W_.y0, W_.z1), new T.Vector3(x1, W_.y1, W_.z1), new T.Vector3(x0, W_.y1, W_.z1), new T.Vector3(0, 0, -1)), null, 0x9a9a90, { uv: 0.5 });
    })();
    // pencere girintisi (duvar kalınlığı)
    (function () {
      var x0 = ANA.x1, x1 = ANA.x1 + 0.3;
      BS.ekle(dortgen(new T.Vector3(x0, PEN.y0, PEN.z0), new T.Vector3(x1, PEN.y0, PEN.z0), new T.Vector3(x1, PEN.y0, PEN.z1), new T.Vector3(x0, PEN.y0, PEN.z1), new T.Vector3(0, 1, 0)), null, 0x9a9a90, { uv: 0.5 });
      BS.ekle(dortgen(new T.Vector3(x0, PEN.y1, PEN.z0), new T.Vector3(x1, PEN.y1, PEN.z0), new T.Vector3(x1, PEN.y1, PEN.z1), new T.Vector3(x0, PEN.y1, PEN.z1), new T.Vector3(0, -1, 0)), null, 0x9a9a90, { uv: 0.5 });
      BS.ekle(dortgen(new T.Vector3(x0, PEN.y0, PEN.z0), new T.Vector3(x1, PEN.y0, PEN.z0), new T.Vector3(x1, PEN.y1, PEN.z0), new T.Vector3(x0, PEN.y1, PEN.z0), new T.Vector3(0, 0, 1)), null, 0x9a9a90, { uv: 0.5 });
      BS.ekle(dortgen(new T.Vector3(x0, PEN.y0, PEN.z1), new T.Vector3(x1, PEN.y0, PEN.z1), new T.Vector3(x1, PEN.y1, PEN.z1), new T.Vector3(x0, PEN.y1, PEN.z1), new T.Vector3(0, 0, -1)), null, 0x9a9a90, { uv: 0.5 });
    })();

    /* ---------- soba ---------- */
    (function () {
      var x = SOBA.x, z = SOBA.z, dokme = 0x1d1b1a;
      [[-0.24, -0.18], [0.24, -0.18], [-0.24, 0.18], [0.24, 0.18]].forEach(function (o) { BB.ekle(new T.CylinderGeometry(0.035, 0.05, 0.16, 6), MX(x + o[0], 0.08, z + o[1]), dokme); });
      BB.ekle(new T.BoxGeometry(0.62, 0.62, 0.5), MX(x, 0.47, z), dokme);
      BB.ekle(new T.BoxGeometry(0.7, 0.06, 0.58), MX(x, 0.81, z), 0x2a2725);
      BB.ekle(new T.BoxGeometry(0.66, 0.05, 0.54), MX(x, 0.18, z), 0x2a2725);
      BB.ekle(new T.CylinderGeometry(0.2, 0.2, 0.04, 16), MX(x - 0.1, 0.85, z - 0.04), 0x151413);
      // süslü yan paneller
      [-1, 1].forEach(function (s) { BB.ekle(new T.BoxGeometry(0.02, 0.4, 0.34), MX(x + s * 0.315, 0.47, z), 0x2b2826); });
      // ateş kapağı çerçevesi
      BB.ekle(new T.BoxGeometry(0.4, 0.38, 0.03), MX(x, 0.52, z + 0.255), 0x2f2b28);
      for (var i = 0; i < 4; i++) BB.ekle(new T.BoxGeometry(0.025, 0.28, 0.03), MX(x - 0.11 + i * 0.075, 0.5, z + 0.28), 0x0e0d0c);
      BB.ekle(new T.BoxGeometry(0.3, 0.025, 0.03), MX(x, 0.5, z + 0.28), 0x0e0d0c);
      BB.ekle(new T.CylinderGeometry(0.015, 0.015, 0.16, 5), MX(x + 0.24, 0.52, z + 0.32, PI / 2, 0, 0), 0x8a7a50);
      // kül kapağı
      BB.ekle(new T.BoxGeometry(0.36, 0.09, 0.03), MX(x, 0.24, z + 0.26), 0x262321);
      // --- döküm demir ayrıntıları ---
      // kıvrık ayaklar: dışa açılan bacak + pençe
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (o) {
        BB.ekle(new T.BoxGeometry(0.05, 0.12, 0.05), MX(x + o[0] * 0.27, 0.1, z + o[1] * 0.21, -o[1] * 0.35, 0, o[0] * 0.35), dokme);
        BB.ekle(new T.SphereGeometry(0.04, 7, 5), MX(x + o[0] * 0.3, 0.025, z + o[1] * 0.24, 0, 0, 0, 1.2, 0.6, 1.2), 0x161514);
      });
      // üst plaka kenar pervazı + ikinci ocak halkası
      [[0, 0.3, 0.72, 0.03], [0, -0.3, 0.72, 0.03]].forEach(function (r) { BB.ekle(new T.BoxGeometry(r[2], 0.035, r[3]), MX(x + r[0], 0.85, z + r[1]), 0x2e2a27); });
      [[0.36, 0], [-0.36, 0]].forEach(function (r) { BB.ekle(new T.BoxGeometry(0.03, 0.035, 0.6), MX(x + r[0], 0.85, z + r[1]), 0x2e2a27); });
      BB.ekle(new T.TorusGeometry(0.11, 0.012, 4, 16), MX(x + 0.17, 0.845, z + 0.05, PI / 2, 0, 0), 0x121110);
      // gövde kuşağı (dökme silme) ve köşe dikmeleri
      BB.ekle(new T.BoxGeometry(0.66, 0.035, 0.54), MX(x, 0.74, z), 0x2b2825);
      BB.ekle(new T.BoxGeometry(0.66, 0.03, 0.54), MX(x, 0.215, z), 0x2b2825);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (o) { BB.ekle(new T.CylinderGeometry(0.022, 0.022, 0.56, 6), MX(x + o[0] * 0.31, 0.47, z + o[1] * 0.25), 0x34302c); });
      // ateş kapağı: kabarık döküm çerçeve, menteşe pimleri, perçinler
      BB.ekle(new T.BoxGeometry(0.44, 0.04, 0.035), MX(x, 0.7, z + 0.27), 0x3a3531);
      BB.ekle(new T.BoxGeometry(0.44, 0.04, 0.035), MX(x, 0.33, z + 0.27), 0x3a3531);
      [-0.2, 0.2].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.04, 0.37, 0.035), MX(x + o, 0.515, z + 0.27), 0x3a3531); });
      [0.4, 0.62].forEach(function (y) { BB.ekle(new T.CylinderGeometry(0.014, 0.014, 0.07, 6), MX(x - 0.225, y, z + 0.28), 0x4a443e); });
      [[-0.19, 0.69], [0.19, 0.69], [-0.19, 0.34], [0.19, 0.34]].forEach(function (q) { BB.ekle(new T.SphereGeometry(0.011, 5, 4), MX(x + q[0], q[1], z + 0.29), 0x55504a); });
      // üstte kara demir çaydanlık
      (function () {
        var kx = x + 0.17, ky = 0.865, kz = z + 0.05, ck = 0x1f2124;
        BB.ekle(new T.CylinderGeometry(0.1, 0.12, 0.03, 14), MX(kx, ky + 0.015, kz), ck);
        BB.ekle(new T.SphereGeometry(0.12, 14, 9, 0, TAU, 0, PI / 2), MX(kx, ky + 0.03, kz, 0, 0, 0, 1, 0.95, 1), ck);
        BB.ekle(new T.CylinderGeometry(0.045, 0.05, 0.025, 12), MX(kx, ky + 0.15, kz), 0x2a2c2f);
        BB.ekle(new T.SphereGeometry(0.018, 8, 6), MX(kx, ky + 0.172, kz), 0x6a5a3a);
        BB.ekle(new T.CylinderGeometry(0.012, 0.026, 0.15, 7), MX(kx + 0.14, ky + 0.09, kz, 0, 0, -0.95), ck);
        BB.ekle(new T.TorusGeometry(0.085, 0.01, 4, 12, PI), MX(kx, ky + 0.16, kz, 0, 0, 0), 0x2a2a2a);
        BB.ekle(new T.CylinderGeometry(0.014, 0.014, 0.07, 6), MX(kx, ky + 0.245, kz, 0, 0, PI / 2), 0x4a3422);
      })();
      // sobaya dayalı maşa
      BB.ekle(new T.CylinderGeometry(0.008, 0.008, 0.62, 5), MX(x + 0.42, 0.31, z + 0.12, 0.05, 0, -0.18), 0x1a1a1a);
      BB.ekle(new T.TorusGeometry(0.025, 0.006, 3, 8), MX(x + 0.47, 0.63, z + 0.13, 0, PI / 2, 0), 0x1a1a1a);
      // boru
      // 3. perde: boru üç parça — alt ve üst sabit, ortadaki bölüm (kelepçe noktası) ic.boru(false) ile kopar
      BB.ekle(new T.CylinderGeometry(0.075, 0.075, BORU.y0 - 0.84, 12), MX(x - 0.1, (0.84 + BORU.y0) / 2, z - 0.04), 0x232120);
      BB.ekle(new T.CylinderGeometry(0.075, 0.075, 2.24 - BORU.y1, 12), MX(x - 0.1, (BORU.y1 + 2.24) / 2, z - 0.04), 0x232120);
      BB.ekle(new T.SphereGeometry(0.085, 10, 6), MX(x - 0.1, 2.24, z - 0.04), 0x232120);
      BB.ekle(new T.CylinderGeometry(0.075, 0.075, ANA.z0 - (z - 0.04) < 0 ? (z - 0.04 - ANA.z0) : 0.4, 12), MX(x - 0.1, 2.24, (z - 0.04 + ANA.z0) / 2, PI / 2, 0, 0), 0x232120);
      BB.ekle(new T.CylinderGeometry(0.12, 0.12, 0.03, 12), MX(x - 0.1, 2.24, ANA.z0 + 0.015, PI / 2, 0, 0), 0x1a1918);
      // odun sepeti
      BB.ekle(new T.CylinderGeometry(0.22, 0.18, 0.3, 10, 1, true), MX(1.25, 0.15, -2.52), 0x4a3522);
      for (i = 0; i < 6; i++) BB.ekle(new T.CylinderGeometry(0.04, 0.045, 0.45, 6), MX(1.17 + (i % 3) * 0.08, 0.3 + (i > 2 ? 0.05 : 0), -2.52 + (i % 2) * 0.05, 0.3, 0, PI / 2 * 0.9), i % 2 ? 0x5a4028 : 0x4a3320);
      // önünde kilim
      BB.ekle(new T.BoxGeometry(1.3, 0.01, 0.8), MX(0.3, 0.005, -1.45), function (c, X, Y, Z) { var b = Math.floor((Z + 5) * 8) % 2; c.setRGB(b ? 0.27 : 0.2, b ? 0.12 : 0.1, b ? 0.09 : 0.07); });
    })();
    // ateş kapağının ışıyan camı (dinamik renk)
    var atesMat = new T.MeshBasicMaterial({ color: 0xff9a40 });
    var atesCam = new T.Mesh(new T.PlaneGeometry(0.32, 0.3), atesMat); atesCam.position.set(SOBA.x, 0.51, SOBA.z + 0.272); root.add(atesCam);
    var atesGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff8a3a, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    atesGlow.position.set(SOBA.x, 0.5, SOBA.z + 0.35); atesGlow.scale.set(1.3, 1.0, 1); root.add(atesGlow);
    // zeminde ateş yansıması
    var atesZemin = new T.Mesh(new T.PlaneGeometry(1.6, 1.4), new T.MeshBasicMaterial({ map: glowTex, color: 0x6a2a08, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    atesZemin.rotation.x = -PI / 2; atesZemin.position.set(SOBA.x, 0.012, SOBA.z + 0.75); root.add(atesZemin);
    // 3. perde: boru orta bölümü (kelepçe noktası) ve koparılınca kalan eğri, yırtık uçlar
    var boruOrta, boruKopuk;
    (function () {
      var bx = SOBA.x - 0.1, bz = SOBA.z - 0.04, B = new Birlestir();
      B.ekle(new T.CylinderGeometry(0.075, 0.075, BORU.y1 - BORU.y0, 12), MX(bx, (BORU.y0 + BORU.y1) / 2, bz), 0x232120);
      B.ekle(new T.CylinderGeometry(0.085, 0.085, 0.05, 12), MX(bx, 1.35, bz), 0x2d2a28);
      boruOrta = B.mesh(matVC); boruOrta.name = 'boruOrta'; root.add(boruOrta);
      var K2 = new Birlestir(), kara = 0x0a0908, pas = function (c, X, Y) { var v = vn(X * 40, Y * 30); c.setRGB(0.16 + v * 0.08, 0.12 + v * 0.05, 0.09 + v * 0.03); };
      // alt uç: kısa, dışa eğilmiş, ağzı yırtık (açık silindir + içi kara)
      K2.ekle(new T.CylinderGeometry(0.08, 0.075, 0.12, 12, 1, true), MX(bx + 0.02, BORU.y0 + 0.05, bz + 0.015, 0.22, 0, -0.18), pas);
      K2.ekle(new T.CircleGeometry(0.07, 10), MX(bx + 0.03, BORU.y0 + 0.08, bz + 0.03, -PI / 2 + 0.22, 0, -0.18), kara);
      [0, 1, 2, 3].forEach(function (k) { var a = k * 1.6 + 0.3; K2.ekle(new T.BoxGeometry(0.035, 0.05, 0.006), MX(bx + 0.03 + Math.cos(a) * 0.078, BORU.y0 + 0.13, bz + 0.03 + Math.sin(a) * 0.078, 0.3, -a, 0.2), pas); });
      // üst uç: sarkan, eğrilmiş kısa parça
      K2.ekle(new T.CylinderGeometry(0.075, 0.08, 0.16, 12, 1, true), MX(bx - 0.025, BORU.y1 - 0.07, bz + 0.02, -0.3, 0, 0.2), pas);
      K2.ekle(new T.CircleGeometry(0.07, 10), MX(bx - 0.035, BORU.y1 - 0.15, bz + 0.045, PI / 2 - 0.3, 0, 0.2), kara);
      boruKopuk = K2.mesh(matVC); boruKopuk.name = 'boruKopuk'; boruKopuk.visible = false; root.add(boruKopuk);
    })();

    /* ---------- elbise çivisi + palto ---------- */
    BB.ekle(new T.CylinderGeometry(0.012, 0.012, 0.1, 5), MX(1.6, 1.75, ANA.z0 + 0.05, PI / 2, 0, 0), 0x1a1a1a);
    BB.ekle(new T.CylinderGeometry(0.13, 0.27, 1.0, 7, 1), MX(1.6, 1.22, ANA.z0 + 0.12, 0.06, 0, 0, 1, 1, 0.42), function (c, X, Y) { var k = 0.7 + 0.3 * Math.sin(X * 40) * 0.5; c.setRGB(0.1 * k + 0.03, 0.13 * k + 0.03, 0.12 * k + 0.03); });
    BB.ekle(new T.SphereGeometry(0.09, 8, 6), MX(1.6, 1.73, ANA.z0 + 0.1, 0, 0, 0, 1.3, 0.7, 0.8), 0x18201e);

    /* ---------- tabure ---------- */
    (function () {
      var x = TABURE.x, z = TABURE.z;
      BB.ekle(new T.CylinderGeometry(0.19, 0.18, 0.05, 12), MX(x, 0.425, z), 0x5a4630);
      for (var i = 0; i < 3; i++) { var a = i / 3 * TAU + 0.3; BB.ekle(new T.CylinderGeometry(0.022, 0.028, 0.43, 5), MX(x + Math.cos(a) * 0.12, 0.2, z + Math.sin(a) * 0.12, Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15), 0x4a3824); }
    })();

    /* ---------- telsiz masası ---------- */
    var TELSIZ = { kadran: [], lamba: true, kapak: 0, kapakH: 0 };
    (function () {
      var cx = (MASA.x0 + MASA.x1) / 2, cz = (MASA.z0 + MASA.z1) / 2, w = MASA.z1 - MASA.z0, d = MASA.x1 - MASA.x0;
      BB.ekle(new T.BoxGeometry(d, 0.05, w), MX(cx, MASA.h - 0.025, cz), 0x4a3422);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.06, MASA.h - 0.05, 0.06), MX(cx + o[0] * (d / 2 - 0.05), (MASA.h - 0.05) / 2, cz + o[1] * (w / 2 - 0.05)), 0x3a281a); });
      BB.ekle(new T.BoxGeometry(0.03, 0.14, w - 0.12), MX(MASA.x0 + 0.03, MASA.h - 0.12, cz), 0x3e2b1c);
      BB.ekle(new T.BoxGeometry(0.03, 0.1, 0.4), MX(MASA.x0 + 0.01, MASA.h - 0.12, cz + 0.25), 0x4a3422);
      BB.ekle(new T.BoxGeometry(0.03, 0.025, 0.08), MX(MASA.x0 - 0.01, MASA.h - 0.12, cz + 0.25), 0x8a7a50);
      // telsiz
      var rx = 3.22, ry = MASA.h, rz = -1.0;
      BB.ekle(new T.BoxGeometry(0.34, 0.3, 0.52), MX(rx, ry + 0.15, rz), 0x4c5250);
      BB.ekle(new T.BoxGeometry(0.02, 0.26, 0.48), MX(rx - 0.175, ry + 0.15, rz), 0x3a3f3e);
      [[-0.14, 0.2], [0.14, 0.2]].forEach(function (o) { BB.ekle(new T.CylinderGeometry(0.06, 0.06, 0.02, 14), MX(rx - 0.18, ry + o[1], rz + o[0], 0, 0, PI / 2), 0x1d201f); });
      for (var i = 0; i < 4; i++) BB.ekle(new T.CylinderGeometry(0.018, 0.018, 0.03, 8), MX(rx - 0.19, ry + 0.07, rz - 0.15 + i * 0.1, 0, 0, PI / 2), 0x151515);
      BB.ekle(new T.CylinderGeometry(0.04, 0.04, 0.035, 12), MX(rx - 0.19, ry + 0.16, rz + 0.02, 0, 0, PI / 2), 0x1a1a1a);
      // kadran camı ve iki gösterge: telsizLamba(false) olunca kararır (ayrı mesh, aşağıda)
      TELSIZ.kadran.push([new T.PlaneGeometry(0.1, 0.06), MX(rx - 0.186, ry + 0.235, rz, 0, -PI / 2, 0)]);
      [[-0.14, 0.2], [0.14, 0.2]].forEach(function (o) { TELSIZ.kadran.push([new T.CircleGeometry(0.045, 12), MX(rx - 0.192, ry + o[1], rz + o[0], 0, -PI / 2, 0)]); });
      // lamba bölmesi (setin arka-üst yarısı, arka kapağın altında): taban plakası + üç duy
      BB.ekle(new T.BoxGeometry(0.15, 0.012, 0.36), MX(rx + 0.085, ry + 0.306, rz + 0.06), 0x2a2c2b);
      [[-0.06, 0.016], [0.06, 0.016], [0.19, 0.024]].forEach(function (q) { BB.ekle(new T.CylinderGeometry(q[1] + 0.008, q[1] + 0.01, 0.02, 10), MX(rx + 0.085, ry + 0.318, rz + q[0]), 0x141414); });
      BB.ekle(new T.CylinderGeometry(0.005, 0.005, 0.6, 3), MX(rx + 0.1, ry + 0.6, rz - 0.2, 0.2, 0, 0), 0x333333);
      // mikrofon + kıvrık kablo
      BB.ekle(new T.CylinderGeometry(0.035, 0.05, 0.05, 10), MX(2.99, ry + 0.025, -0.62), 0x2a2a2a);
      BB.ekle(new T.SphereGeometry(0.045, 10, 8), MX(2.99, ry + 0.09, -0.62, 0, 0, 0, 1, 1.25, 0.8), 0x5a5e5c);
      BB.ekle(new T.BoxGeometry(0.06, 0.02, 0.02), MX(3.0, ry + 0.11, -0.585), 0x1a1a1a);
      for (i = 0; i < 9; i++) BB.ekle(new T.TorusGeometry(0.02, 0.005, 3, 8), MX(3.03 + i * 0.016, ry + 0.012, -0.66 - i * 0.022, PI / 2, 0, 0.6), 0x111111);
      // defter, kalem, kupa
      BB.ekle(new T.BoxGeometry(0.22, 0.015, 0.3), MX(3.0, ry + 0.008, -1.45, 0, 0.2, 0), 0x6a2820);
      BB.ekle(new T.CylinderGeometry(0.04, 0.035, 0.09, 10), MX(3.3, ry + 0.045, -0.48), 0x8a8a86);
      // gaz lambası
      var lx = 3.25, lz = -1.5;
      BB.ekle(new T.CylinderGeometry(0.07, 0.09, 0.1, 12), MX(lx, ry + 0.05, lz), 0x6a5a3a);
      BB.ekle(new T.CylinderGeometry(0.03, 0.06, 0.04, 10), MX(lx, ry + 0.12, lz), 0x7a6a40);
      BI.ekle(new T.CylinderGeometry(0.045, 0.06, 0.2, 10, 1, true), MX(lx, ry + 0.24, lz), 0xffc878);
      // sandalye (masa önünde değil; duvara dayalı)
      BB.ekle(new T.BoxGeometry(0.4, 0.04, 0.4), MX(3.15, 0.45, 0.1), 0x4a3422);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.04, 0.45, 0.04), MX(3.15 + o[0] * 0.17, 0.225, 0.1 + o[1] * 0.17), 0x3a281a); });
      BB.ekle(new T.BoxGeometry(0.04, 0.5, 0.4), MX(3.34, 0.72, 0.1), 0x3a281a);
    })();
    var lambaGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    lambaGlow.position.set(3.25, MASA.h + 0.25, -1.5); lambaGlow.scale.setScalar(0.7); root.add(lambaGlow);
    /* ---------- telsiz: kadran, lambalar, arka kapak (2. perde) ---------- */
    (function () {
      var rx = 3.22, ry = MASA.h, rz = -1.0;
      var Bk = new Birlestir(); TELSIZ.kadran.forEach(function (q, i) { Bk.ekle(q[0], q[1], i ? 0x7a4a20 : 0xffb860); });
      TELSIZ.kadranMat = new T.MeshBasicMaterial({ vertexColors: true }); var mk = Bk.mesh(TELSIZ.kadranMat); mk.name = 'telsizKadran'; root.add(mk);
      // iki küçük lamba (yerinde kalır) + büyük çıkış lambası (sökülebilir)
      TELSIZ.lambaMat = new T.MeshBasicMaterial({ color: 0xe09040 });
      var Bl = new Birlestir();
      [-0.06, 0.06].forEach(function (o) { Bl.ekle(new T.CylinderGeometry(0.016, 0.016, 0.075, 8), MX(rx + 0.085, ry + 0.365, rz + o), 0xffffff); Bl.ekle(new T.SphereGeometry(0.016, 8, 5, 0, TAU, 0, PI / 2), MX(rx + 0.085, ry + 0.402, rz + o), 0xffffff); });
      var ml = Bl.mesh(new T.MeshBasicMaterial({ vertexColors: true, color: 0xc07a34 })); ml.name = 'telsizKucukLambalar'; root.add(ml);
      var cikis = new T.Group(); cikis.name = 'telsizCikisLambasi'; cikis.position.set(rx + 0.085, ry + 0.318, rz + 0.19); root.add(cikis);
      var cam = new T.Mesh(new T.CylinderGeometry(0.024, 0.026, 0.11, 10), TELSIZ.lambaMat); cam.position.y = 0.065; cikis.add(cam);
      var tepe = new T.Mesh(new T.SphereGeometry(0.024, 8, 5, 0, TAU, 0, PI / 2), TELSIZ.lambaMat); tepe.position.y = 0.12; cikis.add(tepe);
      var dip = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.025, 10), new T.MeshLambertMaterial({ color: 0x2a2620 })); dip.position.y = 0.012; cikis.add(dip);
      TELSIZ.cikis = cikis;
      TELSIZ.glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff9a40, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 }));
      TELSIZ.glow.position.set(rx + 0.085, ry + 0.39, rz + 0.12); TELSIZ.glow.scale.setScalar(0.26); root.add(TELSIZ.glow);
      // arka kapak: lamba bölmesini örten delikli sac kapak; duvar tarafındaki üst kenardan menteşeli, açılınca duvara yaslanır
      var kg = new T.Group(); kg.name = 'telsizKapak'; kg.position.set(rx + 0.17, ry + 0.475, rz + 0.06); root.add(kg);
      var Bp = new Birlestir();
      Bp.ekle(new T.BoxGeometry(0.17, 0.008, 0.38), MX(-0.085, 0, 0), 0x4c5250);
      Bp.ekle(new T.BoxGeometry(0.008, 0.165, 0.38), MX(-0.166, -0.0825, 0), 0x464c4a);
      [-1, 1].forEach(function (sd) { Bp.ekle(new T.BoxGeometry(0.17, 0.165, 0.008), MX(-0.085, -0.0825, sd * 0.186), 0x464c4a); });
      for (var i = 0; i < 6; i++) Bp.ekle(new T.BoxGeometry(0.1, 0.002, 0.012), MX(-0.085, 0.005, -0.15 + i * 0.06), 0x1a1c1b); // havalandırma yarıkları
      Bp.ekle(new T.BoxGeometry(0.03, 0.012, 0.05), MX(-0.16, 0.0, 0), 0x8a7a50); // tutamak
      kg.add(Bp.mesh(matVC));
      TELSIZ.kapakG = kg;
    })();
    ENGEL.push([3.05, 0.0 - 0.15, 3.5, 0.35]); // duvar dibindeki sandalye

    /* ---------- yemek masası + sandalyeler ---------- */
    (function () {
      BB.ekle(new T.BoxGeometry(1.0, 0.05, 0.7), MX(-1.4, 0.74, 0.7), 0x523a26);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.06, 0.72, 0.06), MX(-1.4 + o[0] * 0.44, 0.36, 0.7 + o[1] * 0.29), 0x3e2b1c); });
      function sandalye(x, z, ry) {
        var m = function (lx, ly, lz) { var v = new T.Vector3(lx, ly, lz).applyAxisAngle(new T.Vector3(0, 1, 0), ry); return new T.Vector3(x + v.x, ly, z + v.z); };
        var p = m(0, 0.45, 0); BB.ekle(new T.BoxGeometry(0.42, 0.04, 0.42), MX(p.x, p.y, p.z, 0, ry, 0), 0x4e3824);
        [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (o) { var q = m(o[0] * 0.18, 0.225, o[1] * 0.18); BB.ekle(new T.BoxGeometry(0.04, 0.45, 0.04), MX(q.x, q.y, q.z, 0, ry, 0), 0x3a281a); });
        var b = m(0, 0.72, 0.19); BB.ekle(new T.BoxGeometry(0.42, 0.5, 0.04), MX(b.x, b.y, b.z, 0, ry, 0), 0x3a281a);
      }
      sandalye(-1.4, 1.44, 0); sandalye(-2.37, 0.7, -PI / 2);
      // masa üstü: halat kangalı, kupalar, ekmek
      for (var i = 0; i < 4; i++) BB.ekle(new T.TorusGeometry(0.13 - i * 0.005, 0.022, 4, 14), MX(-1.65, 0.78 + i * 0.03, 0.62, PI / 2, 0, i), 0x8a7650);
      BB.ekle(new T.CylinderGeometry(0.04, 0.035, 0.09, 10), MX(-1.15, 0.81, 0.82), 0x7a7a76);
      BB.ekle(new T.CylinderGeometry(0.04, 0.035, 0.09, 10), MX(-1.25, 0.81, 0.52), 0x6a6a66);
      BB.ekle(new T.SphereGeometry(0.1, 8, 6), MX(-1.05, 0.79, 0.55, 0, 0, 0, 1.4, 0.55, 1), 0x8a6030);
    })();

    /* ---------- mutfak köşesi ---------- */
    (function () {
      var x0 = -3.5, x1 = -1.7, zz = ANA.z0, d = 0.55, h = 0.88, cx = (x0 + x1) / 2;
      BB.ekle(new T.BoxGeometry(x1 - x0, h - 0.05, d), MX(cx, (h - 0.05) / 2, zz + d / 2), 0x5c4630);
      BB.ekle(new T.BoxGeometry(x1 - x0 + 0.04, 0.05, d + 0.04), MX(cx, h - 0.025, zz + d / 2), 0x8a8478);
      for (var i = 0; i < 3; i++) {
        BB.ekle(new T.BoxGeometry(0.54, 0.66, 0.02), MX(x0 + 0.32 + i * 0.58, 0.42, zz + d + 0.01), 0x4a3624);
        BB.ekle(new T.BoxGeometry(0.03, 0.08, 0.03), MX(x0 + 0.52 + i * 0.58, 0.6, zz + d + 0.03), 0x1a1a1a);
      }
      // raf
      BB.ekle(new T.BoxGeometry(1.6, 0.04, 0.25), MX(cx, 1.55, zz + 0.125), 0x4a3422);
      BB.ekle(new T.BoxGeometry(1.6, 0.04, 0.22), MX(cx, 1.95, zz + 0.11), 0x4a3422);
      var R = rnd(4);
      for (i = 0; i < 7; i++) { var hh = 0.12 + R() * 0.1; BB.ekle(new T.CylinderGeometry(0.05, 0.05, hh, 10), MX(x0 + 0.25 + i * 0.2, 1.57 + hh / 2, zz + 0.12), [0x5a6a50, 0x7a6a40, 0x40505a, 0x8a7a60, 0x6a3020][i % 5]); }
      for (i = 0; i < 4; i++) BB.ekle(new T.CylinderGeometry(0.11, 0.08, 0.02, 14), MX(x0 + 0.35 + i * 0.03, 2.02 + i * 0.012, zz + 0.12), 0xc8c4b8);
      // çaydanlık
      var kx = -2.95, ky = h, kz = zz + 0.3;
      BB.ekle(new T.SphereGeometry(0.13, 14, 10), MX(kx, ky + 0.1, kz, 0, 0, 0, 1, 0.8, 1), 0x6a7a7a);
      BB.ekle(new T.CylinderGeometry(0.03, 0.05, 0.05, 10), MX(kx, ky + 0.21, kz), 0x5a6a6a);
      BB.ekle(new T.CylinderGeometry(0.015, 0.025, 0.16, 6), MX(kx + 0.15, ky + 0.14, kz, 0, 0, -0.9), 0x6a7a7a);
      BB.ekle(new T.TorusGeometry(0.09, 0.012, 4, 12, PI), MX(kx, ky + 0.2, kz, 0, PI / 2, 0), 0x2a2a2a);
      // süt tenceresi
      BB.ekle(new T.CylinderGeometry(0.1, 0.09, 0.14, 14, 1, true), MX(-2.35, ky + 0.07, zz + 0.3), 0xb0aea4);
      BB.ekle(new T.CircleGeometry(0.09, 14), MX(-2.35, ky + 0.01, zz + 0.3, -PI / 2, 0, 0), 0x707068);
      BB.ekle(new T.BoxGeometry(0.2, 0.015, 0.03), MX(-2.17, ky + 0.12, zz + 0.3), 0x2a2a2a);
      // kova, asılı tava
      BB.ekle(new T.CylinderGeometry(0.15, 0.12, 0.3, 12, 1, true), MX(-1.95, 0.15, -1.95), 0x5a5a56);
      BB.ekle(new T.CylinderGeometry(0.14, 0.14, 0.02, 12), MX(-3.25, 1.3, zz + 0.02, PI / 2, 0, 0), 0x252525);
    })();
    ENGEL.push([-2.15, -2.15, -1.75, -1.75]); // kova

    /* ---------- 2. perde: ikinci tabure, duvar dibinde bank, mutfakta cezve + fincanlar ---------- */
    (function () {
      // ikinci tabure (sobanın doğusu; boruya bir kol mesafesi) — birinci taburenin eşi, biraz daha yıpranmış
      var x = TABURE2.x, z = TABURE2.z;
      BB.ekle(new T.CylinderGeometry(0.19, 0.18, 0.05, 12), MX(x, 0.425, z), 0x4e3c28);
      for (var i = 0; i < 3; i++) { var a = i / 3 * TAU + 1.1; BB.ekle(new T.CylinderGeometry(0.022, 0.028, 0.43, 5), MX(x + Math.cos(a) * 0.12, 0.2, z + Math.sin(a) * 0.12, Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15), 0x43321f); }
      BB.ekle(new T.TorusGeometry(0.12, 0.008, 3, 12), MX(x, 0.16, z, PI / 2, 0, 0), 0x3a2a1a);
      // bank: kalın tahta oturak, iki ayak, arkada duvara yaslı; üstünde katlı battaniye
      var B = BANK, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, w = B.x1 - B.x0, d = B.z1 - B.z0;
      BB.ekle(new T.BoxGeometry(w, 0.06, d), MX(cx, B.h - 0.03, cz), function (c, X, Y, Z) { var v = vn(X * 12, Z * 30); c.setRGB(0.36 + v * 0.06, 0.25 + v * 0.04, 0.16 + v * 0.03); });
      [B.x0 + 0.12, B.x1 - 0.12].forEach(function (xx) { BB.ekle(new T.BoxGeometry(0.06, B.h - 0.06, d - 0.06), MX(xx, (B.h - 0.06) / 2, cz), 0x3a2a1a); });
      BB.ekle(new T.BoxGeometry(w - 0.3, 0.05, 0.04), MX(cx, 0.15, cz), 0x3a2a1a);
      BB.ekle(new T.BoxGeometry(w, 0.1, 0.03), MX(cx, B.h + 0.33, B.z1 - 0.02), 0x3a2a1a); // sırtlık çıtası
      BB.ekle(new T.BoxGeometry(0.42, 0.07, d - 0.08), MX(B.x0 + 0.26, B.h + 0.035, cz), 0x5a5a52); // katlı battaniye (Can'ın tarafı)
      // cezve + iki fincan (fincanlar ic.kahve ile görünür)
      var ky = 0.88, kz = ANA.z0 + 0.3;
      BB.ekle(new T.CylinderGeometry(0.045, 0.055, 0.09, 12), MX(-3.15, ky + 0.045, kz), 0x9a7434);
      BB.ekle(new T.CylinderGeometry(0.048, 0.045, 0.012, 12), MX(-3.15, ky + 0.094, kz), 0xb08a42);
      BB.ekle(new T.CylinderGeometry(0.008, 0.008, 0.2, 5), MX(-3.15 + 0.13, ky + 0.1, kz + 0.04, 0, -0.3, PI / 2 - 0.25), 0x3a2414);
      BB.ekle(new T.BoxGeometry(0.16, 0.015, 0.12), MX(-2.75, ky + 0.008, kz + 0.02, 0, 0.1, 0), 0x8a7a5a); // tepsi
    })();
    // 3. perde: masada bir deste banknot (ic.para) ve zarf (ic.zarf)
    var PARA = { x: -1.36, z: 0.88 }, ZARF = { x: -1.5, z: 0.45 }, MASA_Y = 0.765;
    var paraG = new T.Group(); paraG.name = 'para'; paraG.visible = false; root.add(paraG);
    (function () {
      var B = new Birlestir();
      for (var i = 0; i < 3; i++) B.ekle(new T.BoxGeometry(0.155, 0.012, 0.072), MX(PARA.x + (i - 1) * 0.004, MASA_Y + 0.006 + i * 0.012, PARA.z, 0, 0.25 + (i - 1) * 0.05, 0), function (c, X, Y, Z) { var v = vn(X * 60, Z * 80); c.setRGB(0.56 + v * 0.1, 0.6 + v * 0.1, 0.48 + v * 0.08); });
      B.ekle(new T.BoxGeometry(0.03, 0.04, 0.076), MX(PARA.x, MASA_Y + 0.019, PARA.z, 0, 0.25, 0), 0x8a3a24); // kâğıt bant
      paraG.add(B.mesh(matVC));
    })();
    var zarfG = new T.Group(); zarfG.name = 'zarf'; zarfG.visible = false; root.add(zarfG);
    (function () {
      var B = new Birlestir();
      B.ekle(new T.BoxGeometry(0.22, 0.006, 0.12), MX(ZARF.x, MASA_Y + 0.003, ZARF.z, 0, -0.35, 0), 0x6a6448); // muşamba sarılı zarf
      B.ekle(new T.BoxGeometry(0.06, 0.008, 0.125), MX(ZARF.x + 0.05, MASA_Y + 0.005, ZARF.z - 0.02, 0, -0.35, 0), 0x3a3424);
      zarfG.add(B.mesh(matVC));
    })();
    var kahveG = new T.Group(); kahveG.name = 'kahve'; kahveG.visible = false; root.add(kahveG);
    (function () {
      var B = new Birlestir(), ky = 0.895, kz = ANA.z0 + 0.32;
      [[-2.8, 0], [-2.69, 0.05]].forEach(function (q) {
        B.ekle(new T.CylinderGeometry(0.045, 0.04, 0.01, 12), MX(q[0], ky, kz + q[1]), 0xe8e4d8);              // tabak
        B.ekle(new T.CylinderGeometry(0.028, 0.022, 0.05, 12, 1, true), MX(q[0], ky + 0.03, kz + q[1]), 0xf0ece0); // fincan
        B.ekle(new T.CircleGeometry(0.026, 12), MX(q[0], ky + 0.048, kz + q[1], -PI / 2, 0, 0), 0x2a160a);   // kahve
        B.ekle(new T.TorusGeometry(0.012, 0.003, 3, 8, PI), MX(q[0] + 0.03, ky + 0.03, kz + q[1], 0, 0, -PI / 2), 0xf0ece0);
      });
      kahveG.add(B.mesh(matVC));
    })();

    /* ---------- duvar saati ---------- */
    BB.ekle(new T.CylinderGeometry(0.17, 0.17, 0.05, 20), MX(-0.75, 1.95, ANA.z0 + 0.03, PI / 2, 0, 0), 0x3a2818);
    BB.ekle(new T.CircleGeometry(0.14, 20), MX(-0.75, 1.95, ANA.z0 + 0.056), 0xd8cfb4);
    BB.ekle(new T.BoxGeometry(0.012, 0.1, 0.005), MX(-0.75 + 0.03, 1.97, ANA.z0 + 0.06, 0, 0, -0.6), 0x111111);
    BB.ekle(new T.BoxGeometry(0.01, 0.13, 0.005), MX(-0.75 - 0.02, 1.9, ANA.z0 + 0.062, 0, 0, 2.6), 0x111111);
    BB.ekle(new T.BoxGeometry(0.04, 0.32, 0.03), MX(-0.75, 1.65, ANA.z0 + 0.03), 0x3a2818);
    BB.ekle(new T.CylinderGeometry(0.04, 0.04, 0.01, 10), MX(-0.75, 1.48, ANA.z0 + 0.05, PI / 2, 0, 0), 0x8a7030);
    // kapı yanında çizmeler, şemsiyelik, askı
    [0, 0.14].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.11, 0.35, 0.26), MX(1.65 + o, 0.175, 2.5), 0x151515); });
    ENGEL.push([1.5, 2.3, 1.95, 2.75]);

    /* ---------- dış kapının ardı: yağmurlu eşik ---------- */
    (function () {
      var z0 = ANA.z1 + 0.05;
      // ıslak taş döşeme
      var R = rnd(12);
      for (var i = 0; i < 22; i++) {
        var x = -0.4 + R() * 2.4, z = z0 + 0.2 + R() * 3.2, s = 0.3 + R() * 0.3;
        BB.ekle(new T.BoxGeometry(s, 0.05, s * (0.7 + R() * 0.4)), MX(x, 0.0, z, 0, R() * 3, 0), function (c) { var g = 0.18 + R() * 0.08; c.setRGB(g, g * 1.05, g * 1.1); });
      }
      BB.ekle(new T.BoxGeometry(1.4, 0.06, 0.5), MX(0.8, 0.0, z0 + 0.2), 0x3a3a36);
      zeminDortgen(BB, -3, z0, 4.5, z0 + 9, -0.02, false, function (c, X, Y, Z) { var n = vn(X * 1.5, Z * 1.5); c.setRGB(0.05 + n * 0.04, 0.09 + n * 0.05, 0.07 + n * 0.03); });
      // otlar (çapraz düzlemler)
      for (i = 0; i < 40; i++) {
        var gx = -2.5 + R() * 6.5, gz = z0 + 0.4 + R() * 6; if (gx > -0.6 && gx < 2.2 && gz < z0 + 3.6) continue;
        var gh = 0.3 + R() * 0.4;
        BB.ekle(new T.PlaneGeometry(0.3, gh), MX(gx, gh / 2, gz, 0, R() * 3, (R() - 0.5) * 0.4), 0x1a2a1c);
      }
    })();
    var disMat = new T.MeshBasicMaterial({ map: disDoku(true), color: 0xffffff, fog: false });
    var disPlan = new T.Mesh(new T.PlaneGeometry(36, 18), disMat); disPlan.position.set(5.1, 1.9, 14); disPlan.rotation.y = PI; root.add(disPlan);
    var penMat = new T.MeshBasicMaterial({ map: disDoku(false), color: 0xffffff, fog: false });
    var penPlan = new T.Mesh(new T.PlaneGeometry(9, 4.5), penMat); penPlan.position.set(ANA.x1 + 2.6, 1.5, 1.2); penPlan.rotation.y = -PI / 2; root.add(penPlan);
    var rpenPlan = new T.Mesh(new T.PlaneGeometry(8, 4), penMat); rpenPlan.position.set(-5.25, 1.4, RIZA.z1 + 2.2); rpenPlan.rotation.y = PI; root.add(rpenPlan);
    // cam: yağmur damlalı soğuk mavi
    var camTex = (function () {
      var c = kanvas(64, 64), ctx = c.getContext('2d'), R = rnd(77); ctx.fillStyle = 'rgba(120,170,180,0.18)'; ctx.fillRect(0, 0, 64, 64);
      for (var i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(200,230,235,' + (0.2 + R() * 0.4) + ')'; var x = R() * 64, y = R() * 64; ctx.fillRect(x, y, 1, 2 + R() * 6); }
      return new T.CanvasTexture(c);
    })();
    var camMat = new T.MeshBasicMaterial({ map: camTex, transparent: true, depthWrite: false, color: 0xffffff });
    var cam1 = new T.Mesh(new T.PlaneGeometry(PEN.z1 - PEN.z0, PEN.y1 - PEN.y0), camMat); cam1.position.set(ANA.x1 - 0.02, (PEN.y0 + PEN.y1) / 2, (PEN.z0 + PEN.z1) / 2); cam1.rotation.y = -PI / 2; root.add(cam1);
    var cam3 = new T.Mesh(new T.PlaneGeometry(WPEN.z1 - WPEN.z0, WPEN.y1 - WPEN.y0), camMat); cam3.position.set(ANA.x0 + 0.02, (WPEN.y0 + WPEN.y1) / 2, (WPEN.z0 + WPEN.z1) / 2); cam3.rotation.y = PI / 2; root.add(cam3);
    // batı penceresinin ardı: dış manzara (Rıza'nın odasına taşmaz: z < -0.95) + c_liman için yokuşta fenerler
    var wpenPlan = new T.Mesh(new T.PlaneGeometry(1.8, 2.2), penMat); wpenPlan.position.set(ANA.x0 - 0.75, 1.35, -1.85); wpenPlan.rotation.y = PI / 2; root.add(wpenPlan);
    var disFenerG = new T.Group(); disFenerG.visible = false; root.add(disFenerG);
    var disFenerler = [];
    for (var df = 0; df < 3; df++) { var sf = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); sf.scale.setScalar(0.09); disFenerG.add(sf); disFenerler.push(sf); }
    var cam2 = new T.Mesh(new T.PlaneGeometry(RPEN.x1 - RPEN.x0, RPEN.y1 - RPEN.y0), camMat); cam2.position.set((RPEN.x0 + RPEN.x1) / 2, (RPEN.y0 + RPEN.y1) / 2, RIZA.z1 - 0.02); cam2.rotation.y = PI; root.add(cam2);
    // pencere önünde zeminde soğuk ışık lekesi
    var soguk = new T.Mesh(new T.PlaneGeometry(1.4, 1.1), new T.MeshBasicMaterial({ map: glowTex, color: 0x183a44, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    soguk.rotation.x = -PI / 2; soguk.position.set(ANA.x1 - 0.7, 0.011, (PEN.z0 + PEN.z1) / 2); root.add(soguk);

    // eşikte yağmur
    var yagU = { uT: { value: 0 }, uSim: { value: 0 } };
    (function () {
      var N = 380, P = new Float32Array(N * 6), E = new Float32Array(N * 2), R = rnd(5);
      for (var i = 0; i < N; i++) { var x = -2.5 + R() * 6.5, y = R() * 3.4, z = ANA.z1 + 0.25 + R() * 6; P.set([x, y, z, x, y, z], i * 6); E[i * 2] = 0; E[i * 2 + 1] = 1; }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aE', new T.BufferAttribute(E, 1));
      var m = new T.LineSegments(g, new T.ShaderMaterial({
        uniforms: yagU, transparent: true, depthWrite: false,
        vertexShader: 'uniform float uT; attribute float aE; varying float vA; void main(){ vec3 p=position; float sp=11.0+fract(p.x*13.7)*4.0; p.y=mod(p.y-uT*sp,3.4); p.x+=p.y*0.25; p.y-=aE*0.28; p.x-=aE*0.07; vA=1.0-aE*0.8; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
        fragmentShader: 'uniform float uSim; varying float vA; void main(){ gl_FragColor=vec4(vec3(0.55,0.68,0.72)*(1.0+uSim*2.0),0.35*vA); }'
      }));
      m.frustumCulled = false; root.add(m);
    })();

    /* ---------- arka oda: küçük, karanlık, gerçek bir oda (karyola, kasa) — 2. perde ---------- */
    // Kendi ışığı yok (ışık bütçesi): ana odanın ışıkları duvardan geçtiği için yüzeyler köşe renkleriyle karartılır;
    // kapıdan uzaklaştıkça daha da kararır. Güney duvarı yok: ana odanın kuzey duvarı tek yüzlü, arka oda içinden bakan
    // kamera kapı tarafını görebilsin diye (ana odadan bakan kamerayı hiçbir şey kapatmaz).
    var arkaKarart = function (k) { return function (c, X, Y, Z) { var d = Math.hypot(X - (ak.x0 + ak.x1) / 2, Z - ANA.z0); c.multiplyScalar(k * (0.35 + 0.65 * Math.exp(-d * d / 2.2))); }; };
    (function () {
      var A = ARKA, kR = arkaKarart(0.5);
      var sv = function (c, X, Y, Z) { sivaRenk(c, X, Y, Z); kR(c, X, Y, Z); };
      duvar(BS, A.x0, A.z0, A.x1, A.z0, A.h, [0, 1], [[0.95, 1.4, 1.2, 1.6]], sv);  // kuzey (küçük, kapalı kepenkli pencere oyuğu)
      duvar(BS, A.x0, A.z0, A.x0, A.z1, A.h, [1, 0], [], sv);
      duvar(BS, A.x1, A.z0, A.x1, A.z1, A.h, [-1, 0], [], sv);
      zeminDortgen(BF, A.x0, A.z0, A.x1, A.z1 + 0.02, 0, false, function (c, X, Y, Z) { tahtaRenk(c, X, Y, Z); kR(c, X, Y, Z); c.multiplyScalar(1.25); }, 0.62);
      zeminDortgen(BC, A.x0, A.z0, A.x1, A.z1, A.h, true, function (c, X, Y, Z) { c.set(0x8a7a68); kR(c, X, Y, Z); }, 0.55);
      // pencere oyuğu: kapalı tahta kepenk (dışarıdan sızan soğuk çizgi)
      var px = A.x0 + 1.175, kz = A.z0;
      BB.ekle(new T.BoxGeometry(0.45, 0.4, 0.04), MX(px, 1.4, kz - 0.02), function (c, X, Y) { var v = vn(X * 30, Y * 3); c.setRGB(0.12 + v * 0.04, 0.08 + v * 0.02, 0.05); });
      BI.ekle(new T.PlaneGeometry(0.008, 0.36), MX(px, 1.4, kz + 0.002), 0x22383e);
      // tavan kirişi, süpürgelik
      BB.ekle(new T.BoxGeometry(0.14, 0.16, A.z1 - A.z0), MX((A.x0 + A.x1) / 2, A.h - 0.08, (A.z0 + A.z1) / 2), function (c, X, Y, Z) { c.set(0x2a1c12); kR(c, X, Y, Z); c.multiplyScalar(1.6); });
      // portatif karyola: demir çerçeve, ince yatak, gri battaniye, yastık
      var K = KARYOLA, cx = (K.x0 + K.x1) / 2, cz = (K.z0 + K.z1) / 2, w = K.x1 - K.x0, d = K.z1 - K.z0;
      var dem = function (c, X, Y, Z) { c.set(0x1e2222); kR(c, X, Y, Z); c.multiplyScalar(1.6); };
      [[K.x0 + 0.03, K.z0 + 0.03], [K.x1 - 0.03, K.z0 + 0.03], [K.x0 + 0.03, K.z1 - 0.03], [K.x1 - 0.03, K.z1 - 0.03]].forEach(function (q) { BB.ekle(new T.CylinderGeometry(0.018, 0.018, K.y, 6), MX(q[0], K.y / 2, q[1]), dem); });
      [K.z0 + 0.03, K.z1 - 0.03].forEach(function (z) { BB.ekle(new T.CylinderGeometry(0.016, 0.016, w, 6), MX(cx, K.y - 0.06, z, 0, 0, PI / 2), dem); });
      [K.x0 + 0.03, K.x1 - 0.03].forEach(function (x) { BB.ekle(new T.CylinderGeometry(0.016, 0.016, d, 6), MX(x, K.y - 0.06, cz, PI / 2, 0, 0), dem); BB.ekle(new T.CylinderGeometry(0.014, 0.014, 0.35, 6), MX(x, K.y + 0.12, cz), dem); });
      BB.ekle(new T.BoxGeometry(w - 0.04, 0.09, d - 0.04), MX(cx, K.y - 0.005, cz), function (c, X, Y, Z) { c.set(0x6a6458); kR(c, X, Y, Z); c.multiplyScalar(1.5); });
      BB.ekle(new T.BoxGeometry(w * 0.62, 0.05, d + 0.02), MX(cx + w * 0.17, K.y + 0.055, cz + 0.005, 0, 0, 0.01), function (c, X, Y, Z) { var v = vn(X * 6, Z * 6); c.setRGB(0.3 + v * 0.05, 0.3 + v * 0.05, 0.28 + v * 0.04); kR(c, X, Y, Z); c.multiplyScalar(1.6); });
      BB.ekle(new T.BoxGeometry(0.4, 0.08, 0.3), MX(K.x0 + 0.28, K.y + 0.07, cz), function (c, X, Y, Z) { c.set(0x9a9480); kR(c, X, Y, Z); c.multiplyScalar(1.5); });
      // kasa (tahta sandık) + üstünde gaz lambası (sönük) ve teneke tabak
      var S = KASA2;
      BB.ekle(new T.BoxGeometry(S.w, S.h, S.d), MX(S.x, S.h / 2, S.z), function (c, X, Y, Z) { var v = vn(X * 20, Y * 6 + Z * 9); c.setRGB(0.32 + v * 0.06, 0.22 + v * 0.04, 0.13); kR(c, X, Y, Z); c.multiplyScalar(1.4); });
      [0.08, S.h - 0.06].forEach(function (y) { BB.ekle(new T.BoxGeometry(S.w + 0.01, 0.04, S.d + 0.01), MX(S.x, y, S.z), dem); });
      BB.ekle(new T.CylinderGeometry(0.06, 0.07, 0.08, 10), MX(S.x - 0.1, S.h + 0.04, S.z + 0.05), dem);
      BB.ekle(new T.CylinderGeometry(0.035, 0.035, 0.14, 8, 1, true), MX(S.x - 0.1, S.h + 0.15, S.z + 0.05), function (c, X, Y, Z) { c.set(0x5a5040); kR(c, X, Y, Z); });
      BB.ekle(new T.CylinderGeometry(0.09, 0.08, 0.02, 12), MX(S.x + 0.12, S.h + 0.01, S.z - 0.05), function (c, X, Y, Z) { c.set(0x6a6a66); kR(c, X, Y, Z); });
      // duvarda çivide eski bir yağmurluk
      BB.ekle(new T.CylinderGeometry(0.12, 0.24, 0.9, 7, 1), MX(A.x1 - 0.1, 1.25, -4.3, 0.05, 0, 0, 0.42, 1, 1), function (c, X, Y, Z) { c.setRGB(0.14, 0.13, 0.08); kR(c, X, Y, Z); c.multiplyScalar(1.5); });
    })();

    /* ---------- Rıza'nın odası ---------- */
    (function () {
      // dolap
      var dx = -6.35, dz = RIZA.z0 + 0.28;
      BB.ekle(new T.BoxGeometry(1.0, 1.95, 0.55), MX(dx, 0.975, dz), 0x4a3220);
      BB.ekle(new T.BoxGeometry(1.08, 0.08, 0.6), MX(dx, 1.99, dz), 0x2c1c10);
      BB.ekle(new T.BoxGeometry(0.47, 1.6, 0.03), MX(dx - 0.245, 1.05, dz + 0.29), 0x523822);
      BB.ekle(new T.BoxGeometry(0.03, 0.08, 0.03), MX(dx - 0.04, 1.05, dz + 0.31), 0x8a7a50);
      // aralık sağ kanat, içinde kazaklar ve battaniyeler
      BB.ekle(new T.BoxGeometry(0.47, 1.6, 0.03), MX(dx + 0.25 + Math.sin(0.9) * 0.2, 1.05, dz + 0.28 + Math.sin(0.9) * 0.23, 0, -0.9, 0), 0x523822);
      BB.ekle(new T.BoxGeometry(0.44, 1.55, 0.02), MX(dx + 0.25, 1.05, dz + 0.27), 0x120c08);
      [0x8a8070, 0x3a4250, 0x6a5040].forEach(function (c, i) { BB.ekle(new T.BoxGeometry(0.12, 0.6, 0.38), MX(dx + 0.12 + i * 0.13, 1.4, dz + 0.02, 0, 0, 0.04 * (i - 1)), c); });
      for (var i = 0; i < 4; i++) BB.ekle(new T.BoxGeometry(0.4, 0.09, 0.42), MX(dx + 0.25, 0.25 + i * 0.1, dz + 0.02, 0, (i - 1.5) * 0.04, 0), [0x6a6050, 0x504a40, 0x7a7060, 0x5a4a3a][i]);
      // harita
      var hm = new T.Mesh(new T.PlaneGeometry(1.15, 0.8), new T.MeshLambertMaterial({ map: haritaDoku() }));
      hm.position.set(SANDIK.x, 1.55, RIZA.z0 + 0.015); hm.rotation.z = 0.015; root.add(hm);
      [[-0.55, 0.38], [0.55, 0.38], [-0.55, -0.38], [0.55, -0.38]].forEach(function (o) { BB.ekle(new T.CylinderGeometry(0.012, 0.012, 0.02, 5), MX(SANDIK.x + o[0], 1.55 + o[1], RIZA.z0 + 0.02, PI / 2, 0, 0), 0x777777); });
      // yatak
      var bx0 = -6.88, bx1 = -5.95, bz0 = 0.74, bz1 = 2.72, bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2;
      BB.ekle(new T.BoxGeometry(0.86, 0.18, 1.9), MX(bcx, 0.48, bcz), 0x8a8070);
      BB.ekle(new T.BoxGeometry(0.9, 0.12, 1.25), MX(bcx + 0.02, 0.6, bcz + 0.25, 0.02, 0.03, 0.04), 0x4a4a46);
      BB.ekle(new T.BoxGeometry(0.55, 0.12, 0.3), MX(bcx, 0.62, bz1 - 0.22), 0xb0a890);
      [bz0 + 0.02, bz1 - 0.02].forEach(function (z, k) {
        var hh = k ? 1.05 : 0.8;
        [bx0 + 0.03, bx1 - 0.03].forEach(function (x) { BB.ekle(new T.CylinderGeometry(0.02, 0.02, hh, 6), MX(x, hh / 2, z), 0x1e2222); });
        BB.ekle(new T.CylinderGeometry(0.015, 0.015, bx1 - bx0, 6), MX(bcx, hh - 0.02, z, 0, 0, PI / 2), 0x1e2222);
        for (var r = 1; r < 6; r++) BB.ekle(new T.CylinderGeometry(0.008, 0.008, hh - 0.45, 4), MX(bx0 + r * (bx1 - bx0) / 6, 0.4 + (hh - 0.45) / 2, z), 0x1e2222);
      });
      [bx0 + 0.03, bx1 - 0.03].forEach(function (x) { BB.ekle(new T.CylinderGeometry(0.015, 0.015, bz1 - bz0, 6), MX(x, 0.38, bcz, PI / 2, 0, 0), 0x1e2222); });
      // masa + fener + pipo + kitap
      var tx = -4.22, tz = 2.42;
      BB.ekle(new T.BoxGeometry(0.72, 0.05, 0.52), MX(tx, 0.72, tz), 0x4a3422);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.05, 0.7, 0.05), MX(tx + o[0] * 0.32, 0.35, tz + o[1] * 0.22), 0x3a281a); });
      BB.ekle(new T.CylinderGeometry(0.07, 0.08, 0.04, 10), MX(tx + 0.18, 0.765, tz - 0.05), 0x5a4020);
      BB.ekle(new T.CylinderGeometry(0.06, 0.06, 0.2, 8, 1, true), MX(tx + 0.18, 0.88, tz - 0.05), 0x2a2018);
      BI.ekle(new T.CylinderGeometry(0.045, 0.045, 0.14, 8), MX(tx + 0.18, 0.87, tz - 0.05), 0xffc070);
      BB.ekle(new T.ConeGeometry(0.07, 0.06, 8), MX(tx + 0.18, 1.01, tz - 0.05), 0x2a2018);
      BB.ekle(new T.BoxGeometry(0.2, 0.05, 0.26), MX(tx - 0.18, 0.77, tz + 0.05, 0, 0.3, 0), 0x3a1c14);
      BB.ekle(new T.CylinderGeometry(0.06, 0.06, 0.015, 10), MX(tx - 0.05, 0.755, tz - 0.12), 0x6a6a66);
      BB.ekle(new T.CylinderGeometry(0.008, 0.008, 0.14, 5), MX(tx - 0.12, 0.76, tz - 0.16, 0, 0, PI / 2 - 0.2), 0x2a1a10);
      // çizme, eski gazeteler
      [0, 0.15].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.11, 0.4, 0.28), MX(-5.55 + o, 0.2, 2.45, 0, 0.2, o ? 0.25 : 0), 0x201812); });
      for (i = 0; i < 6; i++) BB.ekle(new T.BoxGeometry(0.42, 0.02, 0.3), MX(-3.95, 0.01 + i * 0.022, 0.0, 0, i * 0.12, 0), 0xb8ae94);
    })();
    var rizaGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    rizaGlow.position.set(-4.04, 0.88, 2.37); rizaGlow.scale.setScalar(0.6); root.add(rizaGlow);
    ENGEL.push([-4.2, -0.2, -3.65, 0.2]); // gazete yığını

    /* ---------- sandık (oyma ceviz) ---------- */
    var sandikG = new T.Group(); sandikG.position.set(SANDIK.x, 0, SANDIK.z); root.add(sandikG);
    var BSd = new Birlestir();
    var ceviz = function (c, X, Y, Z, nx, ny, nz) { var n = vn(X * 9 + Y * 3, Z * 9); c.setRGB(0.3 + n * 0.08, 0.17 + n * 0.05, 0.09 + n * 0.03); };
    var W = SANDIK.w, Dd = SANDIK.d, Hh = SANDIK.h - 0.08, t = 0.04;
    BSd.ekle(new T.BoxGeometry(W, 0.04, Dd), MX(0, 0.06, 0), ceviz);
    BSd.ekle(new T.BoxGeometry(W, Hh, t), MX(0, Hh / 2 + 0.04, Dd / 2 - t / 2), ceviz);
    BSd.ekle(new T.BoxGeometry(W, Hh, t), MX(0, Hh / 2 + 0.04, -Dd / 2 + t / 2), ceviz);
    BSd.ekle(new T.BoxGeometry(t, Hh, Dd), MX(W / 2 - t / 2, Hh / 2 + 0.04, 0), ceviz);
    BSd.ekle(new T.BoxGeometry(t, Hh, Dd), MX(-W / 2 + t / 2, Hh / 2 + 0.04, 0), ceviz);
    [-1, 1].forEach(function (s) { BSd.ekle(new T.BoxGeometry(0.06, 0.05, 0.06), MX(s * (W / 2 - 0.04), 0.025, Dd / 2 - 0.04), 0x2a1810); BSd.ekle(new T.BoxGeometry(0.06, 0.05, 0.06), MX(s * (W / 2 - 0.04), 0.025, -Dd / 2 + 0.04), 0x2a1810); });
    // oyma paneller ve demir köşebentler
    [-0.3, 0.3].forEach(function (o) {
      BSd.ekle(new T.BoxGeometry(0.36, 0.26, 0.015), MX(o, 0.28, Dd / 2 + 0.006), function (c, X, Y) { var r = Math.hypot(X - o, (Y - 0.28) * 1.3); c.setRGB(0.22 + 0.1 * Math.cos(r * 40), 0.12 + 0.05 * Math.cos(r * 40), 0.07); });
      BSd.ekle(new T.TorusGeometry(0.08, 0.012, 4, 14), MX(o, 0.28, Dd / 2 + 0.015), 0x3a2010);
    });
    [-1, 1].forEach(function (s) { BSd.ekle(new T.BoxGeometry(0.05, Hh, 0.012), MX(s * (W / 2 - 0.025), Hh / 2 + 0.04, Dd / 2 + 0.006), 0x2c2a26); });
    BSd.ekle(new T.BoxGeometry(0.09, 0.12, 0.015), MX(0, Hh - 0.04, Dd / 2 + 0.01), 0x6a5a30);
    // iç taban (koyu) + eski bez
    BSd.ekle(new T.BoxGeometry(W - 2 * t, 0.01, Dd - 2 * t), MX(0, 0.085, 0), 0x1a0e08);
    BSd.ekle(new T.BoxGeometry(0.3, 0.08, Dd - 0.1), MX(-W / 2 + 0.22, 0.13, 0), 0x5a5444);
    var sandikMesh = BSd.mesh(matVC); sandikG.add(sandikMesh);
    // zarf (muşambaya sarılı)
    // açık renkli, mumlu muşamba: karanlık sandık dibinde 1.6 m'lik kameradan okunsun (hafif sıcak öz-ışıma)
    var zarf = new T.Mesh(new T.BoxGeometry(0.26, 0.025, 0.17), new T.MeshLambertMaterial({ color: 0x9a9060, emissive: 0x241a0c }));
    zarf.position.set(0.18, 0.103, 0.0); zarf.rotation.y = 0.15; sandikG.add(zarf);
    var ip = new T.Mesh(new T.BoxGeometry(0.014, 0.03, 0.18), new T.MeshLambertMaterial({ color: 0xc8b480, emissive: 0x201408 })); ip.position.set(0.18, 0.105, 0); ip.rotation.y = 0.15; sandikG.add(ip);
    // kenar ışıltısı: tahta kalkınca zarfın çevresinde soluk sıcak hale (ışık değil, katkılı sprite)
    var zarfHale = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 }));
    zarfHale.position.set(0.18, 0.14, 0.0); zarfHale.scale.set(0.55, 0.38, 1); zarfHale.visible = false; sandikG.add(zarfHale);
    // yeni tahta (sahte taban)
    var tahtaG = new T.Group(); tahtaG.position.set(-0.08, 0.125, -Dd / 2 + t); sandikG.add(tahtaG);
    var tahtaM = new T.Mesh(new T.BoxGeometry(0.62, 0.02, Dd - 2 * t), new T.MeshLambertMaterial({ color: 0x9a7650 })); tahtaM.position.set(0.15, 0, (Dd - 2 * t) / 2); tahtaG.add(tahtaM);
    // kapak (menteşe arkada)
    var kapakG = new T.Group(); kapakG.position.set(0, SANDIK.h - 0.04, -Dd / 2); sandikG.add(kapakG);
    var BL = new Birlestir();
    BL.ekle(new T.BoxGeometry(W + 0.03, 0.05, Dd + 0.03), MX(0, 0.025, Dd / 2), ceviz);
    BL.ekle(new T.CylinderGeometry(Dd / 2 + 0.015, Dd / 2 + 0.015, W + 0.03, 16, 1, false, 0, PI), MX(0, 0.05, Dd / 2, 0, 0, PI / 2, 1, 1, 0.35), ceviz);
    [-0.35, 0, 0.35].forEach(function (o) { BL.ekle(new T.BoxGeometry(0.05, 0.12, Dd + 0.05), MX(o, 0.05, Dd / 2), 0x2c2a26); });
    BL.ekle(new T.BoxGeometry(0.5, 0.012, 0.25), MX(0, 0.1 + 0.005, Dd / 2, 0, 0, 0), function (c, X, Y, Z) { var r = Math.hypot(X * 2, (Z - Dd / 2) * 3); c.setRGB(0.2 + 0.08 * Math.cos(r * 30), 0.11, 0.06); });
    var kapakM = BL.mesh(matVC); kapakG.add(kapakM);

    /* ---------- kapılar (menteşeli gruplar) ---------- */
    function kapiYap(px, pz, w, h, taban, acDelta, koyu) {
      var g = new T.Group(); g.position.set(px, 0, pz); g.rotation.y = taban; root.add(g);
      var B = new Birlestir(), n = Math.round(w / 0.16);
      for (var i = 0; i < n; i++) B.ekle(new T.BoxGeometry(w / n - 0.006, h - 0.02, 0.045), MX((i + 0.5) * w / n, h / 2, 0), (function (k) { return function (c, X, Y, Z) { var v = vn(X * 20 + k * 7, Y * 2); var b = koyu ? 0.6 : 1; c.setRGB((0.28 + v * 0.08) * b, (0.18 + v * 0.05) * b, (0.11 + v * 0.03) * b); }; })(i));
      [0.3, h - 0.35].forEach(function (y) { B.ekle(new T.BoxGeometry(w - 0.06, 0.12, 0.03), MX(w / 2, y, 0.035), 0x2e1e12); B.ekle(new T.BoxGeometry(w - 0.06, 0.12, 0.03), MX(w / 2, y, -0.035), 0x2e1e12); });
      B.ekle(new T.BoxGeometry(0.035, Math.hypot(w - 0.1, h - 0.75), 0.03), MX(w / 2, h / 2, 0.035, 0, 0, Math.atan2(w - 0.1, h - 0.75)), 0x2e1e12);
      [1, -1].forEach(function (s) { B.ekle(new T.BoxGeometry(0.05, 0.1, 0.03), MX(w - 0.12, 1.0, s * 0.045), 0x1a1a1a); B.ekle(new T.SphereGeometry(0.025, 8, 6), MX(w - 0.12, 1.0, s * 0.075), 0x7a6a40); });
      [0.3, h - 0.35].forEach(function (y) { B.ekle(new T.BoxGeometry(0.22, 0.04, 0.05), MX(0.11, y, 0), 0x1a1a1a); });
      var m = B.mesh(matVC); g.add(m);
      return { g: g, taban: taban, delta: acDelta, a: 0, hedef: 0 };
    }
    var KAPILAR = {
      dis: kapiYap(dk.x0, ANA.z1 - 0.03, dk.x1 - dk.x0, dk.h, 0, 1.55, false),
      riza: kapiYap(ANA.x0 - 0.075, rk.z1, rk.z1 - rk.z0, rk.h, PI / 2, -PI / 2 * 0.95, true),
      arka: kapiYap(ak.x0, ANA.z0 - 0.03, ak.x1 - ak.x0, ak.h, 0, 1.5, true)
    };

    /* birleşik statik meshler */
    root.add(BS.mesh(matSiva)); root.add(BF.mesh(matTahta)); root.add(BC.mesh(matTavan));
    var mY = BY.mesh(new T.MeshLambertMaterial({ vertexColors: true, map: tasYamaDoku(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); mY.name = 'tasYamalari'; root.add(mY);
    var mB = BB.mesh(matVC); mB.name = 'esyalar'; root.add(mB);
    root.add(BI.mesh(matIsik)); root.add(BW.mesh(new T.MeshBasicMaterial({ vertexColors: true })));

    /* ---------- ışıklar ---------- */
    var hemi = new T.HemisphereLight(0x45626e, 0x2a1c12, 0.62); root.add(hemi);
    var sobaIsik = new T.PointLight(0xff6a22, 1.8, 7.0, 1.55); sobaIsik.position.set(SOBA.x, 0.55, SOBA.z + 0.55); root.add(sobaIsik);
    var lambaIsik = new T.PointLight(0xffbf6a, 1.05, 7.5, 1.2); lambaIsik.position.set(3.15, MASA.h + 0.45, -1.45); root.add(lambaIsik);
    // Rıza'nın odası: masadaki fener odayı taşır (harita, dolap, sandık okunur); ışık fenerin hemen üstünde, odaya doğru
    var rizaIsik = new T.PointLight(0xffa850, 1.45, 8.5, 1.45); rizaIsik.position.set(-4.25, 1.15, 2.1); root.add(rizaIsik);
    var icSis = new T.FogExp2(0x070a0c, 0.03), icArka = new T.Color(0x05080a);

    /* ---------- noktalar (dünya koordinatı) ---------- */
    function N(x, y, z, yon, ek) { var o = { x: +(x + OX).toFixed(3), y: y, z: +z.toFixed(3) }; if (yon !== undefined) o.yon = +yon.toFixed(4); if (ek) for (var k in ek) o[k] = ek[k]; return o; }
    function yonu(fx, fz, tx, tz) { return Math.atan2(tx - fx, tz - fz); }
    ic.noktalar = {
      giris: N(0.8, 0, 1.95, PI),
      kapiIc: N(0.8, 0, 2.2, 0),
      kapiDis1: N(0.55, 0, 3.45, PI),
      kapiDis2: N(1.3, 0, 3.8, PI),
      pencere: N(2.95, 0, 1.25, PI / 2),
      soba: N(SOBA.x, 0, SOBA.z),
      tabure: N(TABURE.x, 0, TABURE.z, yonu(TABURE.x, TABURE.z, SOBA.x, SOBA.z), { koltukY: 0.45 }),
      tabureYani: N(-0.8, 0, -1.88, yonu(-0.8, -1.88, TABURE.x, TABURE.z)),
      telsiz: N(2.32, 0, -1.0, PI / 2),
      telsizBak: N(3.04, MASA.h + 0.16, -1.0),
      mutfak: N(-2.75, 0, -1.6, yonu(-2.75, -1.6, -2.05, -1.2)),
      mutfak1: N(-2.75, 0, -1.6, yonu(-2.75, -1.6, -2.05, -1.2)),
      mutfak2: N(-2.05, 0, -1.2, yonu(-2.05, -1.2, -2.75, -1.6)),
      nerminYer: N(-0.85, 0, 2.3, PI),
      canYer: N(1.15, 0, -1.35, yonu(1.15, -1.35, SOBA.x, SOBA.z)),
      sevketYer: N(1.85, 0, -1.9, yonu(1.85, -1.9, SOBA.x, SOBA.z)),
      halilAyak: N(-0.6, 0, -0.75, 0),
      arkaKapi: N((ak.x0 + ak.x1) / 2, 0, -2.2, PI),
      rizaKapi: N(-3.0, 0, (rk.z0 + rk.z1) / 2, -PI / 2),
      rizaIc: N(-4.15, 0, (rk.z0 + rk.z1) / 2, -PI / 2),
      harita: N(SANDIK.x - 0.15, 0, 0.3, PI, { nesne: { x: SANDIK.x + OX, y: 1.55, z: RIZA.z0 + 0.015 } }),
      dolap: N(-6.35, 0, 0.25, PI, { nesne: { x: -6.35 + OX, y: 1.0, z: RIZA.z0 + 0.28 } }),
      sandik: N(SANDIK.x, 0, 0.12, PI, { nesne: { x: SANDIK.x + OX, y: SANDIK.h, z: SANDIK.z }, zarf: { x: SANDIK.x + 0.18 + OX, y: 0.1, z: SANDIK.z } }),
      boru: N(SOBA.x - 0.1, 1.35, SOBA.z + 0.035),
      // --- 2. perde ---
      arkaIc: N((ARKA_SERIT.x0 + ARKA_SERIT.x1) / 2, 0, -3.3, PI),
      arkaYatak: N(2.4, 0, KARYOLA.z1 - 0.12, 0, { koltukY: KARYOLA.y + 0.05 }),
      telsizArka: N(2.64, 0, -0.32, yonu(2.64, -0.32, 3.3, -0.85)),
      sobaTabure2: N(TABURE2.x, 0, TABURE2.z, 0, { koltukY: 0.45 }),
      nerminOtur: N(-2.4, 0, (BANK.z0 + BANK.z1) / 2 - 0.04, PI, { koltukY: BANK.h }),
      canOtur: N(-2.92, 0, (BANK.z0 + BANK.z1) / 2 - 0.04, PI, { koltukY: BANK.h }),
      mutfakKahve1: N(-3.08, 0, -1.78, yonu(-3.08, -1.78, -2.45, -1.42)),
      mutfakKahve2: N(-2.45, 0, -1.42, yonu(-2.45, -1.42, -3.08, -1.78)),
      kapiOnu: N(0.8, 0, 0.95, PI),
      halilEsik: N((ARKA_SERIT.x0 + ARKA_SERIT.x1) / 2, 0, ANA.z0, 0)
    };
    /* 3. perde noktaları (mevcutlar değişmez; pencere'ye yalnız .nesne eklenir) */
    (function () {
      var NK = ic.noktalar;
      NK.pencere.nesne = { x: ANA.x1 + OX, y: (PEN.y0 + PEN.y1) / 2, z: (PEN.z0 + PEN.z1) / 2 };
      NK.pencereBati = N(-2.95, 0, (WPEN.z0 + WPEN.z1) / 2, -PI / 2, { nesne: { x: ANA.x0 + OX, y: (WPEN.y0 + WPEN.y1) / 2, z: (WPEN.z0 + WPEN.z1) / 2 }, cekil: N(-2.45, 0, (WPEN.z0 + WPEN.z1) / 2 + 0.15, -PI / 2) });
      NK.kapiIcGiren = N(0.8, 0, 2.2, PI);
      NK.kapiDis = N(0.8, 0, 3.3, PI);
      NK.masaYani = N(-1.3, 0, 0.02, 0, { nesne: { x: PARA.x + OX, y: MASA_Y, z: PARA.z } });
      NK.sobaKoltuk = N(TABURE.x, 0, TABURE.z, yonu(TABURE.x, TABURE.z, SOBA.x, SOBA.z), { koltukY: 0.45, ayni: 'tabure' });
      NK.rehine = N(0.7, 0, 0.1, PI, { kapiYonu: 0, bitis: N(0.8, 0, 2.05, PI) });
      // Halil'in yığıldığı yer: gövde x boyunca (baş +x'te), 0.55 m çevresi ve 1.9 m'den uzun boş şerit
      NK.halilYer = N(-0.3, 0, 0.55, PI / 2, { bas: N(1.45, 0.12, 0.55), merkez: N(0.55, 0, 0.55), uzunluk: 1.9 });
      NK.bekciDiz = N(1.9, 0, 0.6, -PI / 2, { diz: N(1.62, 0.48, 0.58) });
    })();

    /* ---------- zemin ---------- */
    function icinde(r, x, z, m) { return x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m; }
    ic.zemin = function (wx, wz) {
      var x = wx - OX, z = wz;
      var ana = x > ANA.x0 + MARJ && x < ANA.x1 - MARJ && z > ANA.z0 + MARJ && z < ANA.z1 - MARJ;
      var rAcik = KAPILAR.riza.hedef > 0.5 && KAPILAR.riza.a > 0.6;
      var gecit = rAcik && x >= RIZA.x1 - 0.3 && x <= ANA.x0 + 0.3 && z > rk.z0 + 0.12 && z < rk.z1 - 0.12;
      var riza = rAcik && x > RIZA.x0 + MARJ && x < RIZA.x1 - MARJ && z > RIZA.z0 + MARJ && z < RIZA.z1 - MARJ;
      var aAcik = KAPILAR.arka.hedef > 0.5 && KAPILAR.arka.a > 0.6;
      var arka = aAcik && x > ARKA_SERIT.x0 && x < ARKA_SERIT.x1 && z > ARKA_SERIT.z0 && z < ANA.z0 + MARJ + 0.05;
      var arkaOda = aAcik && x > ARKA.x0 + MARJ && x < ARKA.x1 - MARJ && z > ARKA.z0 + MARJ && z < ARKA.z1 - MARJ; // 2. perde: arka odanın içi
      if (!ana && !gecit && !riza && !arka && !arkaOda) return null;
      if (arkaOda && !arka && x < ak.x0 + 0.17 && z > ANA.z0 - 1.05) return null; // içeri açılmış arka kapı kanadı ve ardındaki kapalı cep
      for (var i = 0; i < ENGEL.length; i++) if (icinde(ENGEL[i], x, z, MARJ * 0.8)) return null;
      // açık kapı kanatları
      var d = KAPILAR.dis; if (d.a > 0.3 && x > dk.x0 - 0.12 && x < dk.x0 + 0.22 && z > ANA.z1 - 1.05 && z < ANA.z1) return null;
      var r = KAPILAR.riza; if (r.a > 0.3 && x > ANA.x0 && x < ANA.x0 + 1.0 && z > rk.z1 - 0.12 && z < rk.z1 + 0.22) return null;
      return 0;
    };

    /* ---------- kapı yardımcı noktaları (yol bulma için) ---------- */
    // Her kapı: orta çizginin iki yanında, açıklığın ortasından geçen doğru üzerinde iki nokta.
    var KAPI_N = {
      dis: { mx: (dk.x0 + dk.x1) / 2, mz: ANA.z1, ix: (dk.x0 + dk.x1) / 2, iz: ANA.z1 - 0.45, dx: (dk.x0 + dk.x1) / 2, dz: ANA.z1 + 0.45, g: dk.x1 - dk.x0 - 0.06 },
      riza: { mx: (ANA.x0 + RIZA.x1) / 2, mz: (rk.z0 + rk.z1) / 2, ix: ANA.x0 + 0.45, iz: (rk.z0 + rk.z1) / 2, dx: RIZA.x1 - 0.45, dz: (rk.z0 + rk.z1) / 2, g: rk.z1 - rk.z0 - 0.06 },
      arka: { mx: (ARKA_SERIT.x0 + ARKA_SERIT.x1) / 2, mz: ANA.z0, ix: (ARKA_SERIT.x0 + ARKA_SERIT.x1) / 2, iz: ANA.z0 + 0.45, dx: (ARKA_SERIT.x0 + ARKA_SERIT.x1) / 2, dz: ANA.z0 - 0.45, g: ak.x1 - ak.x0 - 0.1 }
    };
    ic.kapiNoktalari = function (ad) {
      var k = KAPI_N[ad]; if (!k) return null;
      function p(x, z) { return { x: +(x + OX).toFixed(3), y: 0, z: +z.toFixed(3) }; }
      return { ic: p(k.ix, k.iz), dis: p(k.dx, k.dz), merkez: p(k.mx, k.mz), genislik: +k.g.toFixed(2), yon: +Math.atan2(k.dx - k.ix, k.dz - k.iz).toFixed(4), acik: ic.kapiAcik(ad) };
    };

    /* ---------- API ---------- */
    var ATES = 0.8, SIM = { t: -1 }, saat = 0;
    function kapiAd(ad) { return ad === 'on' ? 'dis' : ad; }
    ic.kapi = function (ad, acik) { var k = KAPILAR[kapiAd(ad)]; if (k) k.hedef = acik ? 1 : 0; };
    ic.kapiAcik = function (ad) { var k = KAPILAR[kapiAd(ad)]; return !!(k && k.hedef > 0.5); };
    ic.boru = function (b) { var var_ = b === undefined ? true : !!b; boruOrta.visible = var_; boruKopuk.visible = !var_; };
    ic.boruVar = function () { return boruOrta.visible; };
    ic.para = function (b) { paraG.visible = !!b; };
    ic.zarf = function (b) { zarfG.visible = !!b; };
    ic.pencereFenerler = function (b) { disFenerG.visible = !!b; };
    var SD = { kapak: 0, kapakH: 0, tahta: 0, tahtaH: 0 };
    ic.sandik = function (acik) { SD.kapakH = acik ? 1 : 0; };
    ic.tahta = function (acik) { SD.tahtaH = acik ? 1 : 0; };
    ic.ates = function (s) { ATES = clamp(+s || 0, 0, 1); };
    ic.telsizLamba = function (var_) { TELSIZ.lamba = !!var_; TELSIZ.cikis.visible = TELSIZ.lamba; };
    ic.telsizKapak = function (acik) { TELSIZ.kapakH = acik ? 1 : 0; };
    ic.kahve = function (g) { kahveG.visible = !!g; };
    ic.simsek = function () { SIM.t = 0; };
    ic.setAktif = function (a) {
      aktif = !!a; root.visible = aktif;
      if (aktif) { scene.fog = icSis; scene.background = icArka; }
    };
    ic.aktifMi = function () { return aktif; };
    function yaklas(cur, hedef, hiz, dt) { return cur < hedef ? Math.min(hedef, cur + hiz * dt) : Math.max(hedef, cur - hiz * dt); }
    function esn(a) { return a * a * (3 - 2 * a); }

    ic.update = function (dt, t) {
      dt = clamp(dt || 0, 0, 0.1);
      saat = t === undefined ? saat + dt : t;
      // kapılar (~0.9 s) — görünmezken de durum ilerler
      for (var ad in KAPILAR) { var k = KAPILAR[ad]; k.a = yaklas(k.a, k.hedef, 1.15, dt); k.g.rotation.y = k.taban + k.delta * esn(k.a); }
      SD.kapak = yaklas(SD.kapak, SD.kapakH, 1.0, dt); kapakG.rotation.x = -1.85 * esn(SD.kapak);
      SD.tahta = yaklas(SD.tahta, SD.tahtaH, 1.4, dt); tahtaG.rotation.x = -0.75 * esn(SD.tahta); tahtaG.position.y = 0.125 + 0.08 * esn(SD.tahta);
      zarfHale.visible = SD.tahta > 0.05; zarfHale.material.opacity = 0.32 * esn(SD.tahta) * (0.9 + 0.1 * Math.sin(saat * 3.1));
      // telsiz arka kapağı (~0.6 s) + lamba ışıltısı, kadran
      TELSIZ.kapak = yaklas(TELSIZ.kapak, TELSIZ.kapakH, 1.7, dt); TELSIZ.kapakG.rotation.z = -1.75 * esn(TELSIZ.kapak);
      var lt = TELSIZ.lamba ? 1 : 0, lf = 0.92 + 0.08 * Math.sin(saat * 17.0);
      TELSIZ.glow.material.opacity = lt * (0.15 + 0.55 * esn(TELSIZ.kapak)) * lf;
      TELSIZ.lambaMat.color.setRGB(0.88 * lf, 0.56 * lf, 0.25 * lf);
      TELSIZ.kadranMat.color.setRGB(lt ? 1 : 0.13, lt ? 1 : 0.11, lt ? 1 : 0.1);
      if (!aktif) return;
      // ateş titremesi
      var fl = 0.82 + 0.1 * Math.sin(saat * 11.3) + 0.06 * Math.sin(saat * 23.7 + 1.3) + 0.05 * (vn(saat * 6, 3.1) - 0.5) * 2;
      var a = ATES * fl;
      sobaIsik.intensity = 0.2 + 2.15 * a; // yakındaki yüzlere daha sıcak, uzağa aynı
      atesMat.color.setRGB(0.25 + 0.75 * a, 0.08 + 0.5 * a * a, 0.02 + 0.15 * a * a);
      atesGlow.material.opacity = 0.2 + 0.7 * a; atesGlow.scale.set(1.0 + 0.6 * a, 0.8 + 0.4 * a, 1);
      atesZemin.material.opacity = 0.3 + 0.7 * a;
      lambaIsik.intensity = 1.0 + 0.04 * Math.sin(saat * 7.1);
      rizaIsik.intensity = 1.42 + 0.07 * Math.sin(saat * 5.3 + 2) + 0.04 * Math.sin(saat * 13.1);
      // şimşek
      var f = 0;
      if (SIM.t >= 0) { SIM.t += dt; var tt = SIM.t; f = tt < 0.08 ? 1 : tt < 0.14 ? 0.25 : tt < 0.22 ? 0.85 : tt < 0.5 ? 0.85 * (1 - (tt - 0.22) / 0.28) : 0; if (tt > 0.55) SIM.t = -1; }
      hemi.intensity = 0.62 + f * 1.8; hemi.color.setRGB(0.27 + f * 0.4, 0.38 + f * 0.45, 0.43 + f * 0.5);
      var b = 0.75 + f * 2.0; disMat.color.setRGB(b, b, b * 1.05); penMat.color.setRGB(b * 1.2, b * 1.25, b * 1.3);
      soguk.material.color.setRGB(0.09 + f * 0.5, 0.23 + f * 0.6, 0.27 + f * 0.65);
      yagU.uT.value = saat; yagU.uSim.value = f;
      if (disFenerG.visible) for (var i = 0; i < disFenerler.length; i++) { // batı penceresinden: yokuşu tırmanan fenerler (uzak, sallanan)
        var ph = saat * 0.05 + i * 0.13, q = ph % 1;
        disFenerler[i].position.set(ANA.x0 - 0.55, 1.12 + q * 0.32 + 0.012 * Math.sin(saat * 5 + i), WPEN.z0 + 0.12 + (1 - q) * 0.4 + i * 0.06);
        disFenerler[i].material.opacity = (0.65 + 0.35 * Math.sin(saat * (6 + i))) * Math.min(1, q * 8, (1 - q) * 8);
      }
    };
    ic.update(0, 0);
    return ic;
  }

  F.IcMekan = { create: create, _doku: { tasYama: tasYamaDoku, siva: sivaDoku } };
})();
