/* Fener 3D — DÜNYA modülü (F.Dunya)
 * Fırtınalı gece, Ekim 1962, Ege'de küçük bir ada: fener, lojman, iskele, düz kaya, siyah kaya.
 * three.js r128, global THREE, modül yok. Tüm geometri prosedürel (ağdan varlık yok).
 */
(function () {
  'use strict';
  var F = window.F = window.F || {};
  var T = THREE;
  var PI = Math.PI, TAU = PI * 2;

  /* ------------------------------------------------------------------ */
  /* Deterministik gürültü                                                */
  /* ------------------------------------------------------------------ */
  function hash2(ix, iz) {
    var h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }
  function sstep(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function vn(x, z) { // value noise 0..1
    var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    var a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
  }
  function fbm(x, z, o) {
    var s = 0, a = 0.5, n = 0;
    for (var i = 0; i < (o || 4); i++) { s += a * vn(x, z); n += a; x = x * 2.03 + 17.1; z = z * 2.03 - 9.3; a *= 0.5; }
    return s / n;
  }
  function rnd(seed) { var s = seed | 0; return function () { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x6D2B79F5 | 0; s = Math.imul(s ^ (s >>> 13), 3266489909); s ^= s >>> 16; return (s >>> 0) / 4294967296; }; }

  /* ------------------------------------------------------------------ */
  /* Yerleşim sabitleri (ARAYUZ.md)                                       */
  /* ------------------------------------------------------------------ */
  var PLATO_Y = 6.0;
  var KULE = { x: 0, z: -4, r0: 2.2, r1: 1.55, h: 18 };
  var LOJ = { x: 9, z: -1, w: 8.4, d: 6, h: 3.0 }; // x 4.8..13.2, z -4..2
  var KURSU = { x: 11.2, z: 2.6 };
  var ISK = { x: 4, y: 2.2, w: 2.5, z0: 17.5, z1: 36 };
  var BABA = { x: 5.0, z: 30 };
  var DUZ = { x: 7.6, z: 30.8, y: 0.6 };
  var SIYAH = { x: 11.2, z: 35.0, y: 1.2 };
  var HALIL = { x: 9.6, z: 33.3 };
  var GAP = { z0: 30.3, z1: 31.35 }; // iskele +x korkuluk boşluğu / iniş
  // İniş basamakları (iskele -> düz kaya). Üst yüzeyleri çizilen taşlarla birebir aynı.
  // Son basamak 6.30'a kadar genişletildi (eski 6.20, 0.26 m'lik şerit); düz kaya x >= 6.30'da başlar.
  var INIS = [
    { x0: 5.15, x1: 5.40, y: 2.2 },  // iskele seviyesinde taş sahanlık (inisUst 5.3)
    { x0: 5.40, x1: 5.67, y: 1.82 },
    { x0: 5.67, x1: 5.94, y: 1.42 },
    { x0: 5.94, x1: 6.30, y: 1.04 }  // -> düz kaya ≈ 0.645 (inisAlt 6.4)
  ];
  // İniş el merdiveni (ROTUS5 #2): inisUst (5.3, 2.2, 30.8) -> inisAlt (6.4, ≈0.65, 30.8) doğrultusuna paralel.
  // ust/alt = basamak çubuklarının üst yüzeyinden geçen çizginin uçları (ayak buraya basar); n = merdiven yüzü normali
  // (dışa/yukarı, tırmanan bunun tersine bakar); yon = merdivene dönük duruşun Y açısı (oyunun atan2(dx, dz) kuralı).
  var INIS_MERDIVEN = (function () {
    var ux = 5.3, uy = 2.2, ax = 6.4, ay = 0.645, z = 30.8;
    var L = Math.hypot(ax - ux, ay - uy), d = { x: (ax - ux) / L, y: (ay - uy) / L }, n = { x: -d.y, y: d.x };
    if (n.y < 0) { n.x = -n.x; n.y = -n.y; }
    var o = 0.16; // ray alt yüzü 0.13 (burunların üstü), çubuk üstü 0.16
    var s0 = (uy + o * n.y - 2.2) / (-d.y); // tepe: çubuk çizgisi iskele yüksekliğinde
    var s1 = (uy + o * n.y - 0.66) / (-d.y);   // ayak: düz kaya üstü ≈ 0.66
    function P(s) { return { x: +(ux + d.x * s + n.x * o).toFixed(3), y: +(uy + d.y * s + n.y * o).toFixed(3), z: z }; }
    var b = [], adim = 0.28, Lm = s1 - s0;
    for (var k = 1; k * adim < Lm - 0.12; k++) b.push(P(s0 + k * adim));
    return { ust: P(s0), alt: P(s1), z: z, d: d, n: n, yari: 0.22, adim: adim, basamaklar: b, yon: -Math.PI / 2 };
  })();
  var PC = { x: 3, z: -2, rx: 15, rz: 11 };

  /* Yol (avludan iskele başına) */
  var YOL = [[6.4, 4.4], [5.7, 7.9], [3.9, 11.2], [3.3, 14.2], [4.0, 17.45]];
  var yolSeg = [], yolL = 0;
  (function () {
    for (var i = 0; i < YOL.length - 1; i++) {
      var a = YOL[i], b = YOL[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      yolSeg.push({ ax: a[0], az: a[1], dx: dx / l, dz: dz / l, l: l, s0: yolL });
      yolL += l;
    }
  })();
  function yolQ(x, z) { // en yakın yol noktası: {s, l(yanal), tx, tz}
    var best = 1e9, bs = 0, bi = 0;
    for (var i = 0; i < yolSeg.length; i++) {
      var g = yolSeg[i], px = x - g.ax, pz = z - g.az;
      var t = clamp(px * g.dx + pz * g.dz, 0, g.l);
      var qx = px - g.dx * t, qz = pz - g.dz * t, d = qx * qx + qz * qz;
      if (d < best) { best = d; bs = g.s0 + t; bi = i; }
    }
    return { s: bs, l: Math.sqrt(best), i: bi };
  }
  function yolNokta(s) {
    for (var i = 0; i < yolSeg.length; i++) {
      var g = yolSeg[i];
      if (s <= g.s0 + g.l || i === yolSeg.length - 1) {
        var t = clamp(s - g.s0, 0, g.l);
        return { x: g.ax + g.dx * t, z: g.az + g.dz * t, dx: g.dx, dz: g.dz };
      }
    }
  }

  function platoR(x, z) {
    var dx = (x - PC.x) / PC.rx, dz = (z - PC.z) / PC.rz;
    var a = Math.atan2(dz, dx), r = Math.sqrt(dx * dx + dz * dz);
    var w = 1 + 0.06 * Math.sin(3 * a + 1.3) + 0.045 * Math.sin(5 * a + 0.4) + 0.05 * (vn(x * 0.17 + 40, z * 0.17) - 0.5);
    return r / w;
  }
  // Basamak parametreleri
  var YOL_S0 = 0, BAS_N = 19, BAS_RISE = (PLATO_Y - ISK.y) / BAS_N, BAS_TREAD = 0, YOL_SON = 0;
  (function () {
    for (var s = 0; s < yolL; s += 0.05) { var p = yolNokta(s); if (platoR(p.x, p.z) > 0.9) { YOL_S0 = s; break; } }
    YOL_SON = yolL - 0.45;
    BAS_TREAD = (YOL_SON - YOL_S0) / BAS_N;
  })();
  function yolH(s) { // pürüzsüz eğim
    if (s <= YOL_S0) return PLATO_Y;
    if (s >= YOL_SON) return ISK.y;
    return PLATO_Y - (PLATO_Y - ISK.y) * (s - YOL_S0) / (YOL_SON - YOL_S0);
  }
  function yolQH(s) { // basamaklı (yürünebilir) yükseklik
    if (s <= YOL_S0) return PLATO_Y;
    var i = Math.min(BAS_N, Math.floor((s - YOL_S0) / BAS_TREAD) + 1);
    return PLATO_Y - i * BAS_RISE;
  }

  /* Arazi yüksekliği (görsel) */
  function platoH(x, z) {
    var r = platoR(x, z);
    if (r <= 1) return PLATO_Y + 0.05 * (vn(x * 0.6, z * 0.6) - 0.5);
    var d = r - 1;
    var crag = (fbm(x * 0.33, z * 0.33, 3) - 0.5);
    var fall = 11.5 * (1 - Math.exp(-d * 6.0)) + d * 8;
    var terr = Math.floor(fall / 2.2) * 0.35; // hafif teraslar
    var h = PLATO_Y - fall - terr + crag * 3.2 * Math.min(1, d * 7) + (vn(x * 1.1, z * 1.1) - 0.5) * 0.6 * Math.min(1, d * 10);
    return Math.max(h, -6);
  }
  function araziH0(x, z) { // 1./2. perde arazisi (değişmez)
    var h = platoH(x, z);
    var q = yolQ(x, z), s = q.s, l = q.l;
    if (l < 6) {
      var hs = yolH(s);
      var off = 0.32 * sstep(YOL_S0 - 0.3, YOL_S0 + 0.2, s);
      var base = hs - off;
      var kes = base + Math.max(0, l - 1.05) * 2.6;
      if (s > YOL_S0 - 0.6) h = Math.min(h, kes);
      var cr = (fbm(x * 0.5 + 7, z * 0.5, 3) - 0.5) * 1.6;
      var spur = base - Math.max(0, l - 1.05) * 1.35 - Math.max(0, l - 1.6) * 0.9 + cr * Math.min(1, Math.max(0, l - 1.2) * 0.8);
      if (s > YOL_S0) h = Math.max(h, spur);
    }
    // iskele başında kaya sahanlık
    var dl = Math.hypot(x - 4.0, (z - 16.9) * 0.9);
    if (dl < 4) h = Math.max(h, ISK.y - 0.34 - Math.max(0, dl - 1.4) * 1.3 + (vn(x * 1.3, z * 1.3) - 0.5) * 0.5 * sstep(1.2, 2.5, dl));
    return h;
  }

  /* Düz kaya: kutupsal sınır */
  function duzR(a) { var w = Math.max(0, -Math.cos(a)); return 1.7 * (1 + 0.08 * Math.sin(3 * a + 0.5) + 0.05 * Math.sin(5 * a + 2.0) + 0.03 * Math.sin(7 * a + 1.1)) + 0.35 * w * w; }
  function duzUst(x, z) { // düz kaya üst yüzeyi (yürünebilir) ya da null
    var dx = x - DUZ.x, dz = z - DUZ.z, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    if (r > duzR(a) * 0.9) return null;
    return DUZ.y + 0.08 * clamp(-dx / 1.4, -1, 1) * 0.5 + 0.03 * (vn(x * 2.1, z * 2.1) - 0.5);
  }

  /* Engeller (yürünemez) */
  var ENGEL = []; // {x,z,r} daireler
  function engelde(x, z) {
    for (var i = 0; i < ENGEL.length; i++) { var e = ENGEL[i]; var dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz < e.r * e.r) return true; }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* 3. perde: batı koyu — yokuş, kumsal (çakıl), batı kayalıkları         */
  /* Mevcut yürünebilir hücreler değişmez: zemin() önce eski zemin0'ı sorar, */
  /* yalnız onun null dediği yerlerde batı alanına bakar.                  */
  /* ------------------------------------------------------------------ */
  var BATI = {
    // ana yokuş: plato (batiYokusUst) -> kumsal (batiKoy). [x, z]
    yol: [[-8.6, -0.6], [-11.0, 0.0], [-12.6, 1.4], [-13.6, 3.6], [-15.0, 5.4], [-17.0, 5.6], [-18.6, 4.4], [-19.6, 3.6]],
    // kol: yokuşun üst kısmından batı kayalıklarına (batiKayalar)
    kol: [[-11.0, 0.0], [-13.0, -0.45], [-15.2, -0.85], [-17.4, -1.3], [-19.3, -1.7], [-20.9, -2.0]],
    yari: 1.0,            // yürünebilir yarı genişlik (2.0 m)
    yatak: 1.3,           // görsel düz yol yatağı yarı genişliği
    kaya: { x: -21.25, z: -2.15, r: 1.15, y: 1.55 }, // kayalık sahanlık (kurtarma)
    koy: { z0: 1.3, z1: 7.3, xArka: -16.6 },          // kumsal (yürünebilir) sınırları
    guneyKol: [[-12.6, 7.6, 3.0], [-15.8, 8.9, 1.9], [-19.0, 9.6, 1.3], [-22.5, 9.9, 0.9], [-25.6, 9.6, 0.4], [-27.4, 9.2, -0.9]],
    uc: [[-20.9, -2.0, 1.35], [-22.8, -2.5, 0.8], [-25.0, -2.6, 0.5], [-26.8, -2.3, -0.9]]
  };
  function yuvarla(pts, R) { // köşelere R yarıçaplı yay (iç tarafta en yakın nokta sıçramasın: R > yürüme yarı genişliği)
    var out = [pts[0]];
    for (var i = 1; i < pts.length - 1; i++) {
      var a = pts[i - 1], v = pts[i], b = pts[i + 1];
      var d1x = v[0] - a[0], d1z = v[1] - a[1], l1 = Math.hypot(d1x, d1z), d2x = b[0] - v[0], d2z = b[1] - v[1], l2 = Math.hypot(d2x, d2z);
      d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
      var cr = d1x * d2z - d1z * d2x, dt = d1x * d2x + d1z * d2z, phi = Math.atan2(Math.abs(cr), dt);
      if (phi < 0.05) { out.push(v); continue; }
      var T = Math.min(R * Math.tan(phi / 2), l1 * 0.48, l2 * 0.48), Rr = T / Math.tan(phi / 2);
      var Ax = v[0] - d1x * T, Az = v[1] - d1z * T, sg = cr > 0 ? 1 : -1, cx = Ax - d1z * Rr * sg * -1, cz = Az + d1x * Rr * sg * -1;
      // merkez: A'dan sola/sağa Rr (dönüş yönüne)
      cx = Ax + (-d1z) * Rr * sg; cz = Az + (d1x) * Rr * sg;
      var a0 = Math.atan2(Az - cz, Ax - cx), n = Math.max(2, Math.ceil(phi / 0.12));
      for (var k = 0; k <= n; k++) { var aa = a0 + sg * phi * k / n; out.push([cx + Math.cos(aa) * Rr, cz + Math.sin(aa) * Rr]); }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function cizgiHazirla(pts, h0, h1, sBas) { // polyline + uzunluk; yükseklik sBas'tan sona doğrusal (h0 -> h1)
    pts = yuvarla(pts, 2.2);
    var seg = [], L = 0;
    for (var i = 0; i < pts.length - 1; i++) { var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); seg.push({ ax: a[0], az: a[1], dx: dx / l, dz: dz / l, l: l, s0: L }); L += l; }
    return { seg: seg, L: L, h0: h0, h1: h1, sBas: sBas || 0 };
  }
  var BY = cizgiHazirla(BATI.yol, PLATO_Y, 0.62, 2.47);  // ilk 2.47 m (plato üstü) düz
  var BKOL = cizgiHazirla(BATI.kol, 0, BATI.kaya.y, 0);     // h0: yokuşun o noktadaki yüksekliği (aşağıda)
  function cizgiQ(C, x, z) {
    var best = 1e9, bs = 0;
    for (var i = 0; i < C.seg.length; i++) {
      var g = C.seg[i], px = x - g.ax, pz = z - g.az, t = clamp(px * g.dx + pz * g.dz, 0, g.l), qx = px - g.dx * t, qz = pz - g.dz * t, d = qx * qx + qz * qz;
      if (d < best) { best = d; bs = g.s0 + t; }
    }
    return { s: bs, l: Math.sqrt(best) };
  }
  function cizgiH(C, s) { // yumuşak başlayan doğrusal iniş
    if (s <= C.sBas) return C.h0;
    var u = clamp((s - C.sBas) / (C.L - C.sBas), 0, 1), k = 0.12;
    var e = u < k ? u * u / (2 * k) : u - k / 2; e /= (1 - k / 2);
    return C.h0 + (C.h1 - C.h0) * e;
  }
  BKOL.h0 = cizgiH(BY, cizgiQ(BY, BATI.kol[0][0], BATI.kol[0][1]).s);
  function koyXw(z) { var u = (z - 4.3) / 3.4; return -21.0 + 0.6 * (1 - u * u); } // su çizgisi (koyun ortası içeride)
  function koyH(x, z) { var d = x - koyXw(z); return d >= 0 ? 0.35 + 0.18 * d + 0.06 * d * d : 0.35 + 0.4 * d; }
  function batiYurur(x, z) { // yeni yürünebilir alan: yokuş + kol + kumsal + kaya sahanlığı; değilse null
    if (x > -8.0 || x < -24 || z < -5 || z > 9) return null;
    var qy = cizgiQ(BY, x, z), qk = cizgiQ(BKOL, x, z), Y = BATI.yari, ws = 0, hs = 0, lmin = 9;
    if (qy.l < Y) { var w = (Y - qy.l + 0.02); w *= w; ws += w; hs += w * cizgiH(BY, qy.s); lmin = Math.min(lmin, qy.l); }
    if (qk.l < Y && qk.s > 1e-3) { var w2 = (Y - qk.l + 0.02); w2 *= w2; ws += w2; hs += w2 * cizgiH(BKOL, qk.s); lmin = Math.min(lmin, qk.l); }
    var hc = ws > 0 ? hs / ws : null;
    var K = BATI.kaya, dk = Math.hypot(x - K.x, z - K.z), hk = null;
    if (dk < K.r) hk = K.y + 0.06 * (vn(x * 1.7, z * 1.7) - 0.5) - 0.05 * dk;
    var hb = null, C = BATI.koy;
    if (z > C.z0 && z < C.z1 && x < C.xArka && x > koyXw(z) + 0.06) hb = koyH(x, z);
    if (hk !== null) return hc !== null ? hc + (hk - hc) * sstep(K.r, 0.5, dk) : hk;
    if (hb !== null) { if (qy.l > 2.0) return hb; var hy = cizgiH(BY, qy.s); return hb + (hy - hb) * sstep(2.0, 0.2, qy.l); }
    return hc;
  }

  function sirt(pts, x, z) { // [x,z,tepe] dizisi boyunca sırt: en yakın noktanın tepesi ve yanal uzaklık
    var best = 1e9, bh = -99;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      var px = x - a[0], pz = z - a[1], t = clamp(px * ux + pz * uz, 0, l), qx = px - ux * t, qz = pz - uz * t, d = qx * qx + qz * qz;
      if (d < best) { best = d; bh = lerp(a[2], b[2], t / l); }
    }
    return { h: bh, l: Math.sqrt(best) };
  }
  function batiH(x, z) { // batı koyunun görsel yer şekli (yol yatakları, kumsal, kollar); -99 = katkı yok
    if (x > -8.0 || x < -30 || z < -10 || z > 14) return -99;
    var h = -99, cr = (fbm(x * 0.45 + 3, z * 0.45 - 7, 3) - 0.5);
    // yol yatakları (ana yokuş + kayalık kolu): düz yatak, kenarda dik şev
    [BY, BKOL].forEach(function (C) {
      var q = cizgiQ(C, x, z); if (q.l > 8) return;
      var hp = cizgiH(C, q.s), e = Math.max(0, q.l - BATI.yatak);
      var yatak = hp - 0.03 - e * 1.05 - Math.max(0, q.l - 2.6) * 0.75 + cr * 1.6 * Math.min(1, e * 0.8);
      if (yatak > h) h = yatak;
    });
    // kumsal (çakıl) ve deniz tabanına iniş
    var u = (z - 4.3) / 3.4, kb = Math.min(koyH(x, z), 2.4) - Math.max(0, x + 16.2) * 1.6 - Math.max(0, Math.abs(u) - 1.0) * 2.2 + (vn(x * 2.3, z * 2.3) - 0.5) * 0.08;
    if (Math.abs(u) < 1.6) h = Math.max(h, kb + (Math.abs(u) > 1 ? cr * 0.6 : 0));
    // kayalık sahanlık + kuzey kolunun ucu + güney kolu
    var K = BATI.kaya, dk = Math.hypot(x - K.x, z - K.z);
    h = Math.max(h, K.y - 0.04 - Math.max(0, dk - K.r - 0.35) * 1.6 + cr * 1.2 * Math.min(1, Math.max(0, dk - K.r - 0.2)));
    var su = sirt(BATI.uc, x, z); h = Math.max(h, su.h - su.l * su.l * 0.7 - su.l * 0.7 + cr * 1.4);
    var sg = sirt(BATI.guneyKol, x, z); h = Math.max(h, sg.h - sg.l * sg.l * 0.7 - sg.l * 0.9 + cr * 1.6);
    return h;
  }
  function araziH(x, z) { // görsel arazi: 1./2. perde arazisi + batı koyu (yalnız x < -8)
    var h = araziH0(x, z);
    if (x > -8.0) return h;
    var wy = batiYurur(x, z); if (wy !== null && zemin0(x, z) === null) return wy - 0.02; // yürünen yerde görsel yüzey = zemin (ayak gömülmesin)
    var b = batiH(x, z); if (b > h) h = b;
    // yol yatağının üstüne taşan plato/kaya: kes (iç şev)
    var q = cizgiQ(BY, x, z);
    if (q.l < 4) { var hp = cizgiH(BY, q.s); h = Math.min(h, hp + Math.max(0, q.l - BATI.yatak) * 2.4 + (q.l < BATI.yatak ? 0.0 : 0)); }
    var q2 = cizgiQ(BKOL, x, z);
    if (q2.l < 4 && q2.s > 0.05) { var hk = cizgiH(BKOL, q2.s); h = Math.min(h, hk + Math.max(0, q2.l - BATI.yatak) * 2.4); }
    return h;
  }
  function batiMaske(x, z, r) { // batı yürüme alanına (r payıyla) yakın mı — eski kaya/duvar taşlarını ayıklamak için
    if (x > -7.5) return false;
    r = r || 0;
    if (cizgiQ(BY, x, z).l < BATI.yatak + 0.5 + r) return true;
    if (cizgiQ(BKOL, x, z).l < BATI.yatak + 0.5 + r) return true;
    if (Math.hypot(x - BATI.kaya.x, z - BATI.kaya.z) < BATI.kaya.r + 0.6 + r) return true;
    var C = BATI.koy; if (z > C.z0 - 0.6 - r && z < C.z1 + 0.6 + r && x < C.xArka + 0.6 + r && x > koyXw(z) - 3 - r) return true;
    return false;
  }

  // 3. perde: batı kayalıkları açığındaki resif (gemi buraya biner) + kuzey kolunun ucu: [x, z, yarıçap, tepe y]
  var BATI_KAYA_EK = [[-36.5, -12.5, 2.4, 0.9], [-40.5, -9.0, 2.0, 0.6], [-42.0, -13.5, 1.8, 1.1], [-38.0, -7.5, 1.4, 0.3], [-34.5, -10.0, 1.3, 0.5], [-44.0, -10.5, 1.6, 0.4],
    [-23.6, -3.4, 1.1, 0.9], [-24.8, -2.2, 0.9, 0.3], [-22.9, -4.6, 1.0, 0.6], [-25.6, -4.0, 0.8, 0.2]];
  function zemin0(x, z) { // 1. ve 2. perdenin zemini (değişmez)
    // iskele güvertesi
    if (z >= 17.3 && z <= 35.95) {
      var ax = x - ISK.x;
      if (Math.abs(ax) <= 1.15) {
        var bx = x - BABA.x, bz = z - BABA.z;
        if (bx * bx + bz * bz < 0.32 * 0.32) return null;
        return ISK.y;
      }
      if (z >= GAP.z0 && z <= GAP.z1) { // iniş: dört dikdörtgen basamak, zamandan bağımsız, sabit yükseklik
        for (var ib = 0; ib < INIS.length; ib++) { var B = INIS[ib]; if (x >= B.x0 && x < B.x1) return B.y; }
      }
    }
    var dk = duzUst(x, z);
    // basamakların yanında düz kayanın 2 cm'lik kenar şeridi (1.42 ile 0.64 yan yana) olmasın
    if (dk !== null && x < INIS[3].x0 && z > GAP.z0 - 0.35 && z < GAP.z1 + 0.35) dk = null;
    if (dk !== null) return dk;
    // binalar
    if (x > LOJ.x - LOJ.w / 2 - 0.25 && x < LOJ.x + LOJ.w / 2 + 0.25 && z > LOJ.z - LOJ.d / 2 - 0.25 && z < LOJ.z + LOJ.d / 2 + 0.12) return null;
    var kx = x - KULE.x, kz = z - KULE.z;
    if (kx * kx + kz * kz < (KULE.r0 + 0.45) * (KULE.r0 + 0.45)) return null;
    if (engelde(x, z)) return null;
    var q = yolQ(x, z);
    if (q.l <= 0.95) {
      if (q.s <= YOL_S0) return araziH0(x, z);
      return yolQH(q.s);
    }
    if (q.s > YOL_S0 && q.l < 1.7) return null; // yol kenarındaki şev
    if (platoR(x, z) < 0.92) return araziH0(x, z);
    return null;
  }

  function zemin(x, z) {
    var h = zemin0(x, z);
    if (h !== null) return h;
    return batiYurur(x, z);
  }

  /* ------------------------------------------------------------------ */
  /* Deniz dalgaları (JS ve GLSL aynı)                                   */
  /* ------------------------------------------------------------------ */
  var DALGALAR = [ // yön (x,z), dalga boyu, genlik, faz
    [-0.25, -0.97, 19.0, 0.34, 0.0],
    [0.38, -0.92, 11.5, 0.20, 1.7],
    [-0.72, -0.69, 7.2, 0.12, 4.1],
    [0.12, -0.99, 4.4, 0.065, 2.3],
    [0.85, -0.53, 2.9, 0.035, 5.2]
  ];
  DALGALAR.forEach(function (w) { var l = Math.hypot(w[0], w[1]); w[0] /= l; w[1] /= l; w.push(TAU / w[2]); w.push(Math.sqrt(9.81 * TAU / w[2]) * 0.8); });
  var KABARMA_C = { x: 11.4, z: 35.4, s: 4.0 }; // yedi-dalga kabarma merkezi
  var DEV_D = new T.Vector2(-3.6, -4.2).normalize(); // siyah kayadan düz kayaya
  var DEV_P = new T.Vector2(-DEV_D.y, DEV_D.x); // yanal (+ = x+, z- tarafı)

  /* ------------------------------------------------------------------ */
  /* Birleştirici (tek çizim çağrısı için statik geometri)              */
  /* ------------------------------------------------------------------ */
  function Birlestir() { this.p = []; }
  Birlestir.prototype.ekle = function (geo, m, renk, opt) {
    opt = opt || {};
    var g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    if (opt.duz) { g.deleteAttribute('normal'); g.computeVertexNormals(); }
    var n = g.attributes.position.count, c = new Float32Array(n * 3), pos = g.attributes.position.array, nor = g.attributes.normal.array;
    var col = new T.Color();
    for (var i = 0; i < n; i++) {
      if (typeof renk === 'function') renk(col, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], (i / 3) | 0);
      else col.set(renk);
      c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b;
    }
    if (opt.uvDunya) { // dünya koordinatlarından uv
      var uv = new Float32Array(n * 2), s = opt.uvDunya;
      for (i = 0; i < n; i++) {
        var nx = Math.abs(nor[i * 3]), ny = Math.abs(nor[i * 3 + 1]), nz = Math.abs(nor[i * 3 + 2]);
        var X = pos[i * 3], Y = pos[i * 3 + 1], Z = pos[i * 3 + 2], u, v;
        if (opt.uvY) { u = X * 0.7 + Z * 0.7; v = Y + X * 0.14 - Z * 0.05; } // katman (strata) için: v her yüzde dünya Y
        else if (ny > nx && ny > nz) { u = X; v = Z; } else if (nx > nz) { u = Z; v = Y; } else { u = X; v = Y; }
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
      P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3);
      C.set(g.attributes.color.array, o * 3); U.set(g.attributes.uv.array, o * 2); o += n;
      g.dispose();
    }
    var bg = new T.BufferGeometry();
    bg.setAttribute('position', new T.BufferAttribute(P, 3));
    bg.setAttribute('normal', new T.BufferAttribute(N, 3));
    bg.setAttribute('color', new T.BufferAttribute(C, 3));
    bg.setAttribute('uv', new T.BufferAttribute(U, 2));
    bg.computeBoundingSphere();
    this.p = [];
    return new T.Mesh(bg, mat);
  };
  var _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3();
  function MX(x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e);
    _v.set(x, y, z); _s.set(sx === undefined ? 1 : sx, sy === undefined ? (sx === undefined ? 1 : sx) : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz);
    return new T.Matrix4().compose(_v, _q, _s);
  }

  /* Kaya geometrisi */
  function kayaGeo(seed, det, sert) {
    var g = new T.IcosahedronGeometry(1, det === undefined ? 1 : det);
    var p = g.attributes.position, v = new T.Vector3(), R = sert || 0.35;
    for (var i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      var k = 1 + (fbm(v.x * 1.7 + seed * 3.1, v.z * 1.7 + v.y * 1.3 - seed, 3) - 0.5) * 2 * R;
      k += (hash2(Math.round(v.x * 50) + seed * 7, Math.round(v.y * 50 + v.z * 31)) - 0.5) * 0.12;
      v.multiplyScalar(k);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }

  /* ------------------------------------------------------------------ */
  /* Kanvas dokuları                                                      */
  /* ------------------------------------------------------------------ */
  function kanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function gurultuDoku(N, per, oct, seed) { // döşenebilir fbm (RGBA'da 3 farklı katman)
    var c = kanvas(N, N), ctx = c.getContext('2d'), img = ctx.createImageData(N, N);
    function pvn(x, y, P, sd) {
      var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      function h(a, b) { return hash2(((a % P) + P) % P + sd * 101, ((b % P) + P) % P - sd * 57); }
      return lerp(lerp(h(ix, iy), h(ix + 1, iy), ux), lerp(h(ix, iy + 1), h(ix + 1, iy + 1), ux), uy);
    }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      for (var ch = 0; ch < 3; ch++) {
        var s = 0, a = 0.5, nn = 0, P = per;
        for (var o = 0; o < oct; o++) { s += a * pvn(x / N * P, y / N * P, P, seed + ch * 13 + o * 3); nn += a; a *= 0.5; P *= 2; }
        img.data[(y * N + x) * 4 + ch] = (s / nn) * 255;
      }
      img.data[(y * N + x) * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  function tasDoku() {
    var N = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(7);
    ctx.fillStyle = '#2c302f'; ctx.fillRect(0, 0, N, N);
    var y = 0;
    while (y < N) {
      var rh = 26 + R() * 18, x = -R() * 40;
      while (x < N) {
        var w = 34 + R() * 46, g = 120 + R() * 60 | 0, tint = R() * 14 | 0;
        ctx.fillStyle = 'rgb(' + (g - 4 + tint) + ',' + (g + 2) + ',' + (g - 2) + ')';
        for (var dx = -N; dx <= N; dx += N) for (var dy = -N; dy <= N; dy += N) {
          var x0 = x + 3 + dx, y0 = y + 3 + dy, x1 = x + w - 3 + dx, y1 = y + rh - 3 + dy, k = 7;
          ctx.beginPath();
          ctx.moveTo(x0 + k + R() * 4, y0 + R() * 3); ctx.lineTo(x1 - k - R() * 4, y0 + R() * 3);
          ctx.quadraticCurveTo(x1, y0, x1 - R() * 3, y0 + k); ctx.lineTo(x1 - R() * 3, y1 - k);
          ctx.quadraticCurveTo(x1, y1, x1 - k, y1 - R() * 3); ctx.lineTo(x0 + k, y1 - R() * 3);
          ctx.quadraticCurveTo(x0, y1, x0 + R() * 3, y1 - k); ctx.lineTo(x0 + R() * 3, y0 + k);
          ctx.quadraticCurveTo(x0, y0, x0 + k, y0); ctx.fill();
        }
        x += w;
      }
      y += rh;
    }
    // kir lekeleri
    for (var i = 0; i < 260; i++) { ctx.fillStyle = 'rgba(20,30,28,' + (R() * 0.12) + ')'; ctx.beginPath(); ctx.arc(R() * N, R() * N, 4 + R() * 18, 0, TAU); ctx.fill(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 2;
    return t;
  }
  function strataDoku() { // siyah kaya: yatay, hafif dalgalı katmanlar (v = dünya Y), ince açık damarlar
    var N = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(23), img = ctx.createImageData(N, N);
    var bant = [], y = 0;
    while (y < N) { var h = 6 + R() * 26; bant.push([y, h, 0.55 + R() * 0.5, R() < 0.35]); y += h; }
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var w = j + Math.sin(i / N * TAU * 2 + 1.3) * 3 + Math.sin(i / N * TAU * 5) * 1.2, k = 0;
      w = ((w % N) + N) % N;
      for (k = 0; k < bant.length - 1 && bant[k + 1][0] <= w; k++);
      var B = bant[k], f = (w - B[0]) / B[1];
      var v = B[2] * (0.85 + 0.15 * f) + (hash2(i, j) - 0.5) * 0.12 + (vn(i / 9, j / 3) - 0.5) * 0.25;
      if (B[3] && f < 0.35) v = 1.25 + (hash2(i * 3, j) - 0.5) * 0.2;  // ince sert damar (açık)
      if (f > 0.9) v *= 0.55;                                          // katman altı gölge çizgisi
      var q = (j * N + i) * 4, g = clamp(v * 120, 0, 255);
      img.data[q] = g * 1.02; img.data[q + 1] = g; img.data[q + 2] = g * 0.95; img.data[q + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 2;
    return t;
  }
  function kiremitDoku() {
    var N = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(11);
    ctx.fillStyle = '#2a120c'; ctx.fillRect(0, 0, N, N);
    var rows = 10, rh = N / rows;
    for (var r = 0; r < rows; r++) {
      var cols = 8, cw = N / cols, off = (r % 2) * cw / 2;
      for (var k = -1; k <= cols; k++) {
        var x = k * cw + off, y = r * rh, l = 0.75 + R() * 0.45;
        ctx.fillStyle = 'rgb(' + (150 * l | 0) + ',' + (70 * l | 0) + ',' + (48 * l | 0) + ')';
        ctx.beginPath(); ctx.moveTo(x + 2, y + 1); ctx.lineTo(x + cw - 2, y + 1); ctx.lineTo(x + cw - 3, y + rh - 2);
        ctx.quadraticCurveTo(x + cw / 2, y + rh + 3, x + 3, y + rh - 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 2, y + rh - 5, cw - 4, 3);
      }
    }
    for (var i = 0; i < 120; i++) { ctx.fillStyle = 'rgba(40,60,40,' + R() * 0.25 + ')'; ctx.beginPath(); ctx.arc(R() * N, R() * N, 3 + R() * 10, 0, TAU); ctx.fill(); }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  }
  function zeminDoku() { // yakın plan çimen/toprak ayrıntısı (0.72..1.0 gri)
    var N = 256, c = kanvas(N, N), ctx = c.getContext('2d'), R = rnd(21), img = ctx.createImageData(N, N);
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var v = 0.86 + (vn(x / 9, y / 9) - 0.5) * 0.16 + (hash2(x, y) - 0.5) * 0.08;
      var k = (y * N + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = clamp(v, 0, 1) * 255; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    for (var i = 0; i < 1400; i++) { // ot çizgileri / çakıl
      var x0 = R() * N, y0 = R() * N, l = 3 + R() * 7, a = -PI / 2 + (R() - 0.5) * 1.2, g = 150 + R() * 100 | 0;
      ctx.strokeStyle = 'rgba(' + g + ',' + g + ',' + g + ',0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l); ctx.stroke();
    }
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function parilti(renk) { // yumuşak radyal ışıltı
    var c = kanvas(128, 128), ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, renk || 'rgba(255,210,140,0.75)');
    g.addColorStop(0.5, 'rgba(255,170,80,0.18)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }

  /* ------------------------------------------------------------------ */
  /* GLSL parçaları                                                       */
  /* ------------------------------------------------------------------ */
  function dalgaGLSL() {
    var s = 'float denizH(vec2 p, float t, out vec2 grad){\n float h=0.0; grad=vec2(0.0);\n float ph;\n';
    DALGALAR.forEach(function (w) {
      s += ' ph=dot(vec2(' + w[0].toFixed(5) + ',' + w[1].toFixed(5) + '),p)*' + w[5].toFixed(5) + '-t*' + (w[6] * w[5]).toFixed(5) + '+' + w[4].toFixed(3) + ';\n';
      s += ' h+=' + w[3].toFixed(4) + '*sin(ph); grad+=' + (w[3] * w[5]).toFixed(5) + '*cos(ph)*vec2(' + w[0].toFixed(5) + ',' + w[1].toFixed(5) + ');\n';
    });
    s += ' return h;\n}\n';
    return s;
  }
  var GLSL_ORTAK = [
    'uniform float uT; uniform float uGenlik; uniform float uKab; uniform vec3 uKabC;',
    'uniform float uDevF; uniform float uDevA; uniform vec2 uDevD; uniform vec2 uDevO;',
    dalgaGLSL(),
    'float sakin(vec2 p){ vec2 d=p-uKabC.xy; vec2 k=p-vec2(-23.0,4.3); return (1.0-0.62*exp(-dot(d,d)/(2.0*7.0*7.0)))*(1.0-0.65*exp(-dot(k,k)/72.0)); }',
    'float kabMask(vec2 p){ vec2 d=p-uKabC.xy; return exp(-dot(d,d)/(2.0*uKabC.z*uKabC.z)); }',
    'float devH(vec2 p){ vec2 r=p-uDevO; float q=dot(r,uDevD); float l=dot(r,vec2(-uDevD.y,uDevD.x)); float x=q-uDevF+0.1*l*l*0.0; float lat=1.0-smoothstep(9.0,17.0,abs(l-4.0)); return uDevA*exp(-x*x/(2.0*3.2*3.2))*lat; }',
    'float toplamH(vec2 p, out vec2 g){ float m=sakin(p); float h=denizH(p,uT,g)*uGenlik*m; g*=uGenlik*m; h+=uKab*kabMask(p); h+=devH(p); return h; }'
  ].join('\n');

  /* ------------------------------------------------------------------ */
  /* create                                                               */
  /* ------------------------------------------------------------------ */
  function create(opts) {
    var scene = opts.scene, renderer = opts.renderer, camera = opts.camera;
    var root = new T.Group(); root.name = 'dunya'; scene.add(root);
    var D = { root: root };
    D.olay = function () {};
    D.ruzgar = 7.5;
    D.simsekOtomatik = true;
    D.zemin = zemin;

    /* ---------------- Işıklar, sis ---------------- */
    var SIS_RENK = new T.Color(0x1c3a3f);
    scene.fog = new T.FogExp2(SIS_RENK.getHex(), 0.0125);
    var sisTaban = SIS_RENK.clone();
    var hemi = new T.HemisphereLight(0x6f9aa0, 0x141c1d, 0.85); root.add(hemi);
    var ay = new T.DirectionalLight(0xa9d2d6, 0.42); ay.position.set(-30, 50, 40); root.add(ay); root.add(ay.target);
    var LAMBA_Y = PLATO_Y + KULE.h + 1.6;
    var lambaPos = new T.Vector3(KULE.x, LAMBA_Y, KULE.z);
    var spot = new T.SpotLight(0xffc477, 3.2, 95, 0.36, 0.7, 1);
    spot.position.copy(lambaPos); root.add(spot); root.add(spot.target);
    var kapiIsik = new T.PointLight(0xffa850, 1.35, 13, 1.4);
    kapiIsik.position.set(9.9, PLATO_Y + 2.0, 3.0); root.add(kapiIsik);

    /* ---------------- Malzemeler ---------------- */
    var matVC = new T.MeshLambertMaterial({ vertexColors: true });
    var matKaya = new T.MeshPhongMaterial({ vertexColors: true, flatShading: true, shininess: 20, specular: 0x2c2b29 }); // nötr ıslak parlaklık (camgöbeği pırıltı yok)
    var matTas = new T.MeshLambertMaterial({ vertexColors: true, map: tasDoku() });
    var matKiremit = new T.MeshLambertMaterial({ vertexColors: true, map: kiremitDoku() });
    var matIsik = new T.MeshBasicMaterial({ vertexColors: true });
    var gTex = gurultuDoku(256, 4, 5, 3);

    /* ---------------- Arazi ---------------- */
    (function () {
      var X0 = -27, X1 = 31, Z0 = -21, Z1 = 24, S = 0.5;
      var nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
      var H = new Float32Array((nx + 1) * (nz + 1));
      for (var j = 0; j <= nz; j++) for (var i = 0; i <= nx; i++) H[j * (nx + 1) + i] = araziH(X0 + i * S, Z0 + j * S);
      var tris = [];
      var P = [], C = [];
      var col = new T.Color(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
      var N = [], U = [];
      function hIdx(i, j) { i = clamp(i, 0, nx); j = clamp(j, 0, nz); return H[j * (nx + 1) + i]; }
      var vn3 = new T.Vector3(), vc = new T.Color();
      function kose(p, gi, gj, fn, fcol) {
        P.push(p.x, p.y, p.z); U.push(p.x * 0.42, p.z * 0.42);
        if (p.y > PLATO_Y - 0.3 && platoR(p.x, p.z) < 0.985) { // plato: yumuşak gölgeleme + köşe rengi
          vn3.set(hIdx(gi - 1, gj) - hIdx(gi + 1, gj), 2 * S, hIdx(gi, gj - 1) - hIdx(gi, gj + 1)).normalize();
          araziRenk(vc, p.x, p.y, p.z, vn3.y);
          N.push(vn3.x, vn3.y, vn3.z); C.push(vc.r * 1.18, vc.g * 1.18, vc.b * 1.18);
        } else { N.push(fn.x, fn.y, fn.z); C.push(fcol.r * 1.12, fcol.g * 1.12, fcol.b * 1.12); }
      }
      function tri(ax, az, bx, bz, cx, cz) {
        var ha = H[az * (nx + 1) + ax], hb = H[bz * (nx + 1) + bx], hc = H[cz * (nx + 1) + cx];
        if (ha < -4.5 && hb < -4.5 && hc < -4.5) return;
        a.set(X0 + ax * S, ha, Z0 + az * S); b.set(X0 + bx * S, hb, Z0 + bz * S); c.set(X0 + cx * S, hc, Z0 + cz * S);
        e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2).normalize(); if (e1.y < 0) e1.negate();
        var mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3, mz = (a.z + b.z + c.z) / 3;
        araziRenk(col, mx, my, mz, e1.y);
        kose(a, ax, az, e1, col); kose(b, bx, bz, e1, col); kose(c, cx, cz, e1, col);
      }
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) {
        if ((i + j) % 2) { tri(i, j, i, j + 1, i + 1, j); tri(i + 1, j, i, j + 1, i + 1, j + 1); }
        else { tri(i, j, i, j + 1, i + 1, j + 1); tri(i, j, i + 1, j + 1, i + 1, j); }
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      var matArazi = new T.MeshLambertMaterial({ vertexColors: true, map: zeminDoku() });
      var m = new T.Mesh(g, matArazi); m.name = 'arazi'; root.add(m);
    })();
    function araziRenk(col, x, y, z, ny) {
      var n = vn(x * 0.45, z * 0.45), n2 = vn(x * 2.3 + 5, z * 2.3);
      if (x < -8.0 && y > -0.6) { // 3. perde: batı yokuşu (çiğnenmiş toprak) ve koy (çakıl)
        var qa = cizgiQ(BY, x, z), qb = cizgiQ(BKOL, x, z), ly = Math.min(qa.l, qb.s > 0.05 ? qb.l : 9);
        var yolK = sstep(BATI.yatak + 0.25, BATI.yatak - 0.35, ly) * sstep(0.55, 0.85, ny);
        var kum = (z > BATI.koy.z0 - 0.8 && z < BATI.koy.z1 + 0.8 && x < BATI.koy.xArka + 0.3 && y < 2.3) ? sstep(0.45, 0.7, ny) : 0;
        if (yolK > 0 || kum > 0) {
          var wet = sstep(0.9, 0.1, y);
          if (kum > yolK) col.setRGB(0.42 + n2 * 0.12, 0.4 + n2 * 0.1, 0.36 + n2 * 0.09).multiplyScalar(1 - wet * 0.45);
          else col.setRGB(0.25 + n2 * 0.06, 0.22 + n2 * 0.05, 0.17 + n2 * 0.04).multiplyScalar(1 - wet * 0.3);
          var t0 = new T.Color(); araziRenkTemel(t0, x, y, z, ny, n, n2); col.lerp(t0, 1 - Math.max(yolK, kum));
          return;
        }
      }
      araziRenkTemel(col, x, y, z, ny, n, n2);
    }
    function araziRenkTemel(col, x, y, z, ny, n, n2) {
      var r = platoR(x, z);
      if (y > PLATO_Y - 0.4 && ny > 0.8 && r < 1.02) {
        // çimen + avlu toprağı
        col.setRGB(0.15 + n * 0.07, 0.2 + n * 0.07, 0.11 + n * 0.03);
        var avlu = Math.max(sstep(5.5, 3.2, Math.hypot((x - 9) * 0.55, z - 3.2)), sstep(4.2, 2.6, Math.hypot(x - 2.3, z - 0.2)));
        // kapıdan yola giden patika izi
        var q = yolQ(x, z);
        if (q.s < YOL_S0 + 0.2) avlu = Math.max(avlu, sstep(1.4, 0.6, q.l));
        var pz = (z - 2.3) / (4.4 - 2.3); if (pz > -0.3 && pz < 1.2) { var px = lerp(8.4, 6.4, clamp(pz, 0, 1)); avlu = Math.max(avlu, sstep(1.1, 0.4, Math.abs(x - px))); }
        if (avlu > 0) { col.lerp(new T.Color(0.27 + n2 * 0.06, 0.25 + n2 * 0.05, 0.21 + n2 * 0.04), avlu * 0.9); }
        if (n2 > 0.8) col.multiplyScalar(0.8);
      } else {
        var wet = sstep(1.6, -0.2, y);
        col.setRGB(0.21 + n * 0.08, 0.23 + n * 0.08, 0.24 + n * 0.07);
        if (ny > 0.75 && y > 0.8) col.lerp(new T.Color(0.15, 0.19, 0.12), 0.55 * (ny - 0.75) * 4); // yosun/ot cepleri
        col.multiplyScalar(1 - wet * 0.55);
        if (n2 > 0.75) col.multiplyScalar(0.82);
      }
    }

    /* ---------------- Kaya yığınları (InstancedMesh) ---------------- */
    var KAYA_VAR = [kayaGeo(1, 1, 0.33), kayaGeo(2, 1, 0.4), kayaGeo(3, 1, 0.28)];
    var kayaListe = [[], [], []]; // {x,y,z,sx,sy,sz,ry,c}
    var kiyiNokta = []; // köpük püskürtme noktaları {x,z,nx,nz}
    var R = rnd(1962);
    function kayaUygun(x, z, r) {
      if (Math.abs(x - ISK.x) < 1.9 + r && z > 16.4 && z < 37.5) return false;
      var q = yolQ(x, z); if (q.l < 1.8 + r * 0.7) return false;
      if (Math.hypot(x - DUZ.x, z - DUZ.z) < 2.0 + r) return false;
      if (Math.hypot(x - SIYAH.x, z - SIYAH.z) < 2.3 + r) return false;
      if (Math.hypot(x - HALIL.x, z - HALIL.z) < 1.4 + r) return false;
      if (Math.hypot(x - 4, z - 16.9) < 1.9 + r) return false;
      return true;
    }
    (function () {
      // kıyı boyunca
      for (var k = 0; k < 900 && (kayaListe[0].length + kayaListe[1].length + kayaListe[2].length) < 150; k++) {
        var x = -24 + R() * 52, z = -19 + R() * 43, h = araziH0(x, z);
        if (h < -1.6 || h > 2.2) continue;
        var r = 0.5 + R() * R() * 1.6;
        if (!kayaUygun(x, z, r)) continue;
        kayaListe[k % 3].push({ x: x, y: h - r * 0.25, z: z, sx: r * (0.9 + R() * 0.5), sy: r * (0.6 + R() * 0.5), sz: r * (0.9 + R() * 0.5), ry: R() * TAU, c: 0.75 + R() * 0.35 });
      }
      // yamaçta çıkıntılar
      for (k = 0; k < 700 && kayaListe[0].length + kayaListe[1].length + kayaListe[2].length < 215; k++) {
        x = -24 + R() * 52; z = -19 + R() * 43; h = araziH0(x, z);
        if (h < 1.2 || h > 5.3) continue;
        r = 0.6 + R() * 1.1;
        if (!kayaUygun(x, z, r)) continue;
        if (platoR(x, z) < 1.02) continue;
        kayaListe[k % 3].push({ x: x, y: h - r * 0.35, z: z, sx: r * (0.9 + R() * 0.4), sy: r * (0.7 + R() * 0.6), sz: r, ry: R() * TAU, c: 0.85 + R() * 0.3 });
      }
      // iskele başı ve düz kaya civarı küçük kayalar
      var ek = [[2.0, 16.8, 0.9], [6.1, 17.1, 1.0], [1.7, 18.6, 0.8], [6.4, 18.9, 0.7], [6.9, 27.6, 0.55], [9.6, 29.4, 0.7], [5.9, 33.5, 0.5], [13.5, 33.0, 0.8], [12.9, 37.3, 0.9], [9.0, 36.9, 0.55], [1.2, 24.0, 0.6], [7.2, 22.5, 0.9], [-0.4, 20.4, 1.1]];
      ek.forEach(function (e, i) { kayaListe[i % 3].push({ x: e[0], y: -0.3 + e[2] * 0.1, z: e[1], sx: e[2] * 1.2, sy: e[2] * 0.8, sz: e[2], ry: i * 1.7, c: 0.7 }); });
      // 3. perde: batı yokuşu / koyu üzerine düşen eski kayaları ayıkla (sıra ve diğer kayalar değişmez)
      for (var vv = 0; vv < 3; vv++) kayaListe[vv] = kayaListe[vv].filter(function (o) { return !batiMaske(o.x, o.z, Math.max(o.sx, o.sz) * 0.8); });
      var col = new T.Color();
      for (var v = 0; v < 3; v++) {
        var L = kayaListe[v], im = new T.InstancedMesh(KAYA_VAR[v], matKaya.clone(), L.length);
        im.material.vertexColors = false; im.material.color.setRGB(1, 1, 1);
        for (var i = 0; i < L.length; i++) {
          var o = L[i]; im.setMatrixAt(i, MX(o.x, o.y, o.z, 0, o.ry, 0, o.sx, o.sy, o.sz));
          var wet = sstep(1.5, 0, o.y + o.sy);
          col.setRGB(0.25 * o.c, 0.27 * o.c, 0.28 * o.c).multiplyScalar(1 - wet * 0.45);
          im.setColorAt(i, col);
        }
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.name = 'kayalar' + v; root.add(im);
      }
      // kıyı püskürtme noktaları (adanın çevresi)
      for (var a = 0; a < TAU; a += TAU / 46) {
        var dx = Math.cos(a), dz = Math.sin(a);
        for (var rr = 4; rr < 40; rr += 0.5) {
          var px = 3 + dx * rr, pz = 1 + dz * rr;
          if (araziH(px, pz) < 0.2) { if (pz < 16 || pz > 40) kiyiNokta.push({ x: px, z: pz, nx: dx, nz: dz }); break; }
        }
      }
    })();

    /* ---------------- Fener kulesi ---------------- */
    var kuleG = new T.Group(); kuleG.name = 'fener'; root.add(kuleG);
    var fenerCamB = new Birlestir(); // 3. perde: fener camı ayrı mesh (fenerIsik ile söner)
    var BB = new Birlestir(), BT = new Birlestir(), BI = new Birlestir(), BK = new Birlestir(), BR = new Birlestir(), BS = new Birlestir();
    (function () {
      var y0 = PLATO_Y - 0.4, x = KULE.x, z = KULE.z;
      function rAt(h) { return lerp(KULE.r0, KULE.r1, clamp((h - PLATO_Y) / KULE.h, 0, 1)); }
      // taş kaide
      BT.ekle(new T.CylinderGeometry(rAt(PLATO_Y + 1.2) + 0.12, KULE.r0 + 0.28, 1.6, 28, 1, true), MX(x, PLATO_Y + 0.4, z), 0xaab0ac, { uvDunya: 0.45 });
      BB.ekle(new T.CylinderGeometry(rAt(PLATO_Y + 1.2) + 0.14, rAt(PLATO_Y + 1.2) + 0.14, 0.14, 28), MX(x, PLATO_Y + 1.25, z), 0x6d6f6b);
      // bantlar
      var bant = ['#d9d6cc', '#9b2a22', '#d9d6cc', '#9b2a22', '#d9d6cc'];
      var hb = (KULE.h - 1.2) / bant.length;
      for (var i = 0; i < bant.length; i++) {
        var ya = PLATO_Y + 1.2 + i * hb, yb = ya + hb;
        BB.ekle(new T.CylinderGeometry(rAt(yb), rAt(ya), hb, 28, 2, true), MX(x, (ya + yb) / 2, z), (function (c0) {
          var base = new T.Color(c0);
          return function (col, X, Y, Z) { var n = vn(Math.atan2(Z - z, X - x) * 6, Y * 1.5); col.copy(base).multiplyScalar(0.86 + n * 0.2); };
        })(bant[i]));
      }
      var top = PLATO_Y + KULE.h;
      // kapı ve pencereler
      var kapAci = 0.6; // güneydoğuya bakan kapı
      var kx = Math.sin(kapAci), kz = Math.cos(kapAci);
      // kule kapısı (3. perde): kaideden taşan taş söve, tahta kanat, demir lamalar, halka tokmak, taş eşik
      (function () {
        var tx = Math.cos(kapAci), tz = -Math.sin(kapAci); // kapı düzleminde yatay teğet
        function KP(lt, y, ln) { return [x + kx * ln + tx * lt, y, z + kz * ln + tz * lt]; }
        var dr = 2.47, w = 0.96, h = 2.05, y0 = PLATO_Y;
        BB.ekle(new T.BoxGeometry(w + 0.08, h + 0.06, 0.5), MX.apply(null, KP(0, y0 + h / 2, dr - 0.27).concat([0, kapAci, 0])), 0x140e0a); // karanlık oyuk
        [-1, 1].forEach(function (sd) { var q = KP(sd * (w / 2 + 0.14), y0 + (h + 0.2) / 2, dr - 0.12); BT.ekle(new T.BoxGeometry(0.28, h + 0.2, 0.42), MX(q[0], q[1], q[2], 0, kapAci, 0), 0xb4b8b2, { uvDunya: 0.45 }); });
        var l = KP(0, y0 + h + 0.2, dr - 0.1); BT.ekle(new T.BoxGeometry(w + 0.62, 0.3, 0.48), MX(l[0], l[1], l[2], 0, kapAci, 0), 0xaab0ac, { uvDunya: 0.45 });
        var sp = KP(0, y0 + h + 0.4, dr - 0.08); BB.ekle(new T.BoxGeometry(w + 0.75, 0.08, 0.56), MX(sp[0], sp[1], sp[2], 0, kapAci, 0), 0x5e5f5a);
        var e = KP(0, y0 + 0.04, dr + 0.12); BB.ekle(new T.BoxGeometry(w + 0.5, 0.08, 0.36), MX(e[0], e[1], e[2], 0, kapAci, 0), 0x6d6f6b);
        var n = 6;
        for (var i = 0; i < n; i++) { var q = KP(-w / 2 + (i + 0.5) * w / n, y0 + h / 2, dr - 0.02); BB.ekle(new T.BoxGeometry(w / n - 0.012, h, 0.05), MX(q[0], q[1], q[2], 0, kapAci, 0), (function (k) { return function (c, X, Y) { var v = vn(X * 20 + k * 7, Y * 2); c.setRGB(0.3 + v * 0.08, 0.2 + v * 0.05, 0.12 + v * 0.03); }; })(i)); }
        [0.35, h - 0.4].forEach(function (yy) { var q = KP(0, y0 + yy, dr + 0.012); BB.ekle(new T.BoxGeometry(w - 0.06, 0.07, 0.015), MX(q[0], q[1], q[2], 0, kapAci, 0), 0x1c1c1b); });
        var hq = KP(w / 2 - 0.16, y0 + 1.0, dr + 0.03); BB.ekle(new T.TorusGeometry(0.06, 0.012, 5, 12), MX(hq[0], hq[1], hq[2], 0, kapAci, 0), 0x2a2622);
        var lv = KP(0, y0 + h + 0.2, dr + 0.15); BB.ekle(new T.BoxGeometry(0.34, 0.12, 0.01), MX(lv[0], lv[1], lv[2], 0, kapAci, 0), 0x8a7440); // "1898" levhası
      })();
      [[5.2, 2.6], [9.5, -2.2], [13.6, 0.9]].forEach(function (w, j) {
        var ry = w[1], r = rAt(PLATO_Y + w[0]);
        var m = MX(x + Math.sin(ry) * (r - 0.03), PLATO_Y + w[0], z + Math.cos(ry) * (r - 0.03), 0, ry, 0);
        if (j === 1) BI.ekle(new T.BoxGeometry(0.45, 0.75, 0.12), m, 0xe0a050); else BB.ekle(new T.BoxGeometry(0.45, 0.75, 0.12), m, 0x111716);
      });
      // galeri
      BB.ekle(new T.CylinderGeometry(KULE.r1 + 0.8, KULE.r1 + 0.1, 0.5, 28), MX(x, top + 0.05, z), 0x2a2e2d);
      BB.ekle(new T.CylinderGeometry(KULE.r1 + 0.85, KULE.r1 + 0.85, 0.12, 28), MX(x, top + 0.34, z), 0x3c403e);
      var rr = KULE.r1 + 0.78;
      for (i = 0; i < 26; i++) {
        var a = i / 26 * TAU;
        BB.ekle(new T.BoxGeometry(0.05, 0.95, 0.05), MX(x + Math.cos(a) * rr, top + 0.85, z + Math.sin(a) * rr), 0x1b1f1f);
      }
      BB.ekle(new T.TorusGeometry(rr, 0.035, 4, 40), MX(x, top + 1.32, z, PI / 2, 0, 0), 0x1b1f1f);
      BB.ekle(new T.TorusGeometry(rr, 0.025, 4, 40), MX(x, top + 0.85, z, PI / 2, 0, 0), 0x1b1f1f);
      // fener odası
      BB.ekle(new T.CylinderGeometry(1.15, 1.15, 0.6, 16), MX(x, top + 0.7, z), 0x232726);
      var gl = new T.CylinderGeometry(1.08, 1.08, 1.7, 16, 1, true);
      fenerCamB.ekle(gl, MX(x, top + 1.85, z), function (col, X, Y) { var k = sstep(top + 1.0, top + 2.0, Y) * 0.5 + 0.5; col.setRGB(1.0 * k, 0.74 * k, 0.38 * k); });
      for (i = 0; i < 8; i++) {
        a = i / 8 * TAU;
        BB.ekle(new T.BoxGeometry(0.07, 1.75, 0.07), MX(x + Math.cos(a) * 1.12, top + 1.85, z + Math.sin(a) * 1.12), 0x141716);
      }
      BB.ekle(new T.TorusGeometry(1.12, 0.05, 4, 24), MX(x, top + 2.72, z, PI / 2, 0, 0), 0x141716);
      // kubbe
      BB.ekle(new T.SphereGeometry(1.25, 18, 6, 0, TAU, 0, PI / 2), MX(x, top + 2.72, z, 0, 0, 0, 1, 0.72, 1), 0x6e1d17);
      BB.ekle(new T.CylinderGeometry(0.12, 0.2, 0.3, 8), MX(x, top + 3.65, z), 0x161818);
      BB.ekle(new T.SphereGeometry(0.2, 8, 6), MX(x, top + 3.88, z), 0x161818);
      BB.ekle(new T.CylinderGeometry(0.02, 0.02, 1.1, 4), MX(x, top + 4.4, z), 0x161818);
    })();

    // lamba + ışıltı + huzmeler
    var lambaMesh = new T.Mesh(new T.SphereGeometry(0.42, 14, 10), new T.MeshBasicMaterial({ color: 0xfff1cc }));
    lambaMesh.position.copy(lambaPos); kuleG.add(lambaMesh);
    var glowTex = parilti();
    var lambaGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffcf88, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    lambaGlow.position.copy(lambaPos); lambaGlow.scale.setScalar(9); kuleG.add(lambaGlow);
    var huzmeG = new T.Group(); huzmeG.position.copy(lambaPos); kuleG.add(huzmeG);
    var huzmeMat = new T.ShaderMaterial({
      uniforms: { uGuc: { value: 1.0 }, uRenk: { value: new T.Color(0xffc070) } },
      vertexShader: [
        'varying float vL; varying vec3 vN; varying vec3 vV;',
        'void main(){ vL=position.y; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uGuc; uniform vec3 uRenk; varying float vL; varying vec3 vN; varying vec3 vV;',
        'void main(){ float L=clamp(vL/60.0,0.0,1.0); float f=abs(dot(normalize(vN),normalize(vV)));',
        ' float a=pow(f,2.2)*(1.0-L)*(1.0-L)*smoothstep(0.0,0.04,L)*0.55*uGuc;',
        ' gl_FragColor=vec4(uRenk*a, 1.0); }'
      ].join('\n'),
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide
    });
    var huzmeGeo = new T.CylinderGeometry(4.2, 0.35, 60, 20, 6, true);
    huzmeGeo.translate(0, 30, 0); // y=0 lamba, y=60 uç
    var huzmeler = [];
    [0, PI].forEach(function (a) {
      var piv = new T.Group(); piv.rotation.y = a; huzmeG.add(piv);
      var m = new T.Mesh(huzmeGeo, huzmeMat);
      m.rotation.z = -PI / 2 - 0.035; // +x yönünde, hafif aşağı
      m.frustumCulled = false; m.renderOrder = 5;
      piv.add(m); huzmeler.push(m);
    });

    /* ---------------- Lojman ---------------- */
    (function () {
      var x0 = LOJ.x - LOJ.w / 2, x1 = LOJ.x + LOJ.w / 2, z0 = LOJ.z - LOJ.d / 2, z1 = LOJ.z + LOJ.d / 2, y0 = PLATO_Y - 0.3, y1 = PLATO_Y + LOJ.h;
      var duvar = function (col, X, Y, Z) { col.setRGB(0.92, 0.93, 0.9); };
      BT.ekle(new T.BoxGeometry(LOJ.w, y1 - y0, LOJ.d), MX(LOJ.x, (y0 + y1) / 2, LOJ.z), duvar, { uvDunya: 0.42 });
      // üçgen alınlıklar (doğu/batı)
      var rh = 1.95, ov = 0.6;
      var tri = new T.BufferGeometry();
      tri.setAttribute('position', new T.Float32BufferAttribute([0, 0, -LOJ.d / 2, 0, 0, LOJ.d / 2, 0, rh, 0], 3));
      tri.computeVertexNormals();
      BT.ekle(tri, MX(x1, y1, LOJ.z), duvar, { uvDunya: 0.42 });
      var tri2 = tri.clone(); tri2.setAttribute('position', new T.Float32BufferAttribute([0, 0, LOJ.d / 2, 0, 0, -LOJ.d / 2, 0, rh, 0], 3)); tri2.computeVertexNormals();
      BT.ekle(tri2, MX(x0, y1, LOJ.z), duvar, { uvDunya: 0.42 });
      // çatı
      var half = LOJ.d / 2 + ov, slope = Math.atan2(rh, LOJ.d / 2), len = half / Math.cos(slope);
      [-1, 1].forEach(function (s) {
        var cz = LOJ.z + s * half / 2, cy = y1 + rh - Math.tan(slope) * half / 2 + 0.12;
        BR.ekle(new T.BoxGeometry(LOJ.w + 0.9, 0.16, len + 0.05), MX(LOJ.x, cy, cz, s * slope, 0, 0), 0xffffff, { uvDunya: 0.55 });
        BB.ekle(new T.BoxGeometry(LOJ.w + 0.95, 0.12, 0.12), MX(LOJ.x, y1 - 0.02 + (rh - Math.tan(slope) * half) + 0.12, LOJ.z + s * half, 0, 0, 0), 0x2a1c14);
      });
      BB.ekle(new T.BoxGeometry(LOJ.w + 0.95, 0.16, 0.22), MX(LOJ.x, y1 + rh + 0.16, LOJ.z), 0x5a2a1c);
      // baca
      BT.ekle(new T.BoxGeometry(0.75, 2.2, 0.75), MX(11.6, y1 + 1.9, LOJ.z - 1.1), 0xffffff, { uvDunya: 0.6 });
      BB.ekle(new T.BoxGeometry(0.95, 0.14, 0.95), MX(11.6, y1 + 3.05, LOJ.z - 1.1), 0x3d3f3c);
      // kapı
      BB.ekle(new T.BoxGeometry(1.25, 2.3, 0.14), MX(9, PLATO_Y + 1.12, z1 + 0.02), 0x3a2a1e);
      for (var i = 0; i < 5; i++) BB.ekle(new T.BoxGeometry(0.2, 2.05, 0.06), MX(9 - 0.42 + i * 0.21, PLATO_Y + 1.03, z1 + 0.1), i % 2 ? 0x4b3523 : 0x433021);
      BB.ekle(new T.BoxGeometry(0.06, 0.06, 0.08), MX(9.4, PLATO_Y + 1.05, z1 + 0.16), 0xb08a40);
      BB.ekle(new T.BoxGeometry(1.4, 0.1, 0.45), MX(9, PLATO_Y + 2.35, z1 + 0.1), 0x2a1c14);
      BB.ekle(new T.BoxGeometry(1.5, 0.08, 0.55), MX(9, PLATO_Y + 0.02, z1 + 0.25), 0x6a6b66);
      // pencereler
      function pencere(px, py, pz, ry, w, h) {
        var fx = Math.sin(ry), fz = Math.cos(ry);
        BI.ekle(new T.PlaneGeometry(w, h), MX(px + fx * 0.02, py, pz + fz * 0.02, 0, ry, 0), function (col, X, Y) { var k = 0.8 + 0.2 * (Y - py + h / 2) / h; col.setRGB(1.0 * k, 0.78 * k, 0.42 * k); });
        var fr = 0x2b2117, t = 0.09;
        BB.ekle(new T.BoxGeometry(w + 0.2, t, 0.14), MX(px, py + h / 2 + t / 2, pz, 0, ry, 0), fr);
        BB.ekle(new T.BoxGeometry(w + 0.3, t, 0.24), MX(px + fx * 0.06, py - h / 2 - t / 2, pz + fz * 0.06, 0, ry, 0), fr);
        var cx = Math.cos(ry), cz = -Math.sin(ry);
        BB.ekle(new T.BoxGeometry(t, h, 0.14), MX(px + cx * (w / 2 + t / 2), py, pz + cz * (w / 2 + t / 2), 0, ry, 0), fr);
        BB.ekle(new T.BoxGeometry(t, h, 0.14), MX(px - cx * (w / 2 + t / 2), py, pz - cz * (w / 2 + t / 2), 0, ry, 0), fr);
        BB.ekle(new T.BoxGeometry(0.05, h, 0.06), MX(px + fx * 0.04, py, pz + fz * 0.04, 0, ry, 0), fr);
        BB.ekle(new T.BoxGeometry(w, 0.05, 0.06), MX(px + fx * 0.04, py, pz + fz * 0.04, 0, ry, 0), fr);
        BB.ekle(new T.BoxGeometry(w, 0.05, 0.06), MX(px + fx * 0.04, py + h / 4, pz + fz * 0.04, 0, ry, 0), fr);
      }
      pencere(6.6, PLATO_Y + 1.55, z1, 0, 0.95, 1.15);
      pencere(11.6, PLATO_Y + 1.55, z1, 0, 0.95, 1.15);
      pencere(x1, PLATO_Y + 1.55, LOJ.z, PI / 2, 0.85, 1.05);
      pencere(x0, PLATO_Y + 1.55, LOJ.z + 0.8, -PI / 2, 0.85, 1.05);
      pencere(8.0, PLATO_Y + 1.55, z0, PI, 0.85, 1.05);
      // kayıt defteri kürsüsü
      var kx = KURSU.x, kz = KURSU.z;
      BB.ekle(new T.BoxGeometry(0.4, 0.08, 0.4), MX(kx, PLATO_Y + 0.04, kz), 0x2e2219);
      BB.ekle(new T.BoxGeometry(0.12, 1.0, 0.12), MX(kx, PLATO_Y + 0.5, kz), 0x3e2c1e);
      BB.ekle(new T.BoxGeometry(0.62, 0.05, 0.46), MX(kx, PLATO_Y + 1.06, kz, 0.35, 0, 0), 0x4a3424);
      BB.ekle(new T.BoxGeometry(0.62, 0.06, 0.04), MX(kx, PLATO_Y + 1.02, kz + 0.23, 0.35, 0, 0), 0x2e2219);
      // açık defter
      [-1, 1].forEach(function (s) {
        BB.ekle(new T.BoxGeometry(0.25, 0.025, 0.34), MX(kx + s * 0.13, PLATO_Y + 1.115 + 0.012, kz - 0.005, 0.35, 0, s * -0.12), 0xd9ccaa);
        BB.ekle(new T.BoxGeometry(0.26, 0.015, 0.35), MX(kx + s * 0.13, PLATO_Y + 1.095, kz - 0.005, 0.35, 0, s * -0.12), 0x5a2418);
        for (var l = 0; l < 6; l++) BB.ekle(new T.BoxGeometry(0.17, 0.004, 0.012), MX(kx + s * 0.13, PLATO_Y + 1.13 + 0.012 + Math.sin(0.35) * (0.1 - l * 0.04) * -1, kz - 0.005 + (-0.1 + l * 0.04) * Math.cos(0.35), 0.35, 0, s * -0.12), 0x3b3a40);
      });
      ENGEL.push({ x: kx, z: kz, r: 0.38 });
      // kapı feneri (dirsek)
      var lx = 10.0, ly = PLATO_Y + 2.05, lz = z1 + 0.32;
      BB.ekle(new T.BoxGeometry(0.05, 0.05, 0.36), MX(lx, ly + 0.32, lz - 0.16), 0x151515);
      BB.ekle(new T.BoxGeometry(0.22, 0.04, 0.22), MX(lx, ly + 0.2, lz), 0x151515);
      BB.ekle(new T.BoxGeometry(0.24, 0.04, 0.24), MX(lx, ly - 0.17, lz), 0x151515);
      BI.ekle(new T.CylinderGeometry(0.085, 0.1, 0.32, 8), MX(lx, ly, lz), 0xffd28a);
      // avlu eşyaları: fıçı, odun yığını, bank
      BB.ekle(new T.CylinderGeometry(0.38, 0.33, 0.9, 12), MX(13.75, PLATO_Y + 0.45, 1.3), 0x3f2f22);
      [0.15, 0.45, 0.75].forEach(function (h) { BB.ekle(new T.CylinderGeometry(0.39, 0.39, 0.05, 12), MX(13.75, PLATO_Y + h, 1.3), 0x1d1d1d); });
      ENGEL.push({ x: 13.75, z: 1.3, r: 0.5 });
      for (var r = 0; r < 4; r++) for (var c = 0; c < 6 - r; c++)
        BB.ekle(new T.CylinderGeometry(0.11, 0.11, 1.0, 6), MX(x1 + 0.35, PLATO_Y + 0.11 + r * 0.19, -2.9 + c * 0.22 + r * 0.11, PI / 2, 0, 0), c % 2 ? 0x5a4330 : 0x4c3828);
      BB.ekle(new T.BoxGeometry(0.9, 0.06, 1.5), MX(x1 + 0.35, PLATO_Y + 0.92, -2.3), 0x2a2a28);
      ENGEL.push({ x: x1 + 0.4, z: -2.6, r: 0.7 }, { x: x1 + 0.4, z: -1.9, r: 0.55 });
      BB.ekle(new T.BoxGeometry(1.4, 0.07, 0.36), MX(7.2, PLATO_Y + 0.48, z1 + 0.42), 0x4a3626);
      BB.ekle(new T.BoxGeometry(0.08, 0.45, 0.3), MX(6.6, PLATO_Y + 0.23, z1 + 0.42), 0x3a2a1e);
      BB.ekle(new T.BoxGeometry(0.08, 0.45, 0.3), MX(7.8, PLATO_Y + 0.23, z1 + 0.42), 0x3a2a1e);
      ENGEL.push({ x: 6.85, z: z1 + 0.42, r: 0.35 }, { x: 7.55, z: z1 + 0.42, r: 0.35 });
    })();
    var kapiGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb566, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.8 }));
    kapiGlow.position.set(10.0, PLATO_Y + 2.05, LOJ.z + LOJ.d / 2 + 0.32); kapiGlow.scale.setScalar(1.4); root.add(kapiGlow);

    /* ---------------- Kuru taş duvar (plato kenarı) + yol basamakları ---------------- */
    (function () {
      // kenar duvarı
      var R2 = rnd(77);
      for (var a = 0; a < TAU; a += 0.012) {
        // platoR = 0.965 olan nokta
        var dx = Math.cos(a), dz = Math.sin(a), lo = 0, hi = 30;
        for (var it = 0; it < 22; it++) { var mid = (lo + hi) / 2; if (platoR(PC.x + dx * mid * PC.rx / 15, PC.z + dz * mid * PC.rz / 15) < 0.965) lo = mid; else hi = mid; }
        var x = PC.x + dx * lo * PC.rx / 15, z = PC.z + dz * lo * PC.rz / 15;
        var q = yolQ(x, z); if (q.l < 1.9) continue;
        if (Math.hypot(x - KULE.x, z - KULE.z) < 3) continue;
        if (R2() < 0.3) continue; // aralıklı, yıkık duvar
        var h = 0.35 + R2() * 0.35;
        var duvarM = MX(x, araziH0(x, z) + h * 0.3, z, (R2() - 0.5) * 0.3, -a + R2() * 0.6, (R2() - 0.5) * 0.3, 0.32 + R2() * 0.15, h * 0.75, 0.28);
        if (!(x < -7.5 && (cizgiQ(BY, x, z).l < 1.9 || cizgiQ(BKOL, x, z).l < 1.9))) BB.ekle(kayaGeo((a * 100) | 0, 0, 0.22), duvarM, function (col, X, Y, Z) { var n = vn(X * 3, Z * 3 + Y); col.setRGB(0.34 + n * 0.12, 0.35 + n * 0.12, 0.33 + n * 0.11); }, { duz: true });
        a += 0.012 * (R2() * 2);
      }
      // kapı direkleri (yol başı)
      var p0 = yolNokta(YOL_S0 - 0.3);
      var nx = -p0.dz, nz = p0.dx;
      [-1, 1].forEach(function (s) {
        BT.ekle(new T.BoxGeometry(0.45, 1.1, 0.45), MX(p0.x + nx * s * 1.35, PLATO_Y + 0.5, p0.z + nz * s * 1.35, 0, Math.atan2(p0.dx, p0.dz), 0), 0xd0d0c8, { uvDunya: 0.8 });
        BB.ekle(new T.BoxGeometry(0.55, 0.1, 0.55), MX(p0.x + nx * s * 1.35, PLATO_Y + 1.1, p0.z + nz * s * 1.35, 0, Math.atan2(p0.dx, p0.dz), 0), 0x55574f);
      });
      // basamaklar
      for (var i = 1; i <= BAS_N; i++) {
        var sa = YOL_S0 + (i - 1) * BAS_TREAD, sb = (i === BAS_N) ? yolL + 0.25 : sa + BAS_TREAD;
        var sm = (sa + sb) / 2, p = yolNokta(sm), top = PLATO_Y - i * BAS_RISE;
        var len = sb - sa + 0.14, ry = Math.atan2(p.dx, p.dz);
        var r = rnd(i * 31);
        var basRenk = function (col, X, Y, Z, nx2, ny2) {
          var n = vn(X * 2.5, Z * 2.5); var b = ny2 > 0.5 ? 0.52 : 0.2;
          col.setRGB(b + n * 0.08, b + n * 0.08, b * 0.94 + n * 0.07);
        };
        if (i === BAS_N) {
          // Son basamak = iskele başı sahanlığı (ROTUS5 #1). Eskiden yol yönünde döndürülmüş bir kutuydu ve
          // iskelenin ilk tahtalarının ÜSTÜNE 0.25..0.47 m taşıyordu (aynı y = 2.2'de: z-çakışması, kirişlere gömülme).
          // Şimdi: arka kenarı yola dik (önceki basamağın altına 7 cm girer, diğerleri gibi), ön kenarı iskelenin
          // kıyı ucuna paralel ve tahtalardan 1 cm önde biten bir dörtgen prizma. Üst yüzey y = ISK.y = zemin().
          var pa0 = yolNokta(sa), bcx = pa0.x - pa0.dx * 0.07, bcz = pa0.z - pa0.dz * 0.07;
          var rx0 = pa0.dz * 0.975, rz0 = -pa0.dx * 0.975, ZF = ISK.z0 - 0.01;
          var kose = function (sg) { var x0 = bcx + rx0 * sg, z0 = bcz + rz0 * sg, k = (ZF - z0) / pa0.dz; return { bx: x0, bz: z0, fx: x0 + pa0.dx * k, fz: ZF }; };
          var KR = kose(1), KL = kose(-1);
          var sg = new T.BoxGeometry(1, 0.7, 1, 2, 1, 3), sp = sg.attributes.position;
          for (var vi = 0; vi < sp.count; vi++) {
            var u = sp.getX(vi) + 0.5, w = sp.getZ(vi) + 0.5; // u: sol->sağ, w: arka->ön
            var xb = KL.bx + (KR.bx - KL.bx) * u, zb = KL.bz + (KR.bz - KL.bz) * u, xf = KL.fx + (KR.fx - KL.fx) * u, zf = ZF;
            sp.setXYZ(vi, xb + (xf - xb) * w, top - 0.35 + sp.getY(vi), zb + (zf - zb) * w);
          }
          sg.computeVertexNormals();
          BB.ekle(sg, null, basRenk);
          BB.ekle(new T.BoxGeometry(1.9, 0.04, 0.08), MX(bcx + pa0.dx * 0.06, top + 0.005, bcz + pa0.dz * 0.06, 0, ry, 0), 0x8d8f87);
          p = yolNokta(sa + 0.3); // kenar taşları sahanlığın yokuş tarafında kalsın, iskeleye taşmasın
        } else {
          BB.ekle(new T.BoxGeometry(1.95, 0.7, len), MX(p.x, top - 0.35, p.z, 0, ry, 0), basRenk);
          // ön kenar (hafif açık çizgi okunurluk için)
          BB.ekle(new T.BoxGeometry(1.9, 0.04, 0.08), MX(p.x - p.dx * (len / 2 - 0.06), top + 0.005, p.z - p.dz * (len / 2 - 0.06), 0, ry, 0), 0x8d8f87);
        }
        // kenar taşları
        [-1, 1].forEach(function (s) {
          if (r() < 0.25) return;
          var nx = -p.dz * s, nz = p.dx * s, sz = 0.3 + r() * 0.25;
          BB.ekle(kayaGeo(i + s * 50, 0, 0.25), MX(p.x + nx * (1.2 + r() * 0.15), top + 0.02, p.z + nz * (1.2 + r() * 0.15), 0, r() * 3, 0, sz * 1.3, sz, sz), 0x4b4f4e, { duz: true });
        });
      }
      // ip korkuluk direkleri (deniz tarafı = yolun +x/batısına göre değişir; iki yan da kısmen)
      for (var s = YOL_S0 + 0.8; s < yolL - 0.6; s += 1.9) {
        var pp = yolNokta(s), qh = yolQH(s), nxx = pp.dz, nzz = -pp.dx; // sağ taraf
        BB.ekle(new T.BoxGeometry(0.1, 1.0, 0.1), MX(pp.x + nxx * 1.12, qh + 0.4, pp.z + nzz * 1.12), 0x3b2b1e);
      }
    })();
    // korkuluk ipi (tek çizgi geometrisi)
    (function () {
      var pts = [];
      var prev = null;
      for (var s = YOL_S0 + 0.8; s < yolL - 0.6; s += 1.9) {
        var pp = yolNokta(s), qh = yolQH(s), nxx = pp.dz, nzz = -pp.dx;
        var cur = new T.Vector3(pp.x + nxx * 1.12, qh + 0.86, pp.z + nzz * 1.12);
        if (prev) for (var k = 0; k < 6; k++) {
          var a = prev.clone().lerp(cur, k / 6), b = prev.clone().lerp(cur, (k + 1) / 6);
          a.y -= Math.sin(PI * k / 6) * 0.12; b.y -= Math.sin(PI * (k + 1) / 6) * 0.12;
          pts.push(a, b);
        }
        prev = cur;
      }
      var g = new T.BufferGeometry().setFromPoints(pts);
      root.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x8a7a5a })));
    })();

    /* ---------------- İskele ---------------- */
    (function () {
      var x = ISK.x, w = ISK.w, y = ISK.y, R3 = rnd(5);
      // tahtalar
      for (var z = ISK.z0; z < ISK.z1; z += 0.3) {
        var l = 0.75 + R3() * 0.3, ww = w + (R3() - 0.5) * 0.08;
        BB.ekle(new T.BoxGeometry(ww, 0.08, 0.26), MX(x + (R3() - 0.5) * 0.05, y - 0.04, z + 0.13, 0, (R3() - 0.5) * 0.02, 0), function (col, X, Y, Z, nx, ny) {
          var n = vn(X * 3, Z * 9); col.setRGB((0.36 + n * 0.08) * l, (0.29 + n * 0.06) * l, (0.22 + n * 0.05) * l); if (ny < 0.5) col.multiplyScalar(0.6);
        });
      }
      // kirişler
      [-0.9, 0, 0.9].forEach(function (o) { BB.ekle(new T.BoxGeometry(0.18, 0.22, ISK.z1 - ISK.z0), MX(x + o, y - 0.19, (ISK.z0 + ISK.z1) / 2), 0x2a2018); });
      // kazıklar + korkuluk dikmeleri
      var kz = [];
      for (z = ISK.z0 + 0.3; z <= ISK.z1 + 0.01; z += 2.35) kz.push(Math.min(z, ISK.z1 - 0.15));
      kz.forEach(function (z, i) {
        [-1, 1].forEach(function (s) {
          var px = x + s * (w / 2 + 0.06);
          var inGap = s > 0 && z > GAP.z0 - 0.15 && z < GAP.z1 + 0.15;
          var topY = inGap ? y - 0.02 : y + 1.05;
          BB.ekle(new T.CylinderGeometry(0.11, 0.13, topY + 3.5, 7), MX(px, (topY - 3.5) / 2, z), function (col, X, Y) { var wet = sstep(0.8, -0.5, Y); col.setRGB(0.24 - wet * 0.1, 0.2 - wet * 0.07, 0.16 - wet * 0.05); });
          if (i > 0 && i % 2 === 0) BB.ekle(new T.BoxGeometry(0.06, 0.06, 2.0), MX(px, y - 1.2, z - 1.17, 0.9, 0, 0), 0x211a14); // çapraz bağ
        });
      });
      // korkuluklar (+x tarafında iniş boşluğu)
      [-1, 1].forEach(function (s) {
        var px = x + s * (w / 2 + 0.06);
        var seg = s > 0 ? [[ISK.z0 + 0.3, GAP.z0 - 0.4], [GAP.z1 + 0.6, ISK.z1 - 0.15]] : [[ISK.z0 + 0.3, ISK.z1 - 0.15]];
        // +x tarafında GAP öncesi son kazık: korkuluğu en yakın kazığa kadar uzat
        seg.forEach(function (sg) {
          var a = sg[0], b = sg[1];
          if (s > 0) { // kazıklara hizala
            var pa = kz.filter(function (zz) { return zz >= a - 0.01 && zz <= b + 2.35; });
            if (sg === seg[0]) { var lastBefore = kz.filter(function (zz) { return zz < GAP.z0 - 0.15; }); b = lastBefore[lastBefore.length - 1]; }
            else { var firstAfter = kz.filter(function (zz) { return zz > GAP.z1 + 0.15; }); a = firstAfter[0]; }
          }
          if (!(b > a)) return;
          [0.55, 1.0].forEach(function (hh) { BB.ekle(new T.BoxGeometry(0.07, 0.08, b - a), MX(px, y + hh, (a + b) / 2), 0x3a2c20); });
        });
      });
      // baba + halat
      var bx = BABA.x, bz = BABA.z;
      BB.ekle(new T.CylinderGeometry(0.17, 0.2, 0.5, 12), MX(bx, y + 0.25, bz), 0x1a1c1d);
      BB.ekle(new T.CylinderGeometry(0.25, 0.22, 0.09, 12), MX(bx, y + 0.53, bz), 0x1a1c1d);
      for (var i = 0; i < 5; i++) BB.ekle(new T.TorusGeometry(0.29 + (i % 2) * 0.015, 0.045, 5, 18), MX(bx, y + 0.05 + i * 0.075, bz, PI / 2, 0, i * 0.7), 0xb8a77f);
      BB.ekle(new T.TorusGeometry(0.22, 0.04, 5, 14), MX(bx - 0.4, y + 0.04, bz - 0.25, PI / 2, 0, 0), 0xa8976f);
      // iskele ucunda küçük fener direği (ışıksız, yalnız parıltı)
      BB.ekle(new T.BoxGeometry(0.12, 1.8, 0.12), MX(x - 1.15, y + 0.9, ISK.z1 - 0.3), 0x2a2018);
      BI.ekle(new T.CylinderGeometry(0.09, 0.11, 0.25, 8), MX(x - 1.15, y + 1.95, ISK.z1 - 0.3), 0xffc878);
      BB.ekle(new T.BoxGeometry(0.26, 0.05, 0.26), MX(x - 1.15, y + 2.1, ISK.z1 - 0.3), 0x151515);
      // iniş basamak taşları (+x, düz kayaya)
      // Basamak blokları: üst yüzey zemin() ile birebir (x0..x1, GAP.z0..GAP.z1, y). Yan yüzler denize iner.
      var gz0 = GAP.z0, gz1 = GAP.z1, gzc = (gz0 + gz1) / 2, gzw = gz1 - gz0;
      INIS.forEach(function (b, i) {
        var x0 = i === 0 ? 5.27 : b.x0, top = i === 0 ? b.y - 0.012 : b.y; // sahanlık: tahtalarla aynı düzlemde z-çakışması olmasın
        var alt = -0.7, w = b.x1 - x0;
        BT.ekle(new T.BoxGeometry(w, top - alt, gzw, 2, 4, 3), MX(x0 + w / 2, (top + alt) / 2, gzc), function (col, X, Y, Z, nx, ny) {
          var n = vn(X * 5.1 + i * 3, Z * 4.3 + Y * 2.0), wet = sstep(1.0, 0.1, Y);
          var b0 = ny > 0.5 ? 0.62 : 0.42;
          col.setRGB(b0 + n * 0.1 - wet * 0.2, b0 + n * 0.1 - wet * 0.18, b0 * 0.97 + n * 0.09 - wet * 0.14);
        }, { uvDunya: 0.5 });
        // basamak burnu: açık renk şerit (ön kenar okunsun), yüzeyden 4 mm yukarıda, kenarı aşmaz
        if (i > 0) BB.ekle(new T.BoxGeometry(0.05, 0.008, gzw - 0.04), MX(b.x1 - 0.025, top + 0.004, gzc), 0x8a8d86);
        // altta destek kayaları (üst yüzeyin 10 cm altında kalır)
        // (yalnız iskele tarafındaki iki basamakta; düz kayanın yürünebilir üstüne taşmaz)
        if (i === 1 || i === 2) BB.ekle(kayaGeo(91 + i, 1, 0.12), MX(x0 + w / 2, 0.05, gzc + (i % 2 ? 0.45 : -0.45), 0, i * 0.9, 0, 0.3, 0.5, 0.4), 0x3f4344, { duz: true });
      });
      // demir merdiven tutamağı
      BB.ekle(new T.TorusGeometry(0.18, 0.025, 4, 10, PI), MX(5.3, y + 0.02, 30.45, 0, PI / 2, 0), 0x202224);
      // Demir el merdiveni (ROTUS5 #2): oyun inisUst -> inisAlt boyunca 'tirman' oynatıyor; merdiven tam bu
      // doğrultuda, eğimi de aynı (1.1 m yatay / 1.5 m düşey, düşeyden ≈ 36°). Taş basamakların burunlarına oturur
      // (raylar yol çizgisinin 0.13 m üstünde/dışında: burunlar en fazla 0.12 m çıkıntılı), tepesi iskele yanındaki
      // taş sahanlığa iki lamayla bağlı, oradan iki düşey tutamak yükselir; ayağı düz kayada. zemin() değişmez.
      (function () {
        var M = INIS_MERDIVEN, d = M.d, n = M.n, zc = M.z;
        var demir = function (col, X, Y, Z, nx, ny) { var k = 0.8 + 0.4 * vn(X * 7 + Z * 3, Y * 9); col.setRGB(0.36 * k, 0.26 * k, 0.2 * k); if (ny > 0.5) col.multiplyScalar(1.25); };
        var rz = Math.atan2(d.x, -d.y); // z çevresinde: kutunun +y ekseni = -d (yukarı-geri), +x ekseni = n
        [-1, 1].forEach(function (sg) {
          var z = zc + sg * M.yari;
          // ray: ust ve alt uçlar arası, ray merkezi = yüzey çizgisi - n*0.03
          var ax = M.ust.x - n.x * 0.03, ay = M.ust.y - n.y * 0.03, bx = M.alt.x - n.x * 0.03, by = M.alt.y - n.y * 0.03;
          var L = Math.hypot(bx - ax, by - ay) + 0.06;
          BB.ekle(new T.BoxGeometry(0.06, L, 0.045), MX((ax + bx) / 2, (ay + by) / 2, z, 0, 0, rz), demir);
          // tepe: düşey tutamak (sahanlığın dış kenarından 0.95 m yukarı) + üstte içe kıvrık kısa parça
          var tx = M.ust.x - n.x * 0.03 + 0.005, tyb = M.ust.y - 0.05;
          BB.ekle(new T.BoxGeometry(0.045, 0.95, 0.045), MX(tx, tyb + 0.475, z), demir);
          BB.ekle(new T.BoxGeometry(0.2, 0.045, 0.045), MX(tx - 0.08, tyb + 0.95, z), demir);
          // taşa bağlantı lamaları (sahanlık yüzüne) ve ayakta küçük taban pabucu
          BB.ekle(new T.BoxGeometry(0.2, 0.012, 0.07), MX(5.38, ISK.y - 0.006, z), 0x2a2420);
          BB.ekle(new T.BoxGeometry(0.12, 0.03, 0.09), MX(M.alt.x - n.x * 0.03 + 0.03, M.alt.y - n.y * 0.03 - 0.01, z), 0x2a2420);
        });
        // basamak çubukları
        M.basamaklar.forEach(function (b) {
          BB.ekle(new T.CylinderGeometry(0.019, 0.019, 2 * M.yari + 0.02, 6), MX(b.x - n.x * 0.012, b.y - n.y * 0.012, zc, PI / 2, 0, 0), demir);
        });
      })();
    })();
    var iskeleGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb566, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.7 }));
    iskeleGlow.position.set(ISK.x - 1.15, ISK.y + 1.95, ISK.z1 - 0.3); iskeleGlow.scale.setScalar(1.6); root.add(iskeleGlow);
    ENGEL.push({ x: ISK.x - 1.15, z: ISK.z1 - 0.3, r: 0.2 });

    /* ---------------- Düz kaya, siyah kaya ---------------- */
    (function () {
      // düz kaya
      var P = [], NA = 28, rings = [[0.0, 0], [0.55, 0], [0.9, -0.0], [1.0, -0.14], [1.08, -0.6], [1.2, -1.4], [1.35, -2.8]];
      function pt(a, k) {
        var r = duzR(a) * rings[k][0], x = DUZ.x + Math.cos(a) * r, z = DUZ.z + Math.sin(a) * r;
        var y;
        if (k <= 2) { var h = duzUst(x * 0.999 + DUZ.x * 0.001, z * 0.999 + DUZ.z * 0.001); y = (h === null ? DUZ.y + 0.05 : h) - 0.02; }
        else y = DUZ.y + 0.05 + rings[k][1] + (vn(a * 3, k * 2.1) - 0.5) * 0.25;
        if (k >= 3) { var j = (vn(a * 4.1 + k, k) - 0.5) * 0.3; x += Math.cos(a) * j; z += Math.sin(a) * j; }
        return [x, y, z];
      }
      var G = [];
      for (var i = 0; i < NA; i++) {
        var a0 = i / NA * TAU, a1 = (i + 1) / NA * TAU;
        for (var k = 0; k < rings.length - 1; k++) {
          var p00 = pt(a0, k), p01 = pt(a1, k), p10 = pt(a0, k + 1), p11 = pt(a1, k + 1);
          if (k === 0) G.push(p00, p11, p10);
          else G.push(p00, p11, p10, p00, p01, p11);
        }
      }
      var arr = []; G.forEach(function (p) { arr.push(p[0], p[1], p[2]); });
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(arr, 3)); g.computeVertexNormals();
      // sarma yönü: yukarı bakan normaller
      BK.ekle(g, null, function (col, X, Y, Z, nx, ny) { var n = vn(X * 2.2, Z * 2.2); var top = ny > 0.85 ? 1 : 0; col.setRGB(0.27 + n * 0.08 + top * 0.1, 0.29 + n * 0.08 + top * 0.1, 0.3 + n * 0.08 + top * 0.09); if (Y < 0.3) col.multiplyScalar(0.6); }, { duz: true });
      // siyah kaya: belirgin katmanlı (strata: çıkıntılı ince sert damarlar + oyuk yumuşak katmanlar), ıslak ama camgöbeği parlamayan
      function yumusakNormal(g) { // aynı konumdaki köşelerin normallerini birleştir (yassı yüz pırıltısını kaldırır)
        var p = g.attributes.position, n = new Float32Array(p.count * 3), harita = {}, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
        function key(i) { return Math.round(p.getX(i) * 1000) + '_' + Math.round(p.getY(i) * 1000) + '_' + Math.round(p.getZ(i) * 1000); }
        for (var i = 0; i < p.count; i += 3) {
          a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
          e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
          for (var k = 0; k < 3; k++) { var h = key(i + k), v = harita[h] || (harita[h] = [0, 0, 0]); v[0] += e1.x; v[1] += e1.y; v[2] += e1.z; }
        }
        for (i = 0; i < p.count; i++) { var v2 = harita[key(i)], l = Math.hypot(v2[0], v2[1], v2[2]) || 1; n[i * 3] = v2[0] / l; n[i * 3 + 1] = v2[1] / l; n[i * 3 + 2] = v2[2] / l; }
        g.setAttribute('normal', new T.BufferAttribute(n, 3));
        return g;
      }
      function strataGeo(seed, det, egim) {
        var g = new T.IcosahedronGeometry(1, det), p = g.attributes.position, v = new T.Vector3();
        for (var i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          var L = (v.y + 1) * 4.2 + v.x * egim * 0.6 + v.z * 0.2, li = Math.floor(L), f = L - li;
          var k = 1 + (fbm(v.x * 1.4 + seed, v.z * 1.4 + v.y * 0.8 - seed, 3) - 0.5) * 0.36;
          // her katman: üstte çıkıntılı sert damar, altında içe oyulmuş yumuşak kısım
          k *= 1 + 0.07 * (1 - sstep(0.0, 0.25, f)) - 0.09 * sstep(0.3, 0.85, f) * (1 - sstep(0.85, 1.0, f)) + 0.05 * (hash2(li, seed) - 0.5);
          var y = v.y;
          if (y > 0) y *= 1 + 0.4 * Math.max(0, 0.6 - Math.abs(v.x + 0.25) - Math.abs(v.z) * 0.6); // sırt
          v.set(v.x * k, Math.max(y * k, -0.55), v.z * k);
          p.setXYZ(i, v.x, v.y, v.z);
        }
        return yumusakNormal(g);
      }
      function siyahRenk(col, X, Y, Z, nx, ny) { // doku katmanları taşır; renk = koyuluk + ıslaklık
        var n = vn(X * 1.7, Z * 1.7 + Y), b = 0.3 + n * 0.08;
        if (ny > 0.75) b *= 1.12;
        b *= 0.62 + 0.38 * sstep(-0.1, 0.9, Y);              // su çizgisine doğru koyu, ıslak
        col.setRGB(b, b * 0.99, b * 0.97);
      }
      var sOpt = { uvDunya: 0.3, uvY: true };
      BS.ekle(strataGeo(44, 3, 0.7), MX(SIYAH.x, -0.4, SIYAH.z, 0.08, 0.8, -0.06, 1.9, 1.5, 1.7), siyahRenk, sOpt);
      BS.ekle(strataGeo(45, 3, 0.5), MX(SIYAH.x + 1.55, -0.62, SIYAH.z + 0.95, 0, 0.3, 0.1, 1.45, 1.35, 1.25), siyahRenk, sOpt);
      BS.ekle(strataGeo(46, 2, 0.9), MX(SIYAH.x - 0.95, -0.72, SIYAH.z + 1.45, 0, 1.3, 0, 1.15, 1.1, 1.0), siyahRenk, sOpt);
      BS.ekle(strataGeo(47, 2, 0.6), MX(SIYAH.x - 1.6, -0.5, SIYAH.z - 0.6, 0, 2.0, 0, 0.6, 0.65, 0.55), siyahRenk, sOpt);
    })();

    /* birleştirilmiş statik meshler */
    var mB = BB.mesh(matVC); mB.name = 'statik'; root.add(mB);
    var mT = BT.mesh(matTas); mT.name = 'tas'; root.add(mT);
    var mI = BI.mesh(matIsik); mI.name = 'isiklar'; root.add(mI);
    var mK = BK.mesh(matKaya); mK.name = 'kayalarB'; root.add(mK);
    // ıslak parlaklık: geniş, nötr-sıcak yansıma (camgöbeği pırıltı yok; yumuşak normaller)
    var mS = BS.mesh(new T.MeshPhongMaterial({ vertexColors: true, map: strataDoku(), shininess: 16, specular: 0x3a3632 })); mS.name = 'siyahKaya'; root.add(mS);
    var mR = BR.mesh(matKiremit); mR.name = 'cati'; root.add(mR);
    var fenerCamMat = new T.MeshBasicMaterial({ vertexColors: true }); var fenerCam = fenerCamB.mesh(fenerCamMat); fenerCam.name = 'fenerCam'; kuleG.add(fenerCam);

    /* ---------------- Çimen (InstancedMesh, rüzgârda salınır) ---------------- */
    var cimenU = { value: 0 }, cimenYatU = { value: 0 };
    (function () {
      var g = new T.BufferGeometry(), P = [];
      for (var b = 0; b < 5; b++) {
        var a = b / 5 * PI + 0.3, cx = Math.cos(a) * 0.12, cz = Math.sin(a) * 0.12, tx = cx * 1.9, tz = cz * 1.9;
        P.push(-cz * 0.25, 0, cx * 0.25, cz * 0.25, 0, -cx * 0.25, tx, 0.42 + (b % 2) * 0.12, tz);
      }
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
      var mat = new T.MeshLambertMaterial({ color: 0xffffff, side: T.DoubleSide });
      mat.onBeforeCompile = function (sh) {
        sh.uniforms.uZ = cimenU; sh.uniforms.uYat = cimenYatU;
        sh.vertexShader = 'uniform float uZ; uniform float uYat;\n' + sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vec4 wp0=instanceMatrix*vec4(0.,0.,0.,1.); float sw=sin(uZ*2.3+wp0.x*0.7+wp0.z*0.5)*0.5+0.6; transformed.x-=position.y*0.35*sw*(1.0-0.6*uYat); transformed.z-=position.y*0.45*sw*(1.0-0.6*uYat); if(uYat>0.0){ vec3 bw=vec3(0.85,0.0,0.52); float bx=dot(normalize(instanceMatrix[0].xyz),bw), bz=dot(normalize(instanceMatrix[2].xyz),bw); float yat=position.y*uYat*(0.95+0.25*sw); transformed.x+=yat*bx; transformed.z+=yat*bz; transformed.y*=1.0-uYat*0.5; }');
      };
      var N = 900, im = new T.InstancedMesh(g, mat, N), R4 = rnd(9), n = 0, col = new T.Color();
      for (var k = 0; k < 6000 && n < N; k++) {
        var x = -12 + R4() * 30, z = -14 + R4() * 21;
        var h = zemin0(x, z); if (h === null || h < PLATO_Y - 0.2) continue;
        if (Math.hypot((x - 9) * 0.55, z - 3.2) < 3.6 || Math.hypot(x - 2.3, z - 0.2) < 3.0) continue;
        if (yolQ(x, z).l < 1.0) continue;
        var cl = vn(x * 0.4, z * 0.4); if (cl < 0.35 && R4() < 0.7) continue;
        im.setMatrixAt(n, MX(x, h - 0.03, z, 0, R4() * TAU, 0, 0.8 + R4() * 0.9));
        col.setRGB(0.17 + R4() * 0.07, 0.22 + R4() * 0.07, 0.11 + R4() * 0.03); im.setColorAt(n, col); n++;
      }
      // yamaç ceplerinde de biraz
      im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.name = 'cimen'; root.add(im);
    })();

    /* ---------------- Kıyı/köpük mesafe haritası ---------------- */
    var MAP = { x0: -42, z0: -34, S: 90, N: 256 };
    var mesafeTex = (function () {
      var N = MAP.N, land = new Float32Array(N * N), cell = MAP.S / N;
      var kalin = [];
      kayaListe.forEach(function (L) { L.forEach(function (o) { if (o.y + o.sy > -0.3) kalin.push(o); }); });
      for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
        var x = MAP.x0 + (i + 0.5) * cell, z = MAP.z0 + (j + 0.5) * cell, L = araziH(x, z) > -0.15;
        if (!L) { var dx = x - DUZ.x, dz = z - DUZ.z; if (Math.hypot(dx, dz) < duzR(Math.atan2(dz, dx)) * 1.06) L = true; }
        if (!L && Math.hypot((x - SIYAH.x) / 2.0, (z - SIYAH.z) / 1.8) < 1.0) L = true;
        if (!L && Math.hypot((x - SIYAH.x - 1.5) / 1.4, (z - SIYAH.z - 0.9) / 1.2) < 1.0) L = true;
        if (!L && Math.hypot((x - SIYAH.x + 0.9) / 1.1, (z - SIYAH.z - 1.4) / 0.9) < 1.0) L = true;
        if (!L) for (var k = 0; k < kalin.length; k++) { var o = kalin[k]; var ex = (x - o.x) / o.sx, ez = (z - o.z) / o.sz; if (ex * ex + ez * ez < 0.8) { L = true; break; } }
        if (!L) for (var be = 0; be < BATI_KAYA_EK.length; be++) { var bk = BATI_KAYA_EK[be]; if (Math.hypot(x - bk[0], z - bk[1]) < bk[2] * 0.85) { L = true; break; } }
        if (!L && Math.abs(x - ISK.x) < 1.45 && z > ISK.z0 && z < ISK.z1) { // kazıklar etrafında
          var zz = (z - ISK.z0 - 0.3) % 2.35; if (Math.abs(Math.abs(x - ISK.x) - 1.31) < 0.25 && (zz < 0.25 || zz > 2.1)) L = true;
        }
        land[j * N + i] = L ? 0 : 1e9;
      }
      // chamfer mesafe dönüşümü
      var d1 = cell, d2 = cell * 1.414;
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
        var v = land[j * N + i];
        if (i > 0) v = Math.min(v, land[j * N + i - 1] + d1);
        if (j > 0) { v = Math.min(v, land[(j - 1) * N + i] + d1); if (i > 0) v = Math.min(v, land[(j - 1) * N + i - 1] + d2); if (i < N - 1) v = Math.min(v, land[(j - 1) * N + i + 1] + d2); }
        land[j * N + i] = v;
      }
      for (j = N - 1; j >= 0; j--) for (i = N - 1; i >= 0; i--) {
        v = land[j * N + i];
        if (i < N - 1) v = Math.min(v, land[j * N + i + 1] + d1);
        if (j < N - 1) { v = Math.min(v, land[(j + 1) * N + i] + d1); if (i < N - 1) v = Math.min(v, land[(j + 1) * N + i + 1] + d2); if (i > 0) v = Math.min(v, land[(j + 1) * N + i - 1] + d2); }
        land[j * N + i] = v;
      }
      var data = new Uint8Array(N * N * 4);
      for (i = 0; i < N * N; i++) { var dd = Math.min(land[i], 12) / 12 * 255; data[i * 4] = dd; data[i * 4 + 1] = dd; data[i * 4 + 2] = dd; data[i * 4 + 3] = 255; }
      var t = new T.DataTexture(data, N, N, T.RGBAFormat);
      t.magFilter = T.LinearFilter; t.minFilter = T.LinearFilter; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.needsUpdate = true;
      return t;
    })();

    /* ---------------- Deniz ---------------- */
    var denizU = {
      uT: { value: 0 }, uGenlik: { value: 1 }, uKab: { value: 0 }, uKabC: { value: new T.Vector3(KABARMA_C.x, KABARMA_C.z, KABARMA_C.s) },
      uDevF: { value: -100 }, uDevA: { value: 0 }, uDevD: { value: DEV_D.clone() }, uDevO: { value: new T.Vector2(DUZ.x, DUZ.z) },
      uMesafe: { value: mesafeTex }, uMap: { value: new T.Vector3(MAP.x0, MAP.z0, MAP.S) }, uGur: { value: gTex },
      uSisR: { value: new T.Color() }, uSisD: { value: 0.0125 }, uSimsek: { value: 0 },
      uLamba: { value: lambaPos.clone() }, uSpotD: { value: new T.Vector3(1, 0, 0) }, uSpotCos: { value: Math.cos(0.36) },
      uKopuk: { value: 0 }, uDevKopuk: { value: 0 }, uAyD: { value: new T.Vector3(-30, 50, 40).normalize() }, uKam: { value: new T.Vector3() },
      uSpotG: { value: 1 }, uSafak: { value: 0 }
    };
    var denizMat = new T.ShaderMaterial({
      uniforms: denizU,
      vertexShader: [
        GLSL_ORTAK,
        'varying vec3 vW; varying vec2 vG; varying float vH;',
        'void main(){ vec4 w=modelMatrix*vec4(position,1.0); vec2 g; float h=toplamH(w.xz,g); w.y=h; vW=w.xyz; vG=g; vH=h; gl_Position=projectionMatrix*viewMatrix*w; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uT; uniform sampler2D uMesafe; uniform vec3 uMap; uniform sampler2D uGur; uniform vec3 uSisR; uniform float uSisD; uniform float uSimsek;',
        'uniform vec3 uLamba; uniform vec3 uSpotD; uniform float uSpotCos; uniform float uKopuk; uniform float uDevKopuk; uniform vec3 uAyD; uniform vec3 uKam; uniform float uKab; uniform vec3 uKabC; uniform float uSpotG; uniform float uSafak;',
        'varying vec3 vW; varying vec2 vG; varying float vH;',
        'void main(){',
        ' vec2 p=vW.xz;',
        ' vec2 g1=texture2D(uGur,p*0.045+vec2(uT*0.011,uT*0.018)).rg-0.5; vec2 g2=texture2D(uGur,p*0.11-vec2(uT*0.02,uT*0.007)).gb-0.5;',
        ' vec3 n=normalize(vec3(-vG.x-(g1.x+g2.x)*0.55, 1.0, -vG.y-(g1.y+g2.y)*0.55));',
        ' vec3 V=normalize(uKam-vW); float dist=length(uKam-vW);',
        ' float fres=pow(1.0-max(dot(n,V),0.0),4.0)*0.85+0.04;',
        ' vec3 derin=mix(vec3(0.018,0.075,0.085),vec3(0.16,0.2,0.25),uSafak); vec3 sig=mix(vec3(0.05,0.19,0.2),vec3(0.3,0.36,0.42),uSafak);',
        ' vec3 col=mix(derin,sig,clamp(vH*0.7+0.35,0.0,1.0)*0.6+0.15);',
        ' vec3 gok=mix(vec3(0.13,0.26,0.28),vec3(0.66,0.6,0.64),uSafak)*(1.0+uSimsek*3.0);',
        ' col=mix(col,gok,fres);',
        ' vec3 Ld=normalize(uAyD); vec3 H=normalize(Ld+V); col+=vec3(0.35,0.5,0.52)*pow(max(dot(n,H),0.0),90.0)*0.5;',
        // fener spot ışığı (analitik)
        ' vec3 Lv=vW-uLamba; float ld=length(Lv); float sc=dot(Lv/ld,uSpotD); float sp=smoothstep(uSpotCos-0.06,uSpotCos+0.05,sc)*clamp(1.0-ld/95.0,0.0,1.0)*uSpotG;',
        ' vec3 Hs=normalize(-Lv/ld+V); col+=vec3(1.0,0.72,0.38)*sp*(0.10+pow(max(dot(n,Hs),0.0),40.0)*1.6);',
        // köpük
        ' vec2 mu=(p-uMap.xy)/uMap.z; float md=texture2D(uMesafe,mu).r*12.0; if(mu.x<0.0||mu.y<0.0||mu.x>1.0||mu.y>1.0) md=12.0;',
        ' float fA=texture2D(uGur,p*0.13+vec2(uT*0.012,uT*0.04)).r; float fB=texture2D(uGur,p*0.31-vec2(uT*0.035,uT*0.012)).g; float fC=texture2D(uGur,p*0.047+vec2(0.0,uT*0.01)).b;',
        ' float fD=texture2D(uGur,p*0.071-vec2(uT*0.006,-uT*0.017)).r; float lace=(1.0-smoothstep(0.0,0.045,abs(fA*0.8+fB*0.45-0.62)))*smoothstep(0.36,0.58,fD);',
        ' float yama=smoothstep(0.63,0.69,fA*0.55+fB*0.55);',
        ' float desen=max(lace*0.85,yama);',
        ' float band=0.5+0.5*sin(md*1.7+uT*2.2+fC*13.0+fD*9.0); band*=0.55+0.45*fD;',
        ' float kiyi=(1.0-smoothstep(0.0,2.2+uKopuk*1.8+fD*1.2,md))*(0.4+0.6*band);',
        ' float kabF=exp(-dot(p-uKabC.xy,p-uKabC.xy)/(2.0*7.0*7.0));',
        ' kiyi=clamp(kiyi*(1.0+uKab*kabF*1.2),0.0,1.0);',
        ' float kop=kiyi*desen + (1.0-smoothstep(0.0,0.35+uKab*kabF*0.8+fB*0.5,md))*0.8;',
        ' kop+=kiyi*kiyi*0.18*fA;',
        ' float tepe=smoothstep(0.35,0.75,vH*0.75+fC*0.7-0.2)*desen*smoothstep(0.35,0.6,fC);',
        ' kop=max(kop,tepe*0.75);',
        ' kop=max(kop,uDevKopuk*exp(-dot(p-vec2(7.6,30.8),p-vec2(7.6,30.8))/70.0)*max(desen,0.35));',
        ' kop=clamp(kop,0.0,1.0);',
        ' vec3 kopR=mix(vec3(0.55,0.68,0.68),vec3(0.82,0.8,0.82),uSafak)*(0.75+0.25*n.y)+sp*vec3(0.6,0.45,0.25);',
        ' col=mix(col,kopR*(1.0+uSimsek*1.5),kop*0.9);',
        ' col+=uSimsek*vec3(0.08,0.12,0.14);',
        ' float f=1.0-exp(-uSisD*uSisD*dist*dist);',
        ' gl_FragColor=vec4(mix(col,uSisR,f),1.0);',
        '}'
      ].join('\n')
    });
    (function () {
      var N = 150, CX = 7, CZ = 27, A = 33, B = 560; // en sık ızgara (~0.44 m) iniş/düz kaya/siyah kaya çevresinde
      function m(u) { var a = Math.abs(u); return Math.sign(u) * (A * a + B * Math.pow(a, 4)); }
      var P = new Float32Array((N + 1) * (N + 1) * 3), I = [];
      for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++) {
        var k = (j * (N + 1) + i) * 3; P[k] = CX + m(i / N * 2 - 1); P[k + 1] = 0; P[k + 2] = CZ + m(j / N * 2 - 1);
      }
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) { var a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; I.push(a, c, b, b, c, d); }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(I);
      g.boundingSphere = new T.Sphere(new T.Vector3(CX, 0, CZ), 800);
      var deniz = new T.Mesh(g, denizMat); deniz.name = 'deniz'; deniz.frustumCulled = false; root.add(deniz);
    })();

    /* ---------------- Gökyüzü ---------------- */
    var gokU = { uT: { value: 0 }, uGur: { value: gTex }, uSimsek: { value: 0 }, uUfuk: { value: new T.Color() }, uRuz: { value: 1 }, uHuzme: { value: new T.Vector3(1, 0, 0) }, uHuzmeG: { value: 1 }, uSafak: { value: 0 } };
    var gokR = Math.min(camera.far ? camera.far * 0.9 : 500, 500);
    var gok = new T.Mesh(new T.SphereGeometry(gokR, 32, 16), new T.ShaderMaterial({
      uniforms: gokU, side: T.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position=p.xyww; }',
      fragmentShader: [
        'uniform float uT; uniform sampler2D uGur; uniform float uSimsek; uniform vec3 uUfuk; uniform float uRuz; uniform vec3 uHuzme; uniform float uHuzmeG; uniform float uSafak; varying vec3 vD;',
        'void main(){ vec3 d=normalize(vD); float y=max(d.y,0.0);',
        ' vec3 zenit=vec3(0.025,0.07,0.08); vec3 col=mix(uUfuk,zenit,pow(smoothstep(0.0,0.75,y),0.7));',
        ' vec2 uv=d.xz/(d.y+0.16);',
        ' float c1=texture2D(uGur,uv*0.22+vec2(uT*0.0045,uT*0.006)*uRuz).r;',
        ' float c2=texture2D(uGur,uv*0.55+vec2(uT*0.011,uT*0.008)*uRuz).g;',
        ' float c3=texture2D(uGur,uv*1.3+vec2(uT*0.02,-uT*0.004)*uRuz).b;',
        ' float c=c1*0.6+c2*0.3+c3*0.15;',
        ' float bulut=smoothstep(0.38,0.7,c);',
        ' float kenar=smoothstep(0.45,0.62,c)-smoothstep(0.62,0.85,c);',
        ' vec3 bR=vec3(0.04,0.085,0.095); vec3 aR=vec3(0.16,0.27,0.28);',
        ' vec3 cl=mix(aR,bR,bulut)+kenar*vec3(0.05,0.08,0.08);',
        ' float h=smoothstep(-0.02,0.35,d.y);',
        ' col=mix(col,cl,0.85*h);',
        // ufukta açıklık bandı (referanstaki gibi)
        ' float band=exp(-pow((d.y-0.04)/0.05,2.0))*smoothstep(0.3,0.9,c2)*0.5; col+=vec3(0.12,0.17,0.16)*band;',
        // ay ışıltısı
        ' vec3 ayd=normalize(vec3(-0.45,0.42,0.6)); float ag=pow(max(dot(d,ayd),0.0),24.0); col+=vec3(0.18,0.27,0.27)*ag*(1.0-bulut*0.65);',
        ' float hz=pow(max(dot(d,normalize(uHuzme)),0.0),40.0)*uHuzmeG; col+=vec3(0.25,0.17,0.08)*hz*(0.4+0.6*(1.0-bulut))*(1.0-uSafak);',
        ' col+=uSimsek*(vec3(0.45,0.55,0.62)*(0.5+bulut*1.1));',
        ' if (uSafak > 0.0) {',
        '   vec3 sZ=vec3(0.34,0.39,0.48); vec3 sB=vec3(0.9,0.68,0.62); vec3 sG=normalize(vec3(1.0,0.06,0.25));',
        '   float gun=pow(max(dot(d,sG),0.0),6.0); vec3 band=mix(sB*0.92,vec3(1.0,0.8,0.66),gun);',
        '   vec3 sc=mix(band,sZ,smoothstep(0.0,0.42,d.y));',
        '   vec3 bl=mix(vec3(0.6,0.58,0.64),vec3(0.82,0.66,0.66),smoothstep(0.25,0.0,d.y)*0.8+gun*0.4);',
        '   sc=mix(sc,bl,0.7*bulut*smoothstep(-0.02,0.2,d.y));',
        '   col=mix(col,sc,uSafak); }',
        ' col=mix(uUfuk,col,smoothstep(-0.05,0.06,d.y));',
        ' gl_FragColor=vec4(col,1.0); }'
      ].join('\n')
    }));
    gok.renderOrder = -1000; gok.frustumCulled = false; gok.name = 'gok'; root.add(gok);

    /* ---------------- Yağmur ---------------- */
    var yagU = { uKam: { value: new T.Vector3() }, uT: { value: 0 }, uHiz: { value: new T.Vector3(3, -16, 2) }, uKutu: { value: new T.Vector3(34, 22, 34) }, uSisR: { value: new T.Color() }, uSisD: { value: 0.0125 }, uSimsek: { value: 0 }, uYog: { value: 0 } };
    (function () {
      var N = 2200, P = new Float32Array(N * 6), E = new Float32Array(N * 2), R5 = rnd(3);
      for (var i = 0; i < N; i++) {
        var x = R5() * 34, y = R5() * 22, z = R5() * 34, s = 0.8 + R5() * 0.4;
        P.set([x, y, z, x, y, z], i * 6); E[i * 2] = 0; E[i * 2 + 1] = s;
      }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aE', new T.BufferAttribute(E, 1));
      var mat = new T.ShaderMaterial({
        uniforms: yagU, transparent: true, depthWrite: false,
        vertexShader: [
          'uniform vec3 uKam; uniform float uT; uniform vec3 uHiz; uniform vec3 uKutu; uniform float uSisD; attribute float aE; varying float vA; varying float vF;',
          'void main(){ vec3 p=position+uHiz*uT*(0.85+0.3*fract(position.x*7.13));',
          ' p=mod(p-uKam+uKutu*0.5,uKutu)-uKutu*0.5+uKam;',
          ' p-=uHiz*0.045*aE; vA=1.0-aE*0.7;',
          ' vec4 mv=viewMatrix*vec4(p,1.0); float d=length(mv.xyz); vF=1.0-exp(-uSisD*uSisD*d*d*0.6); vA*=smoothstep(0.5,3.0,d)*(1.0-smoothstep(10.0,17.0,d));',
          ' gl_Position=projectionMatrix*mv; }'
        ].join('\n'),
        fragmentShader: 'uniform vec3 uSisR; uniform float uSimsek; uniform float uYog; varying float vA; varying float vF; void main(){ vec3 c=mix(vec3(0.62,0.74,0.76)*(1.0+uSimsek*2.0),uSisR,vF*0.6); gl_FragColor=vec4(c,0.32*vA*(1.0+uYog*0.6)); }'
      });
      var y = new T.LineSegments(g, mat); y.frustumCulled = false; y.name = 'yagmur'; y.renderOrder = 10; root.add(y);
    })();

    /* ---------------- Serpinti parçacıkları ---------------- */
    var SP_N = 950;
    var sp = { pos: new Float32Array(SP_N * 3), vel: new Float32Array(SP_N * 3), life: new Float32Array(SP_N), max: new Float32Array(SP_N), size: new Float32Array(SP_N), alpha: new Float32Array(SP_N), i: 0 };
    var spU = { uOlcek: { value: 400 }, uSisR: { value: new T.Color() }, uSisD: { value: 0.0125 }, uSimsek: { value: 0 }, uGur: { value: gTex } };
    var spR = new Float32Array(SP_N); for (var ir = 0; ir < SP_N; ir++) spR[ir] = Math.random();
    var spGeo = new T.BufferGeometry();
    spGeo.setAttribute('position', new T.BufferAttribute(sp.pos, 3).setUsage(T.DynamicDrawUsage));
    spGeo.setAttribute('aS', new T.BufferAttribute(sp.size, 1).setUsage(T.DynamicDrawUsage));
    spGeo.setAttribute('aA', new T.BufferAttribute(sp.alpha, 1).setUsage(T.DynamicDrawUsage));
    spGeo.setAttribute('aR', new T.BufferAttribute(spR, 1));
    var spMesh = new T.Points(spGeo, new T.ShaderMaterial({
      uniforms: spU, transparent: true, depthWrite: false,
      vertexShader: 'uniform float uOlcek; uniform float uSisD; attribute float aS; attribute float aA; attribute float aR; varying float vA; varying float vF; varying float vR; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(aS*uOlcek/max(-mv.z,0.1),180.0); vA=aA; vR=aR; float d=length(mv.xyz); vF=1.0-exp(-uSisD*uSisD*d*d); gl_Position=projectionMatrix*mv; }',
      // yuvarlak leke değil: parçacık başına farklı gürültü kesiti -> düzensiz, kırık serpinti topakları
      fragmentShader: 'uniform vec3 uSisR; uniform float uSimsek; uniform sampler2D uGur; varying float vA; varying float vF; varying float vR; void main(){ vec2 c=gl_PointCoord-0.5; float r=dot(c,c)*4.0; if(r>1.0) discard; float n=texture2D(uGur,gl_PointCoord*0.45+vec2(vR*7.3,vR*3.1)).r; float a=(1.0-r)*smoothstep(0.32,0.68,n+0.25*(1.0-r)); gl_FragColor=vec4(mix(vec3(0.72,0.82,0.83)*(1.0+uSimsek),uSisR,vF),a*vA*0.6); }'
    }));
    spMesh.frustumCulled = false; spMesh.renderOrder = 8; spMesh.name = 'serpinti'; root.add(spMesh);
    // hızlı serpinti damlaları için hız yönünde ince çizgiler (çizgisel, "streaky" sıçrama)
    var izPos = new Float32Array(SP_N * 6), izA = new Float32Array(SP_N * 2), izGeo = new T.BufferGeometry();
    izGeo.setAttribute('position', new T.BufferAttribute(izPos, 3).setUsage(T.DynamicDrawUsage));
    izGeo.setAttribute('aA', new T.BufferAttribute(izA, 1).setUsage(T.DynamicDrawUsage));
    var izMesh = new T.LineSegments(izGeo, new T.ShaderMaterial({
      uniforms: spU, transparent: true, depthWrite: false,
      vertexShader: 'uniform float uSisD; attribute float aA; varying float vA; varying float vF; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vA=aA; float d=length(mv.xyz); vF=1.0-exp(-uSisD*uSisD*d*d); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uSisR; uniform float uSimsek; varying float vA; varying float vF; void main(){ gl_FragColor=vec4(mix(vec3(0.8,0.88,0.89)*(1.0+uSimsek),uSisR,vF),vA*0.5); }'
    }));
    izMesh.frustumCulled = false; izMesh.renderOrder = 8; izMesh.name = 'serpintiIz'; root.add(izMesh);
    for (var i0 = 0; i0 < SP_N; i0++) { sp.pos[i0 * 3 + 1] = -999; }
    function serp(x, y, z, n, yay, yuk, boy, yon) {
      for (var k = 0; k < n; k++) {
        var i = sp.i; sp.i = (sp.i + 1) % SP_N;
        var a = Math.random() * TAU, r = Math.random() * yay;
        sp.pos[i * 3] = x + Math.cos(a) * r * 0.6; sp.pos[i * 3 + 1] = y + Math.random() * 0.3; sp.pos[i * 3 + 2] = z + Math.sin(a) * r * 0.6;
        var sx = Math.cos(a) * r * 1.4, sz = Math.sin(a) * r * 1.4;
        if (yon) { sx += yon.x; sz += yon.y; }
        sp.vel[i * 3] = sx + (Math.random() - 0.5); sp.vel[i * 3 + 1] = yuk * (0.5 + Math.random() * 0.7); sp.vel[i * 3 + 2] = sz + (Math.random() - 0.5);
        sp.max[i] = sp.life[i] = 0.9 + Math.random() * 0.9;
        sp.size[i] = (boy || 1) * (0.5 + Math.random() * 1.1);
      }
    }
    function serpGuncelle(dt) {
      var wx = (D.ruzgar - 5) * 0.6, wz = (D.ruzgar - 5) * 0.35;
      for (var i = 0; i < SP_N; i++) {
        if (sp.life[i] <= 0) { sp.alpha[i] = 0; continue; }
        sp.life[i] -= dt;
        var k = i * 3;
        sp.vel[k + 1] -= 9.8 * dt * 0.8;
        sp.vel[k] += (wx - sp.vel[k]) * dt * 0.8; sp.vel[k + 2] += (wz - sp.vel[k + 2]) * dt * 0.8;
        sp.pos[k] += sp.vel[k] * dt; sp.pos[k + 1] += sp.vel[k + 1] * dt; sp.pos[k + 2] += sp.vel[k + 2] * dt;
        var f = sp.life[i] / sp.max[i];
        sp.alpha[i] = Math.min(1, (1 - f) * 6) * f;
        sp.size[i] += dt * 0.9;
        if (sp.life[i] <= 0) sp.alpha[i] = 0;
      }
      spGeo.attributes.position.needsUpdate = true; spGeo.attributes.aS.needsUpdate = true; spGeo.attributes.aA.needsUpdate = true;
      // izler: hızlı (> 3 m/s) damlalar, boy = hız × 0.07 s
      var izVar = false;
      for (i = 0; i < SP_N; i++) {
        var q = i * 3, o = i * 6, a = sp.alpha[i], vx = sp.vel[q], vy = sp.vel[q + 1], vz = sp.vel[q + 2], hz = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (a <= 0.01 || hz < 3) { izA[i * 2] = izA[i * 2 + 1] = 0; continue; }
        izVar = true;
        var L = 0.07 + 0.25 * spR[i] * 0.2;
        izPos[o] = sp.pos[q] + spR[i] * 0.3 - 0.15; izPos[o + 1] = sp.pos[q + 1]; izPos[o + 2] = sp.pos[q + 2] + spR[(i + 7) % SP_N] * 0.3 - 0.15;
        izPos[o + 3] = izPos[o] - vx * L; izPos[o + 4] = izPos[o + 1] - vy * L; izPos[o + 5] = izPos[o + 2] - vz * L;
        izA[i * 2] = Math.min(1, a * 1.6) * Math.min(1, (hz - 3) / 4); izA[i * 2 + 1] = 0;
      }
      izMesh.visible = izVar;
      if (izVar) { izGeo.attributes.position.needsUpdate = true; izGeo.attributes.aA.needsUpdate = true; }
    }

    /* ---------------- Dev dalga ---------------- */
    var DEV = { aktif: false, t: 0, SURE: 3.6, CARP: 2.55, vurdu: false };
    var DW = 40, DP = 22;
    var devGeo = new T.BufferGeometry();
    var devPos = new Float32Array((DW + 1) * (DP + 1) * 3), devCol = new Float32Array((DW + 1) * (DP + 1) * 4), devI = [];
    for (var j0 = 0; j0 < DW; j0++) for (var k0 = 0; k0 < DP; k0++) { var a0 = j0 * (DP + 1) + k0, b0 = a0 + 1, c0 = a0 + DP + 1, d0 = c0 + 1; devI.push(a0, b0, c0, b0, d0, c0); }
    devGeo.setAttribute('position', new T.BufferAttribute(devPos, 3).setUsage(T.DynamicDrawUsage));
    devGeo.setAttribute('aC', new T.BufferAttribute(devCol, 4).setUsage(T.DynamicDrawUsage));
    devGeo.setIndex(devI);
    var devU = { uSpotG: denizU.uSpotG, uT: { value: 0 }, uGur: { value: gTex }, uSisR: { value: new T.Color() }, uSisD: { value: 0.0125 }, uSimsek: { value: 0 }, uOp: { value: 1 }, uKam: { value: new T.Vector3() }, uLamba: { value: lambaPos.clone() }, uSpotD: { value: new T.Vector3(1, 0, 0) }, uSpotCos: { value: Math.cos(0.36) } };
    var devMesh = new T.Mesh(devGeo, new T.ShaderMaterial({
      uniforms: devU, transparent: true, side: T.DoubleSide, depthWrite: true,
      vertexShader: 'attribute vec4 aC; varying vec4 vC; varying vec3 vW; varying vec3 vN; void main(){ vC=aC; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform float uT; uniform sampler2D uGur; uniform vec3 uSisR; uniform float uSisD; uniform float uSimsek; uniform float uOp; uniform vec3 uKam; uniform vec3 uLamba; uniform vec3 uSpotD; uniform float uSpotCos; uniform float uSpotG;',
        'varying vec4 vC; varying vec3 vW; varying vec3 vN;',
        'void main(){ vec3 n=normalize(vN); vec3 V=normalize(uKam-vW); if(dot(n,V)<0.0) n=-n;',
        ' float fn=texture2D(uGur,vec2(vW.x+vW.z,vW.y*1.5)*0.12+vec2(0.0,uT*0.35)).r; float fn2=texture2D(uGur,vec2(vW.x-vW.z,vW.y)*0.3-vec2(uT*0.1,uT*0.6)).g;',
        // dikey akıntı çizgileri: yüzden aşağı dökülen köpük şeritleri (düz beyaz örtü yerine)
        ' float st=texture2D(uGur,vec2((vW.x-vW.z)*0.33,vW.y*0.035+uT*0.42)).b; float st2=texture2D(uGur,vec2((vW.x-vW.z)*0.9+0.4,vW.y*0.07+uT*0.6)).r;',
        ' float foam=smoothstep(0.38,0.82,vC.a+(fn*0.6+fn2*0.5-0.55)*0.8+(st*0.65+st2*0.45-0.55)*1.1);',
        ' float lit=0.45+0.55*max(dot(n,normalize(vec3(-0.45,0.8,0.6))),0.0);',
        ' float back=pow(1.0-abs(dot(n,V)),2.0);',
        ' vec3 col=vC.rgb*lit+vec3(0.02,0.12,0.11)*back*(0.5+fn);',
        ' col=mix(col,vec3(0.62,0.74,0.74)*(0.6+0.4*lit),foam);',
        ' vec3 Lv=vW-uLamba; float ld=length(Lv); float sp=smoothstep(uSpotCos-0.06,uSpotCos+0.05,dot(Lv/ld,uSpotD))*uSpotG; col+=vec3(0.6,0.42,0.22)*sp*0.5;',
        ' col*=1.0+uSimsek*1.8;',
        ' float d=length(uKam-vW); float f=1.0-exp(-uSisD*uSisD*d*d);',
        ' gl_FragColor=vec4(mix(col,uSisR,f),uOp*(0.82+foam*0.18)); }'
      ].join('\n')
    }));
    devMesh.visible = false; devMesh.frustumCulled = false; devMesh.name = 'devDalga'; devMesh.renderOrder = 3; root.add(devMesh);
    /* çarpma sonrası düz kayayı süpüren beyaz su örtüsü */
    var CARS = { t: -1, SURE: 1.7 };
    var carsU = { uT: { value: 0 }, uGur: { value: gTex }, uA: { value: 0 }, uIlerle: { value: 0 }, uSisR: { value: new T.Color() }, uSisD: { value: 0.0125 }, uSimsek: { value: 0 } };
    var carsGeo = new T.PlaneGeometry(1, 1, 10, 14); carsGeo.rotateX(-PI / 2);
    var carsMesh = new T.Mesh(carsGeo, new T.ShaderMaterial({
      uniforms: carsU, transparent: true, depthWrite: false,
      // ön kenarda (uv.y→0) kalınlık: köpük örtüsü yassı değil, önünde kabarık bir su sırtı var
      vertexShader: 'uniform float uA; uniform float uT; varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec3 p=position; float on=smoothstep(0.02,0.16,uv.y)*(1.0-smoothstep(0.16,0.42,uv.y)); float yan=1.0-pow(abs(uv.x-0.5)*2.0,3.0); p.y+=uA*on*yan*(0.38+0.12*sin(uv.x*23.0+uT*7.0)); vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform float uT; uniform sampler2D uGur; uniform float uA; uniform float uIlerle; uniform vec3 uSisR; uniform float uSisD; uniform float uSimsek; varying vec2 vU; varying vec3 vW;',
        'void main(){ vec2 c=vU-0.5; float r=length(c*vec2(1.0,1.15))*2.0;',
        ' float n=texture2D(uGur,vW.xz*0.23+vec2(0.0,uT*0.4)).r; float n2=texture2D(uGur,vW.xz*0.6-vec2(uT*0.3,0.0)).g;',
        // akış yönünde uzamış çizgiler (köpük izleri)
        ' float iz=texture2D(uGur,vec2(vU.x*4.0,vU.y*0.35+uT*0.55)).b; float iz2=texture2D(uGur,vec2(vU.x*9.0+0.3,vU.y*0.6+uT*0.8)).r;',
        ' float cizgi=smoothstep(0.42,0.62,iz*0.6+iz2*0.55);',
        ' float on=smoothstep(0.15,0.45,1.0-vU.y)*0.6+0.4;',
        ' float a=(1.0-smoothstep(0.45+n*0.35,1.0,r))*max(smoothstep(0.35,0.65,n*0.7+n2*0.5)*0.45,cizgi)*uA*on;',
        ' float sirt=smoothstep(0.02,0.16,vU.y)*(1.0-smoothstep(0.16,0.42,vU.y));',
        ' vec3 col=mix(vec3(0.5,0.62,0.63),vec3(0.78,0.86,0.86),max(cizgi,sirt))*(1.0+uSimsek);',
        ' gl_FragColor=vec4(col,a*0.95); }'
      ].join('\n')
    }));
    carsMesh.visible = false; carsMesh.frustumCulled = false; carsMesh.renderOrder = 4; carsMesh.name = 'carpmaOrtusu'; root.add(carsMesh);
    function carsGuncelle(dt) {
      if (CARS.t < 0) return;
      CARS.t += dt;
      var a = CARS.t / CARS.SURE;
      if (a >= 1) { CARS.t = -1; carsMesh.visible = false; return; }
      carsMesh.visible = true;
      var q = -1.6 + a * 6.5, L = 3 + a * 6, W = 6 + a * 4;
      var cx = DUZ.x + DEV_D.x * q + DEV_P.x * 1.0, cz = DUZ.z + DEV_D.y * q + DEV_P.y * 1.0;
      carsMesh.position.set(cx, Math.max(DUZ.y + 0.12, D.denizY(cx, cz) + 0.06), cz);
      carsMesh.rotation.y = Math.atan2(DEV_D.x, DEV_D.y);
      carsMesh.scale.set(W, 1, L);
      carsU.uA.value = Math.min(1, a * 8) * (1 - sstep(0.45, 1, a));
      carsU.uT.value = zaman;
      // örtünün ön kenarından ince serpinti
      if (Math.random() < 0.6) serp(cx + DEV_D.x * L * 0.45, carsMesh.position.y, cz + DEV_D.y * L * 0.45, 4, W * 0.35, 2.5, 1.0, { x: DEV_D.x * 3, y: DEV_D.y * 3 });
    }
    var DEV_LAT0 = -7, DEV_LAT1 = 13;
    function devProfil(tt) { // -> {on, H, kivrim, cokus}
      var on, H, kv, ck = 0;
      if (tt < 1.3) { var a = tt / 1.3; on = -17 + a * 3.5; H = 6.2 * sstep(0, 1, a); kv = 0; }
      else if (tt < DEV.CARP) { a = (tt - 1.3) / (DEV.CARP - 1.3); on = -13.5 + (a * a * 0.4 + a * 0.6) * 13.8; H = 6.2 + a * 0.6; kv = sstep(0.05, 1, a); }
      else { a = (tt - DEV.CARP) / (DEV.SURE - DEV.CARP); on = 0.3 + a * 2.4; H = 6.8 * (1 - sstep(0, 0.75, a)) + 0.3; kv = 1 + a * 0.5; ck = a; }
      return { on: on, H: H, kv: kv, ck: ck };
    }
    function devGuncelle() {
      var pr = devProfil(DEV.t), H = pr.H, kv = pr.kv, ck = pr.ck;
      // denizin kendisi: dalga altındaki kabarma (önce; dalga gövdesi bunun üstüne oturur)
      denizU.uDevF.value = pr.on - 2.5; denizU.uDevA.value = pr.H * 0.28 * (1 - ck);
      var cx = DUZ.x, cz = DUZ.z;
      for (var j = 0; j <= DW; j++) {
        var w = j / DW, lat = lerp(DEV_LAT0, DEV_LAT1, w), wn = (w * 2 - 1);
        var taper = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(wn - 0.0), 2)), 0.6);
        var Hj = H * taper * (0.85 + 0.15 * Math.sin(lat * 0.5 + 1.0)), on = pr.on - Math.pow(lat - 4, 2) * 0.03;
        var R = Hj * 0.28;
        for (var k = 0; k <= DP; k++) {
          var s = k / DP, d, y, foam = 0;
          if (s < 0.55) { var ss = s / 0.55; d = -10 * (1 - ss); y = Hj * Math.pow(sstep(0, 1, ss), 1.3); foam = sstep(0.82, 1, ss) * 0.75; var cr = [lerp(0.03, 0.08, ss), lerp(0.13, 0.27, ss), lerp(0.14, 0.27, ss)]; }
          else {
            var f = (s - 0.55) / 0.45, dz, yz;
            // düz ön yüz
            var d0 = 2.2 * f * (1 - kv * 0.6), y0 = Hj * Math.pow(1 - f, 0.75);
            // kıvrık dudak
            if (f < 0.5) {
              var aa = f / 0.5 * PI * 1.15 * Math.min(kv, 1.3);
              dz = R * Math.sin(aa) * 1.5 + kv * 1.1 * f; yz = Hj - R * (1 - Math.cos(aa));
              foam = f < 0.14 ? 1.0 - f * 1.5 : 0.3; cr = [0.06, 0.24, 0.24];
            } else {
              var e = (f - 0.5) / 0.5, aE = PI * 1.15 * Math.min(kv, 1.3);
              var lx = R * Math.sin(aE) * 1.5 + kv * 0.55, ly = Hj - R * (1 - Math.cos(aE));
              dz = lerp(lx, 0.4, e); yz = lerp(ly, 0, e) ;
              foam = 0.16 * (1 - e); cr = [lerp(0.05, 0.015, e), lerp(0.22, 0.07, e), lerp(0.22, 0.08, e)];
            }
            d = lerp(d0, dz, Math.min(kv, 1)); y = lerp(y0, yz, Math.min(kv, 1));
            if (ck > 0 && f < 0.5) {
              y -= ck * ck * Hj * 0.9 * (1 - f); d += ck * 2.5;
              // kırılan dudak yassı örtüye dönmesin: önde çalkalanan kalın beyaz su silindiri (bore)
              var bore = (0.55 + 0.75 * (1 - ck)) * taper * (0.7 + 0.6 * vn(lat * 1.4 + 3, DEV.t * 3.2 + f * 2.0));
              var prof = Math.sin(Math.min(1, f / 0.5) * PI);            // dudak boyunca yükselip alçalan kesit
              y = Math.max(y, bore * (0.35 + 0.65 * prof));
              foam = Math.max(foam, 0.3 + 0.3 * prof);
            }
          }
          var q = on + d;
          var X = cx + DEV_D.x * q + DEV_P.x * lat, Z = cz + DEV_D.y * q + DEV_P.y * lat;
          var i = (j * (DP + 1) + k);
          devPos[i * 3] = X; devPos[i * 3 + 1] = y * 0.82 - 0.15 + D.denizY(X, Z); devPos[i * 3 + 2] = Z;
          devCol[i * 4] = cr[0]; devCol[i * 4 + 1] = cr[1]; devCol[i * 4 + 2] = cr[2]; devCol[i * 4 + 3] = Math.min(1, foam + ck * 0.25);
        }
      }
      devGeo.attributes.position.needsUpdate = true; devGeo.attributes.aC.needsUpdate = true;
      devGeo.computeVertexNormals();
      devU.uOp.value = ck > 0 ? 1 - sstep(0.45, 1, ck) : 1;
    }
    D.devDalga = function () {
      DEV.aktif = true; DEV.t = 0; DEV.vurdu = false; DEV.serp = 0;
      devMesh.visible = true; devGuncelle();
      return DEV.SURE;
    };

    /* ---------------- Yedi-dalga saati ---------------- */
    var dalga = {
      WP: 2.6, WP7: 3.9, AMP: [0.45, 0.5, 0.45, 0.55, 0.45, 0.5, 1.75], t: 0,
      durum: function () {
        var cyc = this.WP * 6 + this.WP7, tt = ((this.t % cyc) + cyc) % cyc, k, u;
        if (tt < this.WP * 6) { k = Math.floor(tt / this.WP); u = (tt - k * this.WP) / this.WP; }
        else { k = 6; u = (tt - this.WP * 6) / this.WP7; }
        var s = Math.sin(PI * u);
        return { k: k, u: u, h: this.AMP[k] * s * s };
      },
      sifirla: function () { this.t = 0; sonDalga = -1; }
    };
    D.dalga = dalga;
    var sonDalga = -1;

    /* ---------------- denizY ---------------- */
    var zaman = 0;
    function genlikK() { return 0.62 + 0.16 * (D.ruzgar - 6); }
    function denizBaz(x, z, t) {
      var h = 0;
      for (var i = 0; i < DALGALAR.length; i++) { var w = DALGALAR[i]; h += w[3] * Math.sin((w[0] * x + w[1] * z) * w[5] - t * w[6] * w[5] + w[4]); }
      return h;
    }
    function sakin(x, z) { var dx = x - KABARMA_C.x, dz = z - KABARMA_C.z, kx = x + 23.0, kz = z - 4.3; return (1 - 0.62 * Math.exp(-(dx * dx + dz * dz) / (2 * 49))) * (1 - 0.65 * Math.exp(-(kx * kx + kz * kz) / 72)); } // 3. perde: batı koyu korunaklı
    function kabMask(x, z) { var dx = x - KABARMA_C.x, dz = z - KABARMA_C.z; return Math.exp(-(dx * dx + dz * dz) / (2 * KABARMA_C.s * KABARMA_C.s)); }
    D.denizY0 = function (x, z) { return denizBaz(x, z, zaman) * denizU.uGenlik.value * sakin(x, z); };
    D.denizY = function (x, z) {
      var h = denizBaz(x, z, zaman) * denizU.uGenlik.value * sakin(x, z);
      h += denizU.uKab.value * kabMask(x, z);
      var rx = x - DUZ.x, rz = z - DUZ.z, q = rx * DEV_D.x + rz * DEV_D.y, l = rx * DEV_P.x + rz * DEV_P.y, xx = q - denizU.uDevF.value;
      var lat = 1 - sstep(9, 17, Math.abs(l - 4));
      h += denizU.uDevA.value * Math.exp(-xx * xx / (2 * 3.2 * 3.2)) * lat;
      return h;
    };

    /* ---------------- Şimşek ---------------- */
    var SIM = { sonraki: 5 + Math.random() * 6, t: -1, seq: null, bolt: null };
    var boltMat = new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, side: T.DoubleSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    var boltMesh = new T.Mesh(new T.BufferGeometry(), boltMat); boltMesh.visible = false; boltMesh.frustumCulled = false; boltMesh.renderOrder = -900; root.add(boltMesh);
    function simsekBaslat() {
      SIM.t = 0;
      SIM.seq = [[0, 1.0], [0.06, 0.25], [0.12, 0.85], [0.2, 0.15], [0.28, 0.55], [0.5, 0.05], [0.7, 0]];
      // yıldırım: ince, dallanan; her zaman uzakta (280–380 m) ve adanın siluetinin yanında/ardında, gök tarafında
      var dir = new T.Vector3(); camera.getWorldDirection(dir);
      var cp = camera.getWorldPosition(new T.Vector3());
      var az = Math.atan2(dir.z, dir.x) + (Math.random() - 0.5) * 0.9;
      var adaAz = Math.atan2(-cp.z, -cp.x), adaD = Math.hypot(cp.x, cp.z);
      var adaYar = Math.atan2(30, Math.max(adaD, 31)) + 0.1; // adanın (ve fenerin) açısal yarı genişliği + pay
      var fark = Math.atan2(Math.sin(az - adaAz), Math.cos(az - adaAz));
      if (adaD > 8 && Math.abs(fark) < adaYar) az = adaAz + (fark >= 0 ? 1 : -1) * adaYar;
      var Rr = 280 + Math.random() * 100;
      var px = cp.x + Math.cos(az) * Rr, pz = cp.z + Math.sin(az) * Rr, tx = -Math.sin(az), tz = Math.cos(az);
      var P = [], CC = [];
      function serit(x0, y0, x1, y1, w0, w1, r, g, b) { // kameraya bakan ince şerit
        for (var q = 0; q < 6; q++) CC.push(r, g, b);
        P.push(px + tx * (x0 - w0), y0, pz + tz * (x0 - w0), px + tx * (x0 + w0), y0, pz + tz * (x0 + w0), px + tx * (x1 + w1), y1, pz + tz * (x1 + w1));
        P.push(px + tx * (x0 - w0), y0, pz + tz * (x0 - w0), px + tx * (x1 + w1), y1, pz + tz * (x1 + w1), px + tx * (x1 - w1), y1, pz + tz * (x1 - w1));
      }
      function dal(x0, y0, x1, y1, w, parlak, der) {
        var pts = [[x0, y0], [x1, y1]];
        for (var k = 0; k < 5; k++) { // orta nokta kaydırma: zikzak
          var yeni = [pts[0]];
          for (var i = 0; i < pts.length - 1; i++) {
            var a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
            yeni.push([(a[0] + b[0]) / 2 + (Math.random() - 0.5) * L * 0.42, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * L * 0.1], b);
          }
          pts = yeni;
        }
        var n = pts.length - 1;
        for (i = 0; i < n; i++) {
          var u0 = i / n, u1 = (i + 1) / n, wa = w * (1 - u0 * 0.6), wb = w * (1 - u1 * 0.6), A = pts[i], B = pts[i + 1];
          serit(A[0], A[1], B[0], B[1], wa * 4.5, wb * 4.5, 0.1 * parlak, 0.13 * parlak, 0.24 * parlak); // hale
          serit(A[0], A[1], B[0], B[1], wa, wb, 0.92 * parlak, 0.95 * parlak, 1.0 * parlak);          // çekirdek
          if (der < 2 && i > 2 && i < n - 4 && Math.random() < (der ? 0.06 : 0.13)) {
            var yL = A[1] - y1, ang = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.6), Lb = yL * (0.25 + Math.random() * 0.35);
            dal(A[0], A[1], A[0] + Math.sin(ang) * Lb, A[1] - Math.cos(ang) * Lb, w * 0.45, parlak * 0.6, der + 1);
          }
        }
      }
      dal((Math.random() - 0.5) * 30, 120 + Math.random() * 40, (Math.random() - 0.5) * 70, 4, 0.75, 1, 0);
      boltMesh.geometry.dispose(); boltMesh.geometry = new T.BufferGeometry(); boltMesh.geometry.setAttribute('position', new T.Float32BufferAttribute(P, 3)); boltMesh.geometry.setAttribute('color', new T.Float32BufferAttribute(CC, 3));
      boltMesh.visible = true;
      try { D.olay('simsek', {}); } catch (e) { }
    }
    D.simsek = simsekBaslat;
    function simsekDeger(t) {
      var s = SIM.seq; if (!s) return 0;
      for (var i = 0; i < s.length - 1; i++) if (t >= s[i][0] && t < s[i + 1][0]) return lerp(s[i][1], s[i + 1][1], (t - s[i][0]) / (s[i + 1][0] - s[i][0])) * (0.6 + 0.4 * Math.random());
      return 0;
    }

    /* ---------------- gemi (3. perde): adanın batısında yaklaşan geminin ışıkları ---------------- */
    // Yol kuleye göredir ve F.Kule'deki gemi ile aynıdır: u = 0 uzak (≈ 440 m batı), u = 1 kayalıkların dibi (≈ 90 m).
    var gemiG = new T.Group(); gemiG.name = 'gemi'; gemiG.visible = false; root.add(gemiG);
    var gemiU = { uOl: { value: 300 }, uSisD: { value: 0.0125 }, uSimsek: { value: 0 }, uSon: { value: 0 }, uTit: { value: 0 }, uZaman: { value: 0 }, uA: { value: 1 } };
    (function () {
      var pos = [], col = [], sz = [];
      function isik(x, y, z, r, g, b, s) { pos.push(x, y, z); col.push(r, g, b); sz.push(s); }
      isik(0, 14.4, 7, 1, 0.97, 0.9, 1.6); isik(0, 11.4, -13, 1, 0.97, 0.9, 1.4);
      isik(2.9, 5.6, -1, 1.4, 0.15, 0.1, 1.6); isik(-2.9, 5.6, -1, 0.2, 1.4, 0.4, 1.6); // iskele kırmızı (+x), sancak yeşil
      for (var i = 0; i < 7; i++) { isik(-2.8, 1.9, -12 + i * 3.6, 1, 0.75, 0.4, 0.7); isik(2.8, 1.9, -12 + i * 3.6 + 1.2, 1, 0.75, 0.4, 0.7); }
      isik(-2.15, 4.6, -4, 1, 0.8, 0.5, 0.8); isik(2.15, 4.6, -5.5, 1, 0.8, 0.5, 0.8);
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new T.Float32BufferAttribute(sz, 1));
      var kk = new Float32Array(sz.length), Rk = rnd(31); for (var q = 0; q < kk.length; q++) kk[q] = 0.05 + Rk() * 0.93; g.setAttribute('aK', new T.BufferAttribute(kk, 1));
      var pm = new T.Points(g, new T.ShaderMaterial({
        uniforms: gemiU, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: 'uniform float uOl; uniform float uSisD; uniform float uSon; uniform float uTit; uniform float uZaman; uniform float uA; attribute vec3 color; attribute float aS; attribute float aK; varying vec3 vC; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); float d=length(mv.xyz); gl_PointSize=clamp(aS*uOl/max(-mv.z,0.1),4.0,46.0); vC=color; vA=(0.3+0.7*exp(-pow(d*uSisD*0.45,2.0)))*step(uSon,aK)*(1.0-uTit*(0.5+0.5*sin(uZaman*(23.0+aK*31.0)+aK*40.0)))*uA; gl_Position=projectionMatrix*mv; }',
        fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 c=gl_PointCoord-0.5; float r=dot(c,c)*4.0; if(r>1.0) discard; float a=exp(-r*14.0)+0.22*exp(-r*3.0); gl_FragColor=vec4(vC*a*vA*1.6,1.0); }'
      }));
      pm.frustumCulled = false; pm.renderOrder = 6; gemiG.add(pm);
    })();
    var GM = { u: 0, h: 0, var: false };
    D.gemi = function (u) {
      if (u === null || u === undefined || u === false) { GM.var = false; gemiG.visible = false; return; }
      u = clamp(+u || 0, 0, 1); if (!GM.var) GM.u = u; GM.h = u; GM.var = true; gemiG.visible = true;
    };
    function gemiGuncelle(dt) {
      var hgt0 = renderer && renderer.domElement ? renderer.domElement.height : 600;
      gemiU.uOl.value = hgt0 * 0.5 / Math.tan((camera.fov || 60) * PI / 360) * 0.8; gemiU.uSisD.value = scene.fog ? scene.fog.density : 0.0125; gemiU.uZaman.value = zaman;
      if (gemiDurumGuncelle(dt)) return;
      if (!GM.var) return;
      GM.u = GM.u < GM.h ? Math.min(GM.h, GM.u + 0.12 * dt) : Math.max(GM.h, GM.u - 0.12 * dt);
      var e = GM.u * GM.u * (3 - 2 * GM.u) * 0.5 + GM.u * 0.5;
      gemiG.position.set(KULE.x - 430 + 345 * e, 0.15 * Math.sin(zaman * 0.9), KULE.z + 75 - 50 * e);
      gemiG.rotation.set(0.02 * Math.sin(zaman * 0.7), Math.atan2(345, -50), 0.03 * Math.sin(zaman * 0.55));
      var hgt = renderer && renderer.domElement ? renderer.domElement.height : 600;
      gemiU.uOl.value = hgt * 0.5 / Math.tan((camera.fov || 60) * PI / 360) * 0.8; gemiU.uSisD.value = scene.fog ? scene.fog.density : 0.0125;
    }

    /* ===================== 3. PERDE: gemi gövdesi + durumları, batı koyu eşyaları, kayık, motorlar, fener, şafak ===================== */
    var matGemi = new T.MeshLambertMaterial({ vertexColors: true });
    (function () { // Mehtap: alçak poligonlu koster gövdesi (gemiG'nin ışıklarıyla aynı yerel çerçeve: pruva +z)
      var B = new Birlestir();
      var govde = function (c, X, Y) { if (Y < 0.35) c.setRGB(0.2, 0.08, 0.06); else c.setRGB(0.1, 0.11, 0.12); };
      B.ekle(new T.BoxGeometry(5.5, 3.6, 26), MX(0, 1.0, -1), govde);
      B.ekle(new T.CylinderGeometry(0.1, 2.75, 8, 4, 1), MX(0, 1.0, 16, PI / 2, PI / 4, 0, 1, 1, 0.7), govde);
      B.ekle(new T.BoxGeometry(5.0, 3.0, 3), MX(0, 1.3, -15.2), govde);
      B.ekle(new T.BoxGeometry(5.7, 0.25, 26.5), MX(0, 2.9, -1), 0x2a2c2c);                                 // güverte kenarı
      B.ekle(new T.BoxGeometry(4.4, 2.6, 7), MX(0, 4.1, -6), 0x6a6862);                                    // kasara
      B.ekle(new T.BoxGeometry(4.8, 1.3, 2.6), MX(0, 6.0, -3.8), 0x726f68);                                // köprü
      B.ekle(new T.BoxGeometry(4.82, 0.35, 2.62), MX(0, 6.15, -3.8), 0x14181a);                            // köprü pencereleri
      B.ekle(new T.CylinderGeometry(0.75, 0.85, 3.0, 10), MX(0, 6.9, -8.5), 0x161616);
      B.ekle(new T.CylinderGeometry(0.77, 0.77, 0.45, 10), MX(0, 7.6, -8.5), 0x8a8a84);
      B.ekle(new T.CylinderGeometry(0.12, 0.15, 12, 5), MX(0, 8.5, 7), 0x1e1e1e);
      B.ekle(new T.CylinderGeometry(0.1, 0.12, 8, 5), MX(0, 7.5, -13), 0x1e1e1e);
      B.ekle(new T.BoxGeometry(0.12, 0.12, 6), MX(0, 5.2, 9.5, -0.5, 0, 0), 0x1e1e1e);                     // bumba
      B.ekle(new T.BoxGeometry(3.4, 1.2, 5), MX(0, 3.4, 9), 0x3a3428);                                     // ambar kapağı (branda)
      var m = B.mesh(matGemi); m.name = 'gemiGovde'; gemiG.add(m);
    })();
    var GD = { ad: null, t: 0, p0: null, hedef: null, sure: 0, son: 0 };
    var GEMI_KOY = { x: -36, z: 4.5, yon: PI }, GEMI_KAYA = { x: -39, z: -11, yon: 2.35 };
    function gemiYerD(u) { var e = u * u * (3 - 2 * u) * 0.5 + u * 0.5; return { x: KULE.x - 430 + 345 * e, z: KULE.z + 75 - 50 * e, yon: Math.atan2(345, -50) }; }
    function gemiPozD() { if (gemiG.visible) return { x: gemiG.position.x, z: gemiG.position.z, yon: gemiG.rotation.y }; return gemiYerD(0.25); }
    function hermiteD(p0, p1, t) {
      var L = Math.hypot(p1.x - p0.x, p1.z - p0.z), d0x = Math.sin(p0.yon) * L * 0.6, d0z = Math.cos(p0.yon) * L * 0.6, d1x = Math.sin(p1.yon) * L * 0.6, d1z = Math.cos(p1.yon) * L * 0.6;
      function pt(u) { var u2 = u * u, u3 = u2 * u; return [(2 * u3 - 3 * u2 + 1) * p0.x + (u3 - 2 * u2 + u) * d0x + (-2 * u3 + 3 * u2) * p1.x + (u3 - u2) * d1x, (2 * u3 - 3 * u2 + 1) * p0.z + (u3 - 2 * u2 + u) * d0z + (-2 * u3 + 3 * u2) * p1.z + (u3 - u2) * d1z]; }
      var c = pt(t), a = pt(Math.max(0, t - 1e-3)), b = pt(Math.min(1, t + 1e-3));
      return { x: c[0], z: c[1], yon: Math.atan2(b[0] - a[0], b[1] - a[1]) };
    }
    D.gemiDurum = function (ad, hemen) {
      var gecerli = { yok: 1, acikta: 1, uzaklasiyor: 1, koyda: 1, kayalarda: 1, enkaz: 1, gidiyor: 1 };
      if (!gecerli[ad]) ad = 'yok';
      koyG.visible = false;
      if (ad === 'yok') { GD.ad = null; GM.var = false; gemiG.visible = false; gemiU.uSon.value = 0; gemiU.uTit.value = 0; gemiU.uA.value = 1; return; }
      var p0 = gemiPozD();
      GD.ad = ad; GD.t = hemen ? 1e3 : 0; GD.p0 = p0; GD.son = hemen && ad === 'kayalarda' ? 1 : 0; GD.hedef = null;
      GM.var = false; gemiG.visible = true; gemiU.uSon.value = 0; gemiU.uTit.value = 0; gemiU.uA.value = 1;
      if (ad === 'acikta') { var g = gemiYerD(0.25); GD.hedef = { x: g.x, z: g.z, yon: g.yon }; GD.sure = 6; if (hemen) GD.p0 = GD.hedef; }
      if (ad === 'koyda') { GD.hedef = GEMI_KOY; GD.sure = 10; }
      if (ad === 'kayalarda') { GD.hedef = GEMI_KAYA; GD.sure = 10; }
      if (ad === 'enkaz') { GD.t = 1e3; }
      if (ad === 'uzaklasiyor') { GD.sure = 8; }
      if (ad === 'gidiyor') { GD.p0 = GEMI_KOY; GD.sure = 60; GD.gp = null; }
      gemiDurumGuncelle(0);
    };
    D.gemiDurumu = function () { return GD.ad || (GM.var ? 'gemi' : 'yok'); };
    function gemiDurumGuncelle(dt) { // true: durum makinesi gemiyi sürüyor
      if (!GD.ad) return false;
      GD.t += dt;
      var ad = GD.ad, x, z, yon, rx = 0.02 * Math.sin(zaman * 0.7), rz = 0.03 * Math.sin(zaman * 0.55), y = 0.15 * Math.sin(zaman * 0.9);
      gemiU.uTit.value = 0;
      if (ad === 'acikta' || ad === 'koyda' || ad === 'kayalarda') {
        var u = clamp(GD.t / GD.sure, 0, 1), e = u * u * (3 - 2 * u), hp = hermiteD(GD.p0, GD.hedef, e);
        x = hp.x; z = hp.z; yon = u >= 1 ? GD.hedef.yon : hp.yon;
        if (ad === 'koyda') { koyG.visible = u >= 1; y = 0.08 * Math.sin(zaman * 0.9); rz = 0.015 * Math.sin(zaman * 0.55); }
        if (ad === 'kayalarda') {
          var ti = GD.t - GD.sure;
          if (ti >= 0 && !GD.son) { GD.son = 1; serp(x + Math.sin(yon) * 15, 1.0, z + Math.cos(yon) * 15, 120, 3, 8, 2.6); try { D.olay('gemiCarpti', {}); } catch (er) { } }
          if (ti >= 0) {
            var k = clamp(ti / 2.5, 0, 1), sars = Math.exp(-ti * 2.2) * Math.sin(ti * 19) * 0.06;
            rz = 0.34 * k * k * (3 - 2 * k) + sars + 0.02 * Math.sin(zaman * 0.8); rx = -0.06 * k + sars * 0.5; y = -0.9 * k + 0.08 * Math.sin(zaman * 0.9);
            gemiU.uTit.value = ti < 4 ? 0.85 : 0.5; gemiU.uSon.value = clamp((ti - 1.0) / 6.0, 0, 0.93);
          }
        }
      } else if (ad === 'enkaz') {
        x = GEMI_KAYA.x; z = GEMI_KAYA.z; yon = GEMI_KAYA.yon; rz = 0.42 + 0.01 * Math.sin(zaman * 0.6); rx = -0.1; y = -1.4; gemiU.uSon.value = 1;
      } else if (ad === 'uzaklasiyor') {
        var v = clamp(GD.t / GD.sure, 0, 1), ev = v * v * (3 - 2 * v), L = 26 * v + 6 * Math.max(0, GD.t - GD.sure), ya = GD.p0.yon + 1.15 * ev + (GD.t > GD.sure ? 1.15 : 0);
        yon = GD.p0.yon + 2.3 * ev; x = GD.p0.x + Math.sin(ya) * L; z = GD.p0.z + Math.cos(ya) * L;
        gemiU.uA.value = clamp(1 - Math.max(0, GD.t - 3) / 8, 0, 1);
        if (GD.t > 12) { gemiG.visible = false; return true; }
      } else if (ad === 'gidiyor') { // şafak: demirden kalkıp batıya, açığa (ışıklar sönük)
        if (!GD.gp) GD.gp = { x: GEMI_KOY.x, z: GEMI_KOY.z };
        var hz = Math.min(3.2, 0.4 + GD.t * 0.25); yon = PI + (PI / 2) * sstep(2, 16, GD.t);
        GD.gp.x += Math.sin(yon) * hz * dt; GD.gp.z += Math.cos(yon) * hz * dt; x = GD.gp.x; z = GD.gp.z;
        gemiU.uSon.value = 0.75;
      }
      gemiG.visible = true;
      gemiG.position.set(x, y, z); gemiG.rotation.order = 'YXZ'; gemiG.rotation.set(rx, yon, rz);
      return true;
    }

    /* batı koyu: kumsalda sandıklar ve dolaşan fenerler (gemi 'koyda'), şafakta sandık izleri */
    var KOY_SANDIK = [[-19.0, 2.6, 0.3], [-18.55, 3.35, 1.1], [-19.35, 5.65, 0.6], [-18.2, 5.0, 2.0], [-19.75, 4.15, 1.4]];
    var koyG = new T.Group(); koyG.name = 'koyEsyalari'; koyG.visible = false; root.add(koyG);
    var koyFenerler = [];
    (function () {
      var B = new Birlestir();
      KOY_SANDIK.forEach(function (q, i) {
        var w = 0.7 - (i % 2) * 0.12, h = 0.45, d = 0.5, y = koyH(q[0], q[1]);
        B.ekle(new T.BoxGeometry(w, h, d), MX(q[0], y + h / 2 - 0.05, q[1], 0, q[2], 0), function (c, X, Y) { var v = vn(X * 9, Y * 14); c.setRGB(0.36 + v * 0.08, 0.27 + v * 0.06, 0.17 + v * 0.04); });
        B.ekle(new T.BoxGeometry(w + 0.02, 0.05, d + 0.02), MX(q[0], y + h - 0.12, q[1], 0, q[2], 0), 0x2a2018);
      });
      koyG.add(B.mesh(matVC));
      for (var i = 0; i < 4; i++) {
        var sp_ = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffc070, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        sp_.scale.setScalar(1.25); koyG.add(sp_); koyFenerler.push(sp_);
      }
    })();
    var izG = new T.Group(); izG.name = 'koyIzleri'; izG.visible = false; root.add(izG);
    (function () { // sandık izleri + kumda sürükleme izi: arazinin üstüne oturan koyu, yarı saydam dörtgenler
      var P = [], add = function (cx, cz, w, d, a) {
        var c = Math.cos(a), s_ = Math.sin(a), k = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(function (o) { var x = cx + o[0] * c + o[1] * s_, z = cz - o[0] * s_ + o[1] * c; return [x, koyH(x, z) + 0.03, z]; });
        [0, 1, 2, 0, 2, 3].forEach(function (i) { P.push(k[i][0], k[i][1], k[i][2]); });
      };
      KOY_SANDIK.forEach(function (q, i) { add(q[0], q[1], 0.75 - (i % 2) * 0.12, 0.55, q[2]); });
      add(-20.0, 4.0, 2.6, 0.5, 0.15); add(-19.6, 2.9, 1.8, 0.35, -0.4);
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      var m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x0b0a09, transparent: true, opacity: 0.38, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      izG.add(m);
    })();

    /* batı kayalıkları açığındaki resif + kol ucu kayaları */
    (function () {
      var im = new T.InstancedMesh(KAYA_VAR[1], matKaya.clone(), BATI_KAYA_EK.length), col = new T.Color();
      im.material.vertexColors = false; im.material.color.setRGB(1, 1, 1);
      BATI_KAYA_EK.forEach(function (k, i) { im.setMatrixAt(i, MX(k[0], k[3] - k[2] * 0.75, k[1], 0, i * 1.3, 0, k[2], k[2] * 1.0, k[2] * 0.9)); col.setRGB(0.2, 0.21, 0.22); im.setColorAt(i, col); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.name = 'batiResif'; root.add(im);
      BATI_KAYA_EK.forEach(function (k) { kiyiNokta.push({ x: k[0], z: k[1], nx: -0.9, nz: -0.3 }); });
    })();

    /* bekçinin kayığı (batı koyunda, burnu çakılda) — varsayılan gizli; D.kayik(true) */
    var KAYIK = { x: koyXw(4.6) + 0.18, z: 4.6, L: 3.6 };
    var kayikG = new T.Group(); kayikG.name = 'kayik'; kayikG.visible = false; root.add(kayikG);
    (function () {
      var P = [], C = [], N = 8, L = KAYIK.L;
      function kesit(u) { var t = u * 2 - 1, w = 0.66 * Math.pow(1 - Math.pow(Math.abs(t), 2.4), 0.6), sh = 0.12 * t * t; return { w: Math.max(w, 0.04), z: t * L / 2, ust: 0.5 + sh, alt: 0.04 + sh * 0.5 }; }
      function q(a, b, c, d, r, g, bl) { [a, b, c, a, c, d].forEach(function (p) { P.push(p[0], p[1], p[2]); C.push(r, g, bl); }); }
      for (var i = 0; i < N; i++) {
        var A = kesit(i / N), Bk = kesit((i + 1) / N);
        [-1, 1].forEach(function (sd) {
          var a1 = [sd * A.w, A.ust, A.z], a2 = [sd * A.w * 0.72, A.alt + 0.1, A.z], a3 = [0, A.alt, A.z];
          var b1 = [sd * Bk.w, Bk.ust, Bk.z], b2 = [sd * Bk.w * 0.72, Bk.alt + 0.1, Bk.z], b3 = [0, Bk.alt, Bk.z];
          q(a1, b1, b2, a2, 0.3, 0.26, 0.2); q(a2, b2, b3, a3, 0.16, 0.12, 0.1);
        });
      }
      var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
      kayikG.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
      var B = new Birlestir();
      [-0.6, 0.45].forEach(function (z) { var k = kesit(z / L + 0.5); B.ekle(new T.BoxGeometry(k.w * 1.9, 0.05, 0.22), MX(0, k.ust - 0.12, z), 0x5a4630); });
      B.ekle(new T.BoxGeometry(0.06, 0.05, 2.6), MX(0.3, 0.36, -0.1, 0, 0.12, 0.3), 0x6a5236); B.ekle(new T.BoxGeometry(0.06, 0.05, 2.6), MX(-0.28, 0.36, 0.0, 0, -0.1, -0.3), 0x6a5236); // kürekler
      B.ekle(new T.TorusGeometry(0.1, 0.02, 4, 10), MX(0, 0.45, L / 2 - 0.15, PI / 2, 0, 0), 0x8a7448); // pruva halkası
      kayikG.add(B.mesh(matVC));
    })();
    D.kayik = function (b) { kayikG.visible = !!b; };
    D.kayikVar = function () { return kayikG.visible; };

    /* gümrük motoru (gri, iskelenin batı yanına yanaşır) ve küçük motor (iskeleden ayrılır) — yalnız şafakta */
    function motorYap(boy, en, renk, kabinRenk, bayrak) {
      var B = new Birlestir(), g = new T.BoxGeometry(en, boy * 0.12, boy, 1, 1, 6), p = g.attributes.position;
      for (var i = 0; i < p.count; i++) { var z = p.getZ(i) / (boy / 2), y = p.getY(i); var k = z > 0.2 ? 1 - Math.pow((z - 0.2) / 0.8, 1.6) * 0.92 : 1; p.setX(i, p.getX(i) * k * (y < 0 ? 0.75 : 1)); if (z > 0.5 && y > 0) p.setY(i, y + (z - 0.5) * 0.25); }
      g.computeVertexNormals();
      B.ekle(g, MX(0, boy * 0.03, 0), function (c, X, Y) { if (Y < -boy * 0.01) c.setRGB(0.14, 0.12, 0.11); else c.set(renk); }, { duz: true });
      B.ekle(new T.BoxGeometry(en * 0.62, boy * 0.13, boy * 0.26), MX(0, boy * 0.15, -boy * 0.06), kabinRenk);
      B.ekle(new T.BoxGeometry(en * 0.63, boy * 0.035, boy * 0.262), MX(0, boy * 0.18, -boy * 0.06), 0x1a1e20);
      B.ekle(new T.CylinderGeometry(0.04, 0.05, boy * 0.3, 5), MX(0, boy * 0.3, -boy * 0.02), 0x222222);
      if (bayrak) { B.ekle(new T.CylinderGeometry(0.025, 0.025, 1.2, 4), MX(0, boy * 0.1 + 0.6, -boy * 0.47), 0x222222); B.ekle(new T.PlaneGeometry(0.6, 0.4), MX(0, boy * 0.1 + 1.0, -boy * 0.47 - 0.3, 0, PI / 2, 0), 0xb01818); }
      return B.mesh(matVC);
    }
    var gumrukG = new T.Group(); gumrukG.name = 'gumrukMotoru'; gumrukG.visible = false; gumrukG.add(motorYap(9, 2.6, 0x8a9094, 0xb4b8b8, true)); root.add(gumrukG);
    var motorG = new T.Group(); motorG.name = 'kucukMotor'; motorG.visible = false; motorG.add(motorYap(5, 1.7, 0x8a7a62, 0x6a5a44, false)); root.add(motorG);
    var GUMRUK = { x: 1.15, z: 29.5, yon: PI }, MOTOR0 = { x: 1.6, z: 34.0 };

    /* fener ışığı (dışarıdan): D.fenerIsik(false) -> lamba, ışıltı, huzmeler, spot, cam söner (~1.2 s) */
    var FI = { a: 1, h: 1 };
    D.fenerIsik = function (b) { FI.h = b ? 1 : 0; };
    D.fenerIsikAcik = function () { return FI.h > 0.5; };

    /* şafak */
    var SF = { ad: null, a: 0, t: 0, ruz0: 7.5, oto0: true, gemi0: null };
    var SIS_GECE = SIS_RENK.clone(), SIS_SAFAK = new T.Color(0.47, 0.47, 0.53);
    var yagmurMesh = root.getObjectByName('yagmur');
    D.safak = function (ad) {
      var gecerli = { gumruk: 1, bos: 1, gidiyor: 1, enkaz: 1, ufuk: 1, motor: 1, genel: 1 };
      if (!ad) {
        if (SF.ad) { D.ruzgar = SF.ruz0; D.simsekOtomatik = SF.oto0; if (SF.gemiDegisti) D.gemiDurum(SF.gemi0 || 'yok', true); }
        SF.ad = null; SF.a = 0; safakUygula(); safakNesneler(null); return;
      }
      if (!gecerli[ad]) ad = 'genel';
      if (!SF.ad) { SF.ruz0 = D.ruzgar; SF.oto0 = D.simsekOtomatik; SF.gemi0 = GD.ad; SF.gemiDegisti = false; }
      SF.ad = ad; SF.t = 0; SF.a = 1; D.ruzgar = 5.5; D.simsekOtomatik = false; SIM.t = -1; simsekGuc = 0; boltMesh.visible = false;
      safakUygula(); safakNesneler(ad);
    };
    D.safakModu = function () { return SF.ad; };
    function safakUygula() {
      var a = SF.a;
      sisTaban.copy(SIS_GECE).lerp(SIS_SAFAK, a); disSis.density = 0.0125 * (1 - a) + 0.0042 * a;
      if (yagmurMesh) yagmurMesh.visible = a < 0.5;
      gokU.uSafak.value = a; denizU.uSafak.value = a;
    }
    function safakNesneler(ad) {
      gumrukG.visible = ad === 'gumruk'; motorG.visible = ad === 'motor';
      izG.visible = ad === 'bos' || ad === 'gidiyor';
      if (ad === 'bos') { koyG.visible = false; if (GD.ad === 'koyda') { D.gemiDurum('yok'); SF.gemiDegisti = true; } }
      if (ad === 'gidiyor') { D.gemiDurum('gidiyor'); SF.gemiDegisti = true; }
      if (ad === 'enkaz') { D.gemiDurum('enkaz', true); SF.gemiDegisti = true; }
    }
    var _gc = new T.Color();
    function batiGuncelle(dt) {
      SF.t += dt;
      // kumsal fenerleri
      if (koyG.visible) for (var i = 0; i < koyFenerler.length; i++) {
        var ph = zaman * (0.13 + i * 0.04) + i * 1.7, f = 0.5 + 0.5 * Math.sin(ph), fx = -20.4 + f * 2.9 + 0.3 * Math.sin(ph * 3.1), fz = 2.0 + i * 1.3 + 0.6 * Math.cos(ph * 1.3);
        koyFenerler[i].position.set(fx, koyH(fx, fz) + 0.85 + 0.05 * Math.sin(zaman * 7 + i), fz);
        koyFenerler[i].material.opacity = 0.75 + 0.25 * Math.sin(zaman * (5 + i));
      }
      // kayık: burnu çakılda, kıçı suda; dalga ile hafif yalpa
      if (kayikG.visible) {
        var yn = PI / 2, bx = KAYIK.x + 1.4, sx = KAYIK.x - 1.4, z = KAYIK.z;
        var bY = araziH(bx, z) + 0.02, sY = Math.max(araziH(sx, z) + 0.02, D.denizY(sx, z) - 0.12), y = (bY + sY) / 2 - 0.02;
        kayikG.position.set(KAYIK.x, y, z); kayikG.rotation.order = 'YXZ'; kayikG.rotation.set(-Math.atan2(bY - sY, 2.8), yn, 0.05 * Math.sin(zaman * 1.3) * clamp(D.denizY(sx, z) - araziH(sx, z) + 0.3, 0, 1));
      }
      // gümrük motoru: 14 s'de iskelenin batı yanına süzülür, sonra yanaşık sallanır
      if (gumrukG.visible) {
        var u = clamp(SF.t / 14, 0, 1), e = 1 - Math.pow(1 - u, 3), x0 = -28, z0 = 58;
        var gx = lerp(x0, GUMRUK.x, e), gz = lerp(z0, GUMRUK.z, e);
        gumrukG.position.set(gx, D.denizY(gx, gz) * 0.6 + 0.05, gz); gumrukG.rotation.order = 'YXZ';
        gumrukG.rotation.set(0.02 * Math.sin(zaman * 0.9), u < 1 ? Math.atan2(GUMRUK.x - x0, GUMRUK.z - z0) * (1 - sstep(0.6, 1, u)) + GUMRUK.yon * sstep(0.6, 1, u) : GUMRUK.yon, 0.03 * Math.sin(zaman * 0.7));
      }
      // küçük motor: iskele başından açığa (güneye) çıkar
      if (motorG.visible) {
        var mt = SF.t, md = mt < 10 ? 0.125 * mt * mt : 12.5 + 2.5 * (mt - 10), mz = MOTOR0.z + md, mx = MOTOR0.x - 0.1 * md;
        motorG.position.set(mx, D.denizY(mx, mz) * 0.7 + 0.04, mz); motorG.rotation.order = 'YXZ'; motorG.rotation.set(-0.04 - 0.03 * clamp(mt / 4, 0, 1), Math.atan2(-0.1, 1), 0.03 * Math.sin(zaman * 1.1));
      }
    }

    /* ---------------- noktalar ---------------- */
    D.noktalar = {
      baslangic: { x: 7.0, z: 4.3, yon: 0 },
      defter: { x: KURSU.x, y: PLATO_Y, z: KURSU.z },
      defterKitap: { x: KURSU.x, y: PLATO_Y + 1.13, z: KURSU.z },
      lojmanKapi: { x: 9.0, y: PLATO_Y, z: 2.15 },
      iskeleBasi: { x: ISK.x, y: ISK.y, z: 17.9 },
      baba: { x: BABA.x, y: ISK.y, z: BABA.z },
      inisUst: { x: 5.3, y: ISK.y, z: 30.8 },
      inisAlt: { x: 6.4, y: zemin(6.4, 30.8), z: 30.8 },
      inisMerdiven: { ust: { x: INIS_MERDIVEN.ust.x, y: INIS_MERDIVEN.ust.y, z: INIS_MERDIVEN.ust.z }, alt: { x: INIS_MERDIVEN.alt.x, y: INIS_MERDIVEN.alt.y, z: INIS_MERDIVEN.alt.z },
        yon: +INIS_MERDIVEN.yon.toFixed(4), normal: { x: +INIS_MERDIVEN.n.x.toFixed(4), y: +INIS_MERDIVEN.n.y.toFixed(4), z: 0 }, adim: INIS_MERDIVEN.adim,
        basamaklar: INIS_MERDIVEN.basamaklar.map(function (b) { return { x: b.x, y: b.y, z: b.z }; }) },
      duzKaya: { x: DUZ.x, y: zemin(DUZ.x, DUZ.z), z: DUZ.z },
      siyahKaya: { x: SIYAH.x, y: SIYAH.y, z: SIYAH.z },
      halil: { x: HALIL.x, z: HALIL.z },
      siyahKayaKenar: (function () { var a = Math.atan2(SIYAH.z - DUZ.z, SIYAH.x - DUZ.x), r = duzR(a) * 0.84; var x = DUZ.x + Math.cos(a) * r, z = DUZ.z + Math.sin(a) * r; return { x: +x.toFixed(2), y: +zemin(x, z).toFixed(2), z: +z.toFixed(2) }; })(),
      lamba: { x: lambaPos.x, y: lambaPos.y, z: lambaPos.z },
      kuleKapi: (function () { var a = 0.6, r = 3.0, x = KULE.x + Math.sin(a) * r, z = KULE.z + Math.cos(a) * r; return { x: +x.toFixed(3), y: +zemin(x, z).toFixed(3), z: +z.toFixed(3), yon: +(a - PI).toFixed(4) }; })()
    };
    /* 3. perde noktaları */
    (function () {
      var N = D.noktalar, K = BATI.kaya;
      function P3(x, z, yon, ek) { var o = { x: +x.toFixed(3), y: +zemin(x, z).toFixed(3), z: +z.toFixed(3) }; if (yon !== undefined) o.yon = +yon.toFixed(4); if (ek) for (var k in ek) o[k] = ek[k]; return o; }
      var g0 = BY.seg[0];
      N.batiYokusUst = P3(-8.6, -0.6, Math.atan2(g0.dx, g0.dz));
      N.batiKoy = P3(-20.0, 3.4, -PI / 2);
      N.batiKoyKayik = P3(KAYIK.x, KAYIK.z, PI / 2, { bas: { x: +(KAYIK.x + 1.6).toFixed(2), z: KAYIK.z }, kic: { x: +(KAYIK.x - 1.6).toFixed(2), z: KAYIK.z }, not: 'yon = kayığın burun yönü (karaya, +x); kıç suda' });
      var nes = { x: -27.9, y: 0, z: -4.6 };
      N.batiKayalar = P3(K.x, K.z, Math.atan2(nes.x - K.x, nes.z - K.z), { nesne: nes });
      N.gemiKoy = { x: GEMI_KOY.x, y: 0, z: GEMI_KOY.z, yon: GEMI_KOY.yon };
      N.gemiKaya = { x: GEMI_KAYA.x, y: 0, z: GEMI_KAYA.z, yon: GEMI_KAYA.yon };
      function K3(x, y, z, bx, by, bz) { return { x: x, y: y, z: z, bak: { x: bx, y: by, z: bz } }; }
      N.safakKamera = K3(38, 20, 58, 0, 7, 6);                 // genel: ada, kule, iskele (güneydoğudan)
      N.safakKamera.genel = K3(38, 20, 58, 0, 7, 6);
      N.safakKamera.gumruk = K3(-18, 9, 52, 2, 6, 14);         // iskele koyu + gümrük motoru, arkada ada ve kule
      N.safakKamera.motor = K3(16, 9, 56, 1, 6, 16);           // iskeleden ayrılan motor
      N.safakKamera.bos = K3(-44, 11, 24, -12, 6, -1);           // batı koyu (boş kumsal), yokuş, arkada kule
      N.safakKamera.gidiyor = K3(-30, 14, 30, -24, 2, -2);      // koydan çıkan Mehtap + ada
      N.safakKamera.enkaz = K3(-14, 16, 34, -22, 3, -4);        // batı kayalıkları, enkaz, kule
      N.ufukKamera = { x: -210, y: 4.5, z: 95, bak: { x: 0, y: 12, z: -4 } };
      N.safakKamera.ufuk = K3(-210, 4.5, 95, 0, 12, -4);
    })();

    /* ---------------- update ---------------- */
    var huzmeAci = 0, kamPos = new T.Vector3(), tmpV = new T.Vector3(), simsekGuc = 0, kiyiSay = 0;
    var spotDir = new T.Vector3();
    D.update = function (dt, t) {
      dt = Math.min(Math.max(dt || 0, 0), 0.1);
      zaman = (t === undefined) ? zaman + dt : t;
      if (!aktif) { // dış dünya gizli: yalnız saatler ve şimşek zamanlayıcısı
        dalga.t += dt;
        if (D.simsekOtomatik) SIM.sonraki -= dt;
        if (SIM.sonraki <= 0) { SIM.sonraki = 7 + Math.random() * 14; simsekBaslat(); }
        if (SIM.t >= 0) { SIM.t += dt; if (SIM.t > 0.75) SIM.t = -1; }
        gemiDurumGuncelle(dt); // gemi durumları (ve 'gemiCarpti' olayı) dış dünya gizliyken de ilerler
        return;
      }
      camera.getWorldPosition(kamPos);
      var rz = clamp(D.ruzgar, 4, 11);
      denizU.uGenlik.value = genlikK();

      // yedi-dalga
      dalga.t += dt;
      var st = dalga.durum();
      denizU.uKab.value = st.h;
      denizU.uKopuk.value = st.h;
      if (st.u >= 0.5 && sonDalga !== st.k) {
        sonDalga = st.k;
        var buyuk = st.k === 6;
        serp(SIYAH.x - 0.6, 1.0, SIYAH.z + 0.6, buyuk ? 160 : 45, buyuk ? 2.4 : 1.4, buyuk ? 9 : 5.5, buyuk ? 2.2 : 1.3, DEV_D.clone().multiplyScalar(buyuk ? 3 : 1));
        serp(SIYAH.x + 1.4, 0.6, SIYAH.z + 1.2, buyuk ? 60 : 20, 1.5, 4.5, 1.2);
        if (buyuk) serp(DUZ.x + 1.0, 0.7, DUZ.z + 1.0, 70, 1.6, 3.5, 1.3, DEV_D.clone().multiplyScalar(2));
        else serp(DUZ.x + 1.2, 0.5, DUZ.z + 0.9, 10, 0.9, 2.5, 0.8);
        try { D.olay('dalga', { k: st.k }); } catch (e) { }
      }
      if (sonDalga === 6 && st.k === 0) sonDalga = -1;

      // kıyıya rastgele vuruşlar
      kiyiSay -= dt;
      if (kiyiSay <= 0 && kiyiNokta.length) {
        kiyiSay = (0.12 + Math.random() * 0.25) / (1 + Math.max(0, rz - 8) * 0.35);
        var kn = kiyiNokta[(Math.random() * kiyiNokta.length) | 0];
        var ek = Math.max(0, rz - 8);
        serp(kn.x, 0.2, kn.z, 10 + (Math.random() * 10 | 0) + (ek * 4 | 0), 1.0 + ek * 0.15, 3.5 + rz * 0.3 + ek * 0.6, 1.4 + ek * 0.15, { x: -kn.nx * 1.5, y: -kn.nz * 1.5 });
      }

      // dev dalga
      if (DEV.aktif) {
        DEV.t += dt;
        devGuncelle();
        var pr = devProfil(DEV.t);
        if (DEV.t > 0.4 && DEV.t < DEV.CARP) { // tepe serpintisi
          DEV.serp = (DEV.serp || 0) - dt;
          if (DEV.serp <= 0) {
            DEV.serp = 0.05;
            for (var c = 0; c < 3; c++) {
              var lat = lerp(-2, 12, Math.random()), q = pr.on - Math.pow(lat - 4, 2) * 0.03 + 0.3;
              serp(DUZ.x + DEV_D.x * q + DEV_P.x * lat, pr.H * 0.92, DUZ.z + DEV_D.y * q + DEV_P.y * lat, 3, 0.8, 1.5, 2.2, { x: DEV_D.x * 6, y: DEV_D.y * 6 });
            }
          }
        }
        if (!DEV.vurdu && DEV.t >= DEV.CARP) {
          DEV.vurdu = true;
          serp(DUZ.x + 0.5, 1.0, DUZ.z + 0.5, 220, 3.5, 11, 3.0, { x: DEV_D.x * 5, y: DEV_D.y * 5 });
          serp(SIYAH.x - 1, 1.0, SIYAH.z, 80, 3, 7, 2.5);
          serp(ISK.x + 1, ISK.y, 31, 60, 2.5, 6, 2.2, { x: DEV_D.x * 4, y: DEV_D.y * 4 });
          for (var cl = -4; cl <= 10; cl += 0.7) { // kırılan duvar boyunca beyaz perde
            var cq = 0.6 - Math.pow(cl - 4, 2) * 0.03;
            serp(DUZ.x + DEV_D.x * cq + DEV_P.x * cl, 1.2, DUZ.z + DEV_D.y * cq + DEV_P.y * cl, 9, 0.9, 9.5, 2.6, { x: DEV_D.x * 4, y: DEV_D.y * 4 });
          }
          CARS.t = 0;
          denizU.uDevKopuk.value = 1;
          try { D.olay('devDalgaVurdu', {}); } catch (e) { }
        }
        if (DEV.t >= DEV.SURE) { DEV.aktif = false; devMesh.visible = false; denizU.uDevA.value = 0; denizU.uDevF.value = -100; }
      }
      carsGuncelle(dt);
      denizU.uDevKopuk.value = Math.max(0, denizU.uDevKopuk.value - dt * 0.22);

      // şimşek
      if (D.simsekOtomatik) SIM.sonraki -= dt;
      if (SIM.sonraki <= 0) { SIM.sonraki = 7 + Math.random() * 14; simsekBaslat(); }
      if (SIM.t >= 0) {
        SIM.t += dt; simsekGuc = simsekDeger(SIM.t);
        if (SIM.t > 0.75) { SIM.t = -1; simsekGuc = 0; }
        boltMesh.visible = SIM.t < 0.38; boltMat.opacity = Math.min(1, 0.35 + simsekGuc * 1.2);
      } else { simsekGuc = 0; boltMesh.visible = false; }
      hemi.intensity = 0.85 + simsekGuc * 3.0;
      ay.intensity = 0.42 + simsekGuc * 2.5;
      if (SF.a > 0) { // şafak: gri-pembe ilk ışık, alçak doğu güneşi
        hemi.intensity = 1.05; hemi.color.setRGB(0.8, 0.76, 0.8); hemi.groundColor.setRGB(0.3, 0.28, 0.3);
        ay.intensity = 0.95; ay.color.setRGB(1.0, 0.82, 0.72); ay.position.set(60, 16, -12); kapiIsik.intensity = 0.5;
      } else if (ay.position.x !== -30) { hemi.color.setHex(0x6f9aa0); hemi.groundColor.setHex(0x141c1d); ay.color.setHex(0xa9d2d6); ay.position.set(-30, 50, 40); kapiIsik.intensity = 1.35; }
      var sisR = scene.fog.color; sisR.copy(sisTaban).lerp(new T.Color(0x8fb0b8), simsekGuc * 0.6);

      // fener huzmesi
      huzmeAci += dt * TAU / 9.0;
      huzmeG.rotation.y = huzmeAci;
      var dirx = Math.cos(huzmeAci), dirz = -Math.sin(huzmeAci);
      spotDir.set(dirx * Math.cos(0.55), -Math.sin(0.55), dirz * Math.cos(0.55));
      spot.target.position.copy(lambaPos).addScaledVector(spotDir, 30);
      spot.target.updateMatrixWorld();
      // kamera yönüne bakan huzme parlaması
      tmpV.copy(kamPos).sub(lambaPos); tmpV.y = 0; tmpV.normalize();
      var hz = Math.max(Math.abs(dirx * tmpV.x + dirz * tmpV.z), 0);
      var flas = Math.pow(hz, 30);
      lambaGlow.scale.setScalar(7 + flas * 26);
      lambaGlow.material.opacity = 0.75 + flas * 0.25;
      huzmeMat.uniforms.uGuc.value = 1.0 + flas * 0.6;
      // 3. perde: fener ışığı açık/kapalı (~1.2 s)
      FI.a = FI.a < FI.h ? Math.min(FI.h, FI.a + dt / 1.2) : Math.max(FI.h, FI.a - dt / 1.2);
      var fe = FI.a * FI.a * (3 - 2 * FI.a);
      lambaMesh.visible = fe > 0.02; lambaMesh.scale.setScalar(0.3 + 0.7 * fe);
      lambaGlow.material.opacity *= fe; lambaGlow.visible = fe > 0.01; huzmeMat.uniforms.uGuc.value *= fe; huzmeG.visible = fe > 0.01;
      spot.intensity = 3.2 * fe * (1 - 0.6 * SF.a); denizU.uSpotG.value = fe; gokU.uHuzmeG.value = fe;
      fenerCamMat.color.setRGB(0.18 + 0.82 * fe, 0.2 + 0.8 * fe, 0.22 + 0.78 * fe);

      // tekdüzen değerler
      var sd = scene.fog.density;
      denizU.uT.value = zaman; denizU.uSisR.value.copy(sisR); denizU.uSisD.value = sd; denizU.uSimsek.value = simsekGuc;
      denizU.uSpotD.value.copy(spotDir); denizU.uKam.value.copy(kamPos);
      gokU.uT.value = zaman; gokU.uSimsek.value = simsekGuc; gokU.uUfuk.value.copy(sisR); gokU.uRuz.value = rz / 7.5;
      gokU.uHuzme.value.set(dirx, 0.08, dirz);
      gok.position.copy(kamPos);
      yagU.uKam.value.copy(kamPos); yagU.uT.value = zaman; yagU.uHiz.value.set((rz - 4) * 1.15, -15 - rz * 0.6, (rz - 4) * 0.7); yagU.uSisR.value.copy(sisR); yagU.uSisD.value = sd; yagU.uSimsek.value = simsekGuc; yagU.uYog.value = clamp((rz - 8) / 3, 0, 1);
      spU.uSisR.value.copy(sisR); spU.uSisD.value = sd; spU.uSimsek.value = simsekGuc; carsU.uSimsek.value = simsekGuc;
      var hgt = renderer && renderer.domElement ? renderer.domElement.height : 600;
      spU.uOlcek.value = hgt * 0.5 / Math.tan((camera.fov || 60) * PI / 360) * 0.25;
      devU.uT.value = zaman; devU.uSisR.value.copy(sisR); devU.uSisD.value = sd; devU.uSimsek.value = simsekGuc; devU.uKam.value.copy(kamPos); devU.uSpotD.value.copy(spotDir);
      cimenU.value = zaman * (rz / 7.5);
      cimenYatU.value = clamp((rz - 8) / 3, 0, 1); // 8 boforun üstünde otlar rüzgârla yatar
      serpGuncelle(dt);
      gemiGuncelle(dt);
      batiGuncelle(dt);
    };

    var aktif = true, disSis = scene.fog;
    D.setAktif = function (acik) {
      acik = !!acik;
      aktif = acik;
      root.visible = acik;
      if (acik) {
        scene.fog = disSis; scene.background = null;
        var _d = dalga.durum(); sonDalga = _d.u >= 0.5 ? _d.k : -1; // geri dönüşte birikmiş dalga olayı patlamasın
      } else {
        if (scene.fog === disSis) scene.fog = null;
        boltMesh.visible = false;
      }
    };
    D.aktifMi = function () { return aktif; };
    D.gece = { lambaPos: lambaPos, huzme: function () { return huzmeAci; }, dev: DEV };
    D.update(0, 0);
    return D;
  }

  F.Dunya = { create: create, _ic: { INIS_MERDIVEN: INIS_MERDIVEN, araziH: araziH, zemin: zemin, zemin0: zemin0, platoR: platoR, yolQ: yolQ, BATI: BATI, batiYurur: batiYurur, cizgiQ: cizgiQ, cizgiH: cizgiH, BY: BY, BK: BKOL, koyH: koyH, koyXw: koyXw } };
})();
