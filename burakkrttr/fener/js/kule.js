/* Fener 3D — KULE modülü (F.Kule)
 * Fener kulesinin içi: zemin kat (kapı, demir döner merdivenin dibi, ağırlık kuyusu ve zincirde asılı saat ağırlığı,
 * gaz tenekeleri, halat, çivide fener) ve y = 18'de lamba odası (pirinç çerçeveli Fresnel merceği + lamba, saat
 * mekanizması + kurma kolu, pirinç kasa ve duvarla arasındaki dar aralık, batı tarafında indirilen kalın perde,
 * on iki köşeli camlık, dışarıda fırtınalı deniz, dönen huzmeler, gözcü kayığının feneri ve yaklaşan geminin ışıkları).
 * Ayrı bir set olarak dünyada (600, 0, 0) noktasında durur. three.js r128, global THREE.
 *
 * API (ARAYUZ3.md):
 *   F.Kule.create({scene, renderer, camera}) -> kule
 *   kule.root, kule.update(dt, t), kule.setAktif(bool), kule.aktifMi()
 *   kule.setKat('zemin' | 'lamba'), kule.kat, kule.zemin(x, z) -> number | null (yalnız geçerli kat)
 *   kule.merdiven(t) -> {x, y, z, yon}   t = 0 alt basamak ... 1 lamba odası tabanındaki merdiven ağzı; ≈ 2.5 tur
 *   kule.merdivenUzunluk (m)
 *   kule.noktalar, kule.agirlik(u), kule.mercekHiz(v), kule.perde(u), kule.gozcu(desen|null), kule.gozcuSon(),
 *   kule.gemi(u|null), kule.simsek()
 * Koordinat: kule ekseni yerel (0, *, 0) = dünya (600, *, 0). Açı φ: x = r·sinφ, z = r·cosφ (φ = 0 → +z, kapı tarafı;
 * φ = 90° → +x doğu; φ = -90° → -x batı). Deniz seviyesi bu sette y = -6 (ada platosu = zemin kat tabanı = 0).
 */
(function () {
  'use strict';
  var F = window.F = window.F || {};
  var T = THREE;
  var PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
  var OX = 600;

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
  function amod(a) { a = a % TAU; return a < 0 ? a + TAU : a; }
  function aciArada(f, a0, a1) { return amod(f - a0) <= amod(a1 - a0); } // f, a0'dan pozitif yönde a1'e giden yayın içinde mi
  function P(r, a, y) { return new T.Vector3(r * Math.sin(a), y, r * Math.cos(a)); }

  var _e = new T.Euler(), _q = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3();
  function MX(x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e); _v.set(x, y, z);
    if (sx === undefined) sx = 1; if (sy === undefined) sy = sx; if (sz === undefined) sz = sx;
    _s.set(sx, sy, sz);
    return new T.Matrix4().compose(_v, _q, _s);
  }
  /* yönlü kutu: a'dan b'ye uzanan, kesiti w×d olan çubuk */
  function cubuk(a, b, w, d) {
    var dir = new T.Vector3().subVectors(b, a), L = dir.length(), g = new T.BoxGeometry(w, L, d === undefined ? w : d);
    var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    var m = new T.Matrix4().compose(new T.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1));
    g.applyMatrix4(m); return g;
  }

  /* statik geometri birleştirici (malzeme başına tek çizim çağrısı) — icmekan.js ile aynı yapı */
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
    var Pp = new Float32Array(tot * 3), N = new Float32Array(tot * 3), C = new Float32Array(tot * 3), U = new Float32Array(tot * 2), o = 0;
    for (i = 0; i < this.p.length; i++) {
      var g = this.p[i], n = g.attributes.position.count;
      Pp.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); U.set(g.attributes.uv.array, o * 2);
      o += n; g.dispose();
    }
    var bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(Pp, 3)); bg.setAttribute('normal', new T.BufferAttribute(N, 3));
    bg.setAttribute('color', new T.BufferAttribute(C, 3)); bg.setAttribute('uv', new T.BufferAttribute(U, 2));
    bg.computeBoundingSphere(); this.p = [];
    return new T.Mesh(bg, mat);
  };

  /* ham üçgen listesinden geometri (normaller düz) */
  function ucgenGeo(arr, uvArr) {
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
    if (uvArr) g.setAttribute('uv', new T.Float32BufferAttribute(uvArr, 2));
    g.computeVertexNormals(); return g;
  }
  function dortlu(arr, A, B, C, D) { arr.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, A.x, A.y, A.z, C.x, C.y, C.z, D.x, D.y, D.z); }
  /* halka dilimi (yukarıdan bakınca a0..a1 arası, r0..r1), y0..y1 kalınlıkta, kapalı */
  function sektor(r0, r1, a0, a1, y0, y1, n) {
    var arr = [];
    for (var i = 0; i < n; i++) {
      var aa = a0 + (a1 - a0) * i / n, ab = a0 + (a1 - a0) * (i + 1) / n;
      dortlu(arr, P(r0, aa, y1), P(r1, aa, y1), P(r1, ab, y1), P(r0, ab, y1));
      dortlu(arr, P(r0, aa, y0), P(r0, ab, y0), P(r1, ab, y0), P(r1, aa, y0));
      dortlu(arr, P(r1, aa, y0), P(r1, ab, y0), P(r1, ab, y1), P(r1, aa, y1));
      dortlu(arr, P(r0, aa, y0), P(r0, aa, y1), P(r0, ab, y1), P(r0, ab, y0));
    }
    dortlu(arr, P(r0, a0, y0), P(r1, a0, y0), P(r1, a0, y1), P(r0, a0, y1));
    dortlu(arr, P(r0, a1, y0), P(r0, a1, y1), P(r1, a1, y1), P(r1, a1, y0));
    return ucgenGeo(arr);
  }
  /* içe bakan silindir/koni yüzeyi (duvar): rb tabanda, rt tepede; nA köşe; düz=true ise çokgen (yüz normalleri) */
  function icSilindir(rb, rt, y0, y1, a0, a1, nA, nY, uS, vS, duz) {
    var arr = [], nor = [], uv = [];
    for (var i = 0; i < nA; i++) for (var j = 0; j < nY; j++) {
      var aa = a0 + (a1 - a0) * i / nA, ab = a0 + (a1 - a0) * (i + 1) / nA;
      var ya = y0 + (y1 - y0) * j / nY, yb = y0 + (y1 - y0) * (j + 1) / nY;
      var ra = rb + (rt - rb) * (ya - y0) / (y1 - y0), rbb = rb + (rt - rb) * (yb - y0) / (y1 - y0);
      var A = P(ra, aa, ya), B = P(ra, ab, ya), C = P(rbb, ab, yb), D = P(rbb, aa, yb);
      // içe bakan: A, D, C, B sırası
      [A, D, C, A, C, B].forEach(function (p) { arr.push(p.x, p.y, p.z); });
      var am = (aa + ab) / 2;
      [aa, aa, ab, aa, ab, ab].forEach(function (a, k) { var q = duz ? am : a; nor.push(-Math.sin(q), 0, -Math.cos(q)); });
      var ua = aa * Math.max(rb, rt) * uS, ub = ab * Math.max(rb, rt) * uS;
      uv.push(ua, ya * vS, ua, yb * vS, ub, yb * vS, ua, ya * vS, ub, yb * vS, ub, ya * vS);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return g;
  }

  /* ---------------- dokular ---------------- */
  function pv(x, y, Pd) { // döşenebilir değer gürültüsü
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    function h(a, b) { return hash2(((a % Pd) + Pd) % Pd, ((b % Pd) + Pd) % Pd); }
    var a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function duvarDoku() { // kireç badanalı moloz taş: sıra sıra taşlar, harç izleri badananın altından belli
    var N = 512, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(71), img = ctx.createImageData(N, N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var n = pv(x / 64, y / 64, 8) * 0.5 + pv(x / 16 + 3, y / 16, 32) * 0.3 + pv(x / 5, y / 5 + 7, 102) * 0.2;
      var v = 0.78 + (n - 0.5) * 0.3 + (hash2(x, y) - 0.5) * 0.05;
      var k = (y * N + x) * 4; img.data[k] = v * 206; img.data[k + 1] = v * 204; img.data[k + 2] = v * 192; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // taş sıraları: badananın altında hafif gölgeli harç çizgileri + taş kabartısı
    var rowY = 0;
    while (rowY < N) {
      var rh = 34 + R() * 22, x0 = -R() * 60;
      while (x0 < N) {
        var w = 50 + R() * 70;
        for (var ox = -N; ox <= 0; ox += N) {
          ctx.fillStyle = 'rgba(255,250,236,' + (0.05 + R() * 0.07) + ')'; ctx.fillRect(x0 + 4 + ox + N, rowY + 4, w - 8, rh * 0.45);
          ctx.fillStyle = 'rgba(40,34,26,' + (0.05 + R() * 0.06) + ')'; ctx.fillRect(x0 + 4 + ox + N, rowY + rh * 0.6, w - 8, rh * 0.35);
          ctx.strokeStyle = 'rgba(60,54,44,0.32)'; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(x0 + ox + N + 2, rowY + 2 + R() * 3); ctx.lineTo(x0 + w + ox + N - 2, rowY + 2 + R() * 3); ctx.lineTo(x0 + w + ox + N - 1, rowY + rh - 2); ctx.stroke();
        }
        x0 += w;
      }
      rowY += rh;
    }
    for (var i = 0; i < 50; i++) { // rutubet ve is lekeleri
      var ex = R() * N, ey = R() * N, rx = 15 + R() * 60, ry = 20 + R() * 80;
      for (var ax = -N; ax <= N; ax += N) for (var ay = -N; ay <= N; ay += N) { ctx.fillStyle = 'rgba(70,62,40,' + R() * 0.09 + ')'; ctx.beginPath(); ctx.ellipse(ex + ax, ey + ay, rx, ry, 0, 0, TAU); ctx.fill(); }
    }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  }
  function zeminDoku() { // taş döşeme (kaba, aşınmış)
    var N = 512, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(19);
    ctx.fillStyle = '#2e2b27'; ctx.fillRect(0, 0, N, N);
    var y = 0;
    while (y < N) {
      var h = 70 + R() * 60; if (y + h > N - 40) h = N - y;
      var x = -R() * 80;
      while (x < N) {
        var w = 80 + R() * 110, g = 92 + R() * 38 | 0, t = R() * 10 | 0;
        for (var ox = 0; ox <= N; ox += N) {
          ctx.fillStyle = 'rgb(' + (g + t) + ',' + (g + 1) + ',' + (g - 6 - t) + ')';
          ctx.beginPath(); ctx.moveTo(x + 3 - ox, y + 3); ctx.lineTo(x + w - 3 - ox, y + 3 + R() * 3); ctx.lineTo(x + w - 3 - ox, y + h - 3); ctx.lineTo(x + 3 - ox, y + h - 3 - R() * 3); ctx.closePath(); ctx.fill();
        }
        x += w;
      }
      y += h;
    }
    var img = ctx.getImageData(0, 0, N, N);
    for (var yy = 0; yy < N; yy++) for (var xx = 0; xx < N; xx++) { var k = (yy * N + xx) * 4, n = 0.82 + 0.3 * (pv(xx / 32, yy / 32, 16) - 0.5) + (hash2(xx, yy) - 0.5) * 0.12; img.data[k] *= n; img.data[k + 1] *= n; img.data[k + 2] *= n; }
    ctx.putImageData(img, 0, 0);
    var tx = new T.CanvasTexture(c); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.anisotropy = 4; return tx;
  }
  function tahtaDoku() {
    var N = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(23), rows = 8, rh = N / rows;
    for (var r = 0; r < rows; r++) {
      var l = 0.7 + R() * 0.35;
      ctx.fillStyle = 'rgb(' + (118 * l | 0) + ',' + (82 * l | 0) + ',' + (54 * l | 0) + ')'; ctx.fillRect(0, r * rh, N, rh);
      for (var g = 0; g < 14; g++) {
        ctx.strokeStyle = 'rgba(40,24,12,' + (0.12 + R() * 0.2) + ')'; ctx.lineWidth = 1;
        var y = r * rh + R() * rh; ctx.beginPath(); ctx.moveTo(0, y);
        for (var x = 0; x <= N; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.05 + g) * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(15,8,4,0.85)'; ctx.fillRect(0, r * rh, N, 2);
      var cut = R() * N; ctx.fillRect(cut, r * rh, 2, rh);
      ctx.fillStyle = 'rgba(20,20,20,0.8)'; ctx.fillRect(cut - 6, r * rh + 5, 2, 2); ctx.fillRect(cut - 6, r * rh + rh - 7, 2, 2);
    }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t;
  }
  function gurultuDoku() { // döşenebilir 3 katmanlı gürültü (deniz/gök)
    var N = 128, c = kanvas(N, N), ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var k = (y * N + x) * 4;
      img.data[k] = 255 * (pv(x / 16, y / 16, 8) * 0.6 + pv(x / 8, y / 8, 16) * 0.4);
      img.data[k + 1] = 255 * (pv(x / 8 + 5, y / 8, 16) * 0.55 + pv(x / 4, y / 4 + 9, 32) * 0.45);
      img.data[k + 2] = 255 * (pv(x / 4 + 11, y / 4, 32) * 0.6 + pv(x / 2, y / 2 + 3, 64) * 0.4);
      img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function camDoku() { // yağmur damlalı cam: damlalar + akan izler (alfa)
    var W = 128, H = 256, c = kanvas(W, H), ctx = c.getContext('2d'), R = rnd(88);
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < 26; i++) { // akan izler (dikey, tekrarlı)
      var x = R() * W, y = R() * H, L = 30 + R() * 90, a = 0.06 + R() * 0.12;
      for (var oy = -H; oy <= 0; oy += H) {
        var g = ctx.createLinearGradient(0, y + oy, 0, y + oy + L); g.addColorStop(0, 'rgba(220,235,240,0)'); g.addColorStop(1, 'rgba(220,235,240,' + a + ')');
        ctx.strokeStyle = g; ctx.lineWidth = 1 + R() * 1.2; ctx.beginPath(); ctx.moveTo(x, y + oy + H); ctx.bezierCurveTo(x + 2, y + oy + H + L * 0.3, x - 2, y + oy + H + L * 0.6, x + (R() - 0.5) * 3, y + oy + H + L); ctx.stroke();
        ctx.fillStyle = 'rgba(215,228,232,' + (a + 0.12) + ')'; ctx.beginPath(); ctx.ellipse(x, y + oy + H + L, 1.6, 2.2, 0, 0, TAU); ctx.fill();
      }
    }
    for (i = 0; i < 110; i++) { var xx = R() * W, yy = R() * H, s = 0.6 + R() * 1.4; ctx.fillStyle = 'rgba(200,215,220,' + (0.05 + R() * 0.16) + ')'; ctx.beginPath(); ctx.ellipse(xx, yy, s, s * 1.2, 0, 0, TAU); ctx.fill(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function zincirDoku() {
    var W = 16, H = 64, c = kanvas(W, H), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H); ctx.strokeStyle = '#8a8a86'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(8, 16, 5, 13, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#6a6a66'; ctx.fillRect(6, 40, 4, 22);
    ctx.strokeStyle = '#2a2a28'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(8, 16, 6.5, 14.5, 0, 0, TAU); ctx.stroke();
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  function parilti() {
    var c = kanvas(64, 64), ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,210,140,0.55)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  }
  function nokta() { // keskin ışık noktası
    var c = kanvas(64, 64), ctx = c.getContext('2d'), g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c);
  }

  /* ---------------- yerleşim (yerel koordinat; dünya x = 600 + x) ---------------- */
  var LY0 = 18;                                  // lamba odası tabanı
  function duvarR(y) { return 2.3 - 0.35 * clamp(y / LY0, 0, 1); } // kule kuyusu iç yarıçapı (incelir)
  var LR = 1.8, LRI = LR * Math.cos(PI / 12);    // lamba odası: on iki köşe, çevre yarıçapı 1.8, iç (yüz) yarıçapı ≈ 1.739
  var CAM = { y0: 18.95, y1: 20.72 };            // camlık
  var MER = { N: 89, gen: 0.9, f0: -100 * DEG, tur: 2.5 };
  MER.d = MER.tur * TAU / MER.N;                 // basamak başına açı (≈ 10.1°)
  function merAci(s) { return MER.f0 - s * MER.d; }
  function merY(s) { return 0.2 * (s + 1); }     // s = 0 ilk basamak (0.2), s = 89 lamba odası tabanı (18.0)
  function merR(y) { return duvarR(y) - 0.47; }  // yürüme çizgisi
  var ACIK = { s0: 77.4, s1: 88.5, r0: 1.2 };   // lamba odası tabanındaki merdiven ağzı (s aralığı, iç yarıçap; ROTUS5: 1.0 -> 1.2, halka yürünebilsin)
  ACIK.a0 = merAci(ACIK.s1); ACIK.a1 = merAci(ACIK.s0); // a0 -> a1 pozitif yönde
  var KUYU = { x: 0, z: 0.42, h: 0.38 };          // ağırlık kuyusu (kare demir kafes) — merkez ve yarı genişlik
  var AGR = { x: 0.1, z: 0.62 };                  // ağırlık + zincir
  var LMB = { y: 19.52 };                         // lamba / mercek merkezi yüksekliği
  var MEK = { x0: -0.26, x1: 0.26, z0: 0.5, z1: 0.92, h: 0.9 }; // saat mekanizması kutusu (lamba odası, güney)
  var PERDE = { a0: -140 * DEG, a1: -40 * DEG, r: 1.6, ust: 20.62, alt: 18.98 };
  var KASA = { a: -135 * DEG, w: 0.62, d: 0.34, h: 0.9, bosluk: 0.05 }; // pirinç kasa (KB yüzüne dayalı)
  var MASA = { a: 45 * DEG, w: 0.68, d: 0.38, h: 0.74 };   // okuma masası (GD yüzüne dayalı)
  var MARJ = 0.22;
  /* 3. perde ekleri */
  var DOLAP = { s: 80.5, y0: 16.25, y1: 17.58, w: 0.64, ic: 1.0, der: 0.72, kay: 0.17 }; // oyuk: 1.0 x 0.72 m, kapı kanadı açılınca -teğet duvara yaslanır   // merdivenin üst sarmalında kuyu duvarında dar dolap
  DOLAP.a = merAci(DOLAP.s); DOLAP.r = duvarR(16.9); DOLAP.yarim = (DOLAP.w / 2 + 0.01) / DOLAP.r;
  var VANA = { a: -36.6 * DEG, r: 0.6, y: 18.88 };                              // yakıt borusu + vana çarkı (kaidenin güneybatısı)
  var KORK = { a: -60 * DEG, d: 1.64, y: 19.06, L: 0.86 };                       // demir tutamak (lamba odası, parapet iç yüzü)

  function create(opts) {
    var scene = opts.scene, renderer = opts.renderer, camera = opts.camera;
    var root = new T.Group(); root.name = 'kule'; root.position.set(OX, 0, 0); root.visible = false; scene.add(root);
    var K = { root: root, kat: 'zemin' };
    var aktif = false;

    /* ---------- ortak uniform'lar: mercek ışıltısı duvarlarda ---------- */
    var GU = { uMA: { value: 0 }, uMG: { value: 1 }, uMC: { value: new T.Vector3(OX, LMB.y, 0) }, uMR: { value: new T.Color(1.0, 0.62, 0.26) }, uPerde: { value: 0 } };
    function isiltiEkle(mat, guc) {
      mat.onBeforeCompile = function (sh) {
        for (var k in GU) sh.uniforms[k] = GU[k];
        sh.uniforms.uIG = { value: guc || 1 };
        sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = 'varying vec3 vGW; uniform float uMA; uniform float uMG; uniform vec3 uMC; uniform vec3 uMR; uniform float uPerde; uniform float uIG;\n' +
          sh.fragmentShader.replace('#include <dithering_fragment>', [
            '{ vec2 d2 = vGW.xz - uMC.xz; float rr = max(length(d2), 0.001); vec2 dn = d2 / rr; float g = 0.0;',
            '  for (int k = 0; k < 4; k++) { float a = uMA + float(k) * 1.5707963; float c = max(dot(dn, vec2(sin(a), cos(a))), 0.0); g += pow(c, 30.0); }',
            '  float w = 0.28 + 0.22 * rr; float hy = exp(-pow((vGW.y - uMC.y) / w, 2.0)) * smoothstep(0.55, 1.1, rr) * step(17.9, vGW.y);',
            '  gl_FragColor.rgb += uMR * g * hy * uMG * uIG * 1.4 * (0.4 + 0.6 * diffuseColor.rgb); }',
            '#include <dithering_fragment>'].join('\n'));
      };
      mat.customProgramCacheKey = function () { return 'kuleIsilti' + (guc || 1); };
      return mat;
    }

    /* ---------- malzemeler ---------- */
    var glowTex = parilti(), noktaTex = nokta(), gTex = gurultuDoku();
    var matDuvar = isiltiEkle(new T.MeshLambertMaterial({ vertexColors: true, map: duvarDoku() }));
    var matZemin = new T.MeshLambertMaterial({ vertexColors: true, map: zeminDoku() });
    // 3. perde: merdivenin üst kısmında kuyu duvarındaki dar dolap kapısının deliği (duvar parçası atılır)
    (function () {
      var ob = matDuvar.onBeforeCompile, fd = DOLAP.a, ca = Math.cos(DOLAP.yarim);
      matDuvar.onBeforeCompile = function (sh) {
        ob(sh);
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n { vec2 dp = vGW.xz - vec2(' + OX.toFixed(1) + ', 0.0); float dr = length(dp); if (dr > 1.86 && dr < 2.2 && vGW.y > ' + DOLAP.y0.toFixed(3) + ' && vGW.y < ' + DOLAP.y1.toFixed(3) + ' && dot(dp / dr, vec2(' + Math.sin(fd).toFixed(5) + ', ' + Math.cos(fd).toFixed(5) + ')) > ' + ca.toFixed(5) + ') discard; }');
      };
      matDuvar.customProgramCacheKey = function () { return 'kuleIsiltiDolap'; };
    })();
    var matTahta = isiltiEkle(new T.MeshLambertMaterial({ vertexColors: true, map: tahtaDoku() }));
    var matVC = isiltiEkle(new T.MeshLambertMaterial({ vertexColors: true }));
    var matPirinc = isiltiEkle(new T.MeshPhongMaterial({ vertexColors: true, color: 0x8a8a8a, shininess: 46, specular: 0x4a3a1c, emissive: 0x0a0602 }), 1.0);
    var matIsik = new T.MeshBasicMaterial({ vertexColors: true });

    var BD = new Birlestir(), BZ = new Birlestir(), BT = new Birlestir(), BV = new Birlestir(), BP = new Birlestir(), BI = new Birlestir();
    var duvarRenk = function (col, X, Y, Z) {
      var k = 0.62 + 0.38 * sstep(0.0, 1.4, Y);             // dipte rutubet
      k *= 0.86 + 0.2 * vn(Math.atan2(X, Z) * 3 + 11, Y * 0.6);
      if (Y < 17.9) k *= 0.75 + 0.25 * sstep(17.9, 12, Y) + 0.0; // tepeye doğru is
      if (Y >= 17.9) { col.setRGB(0.36, 0.42, 0.37); return; }  // lamba odası alt duvarı: koyu yeşil boyalı demir
      col.setRGB(0.86 * k, 0.85 * k, 0.8 * k);
    };

    /* ===================== ZEMİN KAT + KUYU ===================== */
    // kuyu duvarı (0 .. 18), içe bakan
    BD.ekle(icSilindir(duvarR(0), duvarR(LY0), 0, LY0, 0, TAU, 40, 9, 1 / 2.2, 1 / 2.2, false), null, duvarRenk);
    // zemin döşemesi
    BZ.ekle(new T.CircleGeometry(duvarR(0) + 0.02, 40), MX(0, 0, 0, -PI / 2, 0, 0), function (col, X, Y, Z) { var r = Math.hypot(X, Z); var k = 0.75 + 0.25 * sstep(2.3, 1.2, r); col.setRGB(0.9 * k, 0.88 * k, 0.84 * k); }, { uv: 0.42 });
    // duvar dibinde taş süpürgelik (oturma kaidesi)
    BD.ekle(icSilindir(duvarR(0) - 0.08, duvarR(0) - 0.08, 0, 0.22, 0, TAU, 40, 1, 1 / 2.2, 1 / 2.2), null, 0x6c6a62);
    BD.ekle(new T.RingGeometry(duvarR(0) - 0.08, duvarR(0), 40, 1), MX(0, 0.22, 0, -PI / 2, 0, 0), 0x77756c);

    // kapı (+z, φ = 0): ahşap kasa, tahta kanat, demir lamalar, halka tokmak, altından sızan soğuk ışık
    (function () {
      var rz = duvarR(0) - 0.05, w = 0.98, h = 2.05;
      // taş söve (duvardan çıkıntı) ve eşik
      BD.ekle(new T.BoxGeometry(0.22, h + 0.15, 0.2), MX(-w / 2 - 0.11, (h + 0.15) / 2, rz - 0.06), 0x8c8a80);
      BD.ekle(new T.BoxGeometry(0.22, h + 0.15, 0.2), MX(w / 2 + 0.11, (h + 0.15) / 2, rz - 0.06), 0x8c8a80);
      BD.ekle(new T.BoxGeometry(w + 0.44, 0.24, 0.24), MX(0, h + 0.17, rz - 0.06), 0x86847a);
      BZ.ekle(new T.BoxGeometry(w + 0.2, 0.05, 0.3), MX(0, 0.025, rz - 0.12), 0x6a665e, { uv: 0.5 });
      var n = 6;
      for (var i = 0; i < n; i++) BV.ekle(new T.BoxGeometry(w / n - 0.008, h, 0.05), MX(-w / 2 + (i + 0.5) * w / n, h / 2, rz + 0.02), (function (k) { return function (c, X, Y) { var v = vn(X * 20 + k * 7, Y * 2.5), g = 0.85 + 0.15 * Math.sin(X * 90 + Y * 3 + k); c.setRGB((0.3 + v * 0.08) * g, (0.2 + v * 0.05) * g, (0.12 + v * 0.03) * g); }; })(i));
      [0.35, h - 0.4].forEach(function (y) { BV.ekle(new T.BoxGeometry(w - 0.06, 0.07, 0.015), MX(0, y, rz - 0.01), 0x1c1c1b); });
      BV.ekle(new T.TorusGeometry(0.06, 0.012, 5, 12), MX(w / 2 - 0.16, 1.0, rz - 0.03), 0x2a2622);
      BV.ekle(new T.BoxGeometry(0.06, 0.12, 0.03), MX(w / 2 - 0.16, 1.08, rz - 0.01), 0x1a1a1a);
      BV.ekle(new T.BoxGeometry(0.18, 0.04, 0.05), MX(w / 2 - 0.2, 1.25, rz - 0.03), 0x222222); // sürgü
      BI.ekle(new T.PlaneGeometry(w - 0.04, 0.025), MX(0, 0.013, rz - 0.005, 0, PI, 0), 0x3a5862); // eşik altından soğuk ışık
    })();
    // zemin katta küçük pencere (doğu, φ = 60°)
    var pencereler = [];
    function pencere(a, y, w, h) {
      var r = duvarR(y) - 0.015, n = new T.Vector3(-Math.sin(a), 0, -Math.cos(a));
      var cx = r * Math.sin(a), cz = r * Math.cos(a);
      // derin girinti çerçevesi
      [[-w / 2 - 0.06, 0, 0.1, h + 0.12], [w / 2 + 0.06, 0, 0.1, h + 0.12]].forEach(function (q) { BD.ekle(new T.BoxGeometry(q[2], q[3], 0.3), MX(cx + Math.cos(a) * q[0], y, cz - Math.sin(a) * q[0], 0, a, 0), 0x8e8c84); });
      BD.ekle(new T.BoxGeometry(w + 0.22, 0.1, 0.36), MX(cx, y - h / 2 - 0.05, cz, 0, a, 0), 0x8e8c84);
      BD.ekle(new T.BoxGeometry(w + 0.22, 0.08, 0.3), MX(cx, y + h / 2 + 0.04, cz, 0, a, 0), 0x8e8c84);
      BV.ekle(new T.BoxGeometry(0.025, h, 0.03), MX(cx + n.x * 0.06, y, cz + n.z * 0.06, 0, a, 0), 0x1e2220);
      BV.ekle(new T.BoxGeometry(w, 0.025, 0.03), MX(cx + n.x * 0.06, y, cz + n.z * 0.06, 0, a, 0), 0x1e2220);
      pencereler.push({ x: cx - n.x * 0.04, y: y, z: cz - n.z * 0.04, a: a, w: w, h: h });
    }
    pencere(60 * DEG, 1.5, 0.36, 0.55);
    pencere(2.6, 5.2, 0.4, 0.7); pencere(-2.2, 9.5, 0.4, 0.7); pencere(0.9, 13.6, 0.4, 0.7);

    // ağırlık kuyusu: dört köşe demir dikme + kuşaklar (0 .. 17.85)
    (function () {
      var x0 = KUYU.x - KUYU.h, x1 = KUYU.x + KUYU.h, z0 = KUYU.z - KUYU.h, z1 = KUYU.z + KUYU.h, ust = LY0 - 0.15;
      [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(function (q) {
        BV.ekle(new T.BoxGeometry(0.05, ust, 0.05), MX(q[0], ust / 2, q[1]), 0x2a2e2c);
        BV.ekle(new T.BoxGeometry(0.12, 0.06, 0.12), MX(q[0], 0.03, q[1]), 0x222624);
      });
      for (var y = 2.4; y < ust; y += 3.1) {
        BV.ekle(new T.BoxGeometry(x1 - x0 + 0.05, 0.04, 0.03), MX(KUYU.x, y, z0), 0x2a2e2c); BV.ekle(new T.BoxGeometry(x1 - x0 + 0.05, 0.04, 0.03), MX(KUYU.x, y, z1), 0x2a2e2c);
        BV.ekle(new T.BoxGeometry(0.03, 0.04, z1 - z0 + 0.05), MX(x0, y, KUYU.z), 0x2a2e2c); BV.ekle(new T.BoxGeometry(0.03, 0.04, z1 - z0 + 0.05), MX(x1, y, KUYU.z), 0x2a2e2c);
      }
      // kuyunun alt 2.4 m'si: arka ve yanlarda ince tel kafes (ağırlık önden görünür kalsın), dipte kum kasası
      BV.ekle(new T.BoxGeometry(x1 - x0 - 0.04, 0.16, z1 - z0 - 0.04), MX(KUYU.x, 0.08, KUYU.z), 0x3c362c);
      BV.ekle(new T.BoxGeometry(x1 - x0 - 0.1, 0.02, z1 - z0 - 0.1), MX(KUYU.x, 0.165, KUYU.z), 0x7a6a50);
      for (var i = 0; i < 4; i++) {
        var u = -KUYU.h + (i + 0.5) * 2 * KUYU.h / 4;
        BV.ekle(new T.BoxGeometry(0.008, 2.3, 0.008), MX(KUYU.x + u, 1.25, z0), 0x262a28);
        BV.ekle(new T.BoxGeometry(0.008, 2.3, 0.008), MX(x0, 1.25, KUYU.z + u), 0x262a28);
      }
      [0.9, 1.6].forEach(function (y) { BV.ekle(new T.BoxGeometry(x1 - x0, 0.008, 0.008), MX(KUYU.x, y, z0), 0x262a28); BV.ekle(new T.BoxGeometry(0.008, 0.008, z1 - z0), MX(x0, y, KUYU.z), 0x262a28); });
      // dikmede küçük pirinç plaka: "1898"
      BP.ekle(new T.BoxGeometry(0.09, 0.06, 0.006), MX(x0 + 0.06, 1.45, z1 + 0.03), 0x8a6a34);
    })();

    // merdiven: 89 dökme demir basamak (duvardan konsol), iç kenarda korkuluk, altta helis kiriş
    // ROTUS5: lamba odası ağzı daraldı (ACIK.r0 1.2); döşemeyi kesen son basamakların korkuluğu (s ≳ 83.5, y + 0.92 > 17.85)
    // ağzın içinde kalsın diye s 80.5..83.5 arasında yumuşakça r = 1.235'e açılır (tırmanan gövdesi r ≥ 1.26).
    function korR(s) { var b = duvarR(merY(s)) - MER.gen + 0.04; return b + Math.max(0, 1.235 - b) * sstep(80.5, 83.5, s); }
    (function () {
      for (var i = 0; i < MER.N; i++) {
        var y = merY(i), rw = duvarR(y), r0 = rw - MER.gen, a0 = merAci(i + 0.5), a1 = merAci(i - 0.5);
        BV.ekle(sektor(r0, rw + 0.05, a0, a1, y - 0.045, y, 1), null, function (c, X, Y, Z, nx, ny) { var k = ny > 0.5 ? 0.85 + 0.3 * vn(X * 9, Z * 9) : 0.55; c.setRGB(0.25 * k, 0.27 * k, 0.26 * k); });
        // basamak burnu ve kaymaz çizgiler
        var am = (a0 + a1) / 2;
        // duvara gömülü konsol
        if (i % 2 === 0) BV.ekle(cubuk(P(rw - 0.02, am, y - 0.05), P(rw - 0.45, am, y - 0.05), 0.04, 0.05), null, 0x1e201f);
        // korkuluk dikmesi
        BV.ekle(new T.BoxGeometry(0.02, 0.92, 0.02), MX(Math.sin(am) * korR(i), y + 0.46, Math.cos(am) * korR(i), 0, am, 0), 0x1f2221);
      }
      // korkuluk küpeştesi ve iç helis kiriş (tüp)
      var pts = [], pts2 = [];
      for (var s = -0.5; s <= MER.N - 0.5 + 1e-6; s += 0.5) {
        var yy = merY(s), rr = korR(s);
        pts.push(P(rr, merAci(s), yy + 0.92)); pts2.push(P(rr - 0.02, merAci(s), yy - 0.12));
      }
      BV.ekle(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 180, 0.024, 4, false), null, 0x3a2414);
      BV.ekle(new T.TubeGeometry(new T.CatmullRomCurve3(pts2), 140, 0.05, 4, false), null, 0x1f2221);
      // ilk basamağın altında taş kaide
      BD.ekle(sektor(duvarR(0) - MER.gen, duvarR(0), merAci(1.5), merAci(-0.5), 0, 0.15, 3), null, 0x8a877e);
    })();

    // fener çivisi (φ = 40°), gaz tenekeleri, halat kangalı, alet rafı
    var FENER_P = P(duvarR(1.8) - 0.2, 40 * DEG, 1.75);
    (function () {
      var a = 40 * DEG, r = duvarR(1.8);
      BV.ekle(cubuk(P(r, a, 2.02), P(r - 0.22, a, 2.02), 0.02), null, 0x1a1a1a);
      BV.ekle(new T.TorusGeometry(0.03, 0.006, 4, 8), MX(FENER_P.x, 1.98, FENER_P.z, 0, a, 0), 0x1a1a1a);
      BP.ekle(new T.CylinderGeometry(0.075, 0.09, 0.05, 10), MX(FENER_P.x, 1.6, FENER_P.z), 0x8a6a30);
      BP.ekle(new T.CylinderGeometry(0.03, 0.08, 0.08, 10), MX(FENER_P.x, 1.92, FENER_P.z), 0x8a6a30);
      [0, 1, 2, 3].forEach(function (k) { var aa = k * PI / 2 + 0.4; BV.ekle(new T.BoxGeometry(0.008, 0.26, 0.008), MX(FENER_P.x + Math.sin(aa) * 0.07, 1.75, FENER_P.z + Math.cos(aa) * 0.07), 0x222222); });
      BI.ekle(new T.CylinderGeometry(0.055, 0.065, 0.24, 10, 1, true), MX(FENER_P.x, 1.75, FENER_P.z), function (c, X, Y) { var k = 0.7 + 0.3 * sstep(1.63, 1.75, Y); c.setRGB(1.0 * k, 0.72 * k, 0.36 * k); });
      // gaz tenekeleri (φ ≈ 120°)
      var R = rnd(5);
      [[118, 1.88, 0.5], [126, 1.9, 0.48], [122, 1.62, 0.36]].forEach(function (q, i) {
        var p = P(q[1], q[0] * DEG, 0); var h = q[2];
        BV.ekle(new T.BoxGeometry(0.26, h, 0.26), MX(p.x, h / 2, p.z, 0, q[0] * DEG + R() * 0.3, 0), function (c, X, Y) { var k = 0.8 + 0.2 * Math.sin(Y * 40); c.setRGB(0.42 * k, 0.44 * k, 0.4 * k); });
        BV.ekle(new T.CylinderGeometry(0.025, 0.025, 0.05, 8), MX(p.x + 0.06, h + 0.025, p.z), 0x2a2a26);
        BV.ekle(new T.BoxGeometry(0.03, 0.04, 0.16), MX(p.x - 0.04, h + 0.03, p.z, 0, q[0] * DEG, 0), 0x2a2a26);
      });
      BV.ekle(new T.CylinderGeometry(0.2, 0.2, 0.62, 12), MX(P(1.95, 134 * DEG, 0).x, 0.31, P(1.95, 134 * DEG, 0).z), function (c, X, Y) { var b = Math.abs(Y - 0.31) > 0.2 && Math.abs(Y - 0.31) < 0.24 ? 0.6 : 1; c.setRGB(0.3 * b, 0.22 * b, 0.14 * b); }); // fıçı
      // halat kangalı (φ ≈ 152°)
      var hp = P(1.72, 152 * DEG, 0);
      for (var i = 0; i < 6; i++) BV.ekle(new T.TorusGeometry(0.24 - (i % 2) * 0.02, 0.035, 5, 16), MX(hp.x, 0.035 + i * 0.05, hp.z, PI / 2, 0, i), 0x8a7448);
      // duvarda alet rafı (φ ≈ -40°, y 1.6)
      var ra = -40 * DEG, rr = duvarR(1.6) - 0.12, rp = P(rr, ra, 1.55);
      BT.ekle(new T.BoxGeometry(0.8, 0.04, 0.22), MX(rp.x, 1.55, rp.z, 0, ra, 0), 0x5a4028, { uv: 1 });
      [0, 1, 2].forEach(function (k) { var p = P(rr, ra + (k - 1) * 0.11, 1.57); BV.ekle(new T.CylinderGeometry(0.05, 0.05, 0.12 + k * 0.03, 8), MX(p.x, 1.62 + k * 0.015, p.z), [0x5a6a50, 0x6a3020, 0x7a7466][k]); });
      var yp = P(rr + 0.04, ra - 0.25, 1.1); BV.ekle(new T.BoxGeometry(0.06, 0.6, 0.02), MX(yp.x, 1.1, yp.z, 0, ra, 0.1), 0x3a3a38); // yağdanlık sapı/sopa
      // kapının yanında çizme + kova
      var kp = P(1.85, 28 * DEG, 0); BV.ekle(new T.CylinderGeometry(0.14, 0.11, 0.28, 10, 1, true), MX(kp.x, 0.14, kp.z), 0x4a4a46);
    })();
    var ENGEL0 = [ // zemin kat engelleri {x,z,r}
      { x: P(1.85, 122 * DEG, 0).x, z: P(1.85, 122 * DEG, 0).z, r: 0.32 }, { x: P(1.62, 122 * DEG, 0).x, z: P(1.62, 122 * DEG, 0).z, r: 0.2 },
      { x: P(1.95, 134 * DEG, 0).x, z: P(1.95, 134 * DEG, 0).z, r: 0.22 }, { x: P(1.72, 152 * DEG, 0).x, z: P(1.72, 152 * DEG, 0).z, r: 0.28 },
      { x: P(1.85, 28 * DEG, 0).x, z: P(1.85, 28 * DEG, 0).z, r: 0.15 }
    ];

    /* ===================== LAMBA ODASI ===================== */
    // taban: kutupsal ızgara, merdiven ağzı kesik; üstte tahta, altta (kuyu tavanı) koyu
    (function () {
      var as = [];
      for (var i = 0; i <= 72; i++) as.push(i / 72 * TAU);
      as.push(amod(ACIK.a0), amod(ACIK.a1)); as.sort(function (a, b) { return a - b; });
      as = as.filter(function (v, i, a) { return i === 0 || v - a[i - 1] > 1e-4; });
      var rs = [0.12, 0.45, ACIK.r0, 1.42, LR + 0.17];
      var ust = [], alt = [];
      for (i = 0; i < as.length - 1; i++) for (var j = 0; j < rs.length - 1; j++) {
        var am = (as[i] + as[i + 1]) / 2, rm = (rs[j] + rs[j + 1]) / 2;
        if (rm > ACIK.r0 && aciArada(am, ACIK.a0, ACIK.a1)) continue;
        dortlu(ust, P(rs[j], as[i], LY0), P(rs[j + 1], as[i], LY0), P(rs[j + 1], as[i + 1], LY0), P(rs[j], as[i + 1], LY0));
        dortlu(alt, P(rs[j], as[i], LY0 - 0.15), P(rs[j], as[i + 1], LY0 - 0.15), P(rs[j + 1], as[i + 1], LY0 - 0.15), P(rs[j + 1], as[i], LY0 - 0.15));
      }
      BT.ekle(ucgenGeo(ust), null, function (c, X, Y, Z) { var r = Math.hypot(X, Z); var k = 0.78 + 0.22 * sstep(1.9, 0.6, r); c.setRGB(0.95 * k, 0.9 * k, 0.86 * k); }, { uv: 0.55 });
      BD.ekle(ucgenGeo(alt), null, 0x55524a, { uv: 0.4 });
      // ağzın kenarları (döşeme kalınlığı) + demir kenar lamaları
      var ke = [];
      for (i = 0; i < 16; i++) { var a = ACIK.a0 + (amod(ACIK.a1 - ACIK.a0)) * i / 16, b = ACIK.a0 + (amod(ACIK.a1 - ACIK.a0)) * (i + 1) / 16; dortlu(ke, P(ACIK.r0, a, LY0 - 0.15), P(ACIK.r0, a, LY0), P(ACIK.r0, b, LY0), P(ACIK.r0, b, LY0 - 0.15)); }
      [ACIK.a0, ACIK.a1].forEach(function (a, k) { var s = k ? 1 : -1; var A = P(ACIK.r0, a, LY0 - 0.15), B = P(LR + 0.17, a, LY0 - 0.15), C = P(LR + 0.17, a, LY0), D = P(ACIK.r0, a, LY0); if (k) dortlu(ke, A, D, C, B); else dortlu(ke, A, B, C, D); });
      BV.ekle(ucgenGeo(ke), null, 0x2c2a26);
      // ağız korkuluğu: iç yay boyunca ve yüksek uçta (merdiven buradan iner)
      var n = 10, kp = [];
      for (i = 0; i <= n; i++) { var aa = ACIK.a0 + amod(ACIK.a1 - ACIK.a0) * i / n; kp.push(P(ACIK.r0 - 0.03, aa, LY0 + 0.95)); if (i > 0) BV.ekle(new T.CylinderGeometry(0.014, 0.014, 0.95, 5), MX(Math.sin(aa) * (ACIK.r0 - 0.03), LY0 + 0.475, Math.cos(aa) * (ACIK.r0 - 0.03)), 0x1f2221); }
      for (i = 1; i <= 3; i++) { var rr = ACIK.r0 + (LRI - ACIK.r0) * i / 3.4; kp.push(P(rr, ACIK.a1, LY0 + 0.95)); BV.ekle(new T.CylinderGeometry(0.014, 0.014, 0.95, 5), MX(Math.sin(ACIK.a1) * rr, LY0 + 0.475, Math.cos(ACIK.a1) * rr), 0x1f2221); }
      BP.ekle(new T.TubeGeometry(new T.CatmullRomCurve3(kp, false, 'catmullrom', 0.1), 60, 0.022, 5, false), null, 0x6a4a22);
      // kalkık ambar kapağı (iç yay kenarına menteşeli, dik duruyor)
      var ka = ACIK.a0 + amod(ACIK.a1 - ACIK.a0) * 0.72, kc = P(ACIK.r0 - 0.07, ka, LY0 + 0.45);
      BT.ekle(new T.BoxGeometry(0.62, 0.86, 0.04), MX(kc.x, kc.y, kc.z, 0, ka + PI / 2, -0.06), 0x6a4c30, { uv: 1.2 });
    })();
    // alt duvar (parapet, 12 köşe, koyu yeşil boyalı demir) + üstünde pirinç küpeşte
    var Ap = -PI / 12; // köşeler: Ap + k·30°, yüz merkezleri: k·30° ... (yüz merkezi açıları 0°, 30°, ...)
    Ap = PI / 12;      // köşeler 15° + k·30°, yüz merkezleri k·30°
    BD.ekle(icSilindir(LR, LR, LY0, CAM.y0 - 0.03, -Ap, TAU - Ap, 12, 2, 1 / 1.6, 1 / 1.6, true), null, function (c, X, Y, Z) { var k = 0.85 + 0.15 * vn(X * 3, Y * 4 + Z * 3); c.setRGB(0.2 * k, 0.26 * k, 0.22 * k); });
    (function () {
      for (var k = 0; k < 12; k++) { // perçin sıraları ve panel çıtaları
        var a = -Ap + k * 30 * DEG, b = a + 30 * DEG, A = P(LR - 0.012, a, 0), B = P(LR - 0.012, b, 0);
        [LY0 + 0.1, CAM.y0 - 0.12].forEach(function (y) { BV.ekle(cubuk(new T.Vector3(A.x, y, A.z), new T.Vector3(B.x, y, B.z), 0.03, 0.015), null, 0x1e2620); });
        BV.ekle(new T.BoxGeometry(0.035, CAM.y0 - LY0, 0.03), MX(A.x * 0.995, (LY0 + CAM.y0) / 2, A.z * 0.995, 0, a, 0), 0x1a201c);
        // pirinç küpeşte (camlık eteği)
        BP.ekle(cubuk(new T.Vector3(A.x * 0.985, CAM.y0 - 0.02, A.z * 0.985), new T.Vector3(B.x * 0.985, CAM.y0 - 0.02, B.z * 0.985), 0.05, 0.07), null, 0x5a4426);
        // cam kayıtları (dikme) + orta kuşak
        BV.ekle(new T.BoxGeometry(0.06, CAM.y1 - CAM.y0, 0.07), MX(A.x, (CAM.y0 + CAM.y1) / 2, A.z, 0, a, 0), 0x1d2420);
        BP.ekle(cubuk(new T.Vector3(A.x * 0.99, (CAM.y0 + CAM.y1) / 2, A.z * 0.99), new T.Vector3(B.x * 0.99, (CAM.y0 + CAM.y1) / 2, B.z * 0.99), 0.025, 0.03), null, 0x3e3020);
        BV.ekle(cubuk(new T.Vector3(A.x, CAM.y1 + 0.03, A.z), new T.Vector3(B.x, CAM.y1 + 0.03, B.z), 0.08, 0.09), null, 0x1d2420);
      }
    })();
    // tavan (içe/aşağı bakan koni) + havalandırma
    BD.ekle(icSilindir(LR, 0.26, CAM.y1 + 0.06, 21.5, -Ap, TAU - Ap, 12, 3, 1 / 1.6, 1 / 1.6, true), null, function (c, X, Y) { var k = 0.55 + 0.45 * sstep(21.5, 20.8, Y); c.setRGB(0.16 * k, 0.17 * k, 0.16 * k); });
    BV.ekle(new T.CylinderGeometry(0.27, 0.27, 0.3, 12, 1, true), MX(0, 21.62, 0), 0x1a1a18);
    for (var kb = 0; kb < 12; kb++) { var ka = -Ap + kb * 30 * DEG; BV.ekle(cubuk(P(LR - 0.04, ka, CAM.y1 + 0.07), P(0.28, ka, 21.48), 0.05, 0.04), null, 0x1d2420); }

    // dış galeri (yürünemez): taban halkası, korkuluk; kule dış gövdesi (aşağıda bantlı)
    (function () {
      BV.ekle(new T.RingGeometry(LR + 0.02, 2.75, 12, 1, -Ap + PI / 2, TAU), MX(0, LY0 - 0.06, 0, -PI / 2, 0, 0), 0x2a2e2c);
      BV.ekle(new T.CylinderGeometry(2.78, 2.1, 0.45, 24, 1, true), MX(0, LY0 - 0.3, 0), 0x22262a);
      for (var i = 0; i < 28; i++) { var a = i / 28 * TAU; BV.ekle(new T.BoxGeometry(0.04, 0.95, 0.04), MX(2.68 * Math.sin(a), LY0 + 0.42, 2.68 * Math.cos(a)), 0x161a1a); }
      BV.ekle(new T.TorusGeometry(2.68, 0.03, 3, 28), MX(0, LY0 + 0.9, 0, PI / 2, 0, 0), 0x161a1a);
      BV.ekle(new T.TorusGeometry(2.68, 0.02, 3, 28), MX(0, LY0 + 0.45, 0, PI / 2, 0, 0), 0x161a1a);
      var bant = [0xd0ccc0, 0x8a2620, 0xd0ccc0, 0x8a2620, 0xd0ccc0];
      for (i = 0; i < 5; i++) { var y0 = 1.2 + i * 3.3; BV.ekle(new T.CylinderGeometry(2.5 - 0.4 * (y0 + 3.3) / 18, 2.5 - 0.4 * y0 / 18, 3.3, 24, 1, true), MX(0, y0 + 1.65, 0), bant[i]); }
      BV.ekle(new T.CylinderGeometry(2.55, 2.75, 1.3, 24, 1, true), MX(0, 0.55, 0), 0x6a6c68);
    })();

    // ---- mercek kaidesi, döner tabla, dişliler (sabit) ----
    var TABLA = { y: 18.55, r: 0.48 };
    (function () {
      BV.ekle(new T.CylinderGeometry(0.38, 0.42, 0.1, 20), MX(0, LY0 + 0.05, 0), 0x2a2c2a);
      BP.ekle(new T.CylinderGeometry(0.2, 0.3, 0.12, 20), MX(0, LY0 + 0.16, 0), 0x5a4622);
      BV.ekle(new T.CylinderGeometry(0.17, 0.2, TABLA.y - LY0 - 0.22, 16), MX(0, (LY0 + 0.22 + TABLA.y) / 2, 0), 0x2c302c);
      BP.ekle(new T.TorusGeometry(0.19, 0.025, 6, 20), MX(0, 18.3, 0, PI / 2, 0, 0), 0xb08a42);
      BP.ekle(new T.CylinderGeometry(TABLA.r, TABLA.r - 0.05, 0.06, 28), MX(0, TABLA.y, 0), 0x8a6c34);
      BP.ekle(new T.TorusGeometry(TABLA.r, 0.02, 6, 28), MX(0, TABLA.y + 0.03, 0, PI / 2, 0, 0), 0x9a7a3c);
      // dört pirinç ayak (tabla -> mercek arabası)
      for (var k = 0; k < 4; k++) { var a = k * PI / 2 + PI / 4; BP.ekle(new T.CylinderGeometry(0.022, 0.026, 0.4, 8), MX(Math.sin(a) * 0.38, TABLA.y + 0.2, Math.cos(a) * 0.38), 0xa07a38); }
      // lamba gövdesi: yağ haznesi + fitil borusu (sabit, merceğin içinde)
      BP.ekle(new T.CylinderGeometry(0.12, 0.14, 0.22, 16), MX(0, TABLA.y + 0.14, 0), 0x9a7434);
      BP.ekle(new T.CylinderGeometry(0.045, 0.06, LMB.y - TABLA.y - 0.3, 10), MX(0, (TABLA.y + 0.25 + LMB.y - 0.08) / 2, 0), 0x8a6a30);
    })();
    // saat mekanizması kutusu (güney) + kurma kolu + zincir tamburu
    (function () {
      var cx = (MEK.x0 + MEK.x1) / 2, cz = (MEK.z0 + MEK.z1) / 2, w = MEK.x1 - MEK.x0, d = MEK.z1 - MEK.z0;
      BV.ekle(new T.BoxGeometry(w, 0.08, d), MX(cx, LY0 + 0.04, cz), 0x1e201e);
      [[MEK.x0, MEK.z0], [MEK.x1, MEK.z0], [MEK.x0, MEK.z1], [MEK.x1, MEK.z1]].forEach(function (q) { BV.ekle(new T.BoxGeometry(0.045, MEK.h, 0.045), MX(q[0] + (q[0] < cx ? 0.02 : -0.02), LY0 + MEK.h / 2, q[1] + (q[1] < cz ? 0.02 : -0.02)), 0x2a2e2a); });
      BV.ekle(new T.BoxGeometry(w, 0.05, d), MX(cx, LY0 + MEK.h, cz), 0x262a26);
      // yan plakalar (pirinç) — iç dişliler arkadan görünsün diye çerçeve
      [MEK.x0 + 0.01, MEK.x1 - 0.01].forEach(function (x) { BP.ekle(new T.BoxGeometry(0.012, MEK.h - 0.16, d - 0.06), MX(x, LY0 + MEK.h / 2, cz), 0x9a7838); });
      // iç miller
      [[0.25, 0.62], [0.55, 0.72], [0.7, 0.6]].forEach(function (q) { BV.ekle(new T.CylinderGeometry(0.012, 0.012, w - 0.02, 6), MX(cx, LY0 + q[0], q[1] * d + MEK.z0, 0, 0, PI / 2), 0x6a6a64); });
      // mercek tablasına giden düşey tahrik mili
      BP.ekle(new T.CylinderGeometry(0.018, 0.018, TABLA.y - LY0 - MEK.h + 0.04, 8), MX(cx, (LY0 + MEK.h + TABLA.y) / 2, MEK.z0 + 0.06), 0xa88a48);
      // döşemede zincir yarığı
      BV.ekle(new T.BoxGeometry(0.1, 0.01, 0.06), MX(AGR.x, LY0 + 0.005, AGR.z), 0x050505);
      // kutunun üstünde regülatör: küçük pirinç kanatçıklar
      BP.ekle(new T.CylinderGeometry(0.008, 0.008, 0.14, 5), MX(cx + 0.1, LY0 + MEK.h + 0.07, cz + 0.08), 0x9a7838);
      BP.ekle(new T.BoxGeometry(0.12, 0.05, 0.006), MX(cx + 0.1, LY0 + MEK.h + 0.12, cz + 0.08, 0, 0.5, 0), 0x9a7838);
      // kutu tepesinde kayıt plakası
      BP.ekle(new T.BoxGeometry(0.16, 0.006, 0.08), MX(cx - 0.06, LY0 + MEK.h + 0.028, cz + 0.05), 0xb89a58);
    })();
    function disli(r, dis, kal, renk) { // dişli çark
      var sh = new T.Shape(), n = dis * 4;
      for (var i = 0; i <= n; i++) { var a = i / n * TAU, q = i % 4, rr = (q === 1 || q === 2) ? r : r - 0.012 - r * 0.06; if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      var hole = new T.Path(); hole.absarc(0, 0, r * 0.18, 0, TAU, true); sh.holes.push(hole);
      var g = new T.ExtrudeGeometry(sh, { depth: kal, bevelEnabled: false, curveSegments: 4 }); g.translate(0, 0, -kal / 2);
      return g;
    }
    var BM = new Birlestir();
    BM.ekle(disli(0.42, 36, 0.025), MX(0, 0, 0, PI / 2, 0, 0), 0xb08a40); // tabla altında taç dişli (mercekle döner)
    var tacDisli = BM.mesh(matPirinc); tacDisli.position.set(0, TABLA.y - 0.05, 0); root.add(tacDisli);
    // mekanizma içindeki dişliler (dönen) — tek mesh, iki parça birlikte döner
    var BMk = new Birlestir();
    BMk.ekle(disli(0.15, 24, 0.02), null, 0xc09848);
    var mekDisli1 = BMk.mesh(matPirinc); mekDisli1.position.set(0, LY0 + 0.55, 0.66); mekDisli1.rotation.y = PI / 2; root.add(mekDisli1);
    BMk.ekle(disli(0.08, 14, 0.02), null, 0xa88438);
    BMk.ekle(new T.CylinderGeometry(0.1, 0.1, 0.24, 14), MX(0, 0, -0.1, PI / 2, 0, 0), 0x2a2a28); // zincir tamburu
    var tambur = BMk.mesh(matPirinc); tambur.position.set(0, LY0 + 0.28, 0.66); tambur.rotation.y = PI / 2; root.add(tambur);
    // kurma kolu (güney yüzünde, milin ucu dışarıda)
    var kolG = new T.Group(); kolG.position.set(0.0, LY0 + 0.62, MEK.z1 + 0.03); root.add(kolG);
    (function () {
      var B = new Birlestir();
      B.ekle(new T.CylinderGeometry(0.03, 0.03, 0.08, 10), MX(0, 0, 0, PI / 2, 0, 0), 0x6a6a64);
      B.ekle(new T.BoxGeometry(0.04, 0.24, 0.025), MX(0, 0.1, 0.045), 0x2a2c2a);
      B.ekle(new T.CylinderGeometry(0.012, 0.012, 0.1, 6), MX(0, 0.2, 0.09, PI / 2, 0, 0), 0x2a2c2a);
      B.ekle(new T.CylinderGeometry(0.022, 0.022, 0.11, 8), MX(0, 0.2, 0.17, PI / 2, 0, 0), 0x5a3820);
      kolG.add(B.mesh(matVC));
    })();

    // pirinç kasa (KB yüzü, duvarla arasında dar aralık) + aralığa sıkışmış hiçbir şey (mektup oyuna ait)
    var KASA_C, KASA_GAP;
    (function () {
      var a = KASA.a, rFace = LRI - KASA.bosluk - KASA.d / 2;
      KASA_C = P(rFace, a, 0);
      var m = function (lx, y, lz) { // yerel: lx teğet, lz içeri (merkeze doğru)
        var t = new T.Vector3(Math.cos(a), 0, -Math.sin(a)), n = new T.Vector3(-Math.sin(a), 0, -Math.cos(a));
        return new T.Vector3(KASA_C.x + t.x * lx + n.x * lz, y, KASA_C.z + t.z * lx + n.z * lz);
      };
      var c = m(0, LY0 + KASA.h / 2, 0);
      BP.ekle(new T.BoxGeometry(KASA.w, KASA.h, KASA.d), MX(c.x, c.y, c.z, 0, a, 0), function (col, X, Y, Z) { var k = 0.75 + 0.25 * vn(X * 8 + Y * 5, Z * 8); col.setRGB(0.66 * k, 0.5 * k, 0.24 * k); });
      var tp = m(0, LY0 + KASA.h + 0.02, 0); BP.ekle(new T.BoxGeometry(KASA.w + 0.04, 0.04, KASA.d + 0.04), MX(tp.x, tp.y, tp.z, 0, a, 0), 0x9a7434);
      var bt = m(0, LY0 + 0.04, 0); BV.ekle(new T.BoxGeometry(KASA.w + 0.02, 0.08, KASA.d + 0.02), MX(bt.x, bt.y, bt.z, 0, a, 0), 0x1c1a16);
      // ön yüzde iki kapak, menteşe, kilit, pirinç levha
      [-1, 1].forEach(function (s) { var p = m(s * KASA.w / 4, LY0 + KASA.h * 0.52, KASA.d / 2 + 0.006); BP.ekle(new T.BoxGeometry(KASA.w / 2 - 0.05, KASA.h - 0.2, 0.012), MX(p.x, p.y, p.z, 0, a, 0), 0x8a6a2c); });
      var kl = m(0, LY0 + KASA.h * 0.55, KASA.d / 2 + 0.016); BV.ekle(new T.BoxGeometry(0.04, 0.07, 0.012), MX(kl.x, kl.y, kl.z, 0, a, 0), 0x1a1a1a);
      var lv = m(0, LY0 + KASA.h - 0.07, KASA.d / 2 + 0.014); BP.ekle(new T.BoxGeometry(0.22, 0.05, 0.01), MX(lv.x, lv.y, lv.z, 0, a, 0), 0xd8b860);
      KASA_GAP = m(KASA.w * 0.3, LY0 + 0.72, -KASA.d / 2 - KASA.bosluk / 2);
    })();
    // okuma masası (GD yüzü) — kitabe gibi; üstünde kayıt defteri, yağdanlık
    var MASA_C;
    (function () {
      var a = MASA.a, rr = LRI - 0.03 - MASA.d / 2; MASA_C = P(rr, a, 0);
      var t = new T.Vector3(Math.cos(a), 0, -Math.sin(a)), n = new T.Vector3(-Math.sin(a), 0, -Math.cos(a));
      BT.ekle(new T.BoxGeometry(MASA.w, 0.04, MASA.d), MX(MASA_C.x, LY0 + MASA.h, MASA_C.z, 0, a, 0), 0x8a6a48, { uv: 1.4 });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (o) { var x = MASA_C.x + t.x * o[0] * (MASA.w / 2 - 0.04) + n.x * o[1] * (MASA.d / 2 - 0.04), z = MASA_C.z + t.z * o[0] * (MASA.w / 2 - 0.04) + n.z * o[1] * (MASA.d / 2 - 0.04); BV.ekle(new T.BoxGeometry(0.04, MASA.h, 0.04), MX(x, LY0 + MASA.h / 2, z, 0, a, 0), 0x3a281a); });
      var d = new T.Vector3(MASA_C.x + n.x * 0.05 - t.x * 0.14, LY0 + MASA.h + 0.035, MASA_C.z + n.z * 0.05 - t.z * 0.14);
      BV.ekle(new T.BoxGeometry(0.24, 0.03, 0.32), MX(d.x, d.y, d.z, 0, a + 0.15, 0), 0x4a1c14);
      var y = new T.Vector3(MASA_C.x + t.x * 0.2, LY0 + MASA.h + 0.06, MASA_C.z + t.z * 0.2);
      BP.ekle(new T.CylinderGeometry(0.03, 0.05, 0.08, 10), MX(y.x, y.y, y.z), 0x9a7434);
      BP.ekle(new T.CylinderGeometry(0.004, 0.01, 0.12, 5), MX(y.x + 0.05, y.y + 0.06, y.z, 0, 0, -0.9), 0x9a7434);
      // duvarda bez ve yedek fitil kancası
      var kc = P(LRI - 0.02, a + 0.35, LY0 + 0.7); BV.ekle(new T.BoxGeometry(0.16, 0.3, 0.02), MX(kc.x, kc.y, kc.z, 0, a + 0.35, 0.05), 0xb0a890);
    })();

    // perde rayı, perde ipi ve kazık (perdenin güney ucunda)
    var PERDE_IP;
    (function () {
      // TorusGeometry yayı xy düzleminde θ = 0'dan başlar; Rx(-90°) sonrası φ = θ + 90°, ardından Ry(a0 - 90°) ile φ = a0'dan başlar
      var t = new T.TorusGeometry(PERDE.r, 0.012, 4, 28, PERDE.a1 - PERDE.a0);
      var mr = new T.Matrix4().makeRotationY(PERDE.a0 - PI / 2).multiply(new T.Matrix4().makeRotationX(-PI / 2)); mr.setPosition(0, PERDE.ust + 0.03, 0);
      BV.ekle(t, mr, 0x1a1a18);
      [PERDE.a0, (PERDE.a0 + PERDE.a1) / 2, PERDE.a1].forEach(function (a) { BV.ekle(cubuk(P(PERDE.r, a, PERDE.ust + 0.03), P(LRI - 0.02, a, PERDE.ust + 0.03), 0.02), null, 0x1a1a18); });
      var ip = P(PERDE.r - 0.02, PERDE.a1 + 0.06, 0);
      PERDE_IP = new T.Vector3(ip.x, 19.55, ip.z);
      BV.ekle(new T.CylinderGeometry(0.01, 0.01, PERDE.ust - 19.0, 5), MX(ip.x, (PERDE.ust + 19.0) / 2, ip.z), 0x8a7448);
      BV.ekle(new T.SphereGeometry(0.03, 6, 5), MX(ip.x, 19.0, ip.z), 0x6a5434);
      var kz = P(LRI - 0.04, PERDE.a1 + 0.06, 18.75); BV.ekle(new T.BoxGeometry(0.16, 0.03, 0.04), MX(kz.x, kz.y, kz.z, 0, PERDE.a1 + 0.06, 0), 0x6a5434); // kazık (koçboynuzu)
      BV.ekle(new T.TorusGeometry(0.04, 0.008, 4, 10), MX(kz.x, kz.y - 0.06, kz.z, 0, PERDE.a1, 0), 0x8a7448);
    })();

    /* ---------- mercek (döner): cam (özel gölgelendirici) + pirinç çerçeve ---------- */
    var mercekG = new T.Group(); mercekG.name = 'mercek'; root.add(mercekG);
    var mercekU = { uGuc: { value: 1 }, uSim: { value: 0 } };
    var DR = { y0: 19.17, y1: 19.87, r: 0.5 };
    (function () {
      var pos = [], ap = [], at = [], idx = [], base;
      function v(x, y, z, px, py, tip) { pos.push(x, y, z); ap.push(px, py); at.push(tip); return pos.length / 3 - 1; }
      // dört bullseye paneli (silindir yüzeyi üzerinde, merkezi kabarık)
      var nT = 14, nY = 12;
      for (var k = 0; k < 4; k++) {
        var tc = k * PI / 2, a0 = tc - PI / 4, a1 = tc + PI / 4; base = pos.length / 3;
        for (var j = 0; j <= nY; j++) for (var i = 0; i <= nT; i++) {
          var a = a0 + (a1 - a0) * i / nT, y = DR.y0 + (DR.y1 - DR.y0) * j / nY;
          var lx = DR.r * (a - tc), ly = y - LMB.y, d = Math.hypot(lx, ly);
          var r = DR.r + 0.05 * Math.max(0, 1 - (d * d) / (0.4 * 0.4));
          v(r * Math.sin(a), y, r * Math.cos(a), lx, ly, 0);
        }
        for (j = 0; j < nY; j++) for (i = 0; i < nT; i++) { var q = base + j * (nT + 1) + i; idx.push(q, q + 1, q + nT + 2, q, q + nT + 2, q + nT + 1); }
      }
      // üst ve alt prizma halkaları (eksen çevresinde dönel testere profili)
      function halka(rIc, rDis, y0, y1, ters, seg) {
        var pr = ters ? [[rDis, y0, 1], [rIc, y1, 0]] : [[rIc, y0, 0], [rDis, y0 + (y1 - y0) * 0.22, 1], [rIc + 0.01, y1, 0.05]];
        if (ters) pr = [[rIc + 0.01, y0, 0.05], [rDis, y1 - (y1 - y0) * 0.22, 1], [rIc, y1, 0]];
        base = pos.length / 3;
        for (var j = 0; j < pr.length; j++) for (var i = 0; i <= seg; i++) { var a = i / seg * TAU; v(pr[j][0] * Math.sin(a), pr[j][1], pr[j][0] * Math.cos(a), a * 0.5, pr[j][2], 1); }
        for (j = 0; j < pr.length - 1; j++) for (i = 0; i < seg; i++) { var q = base + j * (seg + 1) + i; idx.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
      }
      var n = 7, h = 0.064;
      for (var m = 0; m < n; m++) { var y0 = DR.y1 + m * h, f0 = Math.sqrt(Math.max(0, 1 - Math.pow((y0 - DR.y1 + h) / 0.56, 2))), f1 = Math.sqrt(Math.max(0, 1 - Math.pow((y0 - DR.y1 + 2 * h) / 0.56, 2))); halka(DR.r * f1 * 0.94, DR.r * f0 * 1.01 + 0.015, y0, y0 + h, false, 32); }
      for (m = 0; m < 4; m++) { var yb = DR.y0 - (m + 1) * 0.055, g0 = 1 - 0.05 * m, g1 = 1 - 0.05 * (m + 1); halka(DR.r * g1 * 0.92, DR.r * g0 * 1.0 + 0.012, yb, yb + 0.055, true, 32); }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aP', new T.Float32BufferAttribute(ap, 2)); g.setAttribute('aTip', new T.Float32BufferAttribute(at, 1));
      g.setIndex(idx); g.computeVertexNormals();
      var mat = new T.ShaderMaterial({
        uniforms: mercekU, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: [
          'attribute vec2 aP; attribute float aTip; varying vec2 vP; varying float vTip; varying vec3 vN; varying vec3 vW;',
          'void main(){ vP=aP; vTip=aTip; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }'
        ].join('\n'),
        fragmentShader: [
          'uniform float uGuc; uniform float uSim; varying vec2 vP; varying float vTip; varying vec3 vN; varying vec3 vW;',
          'void main(){',
          ' vec3 V=normalize(cameraPosition-vW); vec3 N=normalize(vN); float fc=abs(dot(N,V));',
          ' vec3 am=vec3(1.0,0.64,0.27); float a;',
          ' if (vTip<0.5) {',
          '   float d=length(vP); float fr=fract(d*26.0); float tepe=pow(fr,7.0); float ic=smoothstep(0.0,0.06,d);',
          '   float flas=pow(fc,10.0); float cekirdek=exp(-d*d/0.006);',
          '   a=(0.035+0.34*tepe*ic+0.025*(1.0-fr))*(0.4+0.6*fc)+cekirdek*(0.45+1.8*flas)+flas*0.5*(1.0-smoothstep(0.1,0.42,d));',
          '   a*=1.0-0.55*smoothstep(0.28,0.46,max(abs(vP.x)*1.05,abs(vP.y)*1.4));',
          ' } else {',
          '   float tepe=pow(vP.y,3.0); float yatay=1.0-abs(N.y);',
          '   a=0.025+0.4*tepe*(0.3+0.7*pow(fc,2.0))+0.03*yatay;',
          ' }',
          ' a+=pow(1.0-fc,4.0)*0.12;',
          ' float al=clamp(0.16+0.5*a,0.0,0.6);',
          ' gl_FragColor=vec4(am*a*uGuc*(1.0+uSim*0.4)+vec3(0.3,0.36,0.4)*a*(1.0-uGuc)*(0.22+1.6*uSim),al);',
          '}'
        ].join('\n')
      });
      var m3 = new T.Mesh(g, mat); m3.renderOrder = 6; m3.name = 'mercekCam'; mercekG.add(m3);
    })();
    (function () { // pirinç çerçeve (döner)
      var B = new Birlestir(), br = 0x8a6a32;
      for (var k = 0; k < 4; k++) {
        var a = k * PI / 2 + PI / 4;
        B.ekle(new T.BoxGeometry(0.035, DR.y1 - DR.y0 + 0.04, 0.05), MX(Math.sin(a) * (DR.r + 0.02), (DR.y0 + DR.y1) / 2, Math.cos(a) * (DR.r + 0.02), 0, a, 0), br);
      }
      for (k = 0; k < 8; k++) {
        a = k * PI / 4 + PI / 4;
        B.ekle(cubuk(P(DR.r + 0.03, a, DR.y1), P(0.3, a, DR.y1 + 0.45), 0.025, 0.03), null, br);
        B.ekle(cubuk(P(DR.r + 0.02, a, DR.y0), P(0.43, a, DR.y0 - 0.22), 0.025, 0.03), null, br);
      }
      [[DR.r + 0.02, DR.y0, 0.024], [DR.r + 0.02, DR.y1, 0.024], [0.42, DR.y0 - 0.22, 0.03], [0.3, DR.y1 + 0.45, 0.026]].forEach(function (q) { B.ekle(new T.TorusGeometry(q[0], q[2], 4, 26), MX(0, q[1], 0, PI / 2, 0, 0), br); });
      // taç: kapak + baca + tepe topuzu
      B.ekle(new T.CylinderGeometry(0.16, 0.32, 0.1, 20), MX(0, DR.y1 + 0.5, 0), 0xa88440);
      B.ekle(new T.CylinderGeometry(0.06, 0.08, 0.16, 12), MX(0, DR.y1 + 0.63, 0), 0x8a6a30);
      B.ekle(new T.SphereGeometry(0.05, 10, 6), MX(0, DR.y1 + 0.73, 0), 0xc8a050);
      // araba halkası
      B.ekle(new T.CylinderGeometry(0.44, 0.44, 0.04, 28, 1, true), MX(0, DR.y0 - 0.24, 0), 0x9a7838);
      var m = B.mesh(matPirinc); m.name = 'mercekCerceve'; mercekG.add(m);
    })();
    // lamba alevi / fitil + ışıltı (sabit)
    var alevMat = new T.MeshBasicMaterial({ color: 0xfff0c8 });
    var alev = new T.Mesh(new T.CylinderGeometry(0.035, 0.05, 0.16, 12), alevMat); alev.position.set(0, LMB.y, 0); root.add(alev);
    var lambaGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    lambaGlow.position.set(0, LMB.y, 0); lambaGlow.scale.setScalar(1.6); lambaGlow.renderOrder = 5; root.add(lambaGlow);

    /* ---------- camlık (yağmurlu cam) ---------- */
    var camTex = camDoku();
    var camMat = new T.MeshBasicMaterial({ map: camTex, transparent: true, depthWrite: false, color: 0xb8c8c8, opacity: 1, fog: false });
    (function () {
      var arr = [], uv = [];
      for (var k = 0; k < 12; k++) {
        var a = -Ap + k * 30 * DEG, b = a + 30 * DEG, r = LR - 0.012;
        var A = P(r, a, CAM.y0), B = P(r, b, CAM.y0), C = P(r, b, CAM.y1), D = P(r, a, CAM.y1);
        arr.push(A.x, A.y, A.z, D.x, D.y, D.z, C.x, C.y, C.z, A.x, A.y, A.z, C.x, C.y, C.z, B.x, B.y, B.z);
        var u0 = k * 1.6, u1 = u0 + 1.6, v0 = 0, v1 = 2.6;
        uv.push(u0, v0, u0, v1, u1, v1, u0, v0, u1, v1, u1, v0);
      }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      var m = new T.Mesh(g, camMat); m.renderOrder = 4; m.name = 'cam'; root.add(m);
    })();

    /* ---------- perde (dinamik geometri) ---------- */
    var perdeU = 0, perdeH = 0, perdeSon = -1;
    var PN = { i: 34, j: 12 };
    var perdeGeo = new T.BufferGeometry();
    perdeGeo.setAttribute('position', new T.BufferAttribute(new Float32Array((PN.i + 1) * (PN.j + 1) * 3), 3));
    perdeGeo.setAttribute('color', new T.BufferAttribute(new Float32Array((PN.i + 1) * (PN.j + 1) * 3), 3));
    (function () {
      var idx = [], col = perdeGeo.attributes.color.array;
      for (var j = 0; j < PN.j; j++) for (var i = 0; i < PN.i; i++) { var q = j * (PN.i + 1) + i; idx.push(q, q + PN.i + 1, q + 1, q + 1, q + PN.i + 1, q + PN.i + 2); }
      perdeGeo.setIndex(idx);
      for (j = 0; j <= PN.j; j++) for (i = 0; i <= PN.i; i++) { var k = (j * (PN.i + 1) + i) * 3, f = 0.5 + 0.5 * Math.cos(i / PN.i * 15 * TAU / 2 * 2), n = vn(i * 0.7, j * 0.9); col[k] = (0.075 + 0.035 * f + 0.02 * n); col[k + 1] = (0.06 + 0.025 * f + 0.015 * n); col[k + 2] = (0.05 + 0.018 * f + 0.01 * n); }
    })();
    var perdeMat = isiltiEkle(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 0.3);
    var perdeMesh = new T.Mesh(perdeGeo, perdeMat); perdeMesh.name = 'perde'; perdeMesh.frustumCulled = false; root.add(perdeMesh);
    function perdeKur(u) {
      var e = u * u * (3 - 2 * u), L = 0.3 + e * (PERDE.ust - PERDE.alt - 0.3), amp = 0.05 + 0.035 * (1 - e), p = perdeGeo.attributes.position.array, kat = 15;
      for (var j = 0; j <= PN.j; j++) for (var i = 0; i <= PN.i; i++) {
        var f = i / PN.i, a = PERDE.a0 + (PERDE.a1 - PERDE.a0) * f, jj = j / PN.j;
        var fold = Math.sin(f * kat * TAU / 2 * 2 / 1) * amp * (0.8 + 0.4 * jj) + (j === PN.j ? 0.01 : 0);
        var r = PERDE.r - 0.03 + fold + 0.012 * Math.sin(jj * 7 + f * 23) * e;
        var y = PERDE.ust - L * jj + (1 - e) * 0.05 * Math.sin(f * 40) * jj;
        var k = (j * (PN.i + 1) + i) * 3; p[k] = r * Math.sin(a); p[k + 1] = y; p[k + 2] = r * Math.cos(a);
      }
      perdeGeo.attributes.position.needsUpdate = true; perdeGeo.computeVertexNormals(); perdeGeo.computeBoundingSphere();
    }
    perdeKur(0);

    /* ---------- ağırlık + zincir ---------- */
    var agrU = 0.08, agrH = 0.08, agrHiz = 0;
    var agrG = new T.Group(); root.add(agrG);
    (function () {
      var B = new Birlestir();
      B.ekle(new T.CylinderGeometry(0.14, 0.14, 0.5, 16), MX(0, 0.3, 0), function (c, X, Y) { var k = 0.8 + 0.2 * vn(Y * 30, X * 30); c.setRGB(0.12 * k, 0.13 * k, 0.14 * k); });
      [0.12, 0.25, 0.38].forEach(function (y) { B.ekle(new T.CylinderGeometry(0.146, 0.146, 0.012, 16), MX(0, y + 0.06, 0), 0x121212); });
      B.ekle(new T.CylinderGeometry(0.1, 0.14, 0.06, 16), MX(0, 0.58, 0), 0x1c1c1b);
      B.ekle(new T.CylinderGeometry(0.03, 0.03, 0.08, 8), MX(0, 0.64, 0), 0x2a2a28);
      B.ekle(new T.TorusGeometry(0.045, 0.012, 5, 10), MX(0, 0.72, 0), 0x3a3a36);
      B.ekle(new T.CylinderGeometry(0.12, 0.12, 0.02, 16), MX(0, 0.04, 0), 0x2a2a28);
      var m = B.mesh(matVC); m.name = 'agirlik'; agrG.add(m);
    })();
    var zinTex = zincirDoku();
    var zinMat = new T.MeshLambertMaterial({ map: zinTex, transparent: true, alphaTest: 0.4, side: T.DoubleSide });
    var zincir = new T.Mesh(new T.PlaneGeometry(0.035, 1), zinMat); zincir.name = 'zincir'; root.add(zincir);
    var zincir2 = new T.Mesh(new T.PlaneGeometry(0.035, 1), zinMat); zincir2.rotation.y = PI / 2; zincir.add(zincir2);
    function agrY(u) { return 0.2 + u * (LY0 - 1.3 - 0.2); } // ağırlığın alt yüzü
    function agrKur() {
      var y = agrY(agrU); agrG.position.set(AGR.x, y, AGR.z);
      var y0 = y + 0.76, y1 = LY0 - 0.15, L = Math.max(0.05, y1 - y0);
      zincir.position.set(AGR.x, (y0 + y1) / 2, AGR.z); zincir.scale.set(1, L, 1);
      zinTex.repeat.set(1, L / 0.09);
    }
    agrKur();

    /* ---------- dış dünya: deniz, gök, ada + lojman, yağmur, huzmeler ---------- */
    var DENIZ_Y = -6;
    var disU = { uT: { value: 0 }, uSim: { value: 0 }, uGur: { value: gTex }, uSisR: { value: new T.Color(0x0d1a1d) }, uSisD: { value: 0.0065 }, uMA: GU.uMA, uMG: GU.uMG, uPerde: GU.uPerde, uC: { value: new T.Vector3(OX, 0, 0) }, uSafak: { value: 0 } };
    var deniz = new T.Mesh(new T.PlaneGeometry(1100, 1100, 1, 1), new T.ShaderMaterial({
      uniforms: disU,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform float uT; uniform float uSim; uniform sampler2D uGur; uniform vec3 uSisR; uniform float uSisD; uniform float uMA; uniform float uMG; uniform float uPerde; uniform vec3 uC; uniform float uSafak; varying vec3 vW;',
        'void main(){ vec2 p=vW.xz;',
        ' float n1=texture2D(uGur,p*0.011+vec2(uT*0.006,uT*0.003)).r;',
        ' float n2=texture2D(uGur,p*0.04+vec2(-uT*0.015,uT*0.022)).g;',
        ' float n3=texture2D(uGur,p*0.13+vec2(uT*0.04,-uT*0.018)).b;',
        ' float h=n1*0.55+n2*0.3+n3*0.15;',
        ' vec3 c=mix(vec3(0.012,0.03,0.035),vec3(0.05,0.1,0.11),smoothstep(0.3,0.8,h));',
        ' float n4=texture2D(uGur,vec2(p.x*0.018,p.y*0.05)+vec2(uT*0.012,uT*0.006)).g; float kop=smoothstep(0.62,0.78,n4*0.7+n2*0.3)*smoothstep(0.35,0.6,n1); c+=vec3(0.13,0.18,0.19)*kop;',
        ' vec2 d2=p-uC.xz; float rr=length(d2); vec2 dn=d2/rr; float g=0.0;',
        ' for(int k=0;k<4;k++){ float a=uMA+float(k)*1.5707963; float cc=max(dot(dn,vec2(sin(a),cos(a))),0.0); g+=pow(cc,260.0); }',
        ' g*=(1.0-uPerde*smoothstep(0.5,0.75,-dn.x))*uMG*exp(-rr/140.0)*smoothstep(20.0,40.0,rr);',
        ' c+=vec3(1.0,0.7,0.35)*g*(0.25+0.9*kop+0.6*h);',
        ' c=mix(c,mix(vec3(0.16,0.2,0.24),vec3(0.36,0.38,0.43),smoothstep(0.3,0.8,h))+vec3(0.25,0.22,0.24)*kop,uSafak);',
        ' c*=1.0+uSim*3.5;',
        ' float d=length(vW-cameraPosition); float f=1.0-exp(-uSisD*uSisD*d*d);',
        ' gl_FragColor=vec4(mix(c,uSisR*(1.0+uSim*2.5),f),1.0); }'
      ].join('\n')
    }));
    deniz.rotation.x = -PI / 2; deniz.position.set(0, DENIZ_Y, 0); deniz.name = 'deniz'; deniz.renderOrder = -5; deniz.material.depthWrite = false; root.add(deniz); // derinlik yazmaz: uzaktaki ışık haleleri deniz çizgisinde kesilmesin
    var gok = new T.Mesh(new T.SphereGeometry(600, 24, 12), new T.ShaderMaterial({
      uniforms: disU, side: T.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: [
        'uniform float uT; uniform float uSim; uniform sampler2D uGur; uniform vec3 uSisR; uniform float uSafak; varying vec3 vD;',
        'void main(){ vec3 d=normalize(vD); float h=d.y; vec2 uv=d.xz/(0.25+abs(h));',
        ' float c1=texture2D(uGur,uv*0.25+vec2(uT*0.008,uT*0.004)).r; float c2=texture2D(uGur,uv*0.7+vec2(uT*0.02,-uT*0.01)).g;',
        ' float bulut=c1*0.65+c2*0.35;',
        ' vec3 ust=mix(vec3(0.02,0.035,0.045),vec3(0.07,0.1,0.11),smoothstep(0.35,0.75,bulut));',
        ' vec3 c=mix(uSisR*1.25,ust,smoothstep(-0.02,0.3,h)); c+=vec3(0.03,0.045,0.05)*exp(-abs(h)*18.0);',
        ' c*=1.0+uSim*(2.5+3.0*bulut);',
        ' vec3 sU=mix(vec3(0.42,0.46,0.54),vec3(0.62,0.6,0.64),smoothstep(0.35,0.75,bulut)); vec3 sB=vec3(0.86,0.66,0.62); vec3 sc=mix(sB,sU,smoothstep(0.0,0.28,h)); sc=mix(uSisR,sc,smoothstep(-0.03,0.015,h)); c=mix(c,sc,uSafak);',
        ' gl_FragColor=vec4(c,1.0); }'
      ].join('\n')
    }));
    gok.name = 'gok'; gok.renderOrder = -10; gok.frustumCulled = false; root.add(gok);
    // ada ve lojman (aşağıda, karanlık siluet; lojman pencereleri yanık)
    (function () {
      var BA = new Birlestir();
      var g = new T.CylinderGeometry(1, 1, 1, 48, 3, false), p = g.attributes.position, R = rnd(3);
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), rr = Math.hypot(x, z);
        var t = y + 0.5; // 0 dip, 1 tepe
        var R0 = 14 + 3 * Math.sin(a * 2 + 1) + 2 * Math.sin(a * 5) + 1.2 * vn(a * 4, 1);
        var Rr = R0 * (1.35 - 0.35 * t) + (vn(a * 7, t * 3) - 0.5) * 3;
        var bw = Math.max(0, -Math.sin(a)); Rr *= 1 - 0.3 * bw * bw * (1 - t); // 3. perde: batı koyu görünsün (dipte batı yamacı içeri çekik)
        var cx = 3, cz = 2 - 0; // ada merkezi kuleye göre (adada kule (0,-4), merkez ~(3,-2))
        p.setXYZ(i, rr > 0.01 ? cx + Math.sin(a) * Rr : cx, -6.5 + t * 6.45 + (rr < 0.01 ? 0 : (vn(a * 9, t * 5) - 0.5) * 1.2 * (1 - t)), rr > 0.01 ? cz + Math.cos(a) * Rr : cz);
      }
      BA.ekle(g, null, function (c, X, Y) { var k = Y > -0.3 ? 1 : 0.6; c.setRGB(0.09 * k, 0.11 * k, 0.09 * k); }, { duz: true });
      // lojman (kuleye göre +9, +3), çatı, pencereler
      BA.ekle(new T.BoxGeometry(8.4, 3, 6), MX(9, 1.5, 3), 0x5a5e5a);
      var cat = new T.CylinderGeometry(0.01, 4.8, 2.0, 4, 1); BA.ekle(cat, MX(9, 4.0, 3, 0, PI / 4, 0, 1.0, 1, 0.72), 0x4a2418);
      var m = BA.mesh(new T.MeshLambertMaterial({ vertexColors: true })); m.name = 'ada'; root.add(m);
      var BW = new Birlestir();
      [[7.5, 1.7, 6.02], [11.6, 1.7, 6.02], [9, 1.1, 6.03]].forEach(function (q, i) { BW.ekle(new T.PlaneGeometry(i === 2 ? 0.7 : 0.8, i === 2 ? 0.25 : 0.9), MX(q[0], q[1], q[2]), 0xffb050); });
      BW.ekle(new T.PlaneGeometry(0.8, 0.9), MX(4.78, 1.7, 3, 0, -PI / 2, 0), 0xe09040);
      var w = BW.mesh(new T.MeshBasicMaterial({ vertexColors: true })); w.name = 'lojmanIsik'; root.add(w);
    })();
    // dış yağmur (lamba odası çevresi)
    var yagU = { uT: { value: 0 }, uSim: { value: 0 } }, yagmurMesh = null;
    (function () {
      var N = 1400, Pp = new Float32Array(N * 6), E = new Float32Array(N * 2), R = rnd(9);
      for (var i = 0; i < N; i++) {
        var a = R() * TAU, r = 2.15 + Math.pow(R(), 0.8) * 16, x = Math.sin(a) * r, z = Math.cos(a) * r, y = 6 + R() * 22;
        Pp.set([x, y, z, x, y, z], i * 6); E[i * 2] = 0; E[i * 2 + 1] = 1;
      }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(Pp, 3)); g.setAttribute('aE', new T.BufferAttribute(E, 1));
      var m = new T.LineSegments(g, new T.ShaderMaterial({
        uniforms: yagU, transparent: true, depthWrite: false,
        vertexShader: 'uniform float uT; attribute float aE; varying float vA; void main(){ vec3 p=position; float sp=13.0+fract(p.x*13.7+p.z*3.1)*5.0; float y=mod(p.y-6.0-uT*sp,22.0); p.y=y+6.0; p.x+=y*0.42+uT*0.0; p.y-=aE*0.42; p.x-=aE*0.17; vA=1.0-aE*0.85; float rr=length(p.xz); vA*=smoothstep(1.95,2.3,rr); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
        fragmentShader: 'uniform float uSim; varying float vA; void main(){ gl_FragColor=vec4(vec3(0.5,0.6,0.62)*(1.0+uSim*2.5),0.3*vA); }'
      }));
      m.frustumCulled = false; m.renderOrder = 3; m.name = 'yagmur'; root.add(m); yagmurMesh = m;
    })();
    // dönen huzmeler (dört panel -> dört huzme), camın dışında belirginleşir
    var huzmeU = { uGuc: { value: 1 }, uPerde: GU.uPerde, uC: { value: new T.Vector3(OX, LMB.y, 0) }, uSim: { value: 0 } };
    var huzmeG = new T.Group(); huzmeG.name = 'huzmeler'; huzmeG.position.set(0, LMB.y, 0); root.add(huzmeG);
    (function () {
      var geo = new T.CylinderGeometry(5.5, 0.42, 80, 18, 1, false); geo.translate(0, 40, 0); // kapaklı: ışın uzak ağızdan "boşa" çıkmasın
      var mat = new T.ShaderMaterial({ // hacimsel yaklaşım: bakış ışınının huzme eksenine en yakın noktası -> yumuşak ışık sütunu (halka izi yok)
        uniforms: huzmeU, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        vertexShader: 'varying vec3 vW; varying vec3 vA; varying vec3 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vA=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; vU=normalize(mat3(modelMatrix)*vec3(0.0,1.0,0.0)); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: [
          'uniform float uGuc; uniform float uPerde; uniform vec3 uC; uniform float uSim; varying vec3 vW; varying vec3 vA; varying vec3 vU;',
          'void main(){ vec3 o=cameraPosition; vec3 dv=vW-o; float smax=length(dv); vec3 d=dv/smax; vec3 U=normalize(vU); vec3 w0=o-vA;',
          ' float tc=dot(w0,U); float rc=length(w0-U*tc); bool ic=(tc>0.0 && tc<80.0 && rc<0.42+5.08*clamp(tc,0.0,80.0)/80.0);',
          ' if (gl_FrontFacing == ic) discard;',
          ' float b=dot(d,U), dd=dot(d,w0), e=dot(U,w0), den=max(1.0-b*b,1e-4); float sc=(b*e-dd)/den;',
          ' float s0=0.0, s1=smax; if (!ic) { s0=smax; s1=s0+2.0*max(sc-s0,0.0)+1.5; } s1=min(s1,s0+110.0);',
          ' float ds=(s1-s0)/8.0, yog=0.0;',
          ' for (int i=0;i<8;i++) { float ss=s0+(float(i)+0.5)*ds; vec3 p=o+d*ss; float t=dot(p-vA,U); float r=length(p-vA-U*t); float R=0.42+5.08*clamp(t,0.0,80.0)/80.0; float L=clamp(t/80.0,0.0,1.0);',
          '   yog+=max(exp(-6.5*r*r/(R*R))-0.0015,0.0)*(1.0-L)*(1.0-L)*smoothstep(2.4,7.0,t)*step(0.0,t)/R; }',
          ' yog*=ds;',
          ' vec2 dn=U.xz/max(length(U.xz),1e-3); float bati=1.0-uPerde*smoothstep(0.45,0.7,-dn.x);',
          ' float Rc=0.42+5.08*clamp(tc,0.0,80.0)/80.0; float yakin=mix(smoothstep(1.0,3.2,rc/Rc),1.0,smoothstep(3.0,9.0,length(w0)));', // lamba odasında huzmenin içinden bakılırsa (mercek parlaması onu taşır) söndür
          ' float a=min(yog,2.5)*0.75*uGuc*bati*(1.0-0.7*uSim)*yakin;',
          ' gl_FragColor=vec4(vec3(1.0,0.74,0.42)*a,1.0); }'
        ].join('\n')
      });
      for (var k = 0; k < 4; k++) { var piv = new T.Group(); piv.rotation.y = k * PI / 2; huzmeG.add(piv); var m = new T.Mesh(geo, mat); m.rotation.x = PI / 2 + 0.03; m.frustumCulled = false; m.renderOrder = 7; piv.add(m); }
    })();

    /* ---------- gözcü kayığı feneri ---------- */
    var GZ_P = new T.Vector3(-128, DENIZ_Y + 0.9, 14); // yerel
    var gozcuG = new T.Group(); gozcuG.position.copy(GZ_P); gozcuG.visible = false; root.add(gozcuG);
    var gzCekirdek = new T.Sprite(new T.SpriteMaterial({ map: noktaTex, color: 0xfff4dc, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    gzCekirdek.scale.setScalar(8); gozcuG.add(gzCekirdek);
    var gzHale = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc888, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    gzHale.scale.setScalar(26); gozcuG.add(gzHale);
    var gzYansima = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xb08850, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    gzYansima.scale.set(4.5, 22, 1); gzYansima.position.set(0, -10.5, 0); gozcuG.add(gzYansima);
    [gzCekirdek, gzHale, gzYansima].forEach(function (s) { s.renderOrder = 2; });
    var GZ = { desen: null, t: 0, plan: null, sure: 0, a: 0 };
    function gzPlan(d) {
      var plan = [], t = 0;
      for (var i = 0; i < d.length; i++) {
        var c = d.charAt(i), L = c === 'U' ? 1.2 : c === 'K' ? 0.4 : 0;
        if (!L) continue;
        plan.push([t, t + L]); t += L + (i < d.length - 1 ? 0.5 : 0);
      }
      return { plan: plan, sure: t + 3.0 };
    }

    /* ---------- gemi ---------- */
    var gemiG = new T.Group(); gemiG.visible = false; root.add(gemiG);
    var gemiIsikU = { uOl: { value: 300 }, uA: { value: 1 }, uSisD: { value: 0.0065 } };
    (function () {
      var B = new Birlestir(), kara = function (c, X, Y) { c.setRGB(0.03, 0.035, 0.04); };
      B.ekle(new T.BoxGeometry(5.5, 3.2, 34), MX(0, 1.2, 0), kara);
      B.ekle(new T.CylinderGeometry(0.1, 2.75, 7, 4, 1), MX(0, 1.2, 20, PI / 2, PI / 4, 0, 1, 1, 0.6), kara);
      B.ekle(new T.BoxGeometry(4.2, 3.2, 8), MX(0, 4.4, -4), kara);
      B.ekle(new T.CylinderGeometry(0.7, 0.8, 3.5, 8), MX(0, 7.2, -6), kara);
      B.ekle(new T.CylinderGeometry(0.12, 0.15, 12, 5), MX(0, 8.5, 7), kara);
      B.ekle(new T.CylinderGeometry(0.1, 0.12, 8, 5), MX(0, 7.5, -13), kara);
      var m = B.mesh(new T.MeshLambertMaterial({ vertexColors: true })); m.name = 'gemiGovde'; gemiG.add(m);
      var pos = [], col = [], sz = [];
      function isik(x, y, z, r, g, b, s) { pos.push(x, y, z); col.push(r, g, b); sz.push(s); }
      isik(0, 14.4, 7, 1, 0.97, 0.9, 1.6);   // pruva direk feneri
      isik(0, 11.4, -13, 1, 0.97, 0.9, 1.4); // kıç direk feneri
      isik(2.9, 5.6, -1, 1.4, 0.15, 0.1, 1.6);  // iskele (kırmızı): pruva +z iken sol taraf +x
      isik(-2.9, 5.6, -1, 0.2, 1.4, 0.4, 1.6);  // sancak (yeşil)
      for (var i = 0; i < 7; i++) { isik(-2.8, 1.9, -12 + i * 3.6, 1, 0.75, 0.4, 0.7); isik(2.8, 1.9, -12 + i * 3.6 + 1.2, 1, 0.75, 0.4, 0.7); }
      isik(-2.15, 4.6, -4, 1, 0.8, 0.5, 0.8); isik(2.15, 4.6, -5.5, 1, 0.8, 0.5, 0.8);
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(sz, 1));
      var pm = new T.Points(g, new T.ShaderMaterial({
        uniforms: gemiIsikU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: 'uniform float uOl; uniform float uA; uniform float uSisD; attribute vec3 color; attribute float aS; varying vec3 vC; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); float d=length(mv.xyz); gl_PointSize=clamp(aS*uOl/max(-mv.z,0.1),4.5,46.0); vC=color; vA=uA*(0.35+0.65*exp(-pow(d*uSisD*0.5,2.0))); gl_Position=projectionMatrix*mv; }',
        fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 c=gl_PointCoord-0.5; float r=dot(c,c)*4.0; if(r>1.0) discard; float a=exp(-r*14.0)+0.22*exp(-r*3.0); gl_FragColor=vec4(vC*a*vA*1.6,1.0); }'
      }));
      pm.frustumCulled = false; pm.renderOrder = 2; pm.name = 'gemiIsik'; gemiG.add(pm);
    })();
    var GM = { u: 0, h: 0, var: false };
    function gemiYer(u) { // kuleye göre: batıdan, uzaktan kayalıkların dibine
      var e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
      return { x: -430 + 345 * e, z: 75 - 50 * e, yon: Math.atan2(345, -50) };
    }

    /* ---------- ışıklar ---------- */
    var hemi = new T.HemisphereLight(0x3a5260, 0x1e140c, 0.55); root.add(hemi);
    var lambaIsik = new T.PointLight(0xffb45a, 2.0, 6.5, 1.2); lambaIsik.position.set(0, LMB.y + 0.1, 0); root.add(lambaIsik);
    var fenerIsik = new T.PointLight(0xffa04a, 1.6, 7.5, 1.35); fenerIsik.position.set(FENER_P.x * 0.9, 1.7, FENER_P.z * 0.9); root.add(fenerIsik);
    var dolguIsik = new T.PointLight(0x8aa6b4, 0.7, 6.5, 1.3); dolguIsik.position.set(0, 3, 0); root.add(dolguIsik);
    var fenerGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffa850, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    fenerGlow.position.copy(FENER_P); fenerGlow.scale.setScalar(0.75); root.add(fenerGlow);
    // pencere camları (soğuk, şimşekte parlar)
    var penMat = new T.MeshBasicMaterial({ vertexColors: true, color: 0x1a2c32 });
    (function () {
      var B = new Birlestir();
      pencereler.forEach(function (w) { B.ekle(new T.PlaneGeometry(w.w, w.h), MX(w.x, w.y, w.z, 0, w.a + PI, 0), 0xffffff); });
      var m = B.mesh(penMat); m.name = 'pencereCam'; root.add(m);
    })();
    var kuleSis = new T.FogExp2(0x0d1a1d, 0.0065), kuleArka = new T.Color(0x0d1a1d);

    /* ===================== 3. PERDE EKLERİ (statik) ===================== */
    // yakıt borusu: döşemeden kaidenin yanında yükselen pirinç boru, üstünde vana çarkı (dışa bakar)
    var VANA_P = P(VANA.r, VANA.a, VANA.y), VANA_N = new T.Vector3(Math.sin(VANA.a), 0, Math.cos(VANA.a));
    (function () {
      var b = P(VANA.r - 0.04, VANA.a, 0);
      BP.ekle(new T.CylinderGeometry(0.022, 0.022, VANA.y - LY0 - 0.02, 8), MX(b.x, (LY0 + VANA.y) / 2 - 0.01, b.z), 0x8a7232);
      BP.ekle(new T.CylinderGeometry(0.045, 0.05, 0.03, 10), MX(b.x, LY0 + 0.015, b.z), 0x6a5a2c);          // döşeme flanşı
      BP.ekle(new T.BoxGeometry(0.07, 0.09, 0.07), MX(b.x, VANA.y, b.z, 0, VANA.a, 0), 0x8a7232);           // vana gövdesi
      var m = P(VANA.r - 0.01, VANA.a, VANA.y); BP.ekle(cubuk(new T.Vector3(b.x, VANA.y, b.z), m, 0.018), null, 0x8a7232); // mil
      // boru kaideye bağlanır (yatay dirsek, döşeme hizasında)
      BP.ekle(cubuk(P(0.3, VANA.a, LY0 + 0.07), P(VANA.r - 0.04, VANA.a, LY0 + 0.07), 0.03), null, 0x6a5a2c);
    })();
    // demir tutamak (kelepçe için): parapet iç yüzünde, KORK.a yüzünde, 0.9 m yükseklikte, üç dirsekle duvara bağlı
    var KORK_C = new T.Vector3(KORK.d * Math.sin(KORK.a), KORK.y, KORK.d * Math.cos(KORK.a)), KORK_T = new T.Vector3(Math.cos(KORK.a), 0, -Math.sin(KORK.a));
    (function () {
      var A = KORK_C.clone().addScaledVector(KORK_T, -KORK.L / 2), B = KORK_C.clone().addScaledVector(KORK_T, KORK.L / 2);
      BV.ekle(cubuk(A, B, 0.04), null, 0x141614);
      [-0.42, 0, 0.42].forEach(function (u) { // pirinç küpeştenin üstüne oturan kısa dikmeler
        var q = KORK_C.clone().addScaledVector(KORK_T, u), w = q.clone().multiplyScalar(1.03); w.y = CAM.y0 - 0.005;
        BV.ekle(cubuk(new T.Vector3(q.x, q.y, q.z), w, 0.02), null, 0x1c201e);
      });
    })();
    // dar dolap: kapı söveleri (kuyu içinde), arkada içe bakan karanlık oyuk
    var DOLAP_C = P(DOLAP.r, DOLAP.a, (DOLAP.y0 + DOLAP.y1) / 2), DOLAP_T = new T.Vector3(Math.cos(DOLAP.a), 0, -Math.sin(DOLAP.a)), DOLAP_N = new T.Vector3(Math.sin(DOLAP.a), 0, Math.cos(DOLAP.a));
    (function () {
      var h = DOLAP.y1 - DOLAP.y0, rr = DOLAP.r - 0.03;
      [-1, 1].forEach(function (sd) { var q = P(rr, DOLAP.a, 0).addScaledVector(DOLAP_T, sd * (DOLAP.w / 2 + 0.05)); BT.ekle(new T.BoxGeometry(0.1, h + 0.1, 0.09), MX(q.x, (DOLAP.y0 + DOLAP.y1) / 2 + 0.02, q.z, 0, DOLAP.a, 0), 0x4a3422, { uv: 1.2 }); });
      var l = P(rr, DOLAP.a, DOLAP.y1 + 0.06); BT.ekle(new T.BoxGeometry(DOLAP.w + 0.2, 0.1, 0.1), MX(l.x, l.y, l.z, 0, DOLAP.a, 0), 0x4a3422, { uv: 1.2 });
      var e = P(rr, DOLAP.a, DOLAP.y0 - 0.02); BT.ekle(new T.BoxGeometry(DOLAP.w + 0.16, 0.05, 0.12), MX(e.x, e.y, e.z, 0, DOLAP.a, 0), 0x3a2a1c, { uv: 1.2 });
      // oyuk: içe bakan kutu (tavan, taban, üç duvar) + raf + birkaç eşya
      var c = P(DOLAP.r + DOLAP.der / 2, DOLAP.a, (DOLAP.y0 + DOLAP.y1) / 2).addScaledVector(DOLAP_T, DOLAP.kay), g = new T.BoxGeometry(DOLAP.ic, h, DOLAP.der);
      g.scale(-1, 1, 1); // içe bakan
      BT.ekle(g, MX(c.x, c.y, c.z, 0, DOLAP.a, 0), function (col, X, Y, Z) { var k = 0.32 + 0.12 * vn(X * 9, Y * 7 + Z * 5); col.setRGB(k * 0.9, k * 0.72, k * 0.52); }, { uv: 1.0, duz: true });
      var rf = P(DOLAP.r + DOLAP.der - 0.12, DOLAP.a, DOLAP.y1 - 0.28).addScaledVector(DOLAP_T, DOLAP.kay); BT.ekle(new T.BoxGeometry(DOLAP.ic - 0.04, 0.03, 0.22), MX(rf.x, rf.y, rf.z, 0, DOLAP.a, 0), 0x5a4028, { uv: 1.2 });
      var kt = P(DOLAP.r + DOLAP.der - 0.13, DOLAP.a + 0.12, DOLAP.y1 - 0.18); BV.ekle(new T.CylinderGeometry(0.06, 0.06, 0.16, 8), MX(kt.x, kt.y, kt.z), 0x4a4a44);
      var fl = P(DOLAP.r + DOLAP.der - 0.1, DOLAP.a - 0.14, DOLAP.y1 - 0.2); BV.ekle(new T.BoxGeometry(0.12, 0.12, 0.1), MX(fl.x, fl.y, fl.z, 0, DOLAP.a, 0), 0x2c2a26);
    })();

    /* statik birleşik meshler */
    var mD = BD.mesh(matDuvar); mD.name = 'duvar'; root.add(mD);
    var mZ = BZ.mesh(matZemin); mZ.name = 'zemin'; root.add(mZ);
    var mT = BT.mesh(matTahta); mT.name = 'tahta'; root.add(mT);
    var mV = BV.mesh(matVC); mV.name = 'demir'; root.add(mV);
    var mP = BP.mesh(matPirinc); mP.name = 'pirinc'; root.add(mP);
    var mI = BI.mesh(matIsik); mI.name = 'isik'; root.add(mI);

    /* ===================== 3. PERDE EKLERİ (dinamik) ===================== */
    // pirinç: daha koyu, daha sarı (2. perde geri bildirimi) — pirinç malzemeli tüm meshlerin köşe renkleri
    matPirinc.specular.setHex(0x4a4428); matPirinc.emissive.setHex(0x080702);
    function pirincDuzelt(m) {
      var c = m.geometry.attributes.color; if (!c) return;
      for (var i = 0; i < c.count; i++) { var r = c.getX(i), g = c.getY(i), b = c.getZ(i); c.setXYZ(i, r * 0.84, (g + 0.4 * (r - g)) * 0.84, b * 0.72); }
      c.needsUpdate = true;
    }
    // vana çarkı (döner)
    var vanaG = new T.Group(); vanaG.position.copy(VANA_P); vanaG.rotation.y = VANA.a; root.add(vanaG);
    (function () {
      var B = new Birlestir();
      B.ekle(new T.TorusGeometry(0.07, 0.009, 5, 16), null, 0xa08838);
      for (var k = 0; k < 4; k++) B.ekle(new T.BoxGeometry(0.008, 0.13, 0.008), MX(0, 0, 0, 0, 0, k * PI / 4), 0xa08838);
      B.ekle(new T.CylinderGeometry(0.016, 0.016, 0.03, 8), MX(0, 0, 0, PI / 2, 0, 0), 0x6a5a2c);
      var m = B.mesh(matPirinc); m.name = 'vana'; vanaG.add(m);
    })();
    var vanaTeker = vanaG.children[0];
    // dolap kapısı (menteşe söveye, içeri — oyuğa — açılır)
    var dolapG = new T.Group(); root.add(dolapG);
    (function () {
      var h = DOLAP.y1 - DOLAP.y0 - 0.02, w = DOLAP.w - 0.02, B = new Birlestir(), n = 4;
      for (var i = 0; i < n; i++) B.ekle(new T.BoxGeometry(w / n - 0.006, h, 0.035), MX((i + 0.5) * w / n, h / 2, 0), (function (k) { return function (c, X, Y) { var v = vn(X * 20 + k * 5, Y * 2.2); c.setRGB(0.3 + v * 0.07, 0.21 + v * 0.05, 0.13 + v * 0.03); }; })(i));
      [0.22, h - 0.25].forEach(function (y) { B.ekle(new T.BoxGeometry(w - 0.04, 0.09, 0.02), MX(w / 2, y, -0.025), 0x2e1e12); });
      B.ekle(new T.BoxGeometry(0.05, 0.08, 0.02), MX(w - 0.08, h * 0.55, -0.03), 0x1a1a1a);
      B.ekle(new T.SphereGeometry(0.02, 6, 5), MX(w - 0.08, h * 0.55, -0.05), 0x6a5a30);
      var m = B.mesh(matTahta); m.name = 'dolapKapi'; dolapG.add(m);
      // menteşe: kapının merdivenden bakınca sol kenarı (−teğet), kanat +teğet yönünde uzanır; açılınca oyuğa döner
      var hp = P(DOLAP.r + 0.02, DOLAP.a, DOLAP.y0 + 0.01).addScaledVector(DOLAP_T, -w / 2);
      dolapG.position.copy(hp); dolapG.rotation.y = DOLAP.a;
    })();
    var DLP = { a: 0, h: 0, taban: DOLAP.a, delta: -PI / 2 };

    // lamba durumu
    var LAMBA = { a: 1, h: 1 };
    // gemi durumları (adadaki ile aynı koordinatlar; ada (x, z) = yerel (x, z − 4))
    var GD = { ad: null, t: 0, p0: null, hedef: null, sure: 0, son: 0 };
    var GEMI_KOY = { x: -36, z: 4.5 + 4, yon: PI };        // batı koyunda demirli (ada: (-36, 4.5)), pruva kuzeye
    var GEMI_KAYA = { x: -39, z: -11 + 4, yon: 2.35 };     // batı kayalıklarına bindi (ada: (-39, -11))
    var koyFenerG = new T.Group(); koyFenerG.visible = false; root.add(koyFenerG); // kumsalda dolaşan fenerler (ada koordinatıyla aynı)
    var koyFenerler = [];
    for (var kf = 0; kf < 4; kf++) {
      var sp_ = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      sp_.scale.setScalar(2.2); koyFenerG.add(sp_); koyFenerler.push(sp_);
    }
    // ışık sönme sırası ve titreme (her ışığa bir eşik)
    (function () {
      var g = gemiG.children[1].geometry, n = g.attributes.position.count, k = new Float32Array(n), R = rnd(31);
      for (var i = 0; i < n; i++) k[i] = 0.05 + R() * 0.93;
      g.setAttribute('aK', new T.BufferAttribute(k, 1));
      var mat = gemiG.children[1].material; gemiIsikU.uSon = { value: 0 }; gemiIsikU.uTit = { value: 0 }; gemiIsikU.uZaman = { value: 0 };
      mat.vertexShader = mat.vertexShader.replace('attribute float aS;', 'attribute float aS; attribute float aK; uniform float uSon; uniform float uTit; uniform float uZaman;')
        .replace('vA=uA*', 'vA=step(uSon,aK)*(1.0-uTit*(0.5+0.5*sin(uZaman*(23.0+aK*31.0)+aK*40.0)))*uA*');
      mat.needsUpdate = true;
    })();

    /* ---------- merdiven yolu ---------- */
    K.merdiven = function (t) {
      t = clamp(+t || 0, 0, 1);
      var s = t * MER.N, y = merY(s), a = merAci(s), r = merR(y);
      return { x: +(OX + r * Math.sin(a)).toFixed(4), y: +y.toFixed(4), z: +(r * Math.cos(a)).toFixed(4), yon: +Math.atan2(-Math.cos(a), Math.sin(a)).toFixed(4) }; // yon: yukarı çıkış yönü
    };
    K.merdivenUzunluk = (function () { var L = 0, p = K.merdiven(0); for (var i = 1; i <= 2000; i++) { var q = K.merdiven(i / 2000); L += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); p = q; } return +L.toFixed(2); })();

    /* ---------- noktalar ---------- */
    function N(x, y, z, yon, ek) { var o = { x: +(x + OX).toFixed(3), y: y, z: +z.toFixed(3) }; if (yon !== undefined) { yon = Math.atan2(Math.sin(yon), Math.cos(yon)); o.yon = +yon.toFixed(4); } if (ek) for (var k in ek) o[k] = ek[k]; return o; }
    function W(v) { return { x: +(v.x + OX).toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3) }; }
    function NP(r, a, y, yon, ek) { return N(r * Math.sin(a), y, r * Math.cos(a), yon, ek); }
    function yonu(fx, fz, tx, tz) { return Math.atan2(tx - fx, tz - fz); }
    var mAlt = MER.f0 + 0.3, ustA = merAci(MER.N) - 8 * DEG;
    var cark = { x: 0, z: MEK.z1 + 0.5 };
    K.noktalar = {
      // zemin kat
      giris: N(0, 0, 1.5, PI),
      kapi: N(0, 0, 1.8, 0),
      merdivenAlt: NP(merR(0), mAlt, 0, Math.atan2(-Math.cos(mAlt), Math.sin(mAlt))),
      agirlikAlt: N(AGR.x, 0.75, AGR.z),
      // lamba odası
      merdivenUst: NP(1.12, ustA, LY0, ustA + PI),
      cark: N(cark.x, LY0, cark.z, PI, { nesne: W(new T.Vector3(kolG.position.x, kolG.position.y + 0.1, kolG.position.z + 0.17)) }),
      mercek: N(0, LMB.y, 0, undefined, { nesne: { x: OX, y: LMB.y, z: 0 } }),
      okuma: NP(0.97, MASA.a, LY0, MASA.a),
      kasa: NP(1.0, KASA.a + 0.1, LY0, KASA.a + 0.1, { nesne: W(KASA_GAP) }),
      perde: NP(1.18, PERDE.a1 + 0.06, LY0, PERDE.a1 + 0.06, { nesne: W(PERDE_IP) }),
      bati: N(-1.3, LY0, 0, -PI / 2, { nesne: W(GZ_P) }),
      yuzlesme1: NP(1.4, 15 * DEG, LY0, 15 * DEG + PI),
      yuzlesme2: NP(1.4, -15 * DEG, LY0, -15 * DEG + PI),
      yuzlesme3: NP(1.12, -65 * DEG, LY0, -65 * DEG + PI),
      yuzlesme4: NP(1.05, -108 * DEG, LY0, -108 * DEG + PI)
    };
    /* 3. perde noktaları */
    (function () {
      var NK = K.noktalar, aC = VANA.a;
      // c2: perde ipi bir elde (sol), vana öbür elde (sağ); yüz batıya-kuzeybatıya (teğet)
      var c2y = Math.atan2(-Math.cos(aC), Math.sin(aC));
      NK.bekciC2 = NP(1.08, aC, LY0, c2y, { ip: W(PERDE_IP), vanaNesne: W(VANA_P) });
      NK.vana = NP(1.0, aC, LY0, aC + PI, { nesne: W(VANA_P) });
      NK.sevketCam = NP(1.40, -95 * DEG, LY0, -95 * DEG, { bak: W(GZ_P) });
      var kp = KORK_C.clone().addScaledVector(KORK_T, 0.22);
      NK.korkuluk = NP(1.40, KORK.a, LY0, KORK.a + PI, { nesne: W(kp), ray0: W(KORK_C.clone().addScaledVector(KORK_T, -KORK.L / 2)), ray1: W(KORK_C.clone().addScaledVector(KORK_T, KORK.L / 2)) });
      var tD = DOLAP.s / MER.N, m = K.merdiven(tD), ic1 = P(DOLAP.r + 0.37, DOLAP.a, DOLAP.y0).addScaledVector(DOLAP_T, DOLAP.kay + 0.27), ic2 = P(DOLAP.r + 0.37, DOLAP.a, DOLAP.y0).addScaledVector(DOLAP_T, DOLAP.kay - 0.23);
      NK.dolap = { x: m.x, y: +merY(DOLAP.s).toFixed(3), z: m.z, yon: +Math.atan2(Math.sin(DOLAP.a), Math.cos(DOLAP.a)).toFixed(4), t: +tD.toFixed(4),
        nesne: W(DOLAP_C), kol: W(P(DOLAP.r - 0.02, DOLAP.a, DOLAP.y0 + 0.75).addScaledVector(DOLAP_T, DOLAP.w / 2 - 0.08)),
        ic: N(ic1.x, DOLAP.y0, ic1.z, Math.atan2(-DOLAP_T.x, -DOLAP_T.z)), ic2: N(ic2.x, DOLAP.y0, ic2.z, Math.atan2(DOLAP_T.x, DOLAP_T.z)), tavanY: DOLAP.y1, bosZemin: { en: +(DOLAP.ic - 0.05).toFixed(2), derinlik: DOLAP.der } };
    })();

    /* ---------- zemin (kat bazlı) ---------- */
    function dikdortgen(cx, cz, a, w, d, x, z, m) { // a: duvar normali açısı (φ); w teğet, d radyal
      var dx = x - cx, dz = z - cz, t = dx * Math.cos(a) - dz * Math.sin(a), n = dx * Math.sin(a) + dz * Math.cos(a);
      return Math.abs(t) < w / 2 + m && Math.abs(n) < d / 2 + m;
    }
    // ROTUS5 #6: Eski lamba katı maskesi oyunun denetleyicisiyle birlikte yürünemez çıkıyordu: denetleyici her alt adımda
    // X ve Z'yi ayrı dener ve hareket yönünde 0.28 m ileriyi de yoklar (oyun.js adimDene). Merdiven ağzı ile mercek
    // kaidesi arasındaki şerit 0.20 m (0.58..0.78) idi; çapraz (KD) kesimde iki eksen de şeritten çıkıp oyuncu kilitleniyordu.
    // Şimdi: (1) merdiven ağzının iç kenarı 1.0 -> ACIK.r0 = 1.2 (tırmanan, kule.merdiven yolunda r ≈ 1.48..1.52, gövdesi
    // r ≥ 1.24: ağız hâlâ onu açıkta bırakır); (2) payılar küçük ve nesneye göre (kaide/tabla 0.48 + 0.12, parapet iç yüzü
    // - 0.10, eşyalar + 0.10, ağız korkuluğu + 0.10, merdivenin geldiği açık uçta 0.04); (3) maske 5 cm ızgarada bir kez
    // hesaplanır, 0.10 m'lik açma (aşınma + genişleme) ile şeritler/kıymıklar silinir ve yalnız ana bileşen (lamba katında
    // merdivenUst'ten, zemin katta girişten ulaşılan) bırakılır. Kat yüksekliği tek (0 ya da 18) olduğundan dönüş değeri sabit.
    var ZP = { ic: 0.6, dis: 0.10, esya: 0.05, agiz: 0.10, agizUc: 0.04 };
    function zeminHam(kat, x, z) { // yerel koordinat; true = yürünebilir (ham kurallar)
      var r = Math.hypot(x, z), f = Math.atan2(x, z);
      if (kat === 'lamba') {
        if (r > LRI - ZP.dis) return false;
        if (r < ZP.ic) return false; // mercek kaidesi / döner tabla (0.48) / mercek (0.57, omuz hizası)
        if (r > ACIK.r0 - 0.03 - ZP.agiz && aciArada(f, ACIK.a0 - ZP.agizUc / Math.max(r, 0.5), ACIK.a1 + ZP.agiz / Math.max(r, 0.5))) return false;
        if (x > MEK.x0 - ZP.esya && x < MEK.x1 + ZP.esya && z > MEK.z0 - ZP.esya && z < MEK.z1 + 0.06 + ZP.esya) return false; // mekanizma + kol
        if (dikdortgen(KASA_C.x, KASA_C.z, KASA.a, KASA.w, KASA.d, x, z, ZP.esya)) return false;
        if (dikdortgen(MASA_C.x, MASA_C.z, MASA.a, MASA.w, MASA.d, x, z, ZP.esya)) return false;
        return true;
      }
      if (r > duvarR(0) - MARJ) return false;
      if (Math.abs(x - KUYU.x) < KUYU.h + MARJ && Math.abs(z - KUYU.z) < KUYU.h + MARJ) return false;
      // merdivenin alçak kısmı (başın çarpacağı yerler): s -0.5 .. 9.5
      if (r > duvarR(0) - MER.gen - MARJ && aciArada(f, merAci(9.6), merAci(-0.5) + MARJ / 1.8)) return false;
      for (var i = 0; i < ENGEL0.length; i++) { var e = ENGEL0[i]; if (Math.hypot(x - e.x, z - e.z) < e.r + MARJ * 0.8) return false; }
      return true;
    }
    var ZG = { S: 0.05, R: 2.45 }; ZG.n = Math.round(2 * ZG.R / ZG.S) + 1;
    function zeminIzgara(kat, tohum) {
      var n = ZG.n, S = ZG.S, R = ZG.R, A = new Uint8Array(n * n), i, j, k;
      for (j = 0; j < n; j++) for (i = 0; i < n; i++) A[j * n + i] = zeminHam(kat, -R + i * S, -R + j * S) ? 1 : 0;
      // açma: disk yarıçapı 2 hücre (0.10 m) — daha dar şeritler ve tek hücrelik kıymıklar gider
      var D = [], rr = 2; for (j = -rr; j <= rr; j++) for (i = -rr; i <= rr; i++) if (i * i + j * j <= rr * rr + 0.01) D.push([i, j]);
      function morf(src, asin) {
        var out = new Uint8Array(n * n);
        for (var jj = 0; jj < n; jj++) for (var ii = 0; ii < n; ii++) {
          var v = asin ? 1 : 0;
          for (var q = 0; q < D.length; q++) {
            var a = ii + D[q][0], b = jj + D[q][1], w = (a < 0 || b < 0 || a >= n || b >= n) ? 0 : src[b * n + a];
            if (asin && !w) { v = 0; break; } if (!asin && w) { v = 1; break; }
          }
          out[jj * n + ii] = v;
        }
        return out;
      }
      var B = morf(morf(A, true), false);
      for (k = 0; k < n * n; k++) B[k] = B[k] & A[k];
      // ana bileşen
      var si = Math.round((tohum.x + R) / S), sj = Math.round((tohum.z + R) / S), C = new Uint8Array(n * n), yig = [];
      if (B[sj * n + si]) { C[sj * n + si] = 1; yig.push(sj * n + si); }
      while (yig.length) {
        var c = yig.pop(), ci = c % n, cj = (c / n) | 0;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var a = ci + d[0], b = cj + d[1]; if (a < 0 || b < 0 || a >= n || b >= n) return; var kk = b * n + a; if (B[kk] && !C[kk]) { C[kk] = 1; yig.push(kk); } });
      }
      return C;
    }
    var ZGR = {
      lamba: zeminIzgara('lamba', P(1.12, ustA, 0)),
      zemin: zeminIzgara('zemin', { x: 0, z: 1.5 })
    };
    K.zemin = function (wx, wz) {
      var x = wx - OX, z = wz;
      var i = Math.round((x + ZG.R) / ZG.S), j = Math.round((z + ZG.R) / ZG.S);
      if (i < 0 || j < 0 || i >= ZG.n || j >= ZG.n) return null;
      if (!ZGR[K.kat === 'lamba' ? 'lamba' : 'zemin'][j * ZG.n + i]) return null;
      return K.kat === 'lamba' ? LY0 : 0;
    };
    K._zeminIzgara = function (kat) { return { S: ZG.S, R: ZG.R, n: ZG.n, ox: OX, h: kat === 'lamba' ? LY0 : 0, maske: ZGR[kat === 'lamba' ? 'lamba' : 'zemin'] }; };
    K.setKat = function (k) { K.kat = (k === 'lamba') ? 'lamba' : 'zemin'; };

    /* ---------- API ---------- */
    var MH = 1, mercekA = 0, SIM = { t: -1 }, saat = 0;
    K.agirlik = function (u) { agrH = clamp(+u || 0, 0, 1); };
    K.mercekHiz = function (v) { MH = Math.max(0, +v || 0); };
    K.perde = function (u) { perdeH = clamp(+u || 0, 0, 1); };
    K.gozcu = function (d) {
      if (!d) { GZ.desen = null; return; }
      d = String(d).toUpperCase(); var p = gzPlan(d); if (!p.plan.length) { GZ.desen = null; return; }
      GZ.desen = d; GZ.plan = p.plan; GZ.sure = p.sure; GZ.t = 0; gozcuG.visible = true;
    };
    K.gozcuSon = function () { GZ.desen = null; GZ.a = 0; gozcuG.visible = false; };
    K.gemi = function (u) {
      if (u === null || u === undefined || u === false) { GM.var = false; gemiG.visible = false; return; }
      u = clamp(+u || 0, 0, 1);
      if (!GM.var) GM.u = u;
      GM.h = u; GM.var = true; gemiG.visible = true;
    };
    K.simsek = function () { SIM.t = 0; };
    K.setAktif = function (a) {
      aktif = !!a; root.visible = aktif;
      if (aktif) { scene.fog = kuleSis; scene.background = kuleArka; }
    };
    K.aktifMi = function () { return aktif; };
    /* ---- 3. perde API ---- */
    K.lambaAcik = true;
    K.lamba = function (b) { b = !!b; K.lambaAcik = b; LAMBA.h = b ? 1 : 0; };
    K.dolap = function (acik) { DLP.h = acik ? 1 : 0; };
    K.dolapAcik = function () { return DLP.h > 0.5; };
    K.olay = function () {};
    function gemiPoz() { // şu anki gemi pozu (yerel), yoksa açıktaki varsayılan
      if (GM.var && gemiG.visible) return { x: gemiG.position.x, z: gemiG.position.z, yon: gemiG.rotation.y };
      var g = gemiYer(0.25); return { x: g.x, z: g.z, yon: g.yon };
    }
    K.gemiDurum = function (ad, hemen) {
      var gecerli = { yok: 1, acikta: 1, uzaklasiyor: 1, koyda: 1, kayalarda: 1, enkaz: 1 };
      if (!gecerli[ad]) ad = 'yok';
      if (ad === 'yok') { GD.ad = null; GM.var = false; gemiG.visible = false; koyFenerG.visible = false; gemiIsikU.uSon.value = 0; gemiIsikU.uTit.value = 0; gemiIsikU.uA.value = 1; gemiG.rotation.x = gemiG.rotation.z = 0; return; }
      var p0 = gemiPoz();
      GD.ad = ad; GD.t = hemen ? 1e3 : 0; GD.p0 = p0; GD.son = 0;
      GM.var = false; gemiG.visible = true; gemiIsikU.uSon.value = 0; gemiIsikU.uTit.value = 0; gemiIsikU.uA.value = 1;
      if (ad === 'acikta') { GD.hedef = null; var g = gemiYer(0.25); if (!hemen && GD.p0 && gemiG.visible) GD.hedef = { x: g.x, z: g.z, yon: g.yon }; GD.p0 = hemen ? { x: g.x, z: g.z, yon: g.yon } : p0; GD.sure = 6; }
      if (ad === 'koyda') { GD.hedef = GEMI_KOY; GD.sure = 10; }
      if (ad === 'kayalarda' || ad === 'enkaz') { GD.hedef = GEMI_KAYA; GD.sure = ad === 'enkaz' ? 0.01 : 10; if (ad === 'enkaz') GD.t = 1e3; }
      if (ad === 'uzaklasiyor') { GD.hedef = null; GD.sure = 8; }
    };
    K.gemiDurumu = function () { return GD.ad || (GM.var ? 'gemi' : 'yok'); };
    function hermite(p0, p1, t) { // p0 -> p1, uç yönleri yon ile
      var L = Math.hypot(p1.x - p0.x, p1.z - p0.z), d0x = Math.sin(p0.yon) * L * 0.6, d0z = Math.cos(p0.yon) * L * 0.6, d1x = Math.sin(p1.yon) * L * 0.6, d1z = Math.cos(p1.yon) * L * 0.6;
      var t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      var x = h00 * p0.x + h10 * d0x + h01 * p1.x + h11 * d1x, z = h00 * p0.z + h10 * d0z + h01 * p1.z + h11 * d1z;
      var e = 1e-3, t_ = Math.min(1, t + e), tb = Math.max(0, t - e);
      function pt(u) { var u2 = u * u, u3 = u2 * u; return [(2 * u3 - 3 * u2 + 1) * p0.x + (u3 - 2 * u2 + u) * d0x + (-2 * u3 + 3 * u2) * p1.x + (u3 - u2) * d1x, (2 * u3 - 3 * u2 + 1) * p0.z + (u3 - 2 * u2 + u) * d0z + (-2 * u3 + 3 * u2) * p1.z + (u3 - u2) * d1z]; }
      var a = pt(tb), b = pt(t_);
      return { x: x, z: z, yon: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    function gemiDurumGuncelle(dt) {
      if (!GD.ad) return;
      GD.t += dt;
      var ad = GD.ad, x, z, yon, rx = 0.02 * Math.sin(saat * 0.7), rz = 0.03 * Math.sin(saat * 0.55), y = DENIZ_Y + 0.15 * Math.sin(saat * 0.9);
      gemiIsikU.uTit.value = 0; koyFenerG.visible = false;
      if (ad === 'acikta' || ad === 'koyda' || ad === 'kayalarda') {
        var u = GD.hedef ? clamp(GD.t / GD.sure, 0, 1) : 1, e = u * u * (3 - 2 * u);
        if (GD.hedef) { var hp = hermite(GD.p0, GD.hedef, e); x = hp.x; z = hp.z; yon = u >= 1 ? GD.hedef.yon : hp.yon; }
        else { x = GD.p0.x; z = GD.p0.z; yon = GD.p0.yon; }
        if (ad === 'koyda' && u >= 1) { koyFenerG.visible = true; }
        if (ad === 'kayalarda') {
          var ti = GD.t - GD.sure; // çarpmadan sonra geçen
          if (ti >= 0 && !GD.son) { GD.son = 1; try { K.olay('gemiCarpti', {}); } catch (er) { } }
          if (ti >= 0) {
            var k = clamp(ti / 2.5, 0, 1), sars = Math.exp(-ti * 2.2) * Math.sin(ti * 19) * 0.06;
            rz = 0.34 * (k * k * (3 - 2 * k)) + sars + 0.02 * Math.sin(saat * 0.8); rx = -0.06 * k + sars * 0.5; y = DENIZ_Y - 0.9 * k + 0.08 * Math.sin(saat * 0.9);
            gemiIsikU.uTit.value = ti < 4 ? 0.85 : 0.5;
            gemiIsikU.uSon.value = clamp((ti - 1.0) / 6.0, 0, 0.93);
          }
        }
      } else if (ad === 'enkaz') {
        x = GEMI_KAYA.x; z = GEMI_KAYA.z; yon = GEMI_KAYA.yon; rz = 0.42; rx = -0.1; y = DENIZ_Y - 1.4; gemiIsikU.uSon.value = 1;
      } else if (ad === 'uzaklasiyor') {
        var v = clamp(GD.t / GD.sure, 0, 1), ev = v * v * (3 - 2 * v);
        yon = GD.p0.yon + 2.3 * ev;
        // dönerken yavaşça açılır: yay boyunca ilerle (ortalama yön * hız * süre)
        var L = 26 * v + 6 * Math.max(0, GD.t - GD.sure), ya = GD.p0.yon + 1.15 * ev + (GD.t > GD.sure ? 1.15 : 0);
        x = GD.p0.x + Math.sin(ya) * L; z = GD.p0.z + Math.cos(ya) * L;
        gemiIsikU.uA.value = clamp(1 - Math.max(0, GD.t - 3) / 8, 0, 1);
        if (GD.t > 12) { gemiG.visible = false; return; }
      }
      gemiG.position.set(x, y, z); gemiG.rotation.order = 'YXZ'; gemiG.rotation.set(rx, yon, rz);
      if (koyFenerG.visible) for (var i = 0; i < koyFenerler.length; i++) { // ada: kumsal x -20.5..-17, z 1.5..6.5 -> yerel z + 4
        var ph = saat * (0.13 + i * 0.04) + i * 1.7, f = 0.5 + 0.5 * Math.sin(ph);
        koyFenerler[i].position.set(-20.6 + f * 3.6 + 0.3 * Math.sin(ph * 3.1), -6 + 0.9 + 0.35 * f + 0.06 * Math.sin(saat * 7 + i), 2.0 + i * 1.3 + 4 + 0.6 * Math.cos(ph * 1.3));
        koyFenerler[i].material.opacity = 0.75 + 0.25 * Math.sin(saat * (5 + i));
      }
    }
    // şafak (cam ardından ılık gri-pembe ışık)
    var SFK = { a: 0, h: 0 };
    K.safak = function (b) { SFK.h = b ? 1 : 0; if (b) SFK.a = 1; else SFK.a = 0; safakUygula(); };
    var sisGece = new T.Color(0x0d1a1d), sisSafak = new T.Color(0x8a8890), arkaGece = new T.Color(0x0d1a1d);
    function safakUygula() {
      var a = SFK.a;
      disU.uSafak.value = a;
      kuleSis.color.copy(sisGece).lerp(sisSafak, a); kuleSis.density = 0.0065 * (1 - a) + 0.0028 * a;
      kuleArka.copy(arkaGece).lerp(sisSafak, a);
      disU.uSisR.value.copy(kuleSis.color); disU.uSisD.value = kuleSis.density; gemiIsikU.uSisD.value = kuleSis.density;
      yagmurMesh.visible = a < 0.5;
    }
    K._ic = { merR: merR, merAci: merAci, merY: merY, duvarR: duvarR, MER: MER, ACIK: ACIK, LRI: LRI, agrY: agrY, gozcuParlak: function () { return GZ.a; }, GU: GU, gemiU: function () { return GM.var ? GM.u : null; }, agirlikU: function () { return agrU; }, perdeU: function () { return perdeU; } };

    function yaklas(cur, hedef, hiz, dt) { return cur < hedef ? Math.min(hedef, cur + hiz * dt) : Math.max(hedef, cur - hiz * dt); }
    var _kp = new T.Vector3();

    K.update = function (dt, t) {
      dt = clamp(dt || 0, 0, 0.1);
      saat = t === undefined ? saat + dt : t;
      // ağırlık: yumuşak yaklaşım (tam tur ≈ 4 s), kol ve tambur döner
      var onceki = agrU, fark = agrH - agrU;
      agrU = Math.abs(fark) < 1e-4 ? agrH : agrU + fark * Math.min(1, dt * 2.2) + Math.sign(fark) * Math.min(Math.abs(fark), dt * 0.06);
      if (agrU !== onceki) { var du = agrU - onceki; kolG.rotation.z -= du * 90; tambur.rotation.x -= du * 60; agrKur(); }
      // perde ≈ 0.4 s
      perdeU = yaklas(perdeU, perdeH, 2.6, dt);
      if (perdeU !== perdeSon) { perdeKur(perdeU); perdeSon = perdeU; }
      GU.uPerde.value = perdeU * perdeU * (3 - 2 * perdeU);
      // gözcü
      if (GZ.desen) {
        GZ.t += dt; var ph = GZ.t % GZ.sure, on = 0;
        for (var i = 0; i < GZ.plan.length; i++) { var q = GZ.plan[i]; if (ph >= q[0] && ph < q[1]) { on = Math.min(1, (ph - q[0]) / 0.06, (q[1] - ph) / 0.06); break; } }
        GZ.a = on;
      } else GZ.a = 0;
      gozcuG.visible = GZ.a > 0.001 || !!GZ.desen;
      // gemi
      if (GM.var) {
        GM.u = yaklas(GM.u, GM.h, 0.12, dt);
        var g = gemiYer(GM.u); gemiG.position.set(g.x, DENIZ_Y + 0.15 * Math.sin(saat * 0.9), g.z); gemiG.rotation.set(0.02 * Math.sin(saat * 0.7), g.yon, 0.03 * Math.sin(saat * 0.55));
      }
      // 3. perde: dolap kapısı (~0.8 s), lamba (~1.2 s sönme / tutuşma), gemi durumları
      DLP.a = yaklas(DLP.a, DLP.h, 1.25, dt); var de = DLP.a * DLP.a * (3 - 2 * DLP.a); dolapG.rotation.y = DLP.taban + DLP.delta * de;
      var lOnce = LAMBA.a; LAMBA.a = yaklas(LAMBA.a, LAMBA.h, 1 / 1.2, dt);
      if (LAMBA.a !== lOnce) vanaTeker.rotation.z += (LAMBA.a - lOnce) * 9;
      gemiDurumGuncelle(dt);
      gemiIsikU.uZaman.value = saat;
      if (!aktif) return;
      // mercek dönüşü: tam tur 18 s (dört panel -> her 4.5 s'de bir parlama)
      mercekA += dt * TAU / 18 * MH;
      mercekG.rotation.y = mercekA; tacDisli.rotation.y = mercekA; huzmeG.rotation.y = mercekA;
      mekDisli1.rotation.z += dt * 1.7 * MH; tambur.rotation.z += dt * 0.0;
      GU.uMA.value = mercekA; // panel merkezleri k·90°
      // ışık titremesi
      var fl = 0.95 + 0.03 * Math.sin(saat * 9.1) + 0.02 * Math.sin(saat * 21.7 + 1.3);
      var pd = GU.uPerde.value;
      lambaIsik.intensity = 2.0 * fl * (1 - 0.38 * pd);
      fenerIsik.intensity = 1.6 * (0.94 + 0.04 * Math.sin(saat * 6.3) + 0.03 * Math.sin(saat * 14.1));
      lambaGlow.material.opacity = 0.85 * fl; alevMat.color.setRGB(1, 0.92 + 0.05 * fl, 0.75);
      // lamba sönükken: alev küçülüp söner, ışık yerine soğuk fırtına ışığı, huzmeler ve mercek parıltısı yok
      var La = LAMBA.a, Le = La * La * (3 - 2 * La), son_ = LAMBA.h < 0.5 ? (1 - La) : 0;
      alev.visible = La > 0.02; alev.scale.set(0.35 + 0.65 * Le, Math.max(0.05, Le * (1 + 0.35 * son_ * Math.sin(saat * 37))), 0.35 + 0.65 * Le);
      lambaGlow.material.opacity *= Le; lambaGlow.scale.setScalar(1.6 * (0.3 + 0.7 * Le));
      lambaIsik.intensity = lambaIsik.intensity * Le + 0.55 * (1 - Le); lambaIsik.color.setRGB(1.0 * Le + 0.38 * (1 - Le), 0.706 * Le + 0.5 * (1 - Le), 0.353 * Le + 0.62 * (1 - Le));
      lambaIsik.position.y = LMB.y + 0.1 + 1.2 * (1 - Le);
      mercekU.uGuc.value = Le; huzmeU.uGuc.value = Le; GU.uMG.value = Le;
      // dolgu ışığı kamerayı kuyu boyunca izler (tırmanışta basamaklar okunsun)
      camera.getWorldPosition(_kp);
      var cy = clamp(_kp.y, 2.2, 16.5); dolguIsik.position.set(0.0, cy + 0.6, 0.0);
      // şimşek
      var f = 0;
      if (SIM.t >= 0) { SIM.t += dt; var tt = SIM.t; f = tt < 0.08 ? 1 : tt < 0.14 ? 0.25 : tt < 0.22 ? 0.85 : tt < 0.5 ? 0.85 * (1 - (tt - 0.22) / 0.28) : 0; if (tt > 0.55) SIM.t = -1; }
      hemi.intensity = (0.55 + f * 2.2) * (1 - 0.45 * pd) + 0.15 * (1 - Le); hemi.color.setRGB(0.23 + f * 0.45, 0.32 + f * 0.5, 0.38 + f * 0.55);
      if (SFK.a > 0) { hemi.intensity = hemi.intensity * (1 - SFK.a) + 1.15 * SFK.a; hemi.color.lerp(new T.Color(0.82, 0.74, 0.76), SFK.a); hemi.groundColor.setRGB(0.12 + 0.18 * SFK.a, 0.08 + 0.16 * SFK.a, 0.05 + 0.17 * SFK.a); }
      disU.uT.value = saat; disU.uSim.value = f * (1 - SFK.a); yagU.uT.value = saat; yagU.uSim.value = f; huzmeU.uSim.value = f; mercekU.uSim.value = f;
      camMat.color.setRGB(0.72 + f * 0.6, 0.78 + f * 0.6, 0.8 + f * 0.6);
      if (SFK.a > 0) camMat.color.lerp(new T.Color(0.95, 0.9, 0.92), SFK.a);
      camTex.offset.y = (camTex.offset.y + dt * 0.05) % 1;
      penMat.color.setRGB(0.1 + f * 0.7, 0.17 + f * 0.8, 0.2 + f * 0.85);
      // gözcü feneri
      if (gozcuG.visible) {
        var ga = GZ.a, tit = 0.9 + 0.1 * Math.sin(saat * 23.0);
        gzCekirdek.material.opacity = ga * tit; gzHale.material.opacity = 0.8 * ga * tit; gzYansima.material.opacity = 0.5 * ga * (0.8 + 0.2 * Math.sin(saat * 2.3));
        gozcuG.position.y = GZ_P.y + 0.35 * Math.sin(saat * 1.3);
        var bs = 1 - 0.85 * pd * 0; gzCekirdek.visible = ga > 0.01;
      }
      if (gemiG.visible) { var hgt = renderer && renderer.domElement ? renderer.domElement.height : 600; gemiIsikU.uOl.value = hgt * 0.5 / Math.tan((camera.fov || 60) * PI / 360) * 0.8; }
    };
    root.traverse(function (o) { if (o.material === matPirinc) pirincDuzelt(o); });
    K.update(0, 0);
    return K;
  }

  F.Kule = { create: create };
})();
