/* Fener 3D — F.Karakter (karakter modülü)
 * Modeller js/karakter_veri.js içinde base64 GLB (window.F_KARAKTER_GLB) olarak gömülüdür.
 * Tüm hareketler JavaScript'te yordamsal kemik animasyonudur: kalça/omurga FK, bacak ve kollar 2 kemikli IK.
 * Model uzayı: orijin ayaklarda, +Z ileri, +X karakterin solu, +Y yukarı.
 */
(function () {
  'use strict';
  var F = window.F = window.F || {};
  var T = THREE;
  var GLB = {};          // tip -> THREE.Group (çözülmüş kaynak sahne)
  var yukleSozu = null;

  // ------------------------------------------------------------------ yardımcılar
  var DEG = Math.PI / 180;
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ss(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function ease(t) { return 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1)); }
  function b64(s) {
    var bin = atob(s), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  // Catmull-Rom anahtar kareleri (eşit aralıklı, döngüsüz): pts = [[..],[..],...], t 0..1
  function egri(pts, t) {
    var n = pts.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    return p1.map(function (_, j) {
      var a = p0[j], b = p1[j], c = p2[j], d = p3[j];
      return 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
    });
  }
  // anahtar kareler: [[t, [değerler...]], ...] -> kosinüs ara değerli dizi
  function anahtar(keys, t) {
    if (t <= keys[0][0]) return keys[0][1].slice();
    for (var i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        var a = keys[i - 1], b = keys[i], u = ease((t - a[0]) / (b[0] - a[0]));
        return a[1].map(function (v, j) { return lerp(v, b[1][j], u); });
      }
    }
    return keys[keys.length - 1][1].slice();
  }

  var _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _v4 = new T.Vector3(), _v5 = new T.Vector3();
  var _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion();
  var X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);

  // SkeletonUtils.clone eşdeğeri (r128 çekirdeğinde yok): sahneyi kopyala, iskeleti yeni kemiklere bağla
  function klonla(src) {
    var kl = src.clone(true);
    var sa = [], ka = [];
    src.traverse(function (o) { sa.push(o); });
    kl.traverse(function (o) { ka.push(o); });
    var map = new Map();
    sa.forEach(function (o, i) { map.set(o, ka[i]); });
    ka.forEach(function (o, i) {
      var s = sa[i];
      if (s.isSkinnedMesh) {
        var bones = s.skeleton.bones.map(function (b) { return map.get(b); });
        o.bind(new T.Skeleton(bones, s.skeleton.boneInverses), s.bindMatrix);
      }
    });
    return kl;
  }

  // ------------------------------------------------------------------ Karakter
  function Karakter(tip, opts) {
    var takma = TAKMA[tip], kaynak = takma ? takma.tip : tip;      // 3. perde: 'adam' (bekçi ağı, yeniden boyalı), 'genc' (Can ağı, büyük, ıslak)
    if (!GLB[kaynak]) throw new Error('F.Karakter: bilinmeyen ya da yüklenmemiş tip: ' + tip);
    if (takma) opts = takma.ayar(opts || {});
    var bilgi = (window.F_KARAKTER_BILGI || {})[kaynak] || {};
    this.tip = tip;
    this.kaynak = kaynak;
    this.bilgi = bilgi;
    this.root = new T.Group(); this.root.name = 'karakter_' + tip;
    this.govde = new T.Group(); this.root.add(this.govde);
    var sc = klonla(GLB[kaynak]);
    this.govde.add(sc);
    var B = this.B = {}, list = this.kemikler = [];
    var self = this;
    this.aks = {};
    sc.traverse(function (o) {
      if (o.isBone) { B[o.name] = o; list.push(o); }
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = true; o.receiveShadow = false;
        var ak = /aks_([a-z]+)/.exec(o.name) || (o.parent && /aks_([a-z]+)/.exec(o.parent.name));
        if (ak) { self.aks[ak[1]] = o; o.visible = false; }
        else self.mesh = o;
      }
    });
    this.q0 = list.map(function (b) { return b.quaternion.clone(); });
    this._ix = {}; list.forEach(function (b, i) { self._ix[b.name] = i; });
    this._kf = { e: 0, y: 0, b: 0, w: 0, goreli: false };
    this._bakS = { yaw: 0, pit: 0, w: 0, ilk: true };
    this.p0 = list.map(function (b) { return b.position.clone(); });
    this.root.updateMatrixWorld(true);
    // dinlenme pozunda model uzayı (= dünya, çünkü kök henüz sahnede değil)
    this.rq = {}; this.rp = {};
    list.forEach(function (b) {
      self.rq[b.name] = b.getWorldQuaternion(new T.Quaternion());
      self.rp[b.name] = b.getWorldPosition(new T.Vector3());
    });
    var kok = B.root;
    this.kokP0 = kok.position.clone();
    this.kokM3 = new T.Matrix3().setFromMatrix4(new T.Matrix4().copy(kok.parent.matrixWorld).invert());
    var rp = this.rp;
    this.bacak = {};
    ['L', 'R'].forEach(function (s) {
      var hip = rp['upperleg01_' + s], kn = rp['lowerleg01_' + s], an = rp['foot_' + s], ball = rp['toe3-1_' + s];
      self.bacak[s] = {
        la: hip.distanceTo(kn), lb: kn.distanceTo(an),
        hipOfs: hip.clone().sub(rp.root),
        A0: an.clone(), B0: ball.clone(),
        H0: new T.Vector3(an.x, 0, an.z - 0.045)
      };
    });
    this.kol = {};
    ['L', 'R'].forEach(function (s) {
      var sh = rp['upperarm01_' + s], el = rp['lowerarm01_' + s], wr = rp['wrist_' + s];
      self.kol[s] = { la: sh.distanceTo(el), lb: el.distanceTo(wr) };
    });
    this.legL = this.bacak.L.la + this.bacak.L.lb;
    this.hipY0 = rp.root.y;
    this.olcek = clamp(this.legL / 0.884, 0.4, 1.2);      // bacak boyuna göre ölçek (yetişkin ≈ 1, çocuk ≈ 0.6)
    this.kolL = this.kol.L.la + this.kol.L.lb;
    this.props = {};
    this.boy = bilgi.boy || 1.75;
    this.suY = bilgi.su || (rp.upperarm01_L.y - 0.14);
    // el / kafa merkezleri, kemik yerel uzayında
    var hb = B.head;
    var hc = new T.Vector3(0, rp.head.y + 0.1, rp.head.z + 0.02);
    if (bilgi.E) hc.set(0, bilgi.E[2] + 0.015, -bilgi.E[1] - 0.075);
    this.basOfs = hb.worldToLocal(hc.clone());
    this._basL = hc.clone();          // baş merkezi, kök yerel (son kareden; bakış açısı için)
    this._basL0 = hc.clone();         // baş merkezi, dinlenme pozunda (model)
    this.elOfs = {};
    ['L', 'R'].forEach(function (s) {
      var c = rp['wrist_' + s].clone().lerp(rp['finger3-1_' + s], 0.6);
      self.elOfs[s] = B['wrist_' + s].worldToLocal(c);
    });
    // parmak kıvırma eksenleri (kemik yerel)
    this.parmakEks = {};
    var ek = bilgi.el_ekseni || {};
    ['L', 'R'].forEach(function (s) {
      var e = ek[s] || { kivir: [s === 'L' ? -1 : 1, 0, 0], bas: [0, 1, 0] };
      var kv = new T.Vector3().fromArray(e.kivir).normalize(), bv = new T.Vector3().fromArray(e.bas).normalize();
      self.parmakEks[s] = {
        f1: kv.clone().applyQuaternion(self.rq['finger3-1_' + s].clone().invert()),
        f2: kv.clone().applyQuaternion(self.rq['finger3-2_' + s].clone().invert()),
        t: bv.clone().applyQuaternion(self.rq['finger1-2_' + s].clone().invert())
      };
    });

    this.t = 0;
    this.faz = 0;
    this.hiz = 0;
    this.hizAyar = null;
    this.bakHedef = null;
    this.s = null; this.onceki = null; this.karisim = 1; this.gecis = 0.2;
    this._buf = new Float32Array(4 + list.length * 4);
    this._bufA = new Float32Array(4 + list.length * 4);
    this._kStr = null;
    this._cantaHazirla();             // sırt çantası olan tipte (Nermin) gizleme dizini hazır olsun
    this._dOlc = 1;
    if (opts) this._ayar4(opts);      // 3. perde: { olcek, renk, basOlcek } (yoksa hiçbir şey değişmez)
    if (opts) this.setAksesuar(opts);
    this.setDurum(tip === 'halil' ? 'suda' : 'dur');
    this.karisim = 1; this.onceki = null;
    this.update(0);
  }
  var KP = Karakter.prototype;

  Object.defineProperty(KP, 'durum', { get: function () { return this.s ? this.s.ad : null; } });

  // aksesuarlar (yalnız Halil'de var): { battaniye: bool, sargi: bool } — ayrı ağlar, kapalıyken çizilmez
  // Nermin: { canta: bool } sırtındaki çanta (varsayılan açık; çantayı elde tutan durumlarda kendiliğinden gizlenir)
  KP.setAksesuar = function (o) {
    o = o || {};
    for (var k in o) if (this.aks[k]) this.aks[k].visible = !!o[k];
    if (o.canta !== undefined && this._cantaHazirla()) this._cantaSirt = !!o.canta;
    if (o.pelerinDar !== undefined && this._pelerinDar) this._pelerinDar(!!o.pelerinDar);   // 3. perde (isteğe bağlı): Şevket'in pelerini daha az açılır
    return this;
  };
  KP.aksesuar = function (ad, acik) {
    if (typeof ad === 'string') {           // 3. perde: k.aksesuar('halat', true) — omuzda ip kangalı (her durumla birlikte)
      if (ad === 'halat') this._halat = !!acik;
      else { var o = {}; o[ad] = acik; this.setAksesuar(o); }
      return this;
    }
    var r = {};
    for (var k in this.aks) r[k] = this.aks[k].visible;
    if (this._cantaG) r.canta = this._cantaSirt;
    if (this._halat) r.halat = true;
    return r;
  };
  KP.setHiz = function (mps) { this.hiz = Math.max(0, +mps || 0); this.hizAyar = true; return this; };
  KP.setBak = function (v) { this.bakHedef = v ? v.clone() : null; return this; };

  KP.setDurum = function (ad, opts) {
    opts = opts || {};
    if (!DURUMLAR[ad]) { console.warn('F.Karakter: bilinmeyen durum', ad); return this; }
    if (this.s && this.s.ad === ad && !opts.yeniden) {
      for (var k in opts) this.s.opts[k] = opts[k];
      if (opts.bak !== undefined) this.setBak(opts.bak);
      return this;
    }
    if (opts.bak !== undefined) this.setBak(opts.bak);
    if (this.s) {
      if (this.karisim < 1) { this._bufA.set(this._buf); this.onceki = { snap: new Float32Array(this._buf) }; }
      else this.onceki = this.s;
      this.karisim = 0;
      this.gecis = opts.gecis != null ? opts.gecis : 0.2;
    }
    this.s = { ad: ad, opts: opts, t: 0, faz: 0, birakti: false };
    return this;
  };

  KP.el = function (side, hedef) {
    side = side === 'R' ? 'R' : 'L';
    this.root.updateMatrixWorld(true);
    return this.B['wrist_' + side].localToWorld((hedef || new T.Vector3()).copy(this.elOfs[side]));
  };
  // omuz (üst kol başı) dünya konumu: 'L' | 'R' — yaslanma / bakış hedefi için
  KP.omuz = function (side, hedef) {
    this.root.updateMatrixWorld(true);
    return this.B['upperarm01_' + (side === 'R' ? 'R' : 'L')].getWorldPosition(hedef || new T.Vector3());
  };
  KP.bas = function (hedef) {
    this.root.updateMatrixWorld(true);
    return this.B.head.localToWorld((hedef || new T.Vector3()).copy(this.basOfs));
  };

  // ---- poz temel işlemleri ----
  KP._sifirla = function () {
    var l = this.kemikler;
    for (var i = 0; i < l.length; i++) { l[i].quaternion.copy(this.q0[i]); l[i].position.copy(this.p0[i]); }
    this.govde.position.set(0, 0, 0);
  };
  // dinlenme hizalı model ekseni etrafında yerel döndürme (FK, ebeveyn hareketini miras alır)
  KP._don = function (ad, eks, aci) {
    if (!aci) return;
    var b = this.B[ad];
    _v1.copy(eks).applyQuaternion(_q1.copy(this.rq[ad]).invert());
    b.quaternion.multiply(_q2.setFromAxisAngle(_v1, aci));
  };
  KP._kalca = function (x, y, z) {     // kök kemiğini model uzayında (dinlenmeye göre) kaydır
    var b = this.B.root;
    b.position.copy(this.kokP0).add(_v1.set(x, y, z).applyMatrix3(this.kokM3));
  };
  KP._dunyaDon = function (b, q) {       // dünya uzayında döndürme uygula
    var qb = b.getWorldQuaternion(_q2), qp = b.parent.getWorldQuaternion(_q3);
    qb.premultiply(q);
    b.quaternion.copy(qp.invert().multiply(qb));
    b.updateMatrixWorld(true);
  };
  KP._dunyaYon = function (b, qw) {      // kemiğin dünya yönelimini doğrudan ata
    var qp = b.parent.getWorldQuaternion(_q3);
    b.quaternion.copy(qp.invert().multiply(qw));
    b.updateMatrixWorld(true);
  };
  KP._m2w = function (v) { return this.govde.localToWorld(v); };
  KP._nisan = function (b, cocuk, hedefW) {
    var h = b.getWorldPosition(_v2), c = cocuk.getWorldPosition(_v3);
    c.sub(h).normalize();
    _v4.copy(hedefW).sub(h).normalize();
    this._dunyaDon(b, _q1.setFromUnitVectors(c, _v4));
  };
  // iki kemikli IK: üst, alt, uç kemik; hedef ve kutup model uzayında; bukDir = dinlenmede alt parçanın büküldüğü yön (model)
  KP._ik = function (ust, alt, uc, la, lb, hedefM, kutupM, bukDir) {
    la *= this._dOlc; lb *= this._dOlc;      // 3. perde: gövde ölçekliyse (genc) uzunluklar dünya biriminde (ölçek 1'de değişmez)
    var B = this.B, U = B[ust], A = B[alt], E = B[uc];
    var gq = this.govde.getWorldQuaternion(new T.Quaternion());
    var H = U.getWorldPosition(new T.Vector3());
    var Tg = this._m2w(hedefM.clone());
    var D = Tg.clone().sub(H), d0 = D.length();
    var d = clamp(d0, Math.abs(la - lb) + 0.01, (la + lb) * 0.9995);
    var dir = D.multiplyScalar(1 / Math.max(d0, 1e-6));
    var x = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x));
    var p = kutupM.clone().applyQuaternion(gq);
    p.sub(_v5.copy(dir).multiplyScalar(p.dot(dir))).normalize();
    var K = H.clone().addScaledVector(dir, x).addScaledVector(p, h);
    var W = H.clone().addScaledVector(dir, d);
    this._nisan(U, A, K);
    // eklem menteşesini bükülme düzlemine çevir (bükülme)
    if (bukDir && h > 0.02) {
      var ud = K.clone().sub(H).normalize();
      var qNow = U.getWorldQuaternion(new T.Quaternion());
      var qRest = gq.clone().multiply(this.rq[ust]);
      var ant = bukDir.clone().applyQuaternion(gq).applyQuaternion(qRest.invert()).applyQuaternion(qNow);
      ant.sub(ud.clone().multiplyScalar(ant.dot(ud)));
      var want = W.clone().sub(K); want.sub(ud.clone().multiplyScalar(want.dot(ud)));
      if (ant.lengthSq() > 1e-6 && want.lengthSq() > 1e-6) {
        ant.normalize(); want.normalize();
        var ang = Math.atan2(ud.dot(_v5.crossVectors(ant, want)), clamp(ant.dot(want), -1, 1));
        this._dunyaDon(U, _q1.setFromAxisAngle(ud, ang));
      }
    }
    this._nisan(A, E, W);
  };
  // bacak: ayak bileği hedefi (model), ayak eğimi (rad, + = topuk kalkık), parmak düz kalsın mı
  KP._bacak = function (s, ank, egim, parmakDuz, kutup) {
    var sg = s === 'L' ? 1 : -1;
    var b = this.bacak[s];
    this._ik('upperleg01_' + s, 'lowerleg01_' + s, 'foot_' + s, b.la, b.lb, ank,
      kutup || new T.Vector3(0.12 * sg, 0, 1), new T.Vector3(0, 0, -1));
    var gq = this.govde.getWorldQuaternion(new T.Quaternion());
    var yaw = this._ayakYaw ? this._ayakYaw[s] || 0 : 0;
    var q = gq.clone().multiply(_q1.setFromAxisAngle(Y, yaw)).multiply(_q2.setFromAxisAngle(X, egim || 0)).multiply(this.rq['foot_' + s]);
    this._dunyaYon(this.B['foot_' + s], q);
    if (parmakDuz && egim > 0) {
      var q2 = gq.clone().multiply(_q1.setFromAxisAngle(Y, yaw)).multiply(this.rq['toe3-1_' + s]);
      this._dunyaYon(this.B['toe3-1_' + s], q2);
    }
  };
  // ayak topu / topuk dönme noktasına göre ayak bileği konumu
  KP._ayakBilek = function (s, ballX, ballZ, egim, kalk) {
    var b = this.bacak[s];
    var out = new T.Vector3();
    if (egim >= 0) {
      out.copy(b.A0).sub(b.B0).applyAxisAngle(X, egim).add(_v1.set(ballX, b.B0.y, ballZ));
    } else {
      var hz = ballZ - (b.B0.z - b.H0.z);
      out.copy(b.A0).sub(b.H0).applyAxisAngle(X, egim).add(_v1.set(ballX - (b.B0.x - b.H0.x), 0, hz));
    }
    out.y += kalk || 0;
    return out;
  };
  KP._kol = function (s, elM, kutupM) {
    var k = this.kol[s];
    this._ik('upperarm01_' + s, 'lowerarm01_' + s, 'wrist_' + s, k.la, k.lb, elM, kutupM, new T.Vector3(0, 0, 1));
    // bilek: el önkolun devamı olsun (dinlenme pozundaki bilek bükümünü düzelt); bilekBuk (rad) avuç içine doğru bükme
    var B = this.B, w = B['wrist_' + s];
    var e = B['lowerarm01_' + s].getWorldPosition(new T.Vector3()), wp = w.getWorldPosition(new T.Vector3());
    var dir = wp.clone().sub(e).normalize();
    this._nisan(w, B['finger3-1_' + s], wp.clone().add(dir));
  };
  // omuz konumu (model uzayı, şu anki poza göre)
  KP._omuz = function (s) {
    var p = this.B['upperarm01_' + s].getWorldPosition(new T.Vector3());
    return this.govde.worldToLocal(p);
  };
  // kol: omuzdan yön tanımlı (abd = yana açılma, sal = öne salınım, dirsek = bükülme), radyan
  KP._kolYon = function (s, abd, sal, dirsek, ice) {
    var sg = s === 'L' ? 1 : -1, k = this.kol[s];
    var S = this._omuz(s);
    var ud = new T.Vector3(0, -1, 0).applyAxisAngle(Z, sg * abd).applyAxisAngle(X, -sal);
    var fd = new T.Vector3(0, -1, 0).applyAxisAngle(Z, sg * abd * 0.5).applyAxisAngle(X, -(sal + dirsek));
    if (ice) fd.applyAxisAngle(Y, -sg * ice);
    var W = S.clone().addScaledVector(ud, k.la).addScaledVector(fd, k.lb);
    this._kol(s, W, new T.Vector3(sg * 0.3, -0.4, -1));
  };
  KP._parmak = function (s, kivir, bas) {
    var e = this.parmakEks[s], B = this.B;
    B['finger3-1_' + s].quaternion.multiply(_q1.setFromAxisAngle(e.f1, kivir * 65 * DEG));
    B['finger3-2_' + s].quaternion.multiply(_q1.setFromAxisAngle(e.f2, kivir * 85 * DEG));
    B['finger1-2_' + s].quaternion.multiply(_q1.setFromAxisAngle(e.t, (bas == null ? kivir * 0.6 : bas) * 45 * DEG));
  };
  KP._omurga = function (egil, yan, burul) {   // gövde: öne eğilme, yana eğilme, burulma (radyan), 3 omurlara dağıtılır
    var a = ['spine04', 'spine03', 'spine02'];
    for (var i = 0; i < 3; i++) {
      this._don(a[i], X, egil / 3); this._don(a[i], Z, yan / 3); this._don(a[i], Y, burul / 3);
    }
  };
  // ---- baş / boyun ----
  // _kafa(egil, yan, burul): durumun istediği baş duruşu, KÖK çerçevesinde MUTLAK (radyan): egil + = aşağı bakış,
  // yan + = sola yatış, burul + = karakterin soluna dönüş. Gövde ne kadar eğilirse eğilsin boyun bunu telafi eder
  // (insan bakışını yatay tutar); boyun eklem sınırları aşılırsa baş gövdeyle birlikte gider.
  // Uygulama durum bittikten sonra _basUygula'da yapılır (bakış hedefiyle birlikte).
  KP._kafa = function (egil, yan, burul) {
    var k = this._kf; k.e += egil || 0; k.y += yan || 0; k.b += burul || 0;
  };
  // eski davranış: baş gövdeye göre (düşme, uyuklama gibi gövdeyle birlikte giden durumlar)
  KP._kafaGoreli = function (egil, yan, burul) {
    this._kf.goreli = true;
    this._don('neck01', X, egil * 0.4); this._don('neck01', Y, burul * 0.4); this._don('neck01', Z, yan * 0.4);
    this._don('head', X, egil * 0.6); this._don('head', Y, burul * 0.6); this._don('head', Z, yan * 0.6);
  };
  // bakış hedefinin ağırlığı (durum başına; hedef setBak ile verilir)
  KP._bak = function (agirlik) { this._kf.w = agirlik || 0; };
  var BOYUN = [['neck01', 0.35], ['neck02', 0.25], ['head', 0.4]];
  var BAK_YAW = 70 * DEG, BAK_YUKARI = 25 * DEG, BAK_ASAGI = 35 * DEG;
  // boyun eklem sınırları (başın göğse göre dönüşü)
  var EK_YAW = 80 * DEG, EK_ON = 55 * DEG, EK_ARKA = 40 * DEG, EK_YAN = 25 * DEG;
  var _e1 = new T.Euler(), _qa = new T.Quaternion(), _qb = new T.Quaternion(), _qc = new T.Quaternion(), _qd = new T.Quaternion();
  KP._basUygula = function () {
    var kf = this._kf;
    if (kf.goreli) return;
    var bs = this._bakS, w = clamp((kf.w || 0) / 0.5, 0, 1) * bs.w;     // durum ağırlığı ≥ 0.5 → tam bakış
    var pit = lerp(kf.e, bs.pit, w), yaw = lerp(kf.b, bs.yaw, w), rol = kf.y * (1 - 0.6 * w);
    // istenen baş dönüşü (model çerçevesi, dinlenmeye göre)
    _qd.setFromEuler(_e1.set(pit, yaw, rol, 'YXZ'));
    // göğüs (neck01'in ebeveyni) dönüşü, model çerçevesinde
    this.root.updateMatrixWorld(true);
    var par = this.B.neck01.parent;
    _qa.copy(this.govde.getWorldQuaternion(_qa)).invert();
    _qc.copy(_qa).multiply(par.getWorldQuaternion(_qb)).multiply(_qb.copy(this.rq[par.name]).invert());
    // boyun = göğüs⁻¹ · istenen; sınırla (yuvarlanma sınırı dar)
    _qc.invert().multiply(_qd);
    // sınır aşılırsa başı göğüs yönüne doğru çek (slerp) — eksen eksen kırpmak yuvarlanma (kırık boyun) üretir
    if (!this._boyunIcinde(_qc)) {
      var lo = 0, hi = 1;
      _qd.copy(_qc);
      for (var it = 0; it < 7; it++) {
        var m = (lo + hi) / 2;
        _qa.identity().slerp(_qd, m);
        if (this._boyunIcinde(_qa)) lo = m; else hi = m;
      }
      _qc.identity().slerp(_qd, lo);
    }
    for (var i = 0; i < BOYUN.length; i++) {
      var ad = BOYUN[i][0], b = this.B[ad], ix = this._ix[ad];
      _qa.identity().slerp(_qc, BOYUN[i][1]);
      // dinlenme hizalı: q = q0 · rq⁻¹ · F · rq
      _qb.copy(this.rq[ad]).invert().multiply(_qa).multiply(this.rq[ad]);
      b.quaternion.copy(this.q0[ix]).multiply(_qb);
    }
    this.root.updateMatrixWorld(true);
  };
  var _e2 = new T.Euler();
  KP._boyunIcinde = function (q) {
    _e2.setFromQuaternion(q, 'YXZ');
    return _e2.x >= -EK_ARKA && _e2.x <= EK_ON && Math.abs(_e2.y) <= EK_YAW && Math.abs(_e2.z) <= EK_YAN;
  };
  // bakış açılarını hedeften hesapla ve yumuşat (kare başına bir kez, kök çerçevesinde)
  var BAK_TAU = 0.16;
  KP._bakGuncelle = function (dt) {
    var bs = this._bakS, gec = 0, yawT = bs.yaw, pitT = bs.pit;
    if (this.bakHedef) {
      this.root.updateMatrixWorld(true);
      var tL = this.root.worldToLocal(_v1.copy(this.bakHedef));
      var d = tL.sub(this._basL);
      var olc = this.root.getWorldScale(_v2).y;
      var mes = d.length() * olc;
      var yaw = Math.atan2(d.x, d.z), yat = Math.sqrt(d.x * d.x + d.z * d.z);
      var pit = Math.atan2(-d.y, Math.max(yat, 1e-4));
      // çok yakın (< 0.35 m) ya da arkada (erişilemez koni dışında) → nötre dön
      gec = ss(0.35, 0.5, mes) * (1 - ss(100 * DEG, 125 * DEG, Math.abs(yaw)));
      if (yat < 0.12 * this.olcek && d.y < 0) gec *= ss(0.04, 0.12, yat / this.olcek);   // tam ayak dibi: başı kırma
      if (gec > 0) { yawT = clamp(yaw, -BAK_YAW, BAK_YAW); pitT = clamp(pit, -BAK_YUKARI, BAK_ASAGI); }
    }
    if (dt <= 0) { if (bs.w < 0.01 || bs.ilk) { bs.yaw = yawT; bs.pit = pitT; bs.w = gec; bs.ilk = false; } return; }
    var a = 1 - Math.exp(-dt / BAK_TAU);
    if (bs.w < 0.02 && gec > 0) { bs.yaw = yawT; bs.pit = pitT; }      // yeni hedef: açıyı ağırlıkla birlikte aç
    else { bs.yaw += (yawT - bs.yaw) * a; bs.pit += (pitT - bs.pit) * a; }
    bs.w += (gec - bs.w) * a;
    if (bs.w < 1e-3 && gec === 0) bs.w = 0;
  };

  // ------------------------------------------------------------------ yürüyüş / koşu
  // stil: 0 yürü, 1 koş; aksak: Halil'in topallaması (sağ bacak ağrılı: kısa duruş, sert diz, dışa savrulan adım)
  function adimFrekansi(v, stil) {
    return stil ? clamp(1.18 + 0.075 * v, 1.2, 1.65) : clamp(0.62 + 0.27 * v, 0.62, 1.25);
  }
  // boy ölçeğine göre adım frekansı (Froude benzerliği: küçük bacak → daha sık adım)
  function frekans(k, v, stil) {
    var o = k.olcek, r = Math.sqrt(o);
    return adimFrekansi(v / r, stil) / r;
  }
  function varsayilanHiz(k, ad) {
    var o = Math.sqrt(k.olcek);
    return (ad === 'kos' ? 4.5 : (k.tip === 'halil' ? 0.8 : 1.4)) * o;
  }
  KP._yuruyus = function (st, stil, aksak, kolSerbest, kolOlcek) {
    var v = this.hizAyar ? this.hiz / this._dOlc : varsayilanHiz(this, st.ad);
    var o = this.olcek;
    var f = frekans(this, v, stil), C = v / f;
    var ph = this.faz % 1;
    var vn = v / Math.sqrt(o);                                 // ölçekten bağımsız hız
    var ac = clamp(vn / (stil ? 2.5 : 0.8), 0, 1);             // hareket genliği (yavaşta küçük)
    var bacaklar = aksak ? { L: { f0: 0, d: 0.66, adim: 0.85 }, R: { f0: 0.6, d: 0.47, adim: 0.62 } }
                         : { L: { f0: 0, d: stil ? 0.3 : 0.62, adim: 1 }, R: { f0: 0.5, d: stil ? 0.3 : 0.62, adim: 1 } };
    var bias = (stil ? -0.12 : -0.04) * o;
    var lift = (stil ? 0.13 : 0.075) * ac * o;
    var topukEgim = (stil ? 8 : 14) * DEG * ac, parmakEgim = (stil ? 32 : 26) * DEG * ac;
    var genis = stil ? 0.55 : (this.tip === 'nermin' ? 0.55 : 0.72);
    var hedefler = {}, egimler = {}, durus = {}, salinR = -1;
    var self = this;
    ['L', 'R'].forEach(function (s) {
      var lg = bacaklar[s], b = self.bacak[s];
      var p = ((ph - lg.f0) % 1 + 1) % 1, d = lg.d, L = C * d * lg.adim;
      var zc = b.B0.z + bias, x = b.B0.x * genis;
      var bz, eg, kalk = 0;
      if (p < d) {
        var u = p / d;
        bz = zc + L * (0.5 - u);
        eg = u < 0.18 ? -topukEgim * Math.pow(1 - u / 0.18, 2) : (u > 0.55 ? parmakEgim * Math.pow((u - 0.55) / 0.45, 2) : 0);
        if (aksak && s === 'R') eg *= 0.5 * (u > 0.55 ? 0.45 : 1);   // ağrılı ayak: topuk-parmak yuvarlanması az, parmak kalkışı çok az (diz kırılmasın)
        durus[s] = u;
      } else {
        var w = (p - d) / (1 - d);
        var e = stil ? ease(Math.pow(w, 1.25)) : ease(w);
        bz = zc - L / 2 + L * e;
        eg = lerp(parmakEgim, -topukEgim, ss(0.05, 0.95, w));
        if (stil) {
          kalk = lift * Math.sin(Math.PI * Math.pow(w, 0.75));
          bz -= 0.18 * o * ac * Math.sin(Math.PI * Math.min(1, w * 1.6)) * (1 - w);   // topuk geriye (kalçaya) savrulur
          kalk += 0.12 * o * ac * Math.sin(Math.PI * Math.min(1, w * 1.5)) * (1 - w);
        } else kalk = lift * Math.sin(Math.PI * w) * (0.6 + 0.4 * (1 - w));
        if (aksak && s === 'R') {                                 // sert diz: az kaldır, dışa yay çiz
          kalk *= 0.45; eg *= 0.4;
          x -= 0.06 * o * Math.sin(Math.PI * w);
          salinR = w;
        }
        durus[s] = -1;
      }
      hedefler[s] = self._ayakBilek(s, x, bz, eg, kalk);
      egimler[s] = eg;
    });
    // kalça yüksekliği: istenen − bob, iki bacağın da yetişebileceği kadar
    var drop = (stil ? 0.03 + 0.004 * vn : (aksak ? 0.003 : 0.012)) * o;    // 1 cm kalça inişi ≈ 15° diz bükümü: az tut
    var bob = (stil ? -0.025 * ac * Math.cos(4 * Math.PI * (ph - 0.16)) : (aksak ? 0.004 : 0.01) * ac * Math.cos(4 * Math.PI * (ph - 0.28))) * o;
    var sway = (stil ? 0.012 : 0.022) * ac * Math.sin(2 * Math.PI * ph) * o;
    var hz = stil ? 0.02 * ac * o : 0.0;
    var y = this.hipY0 - drop + bob;
    var uR = 0, uL = 0;
    if (aksak) {
      uR = durus.R >= 0 ? Math.sin(Math.PI * durus.R) : 0;
      uL = durus.L >= 0 ? Math.sin(Math.PI * durus.L) : 0;
      // ağrılı bacağa basınca gövde o tarafa yalpalar ve çöker, sağlam bacakta toparlanır
      // ağrılı (sağ) bacakta kısa ve dik duruş; ağırlık sağlam bacağa hızla geçerken gövde o tarafa çöker (baş iner)
      y -= 0.012 * uL * o - 0.004 * uR * o; sway = -0.035 * uR * o + 0.03 * uL * o;
    }
    ['L', 'R'].forEach(function (s) {
      var b = self.bacak[s], A = hedefler[s];
      if (durus[s] < 0 && (stil || aksak)) return;          // koşuda / topallarken salınan bacak kalçayı aşağı çekmesin
      var dx = A.x - (b.hipOfs.x + sway), dz = A.z - (b.hipOfs.z + hz);
      var Lm = (b.la + b.lb) * (aksak ? 0.997 : 0.99);
      var r2 = Lm * Lm - dx * dx - dz * dz;
      if (r2 > 0) y = Math.min(y, A.y - b.hipOfs.y + Math.sqrt(r2));
    });
    var kalkY = this.hipY0;
    this._kalca(sway, y - kalkY, hz);
    var yaw = -(stil ? 11 : 6) * DEG * ac * Math.cos(2 * Math.PI * ph);
    var roll = (stil ? 2.5 : 3.5) * DEG * ac * Math.sin(2 * Math.PI * ph);
    if (aksak) roll = -7 * DEG * uR + 2 * DEG * uL - (salinR >= 0 ? 6 * DEG * Math.sin(Math.PI * salinR) : 0);   // salınımda sağ kalça kalkar (sert bacak yerden geçsin)
    var lean = stil ? (9 + 1.9 * vn) * DEG : (2 + 1.5 * vn) * DEG;
    if (aksak) lean += 2 * DEG + 4 * DEG * uR;                 // topallarken dik kal: eğilme yalnız ağrılı adımda, az
    this._don('root', Y, yaw); this._don('root', Z, roll);
    // koşuda göğüs kalçanın tersine burulur (omuzlar kollarla birlikte döner)
    this._omurga(lean, -roll * 0.8 + (aksak ? 4 * DEG * uR : 0), -yaw * (stil ? 2.3 : 1.6));
    this._kafa((stil ? 3 : 1) * DEG * ac + bob * 0.6 / o, 0, 0);          // baş sabit, bakış yatay
    this.root.updateMatrixWorld(true);
    this._ayakYaw = { L: yaw * 0.5, R: yaw * 0.5 };
    if (salinR >= 0) {
      // ağrılı bacak salınımda neredeyse dümdüz: bilek kalçadan bacak boyunun %99.3'ü uzakta, yerden en az 6 mm yukarıda
      var bR = this.bacak.R, HR = this.govde.worldToLocal(this.B.upperleg01_R.getWorldPosition(new T.Vector3()));
      var AR = hedefler.R, Ls = (bR.la + bR.lb) * 0.993, ddx = AR.x - HR.x, ddz = AR.z - HR.z, r2s = Ls * Ls - ddx * ddx - ddz * ddz;
      if (r2s > 0) AR.y = Math.max(bR.A0.y + 0.006 * o + Math.max(0, -egimler.R) * 0.0, HR.y - Math.sqrt(r2s));
    }
    this._bacak('L', hedefler.L, egimler.L, true);
    this._bacak('R', hedefler.R, egimler.R, true);
    this._ayakYaw = null;
    if (kolSerbest !== false) {
      var ko = kolOlcek == null ? 1 : kolOlcek;
      var A = (stil ? 46 : 16 + 9 * Math.min(vn, 2.2)) * DEG * ac * ko;
      var sw = Math.cos(2 * Math.PI * (ph - 0.04));
      var el0 = stil ? 84 * DEG : (14 + 6 * vn) * DEG;
      var abd = stil ? 12 * DEG : 9 * DEG;
      var geri = stil ? 10 * DEG : 3 * DEG;
      // koşu: öne giden kol göğüs önüne (içe) gelir, dirsek daha çok bükülür; köprücük kemiği kolla döner
      var iceL = stil ? (10 + 14 * Math.max(0, -sw)) * DEG : 4 * DEG, iceR = stil ? (10 + 14 * Math.max(0, sw)) * DEG : 4 * DEG;
      this._kolYon('L', abd, -A * sw - geri, el0 + (stil ? 16 * DEG * Math.max(0, -sw) - 8 * DEG * Math.max(0, sw) : 10 * DEG * Math.max(0, -sw)), iceL);
      this._kolYon('R', abd, A * sw - geri, el0 + (stil ? 16 * DEG * Math.max(0, sw) - 8 * DEG * Math.max(0, -sw) : 10 * DEG * Math.max(0, sw)), iceR);
      this._parmak('L', stil ? 0.75 : 0.3, stil ? 0.5 : 0.2); this._parmak('R', stil ? 0.75 : 0.3, stil ? 0.5 : 0.2);
    }
  };

  // ayakta duruş (ayaklar yerde, dizler hafif bükük)
  KP._dur = function (genis, onArka, cok, kalcaX, kalcaZ) {
    var self = this, b, o = this.olcek;
    onArka *= o; cok = (cok || 0.015) * o * 0.45; kalcaX = (kalcaX || 0) * o; kalcaZ = (kalcaZ || 0) * o;   // 0.45: dizler fazla bükük duruyordu (≈27°)
    var y = this.hipY0 - cok;
    var t = { L: null, R: null };
    ['L', 'R'].forEach(function (s, i) {
      b = self.bacak[s];
      var z = b.B0.z + (s === 'L' ? onArka : -onArka);
      t[s] = self._ayakBilek(s, b.B0.x * genis, z, 0, 0);
    });
    this._kalca(kalcaX || 0, y - this.hipY0, kalcaZ || 0);
    return t;
  };

  // ------------------------------------------------------------------ durumlar
  var DURUMLAR = {};

  // dur: ayakta bekleme. opts.ruzgar (0..1, varsayılan bekçide 1, diğerlerinde 0.3): rüzgâra karşı yalpalama
  DURUMLAR.dur = function (k, st) {
    var t = k.t;
    var rz = st.opts.ruzgar != null ? st.opts.ruzgar : (k.tip === 'bekci' ? 1 : 0.3);
    var ruzgar = (Math.sin(t * 0.7) * 0.6 + Math.sin(t * 1.9 + 1) * 0.3 + Math.sin(t * 0.23) * 0.4) * rz;
    var nefes = Math.sin(t * 2 * Math.PI / 4.2);
    var ayak = k._dur(1.1, 0.07, 0.025 + 0.004 * nefes, 0.012 * ruzgar, -0.01);
    k._omurga((5 + 1.2 * ruzgar) * DEG, 1.2 * DEG * ruzgar, 3 * DEG);
    k._don('spine02', X, -1.2 * DEG * nefes);
    k._don('clavicle_L', Z, 2 * DEG * nefes); k._don('clavicle_R', Z, -2 * DEG * nefes);
    k._kafa(0.8 * DEG * ruzgar, 0.4 * DEG * ruzgar, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    k._kolYon('L', 11 * DEG, 4 * DEG + 2 * DEG * ruzgar, 22 * DEG, 6 * DEG);
    k._kolYon('R', 11 * DEG, 4 * DEG - 2 * DEG * ruzgar, 22 * DEG, 6 * DEG);
    k._parmak('L', 0.3, 0.4); k._parmak('R', 0.3, 0.4);
    k._bak(0.8);
  };

  DURUMLAR.yuru = function (k, st) {
    if (k.tip === 'halil') {
      k._yuruyus(st, 0, true, false);
      halilKolTut(k, 0.3);
      return;
    }
    k._yuruyus(st, 0, false, true);
    k._bak(0.5);
  };

  DURUMLAR.kos = function (k, st) {
    k._yuruyus(st, 1, false, true);
    k._bak(0.3);
  };

  // eğil: diz çök, bir kolu aşağı/öne uzat (Halil'i çekmek için). opts.hedef: uzanılacak dünya noktası, opts.kol: 'R' | 'L'
  DURUMLAR.egil = function (k, st) {
    var o = st.opts, s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = ease(Math.min(1, st.t / 0.45));
    var hedef = new T.Vector3(sg * 0.12, 0.05, 0.85);
    if (o.hedef) { hedef = k.govde.worldToLocal(o.hedef.clone()); }
    var derin = clamp((0.6 - hedef.y) / 0.9, 0, 1);         // hedef alçaldıkça daha fazla eğil
    var nefes = Math.sin(k.t * 2.4);
    var bs = k.bacak[s], bd = k.bacak[d];
    // uzanan tarafın ayağı önde (diz yukarıda), diğer diz yerde
    var Aon = k._ayakBilek(s, bs.B0.x * 1.5, bs.B0.z + 0.32 * g, 0, 0);
    var Aark = k._ayakBilek(d, bd.B0.x * 1.3, lerp(bd.B0.z, bd.B0.z - 0.42, g), lerp(0, 55 * DEG, g), 0);
    var hy = lerp(k.hipY0 - 0.02, 0.56, g);
    k._kalca(sg * 0.03 * g, hy - k.hipY0, -0.1 * g);
    k._omurga(lerp(5, 38 + 22 * derin, g) * DEG + 0.8 * DEG * nefes, 0, -sg * 10 * DEG * g);
    k._kafa(lerp(0, 28 + 10 * derin, g) * DEG, 0, sg * 5 * DEG * g);
    k.root.updateMatrixWorld(true);
    k._bacak(s, Aon, 0, false, new T.Vector3(sg * 0.25, 0.3, 1));
    k._bacak(d, Aark, lerp(0, 55 * DEG, g), true, new T.Vector3(-sg * 0.1, -0.2, 1));
    // uzanan el
    var S = k._omuz(s);
    var h0 = S.clone().add(new T.Vector3(sg * 0.12, -0.45, 0.25));
    var hh = h0.lerp(hedef, g);
    hh.y += 0.015 * nefes;
    k._kol(s, hh, new T.Vector3(sg * 0.6, -0.2, -0.6));
    // diğer el öndeki dizin üstünde
    var diz = k.govde.worldToLocal(k.B['lowerleg01_' + s].getWorldPosition(new T.Vector3()));
    var de = diz.clone().add(new T.Vector3(0, 0.07, -0.02));
    var dd = k._omuz(d).add(new T.Vector3(-sg * 0.05, -0.55, 0.1));
    k._kol(d, dd.lerp(de, g), new T.Vector3(-sg * 0.5, -0.3, -1));
    k._parmak(s, lerp(0.5, 0.35, g)); k._parmak(d, 0.6);
    k._bak(0.6);
  };

  // ip atma: ≈1 sn tek seferlik, sonra 'dur'. opts.onBirak(k) bırakma anında, opts.onBitti(k) sonunda çağrılır
  var AT_SURE = 1.05, AT_BIRAK = 0.5;
  DURUMLAR.at = function (k, st) {
    var o = st.opts, t = st.t / AT_SURE;
    if (!st.birakti && t >= AT_BIRAK / AT_SURE) { st.birakti = true; if (o.onBirak) try { o.onBirak(k); } catch (e) { console.error(e); } }
    // [gövde burulma, eğilme, kalça z, sağ el x,y,z, sol el x,y,z]
    var K = anahtar([
      [0.00, [0, 4, 0.0, -0.22, 0.95, 0.15, 0.12, 1.0, 0.25]],
      [0.30, [-38, -6, -0.08, -0.38, 1.72, -0.32, 0.18, 1.15, 0.32]],
      [0.47, [8, 8, 0.02, -0.18, 1.72, 0.55, 0.16, 1.08, 0.3]],
      [0.62, [28, 16, 0.08, 0.02, 1.2, 0.6, 0.18, 1.05, 0.3]],
      [1.00, [0, 4, 0.0, -0.22, 0.95, 0.15, 0.12, 1.0, 0.25]]
    ], t);
    var ayak = k._dur(1.45, 0.17, 0.04, 0, K[2]);
    k._don('root', Y, K[0] * 0.35 * DEG);
    k._omurga(K[1] * DEG, 0, K[0] * 0.65 * DEG);
    k._kafa(-4 * DEG, 0, K[0] * 0.3 * DEG);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, t > 0.25 && t < 0.4 ? 0 : 0);
    k._kol('R', new T.Vector3(K[3], K[4], K[5]), new T.Vector3(-0.6, -0.5, -0.4));
    k._kol('L', new T.Vector3(K[6], K[7], K[8]), new T.Vector3(0.6, -0.6, -0.6));
    k._parmak('R', t < 0.47 ? 0.8 : 0.25); k._parmak('L', 0.8);
    if (st.t >= AT_SURE && !st.bitti) {
      st.bitti = true;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (k.s === st) k.setDurum('dur', { gecis: 0.25 });
    }
  };

  // tırman: duvara dönük kısa tırmanma / iniş döngüsü (oyun kökü aşağı/yukarı taşır). opts.hiz: döngü/sn (varsayılan 0.9)
  DURUMLAR.tirman = function (k, st) {
    var o = st.opts;
    var c = st.t * (o.hiz || 0.9) * 2 * Math.PI;
    var a = Math.sin(c), b2 = Math.cos(c);
    var hy = k.hipY0 - 0.2 + 0.03 * Math.abs(a);
    k._kalca(0.03 * a, hy - k.hipY0, -0.16);
    k._omurga(22 * DEG, 3 * DEG * a, 6 * DEG * a);
    k._kafa(4 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var bl = k.bacak.L, br = k.bacak.R;
    var L = k._ayakBilek('L', bl.B0.x * 1.15, bl.B0.z + 0.02, 0, Math.max(0, a) * 0.38);
    var R = k._ayakBilek('R', br.B0.x * 1.15, br.B0.z + 0.02, 0, Math.max(0, -a) * 0.38);
    L.z += Math.max(0, a) * 0.12; R.z += Math.max(0, -a) * 0.12;
    k._bacak('L', L, -15 * DEG * Math.max(0, a), false, new T.Vector3(0.12, 0, 1));
    k._bacak('R', R, -15 * DEG * Math.max(0, -a), false, new T.Vector3(-0.12, 0, 1));
    k._kol('L', new T.Vector3(0.24, 1.38 + 0.2 * Math.max(0, -a) + 0.06 * b2, 0.34), new T.Vector3(0.6, -0.8, -0.2));
    k._kol('R', new T.Vector3(-0.24, 1.38 + 0.2 * Math.max(0, a) - 0.06 * b2, 0.34), new T.Vector3(-0.6, -0.8, -0.2));
    k._parmak('L', 0.75); k._parmak('R', 0.75);
  };

  // düş: geriye devrilip sırtüstü yere düşer ve öyle kalır (kötü son)
  DURUMLAR.duser = function (k, st) {
    var t = st.t, u = clamp(t / 0.95, 0, 1);
    var sek = t > 0.95 ? Math.exp(-(t - 0.95) * 8) * Math.sin((t - 0.95) * 22) * 0.02 : 0;
    // [kalça y, kalça z, gövde dönüşü (derece, geriye)]
    var K = egri([[k.hipY0, 0, 0], [k.hipY0 - 0.12, -0.08, -12], [0.5, -0.28, -32], [0.16, -0.45, -62], [0.13, -0.52, -84], [0.13, -0.54, -88]], u);
    k._kalca(0, K[0] + sek - k.hipY0, K[1]);
    k._don('root', X, K[2] * DEG);
    var e = ss(0, 1, u);
    k._omurga(lerp(0, 12, e) * DEG - 15 * DEG * Math.sin(Math.PI * clamp(u * 1.6, 0, 1)), 0, 5 * DEG * e);
    k._kafaGoreli(lerp(-5, 22, e) * DEG, 0, 18 * DEG * e);
    k.root.updateMatrixWorld(true);
    ['L', 'R'].forEach(function (s, i) {
      var b = k.bacak[s], sg = s === 'L' ? 1 : -1;
      var A = k._ayakBilek(s, b.B0.x * lerp(1, 1.6, e), b.B0.z + lerp(0, i ? 0.08 : 0.2, e), lerp(0, -25, e) * DEG, 0);
      A.y += 0.12 * Math.sin(Math.PI * clamp((u - 0.35) / 0.5, 0, 1)) * (i ? 1 : 0.6);   // çarpınca ayaklar sekiyor
      k._bacak(s, A, lerp(0, -25, e) * DEG, false, new T.Vector3(sg * 0.35, 0.6, 1));
    });
    // kollar: öne/yukarı savrulur, sonra yanlara açılıp yere düşer
    var fl = Math.sin(Math.PI * clamp(u * 1.3, 0, 1));
    k._kolYon('L', lerp(12, 75, e) * DEG, lerp(5, 75, fl) * DEG, lerp(20, 35, e) * DEG);
    k._kolYon('R', lerp(12, 65, e) * DEG, lerp(5, 95, fl) * DEG, lerp(20, 50, e) * DEG);
    k._parmak('L', 0.3); k._parmak('R', 0.4);
  };

  // ---- Halil ----
  function suOfset(k, st, cok) {
    var t = k.t;
    var bob = 0.035 * Math.sin(t * 2 * Math.PI * 0.42) + 0.014 * Math.sin(t * 2 * Math.PI * 1.07 + 1.3);
    k.govde.position.y = (-k.suY * cok + bob * cok) * k._dOlc;
    return bob;
  }
  function suBacak(k, t) {   // su içinde bacak çevirme
    var w = t * 2 * Math.PI * 0.55;
    ['L', 'R'].forEach(function (s, i) {
      var b = k.bacak[s], sg = s === 'L' ? 1 : -1, a = w + i * Math.PI;
      var A = new T.Vector3(b.B0.x * 1.5, 0.32 + 0.12 * Math.sin(a), b.A0.z + 0.05 + 0.13 * Math.cos(a));
      k._bacak(s, A, 25 * DEG, false, new T.Vector3(sg * 0.2, 0, 1));
    });
  }
  DURUMLAR.suda = function (k, st, salla) {
    var o = st.opts, t = k.t;
    var cok = o.suda === false ? 0 : 1;
    var bob = suOfset(k, st, cok);
    k._kalca(0, -0.02, -0.04);
    k._omurga((10 + 3 * Math.sin(t * 1.3)) * DEG, 4 * DEG, 8 * DEG);
    k._kafa(-5 * DEG, 0, 12 * DEG);
    k.root.updateMatrixWorld(true);
    suBacak(k, t);
    // sol el kayada
    var S = k._omuz('L');
    var tut;
    if (o.tutamak) tut = k.govde.worldToLocal(o.tutamak.clone());
    else tut = S.clone().add(new T.Vector3(0.22, 0.17 - bob * 0.8, 0.38));
    k._kol('L', tut, new T.Vector3(0.7, -0.5, -0.3));
    k._parmak('L', 0.8, 0.5);
    if (salla) {
      var SR = k._omuz('R');
      var dal = Math.sin(t * 2 * Math.PI * 1.6);
      var dirsek = SR.clone().add(new T.Vector3(-0.17, 0.24, 0.05));
      var ucu = dirsek.clone().add(new T.Vector3(-0.07 + dal * 0.14, 0.24 - Math.abs(dal) * 0.03, 0.03));
      k._kol('R', ucu, new T.Vector3(-1, 0.2, -0.2));
      k._parmak('R', 0.05, 0.0);
      k._kf.e = k._kf.b = 0; k._kafa(-4 * DEG, 0, -4 * DEG);
    } else {
      var w = t * 2 * Math.PI * 0.6;
      var SR2 = k._omuz('R');
      var h = SR2.clone().add(new T.Vector3(-0.3, -0.34 - bob * 0.8, 0.16 + 0.1 * Math.sin(w)));
      h.x += 0.05 * Math.cos(w);
      k._kol('R', h, new T.Vector3(-1, 0.3, -0.4));
      k._parmak('R', 0.25);
    }
    k._bak(0.7);
  };
  DURUMLAR.elSalla = function (k, st) { DURUMLAR.suda(k, st, true); };

  // tutun: iki el göğüs önünde ipi kavrar. opts.hedef: ipin gittiği dünya noktası; opts.suda (varsayılan true)
  DURUMLAR.tutun = function (k, st) {
    var o = st.opts, t = k.t;
    var cok = o.suda === false ? 0 : 1;
    var bob = suOfset(k, st, cok);
    var dir = new T.Vector3(0, 0.25, 1);
    if (o.hedef) {
      k.root.updateMatrixWorld(true);
      dir = k.govde.worldToLocal(o.hedef.clone()).sub(new T.Vector3(0, k.suY + 0.15, 0));
      dir.y = clamp(dir.y, -0.3 * Math.abs(dir.z), 2);
      if (dir.z < 0.2) dir.z = 0.2;
    }
    dir.normalize();
    k._kalca(0, -0.02, -0.06);
    k._omurga(-4 * DEG + 2 * DEG * Math.sin(t * 1.7), 0, 4 * DEG);
    k._kafa(-8 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    if (cok) suBacak(k, t);
    else {
      var ay = k._dur(1.3, 0.2, 0.06, 0, -0.04);
      k._bacak('L', ay.L, 0); k._bacak('R', ay.R, 0);
    }
    var gog = new T.Vector3(0, k.suY + 0.1 - bob * 0.5, 0.12);
    var a1 = gog.clone().addScaledVector(dir, 0.36), a2 = gog.clone().addScaledVector(dir, 0.22);
    var cek = 0.03 * Math.sin(t * 2.2);
    a1.addScaledVector(dir, cek); a2.addScaledVector(dir, cek);
    a1.x += 0.03; a2.x -= 0.04;
    k._kol('L', a1, new T.Vector3(0.8, -0.6, -0.2));
    k._kol('R', a2, new T.Vector3(-0.8, -0.6, -0.2));
    k._parmak('L', 0.85, 0.7); k._parmak('R', 0.85, 0.7);
    k._bak(0.6);
  };

  // ayakta: kambur, sağ el sol önkolu tutuyor, titriyor
  function halilKolTut(k, titre) {
    var t = k.t;
    var sL = k._omuz('L');
    // sol önkol karın önünde yatay
    var dirsekL = sL.clone().add(new T.Vector3(0.05, -0.27, 0.07));
    var elL = dirsekL.clone().add(new T.Vector3(-0.2, 0.05, 0.17));
    k._kol('L', elL, new T.Vector3(0.6, -0.6, -0.4));
    k.root.updateMatrixWorld(true);
    var ow = k.B.lowerarm01_L.getWorldPosition(new T.Vector3()).lerp(k.B.wrist_L.getWorldPosition(new T.Vector3()), 0.55);
    var om = k.govde.worldToLocal(ow);
    om.add(new T.Vector3(-0.02, 0.035, 0.04));
    om.y += 0.004 * Math.sin(t * 47) * titre;
    k._kol('R', om, new T.Vector3(-0.7, -0.6, -0.4));
    k._parmak('L', 0.35); k._parmak('R', 0.85, 0.6);
  }
  DURUMLAR.ayakta = function (k, st) {
    var t = k.t;
    var tit = Math.sin(t * 44) * 0.5 + Math.sin(t * 31 + 1) * 0.5;
    var nefes = Math.sin(t * 2 * Math.PI / 3.1);
    var ayak = k._dur(1.1, 0.05, 0.05, 0.015, -0.03);
    k._omurga((17 + 1.5 * nefes) * DEG + 0.5 * DEG * tit, -3 * DEG, 0);
    k._don('clavicle_L', Z, 4 * DEG); k._don('clavicle_R', Z, -4 * DEG);
    k._don('clavicle_L', Y, -5 * DEG); k._don('clavicle_R', Y, 5 * DEG);
    k._kafa(9 * DEG + 0.4 * DEG * tit, 3 * DEG, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    halilKolTut(k, 1);
    k._bak(0.5);
  };

  // ================================================================== ARAYUZ2 durumları (iç mekân)
  // yardımcılar ---------------------------------------------------------
  // dünya noktası → model uzayı (yoksa null)
  KP._yerel = function (v) { if (!v) return null; this.root.updateMatrixWorld(true); return this.govde.worldToLocal(v.clone()); };
  // el merkezini hedefe götürecek bilek hedefi (model): omuzdan hedefe doğru el boyu kadar geri, kol boyuyla sınırlı
  KP._elHedef = function (s, hedefM, pay) {
    var S = this._omuz(s), d = hedefM.clone().sub(S), L = d.length();
    var el = 0.085 * this.olcek, maks = this.kolL * (pay || 0.985);
    var r = clamp(L - el, 0.05, maks);
    return S.add(d.multiplyScalar(r / Math.max(L, 1e-6)));
  };
  // basit sahne nesneleri (tabanca, mikrofon, kelepçe): bileğe bağlı, yalnız ilgili durumda görünür
  var PROP_MAT = null;
  KP._prop = function (ad) {
    if (this.props[ad]) return this.props[ad];
    if (!PROP_MAT) PROP_MAT = {
      koyu: new T.MeshStandardMaterial({ color: 0x141414, roughness: 0.45, metalness: 0.3 }),
      metal: new T.MeshStandardMaterial({ color: 0x6a6a6e, roughness: 0.35, metalness: 0.6 })
    };
    var g = new T.Group(), o = this.olcek, m;
    if (ad === 'tabanca') {
      m = new T.Mesh(new T.BoxGeometry(0.03, 0.035, 0.15), PROP_MAT.koyu); m.position.set(0, 0.035, 0.05); g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.028, 0.09, 0.035), PROP_MAT.koyu); m.position.set(0, -0.005, -0.005); m.rotation.x = -0.25; g.add(m);
    } else if (ad === 'mikrofon') {
      m = new T.Mesh(new T.CylinderGeometry(0.018, 0.014, 0.11, 8), PROP_MAT.koyu); m.position.set(0, 0.035, 0.02); m.rotation.x = 0.5; g.add(m);
      m = new T.Mesh(new T.SphereGeometry(0.024, 8, 6), PROP_MAT.metal); m.position.set(0, 0.085, 0.05); g.add(m);
    } else if (ad === 'kelepce') {
      m = new T.Mesh(new T.TorusGeometry(0.035, 0.006, 4, 12), PROP_MAT.metal); m.position.set(0, 0.03, 0.03); g.add(m);
      m = new T.Mesh(new T.TorusGeometry(0.035, 0.006, 4, 12), PROP_MAT.metal); m.position.set(0, -0.03, 0.06); g.add(m);
    } else { propYap2(ad, g); if (!g.children.length) propYap3(ad, g); }
    g.scale.setScalar(1);
    g.visible = false; g.name = 'prop_' + ad;
    this.root.add(g);
    this.props[ad] = g;
    return g;
  };
  // sahne nesnesini sağ (ya da sol) elin avucuna yerleştir: model uzayında avuç merkezi + kol yönü
  KP._propYerlestir = function (ad, s) { this._prop(ad).userData.goster = s; };
  // 2. perde nesneleri (kâğıt, mektup, çizim, çanta, tabaka, sigara, defter, takılı kelepçe)
  var DOKU = {};
  function tuval(w, h, ciz) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    ciz(c.getContext('2d'), w, h);
    var tx = new T.CanvasTexture(c); tx.anisotropy = 2;
    return tx;
  }
  function dokuMektup() {
    return DOKU.mektup || (DOKU.mektup = tuval(128, 176, function (x, w, h) {
      x.fillStyle = '#e8dfc8'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(40,40,70,0.75)'; x.lineWidth = 1.3;
      var r = 0.37;
      for (var y = 16; y < h - 12; y += 7) {
        x.beginPath(); var x0 = 10 + (y < 20 ? 30 : 0), x1 = w - 10 - ((y * 13) % 23);
        x.moveTo(x0, y);
        for (var xx = x0; xx < x1; xx += 3) { r = (r * 9301 + 49297) % 233280 / 233280; x.lineTo(xx, y + (r - 0.5) * 3); }
        x.stroke();
      }
    }));
  }
  function dokuCizim() {
    return DOKU.cizim || (DOKU.cizim = tuval(128, 96, function (x, w, h) {
      x.fillStyle = '#ebe6da'; x.fillRect(0, 0, w, h);
      x.lineCap = 'round'; x.lineJoin = 'round';
      x.strokeStyle = '#1d3f7a'; x.lineWidth = 3;     // deniz
      x.beginPath(); for (var i = 0; i <= 8; i++) x.lineTo(8 + i * 14, 72 + (i % 2) * 5); x.stroke();
      x.strokeStyle = '#3a2a1a'; x.lineWidth = 3;     // gövde
      x.beginPath(); x.moveTo(26, 52); x.lineTo(102, 52); x.lineTo(90, 68); x.lineTo(36, 68); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(62, 52); x.lineTo(62, 18); x.stroke();
      x.fillStyle = '#c0392b'; x.beginPath(); x.moveTo(62, 18); x.lineTo(84, 26); x.lineTo(62, 34); x.fill();
      x.strokeStyle = '#d01818'; x.lineWidth = 7;     // kocaman çarpı
      x.beginPath(); x.moveTo(14, 10); x.lineTo(114, 88); x.moveTo(114, 10); x.lineTo(14, 88); x.stroke();
    }));
  }
  function kagitGeo(w, h, nx, ny, burus, tohum) {
    var gm = new T.PlaneGeometry(w, h, nx, ny), p = gm.attributes.position, r = tohum || 0.71;
    for (var i = 0; i < p.count; i++) {
      r = (r * 9301 + 49297) % 233280 / 233280;
      var kx = p.getX(i) / w, ky = p.getY(i) / h;
      p.setZ(i, (r - 0.5) * burus + 0.004 * Math.sin(kx * 7 + ky * 3));
    }
    gm.computeVertexNormals();
    return gm;
  }
  function propYap2(ad, g) {
    var M = PROP_MAT, m;
    if (!M.kagit) {
      M.kagit = new T.MeshStandardMaterial({ color: 0xffffff, map: dokuMektup(), roughness: 0.9, side: T.DoubleSide });
      M.cizim = new T.MeshStandardMaterial({ color: 0xffffff, map: dokuCizim(), roughness: 0.9, side: T.DoubleSide });
      M.zarf = new T.MeshStandardMaterial({ color: 0xd9cfb4, roughness: 0.85 });
      M.deri = new T.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.75 });
      M.deriK = new T.MeshStandardMaterial({ color: 0x2c1a0e, roughness: 0.8 });
      M.gumus = new T.MeshStandardMaterial({ color: 0xb8b8bc, roughness: 0.3, metalness: 0.7 });
      M.beyaz = new T.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.8 });
      M.kor = new T.MeshStandardMaterial({ color: 0x401000, emissive: 0xff5010, emissiveIntensity: 0.8 });
      // oyunun karakter malzemelerine verdiği hafif öz ışık (karanlık iç mekânda nesneler simsiyah kalmasın)
      ['kagit', 'cizim', 'zarf', 'deri', 'deriK', 'gumus', 'beyaz'].forEach(function (a) { M[a].emissive.setRGB(0.045, 0.05, 0.06); });
    }
    if (ad === 'mektup') {          // iki yaprak açık mektup (A5), yazılı yüz +Z
      m = new T.Mesh(kagitGeo(0.148, 0.205, 2, 3, 0.006, 0.3), M.kagit); g.add(m);
      m = new T.Mesh(kagitGeo(0.148, 0.205, 2, 3, 0.006, 0.6), M.kagit); m.position.set(0.012, -0.008, -0.004); m.rotation.z = -0.06; g.add(m);
    } else if (ad === 'zarf') {     // katlanmış mektup: ince kutu, uzun kenar +Y, yüz +Z
      m = new T.Mesh(new T.BoxGeometry(0.075, 0.11, 0.005), M.zarf); g.add(m);
    } else if (ad === 'cizim') {    // buruşuk çocuk çizimi (gemi ve çarpı), yüz +Z
      m = new T.Mesh(kagitGeo(0.15, 0.11, 5, 4, 0.016, 0.42), M.cizim); g.add(m);
    } else if (ad === 'canta') {    // küçük deri çanta: ön yüz +Z, üst +Y
      m = new T.Mesh(new T.BoxGeometry(0.25, 0.22, 0.085), M.deri); g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.235, 0.12, 0.006), M.deriK); m.position.set(0, 0.052, 0.045); g.add(m);
      m = new T.Mesh(new T.TorusGeometry(0.05, 0.007, 4, 10, Math.PI), M.deriK); m.position.set(0, 0.11, 0); g.add(m);
    } else if (ad === 'defter') {   // deri kaplı hesap defteri: yüz +Z, uzun kenar +Y
      m = new T.Mesh(new T.BoxGeometry(0.15, 0.21, 0.026), M.deriK); g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.142, 0.2, 0.02), M.beyaz); m.position.set(0.006, 0, 0); g.add(m);
    } else if (ad === 'tabaka') {   // açık gümüş sigara tabakası: taban +Z'ye bakar (avuçta yatık), kapak −Y kenarında dik
      m = new T.Mesh(new T.BoxGeometry(0.085, 0.065, 0.008), M.gumus); g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.085, 0.008, 0.065), M.gumus); m.position.set(0, -0.034, 0.034); m.rotation.x = 0.25; g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.075, 0.055, 0.008), M.beyaz); m.position.set(0, 0.002, 0.008); g.add(m);
    } else if (ad === 'sigara') {   // sigara: eksen +Z, kor ucu +Z
      m = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.07, 6), M.beyaz); m.rotation.x = Math.PI / 2; g.add(m);
      m = new T.Mesh(new T.CylinderGeometry(0.0048, 0.0048, 0.006, 6), M.kor); m.rotation.x = Math.PI / 2; m.position.z = 0.037; g.add(m);
    } else if (ad === 'kelepceT') { // takılı kelepçe: [bilek halkası, boru halkası, zincir]
      g.add(new T.Mesh(new T.TorusGeometry(0.04, 0.007, 4, 12), M.metal));
      g.add(new T.Mesh(new T.TorusGeometry(0.045, 0.007, 4, 12), M.metal));
      g.add(new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 1, 4), M.metal));
    }
  }
  // nesneyi göster; yer: { s: 'L'|'R'|'LR' (avuç / iki avucun ortası) ya da p (model noktası), ofs (model), yon (+Z, model), ust (+Y ipucu) } ya da { fn(g) }
  KP._propGoster = function (ad, yer) { this._prop(ad).userData.goster = yer; };
  KP._avuc = function (s, out) {
    var B = this.B;
    return out.copy(B['wrist_' + s].getWorldPosition(_v4)).lerp(B['finger3-1_' + s].getWorldPosition(_v5), 0.75);
  };
  KP._propKoy2 = function (g, sp) {
    if (sp.fn) { sp.fn(g); return; }
    var pW = new T.Vector3();
    if (sp.p) pW.copy(sp.p);
    else {
      if (sp.s === 'LR') { this._avuc('L', pW); pW.add(this._avuc('R', new T.Vector3())).multiplyScalar(0.5); }
      else this._avuc(sp.s === 'L' ? 'L' : 'R', pW);
      this.govde.worldToLocal(pW);
    }
    if (sp.ofs) pW.add(sp.ofs);
    this.govde.localToWorld(pW);
    var z = (sp.yon || Z).clone().normalize(), up = (sp.ust || Y).clone();
    var x = new T.Vector3().crossVectors(up, z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    var y = new T.Vector3().crossVectors(z, x);
    g.position.copy(this.root.worldToLocal(pW));
    g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
    if (sp.sonra) sp.sonra(g);
  };
  // Nermin'in sırt çantası (tek ağın parçası): gizlemek için o üçgenler çıkarılmış ikinci bir dizin, öznitelikler ortak
  KP._cantaHazirla = function () {
    if (this._cantaG !== undefined) return this._cantaG;
    this._cantaG = null;
    var m = this.mesh, g = m && m.geometry;
    if (!g || !g.index || !g.attributes.skinIndex) return null;
    var ad = m.skeleton.bones.map(function (b) { return b.name; }), i1 = ad.indexOf('spine01'), i2 = ad.indexOf('spine02');
    var si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = si.count, isa = new Uint8Array(n), say = 0;
    for (var i = 0; i < n; i++) {
      var w1 = 0, w2 = 0;
      for (var j = 0; j < 4; j++) {
        var b = si.getX ? [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)][j] : 0, w = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)][j];
        if (b === i1) w1 += w; else if (b === i2) w2 += w;
      }
      if (Math.abs(w1 - 0.55) < 0.02 && Math.abs(w2 - 0.45) < 0.02 && w1 + w2 > 0.98) { isa[i] = 1; say++; }
    }
    if (!say || say > 80) return null;
    var ix = g.index.array, yeni = [];
    for (var t = 0; t < ix.length; t += 3) if (!isa[ix[t]] && !isa[ix[t + 1]] && !isa[ix[t + 2]]) yeni.push(ix[t], ix[t + 1], ix[t + 2]);
    var g2 = new T.BufferGeometry();
    for (var a in g.attributes) g2.setAttribute(a, g.attributes[a]);
    g2.setIndex(new T.BufferAttribute(ix.length > 65535 || n > 65535 ? new Uint32Array(yeni) : new Uint16Array(yeni), 1));
    g2.userData = g.userData;          // renk dönüşümü bayrağı ortak kalsın (öznitelikler ortak)
    g2.boundingSphere = g.boundingSphere; g2.boundingBox = g.boundingBox;
    this._cantaG = { tam: g, cantasiz: g2 };
    this._cantaSirt = true; this._cantaVar = true;
    return this._cantaG;
  };
  KP._propKoy = function (ad, s) {
    var g = this._prop(ad);
    var B = this.B, w = B['wrist_' + s].getWorldPosition(new T.Vector3()), f = B['finger3-1_' + s].getWorldPosition(new T.Vector3());
    var e = B['lowerarm01_' + s].getWorldPosition(new T.Vector3());
    var palm = w.clone().lerp(f, 0.75);
    var ileri = f.clone().sub(w).normalize();
    var kol = w.clone().sub(e).normalize();
    // nesnenin +Z'si önkol yönüne (namlu / mikrofon başı ileri), +Y yukarı
    var up = new T.Vector3(0, 1, 0).applyQuaternion(this.root.getWorldQuaternion(_q3));
    var zA = kol.clone().lerp(ileri, 0.3).normalize();
    var xA = new T.Vector3().crossVectors(up, zA); if (xA.lengthSq() < 1e-6) xA.set(1, 0, 0); xA.normalize();
    var yA = new T.Vector3().crossVectors(zA, xA);
    var m = new T.Matrix4().makeBasis(xA, yA, zA);
    var qw = new T.Quaternion().setFromRotationMatrix(m);
    this.root.updateMatrixWorld(true);
    g.position.copy(this.root.worldToLocal(palm));
    g.quaternion.copy(this.root.getWorldQuaternion(new T.Quaternion()).invert().multiply(qw));
  };

  // oturma tabanı: kök kemiğini oturak yüksekliğine indir, ayakları yere (root.y) koy. dönen: {hy, dizL, dizR}
  KP._oturTaban = function (yuk, opts) {
    opts = opts || {};
    var o = this.olcek, self = this;
    var hy = yuk + 0.095 * o;                    // kalça ekleminin oturak üstündeki yüksekliği
    var kz = (opts.kalcaZ != null ? opts.kalcaZ : -0.04) * o;
    this._kalca(0, hy - this.hipY0, kz);
    this._don('root', X, -(opts.devir != null ? opts.devir : 6) * DEG);     // leğen hafif geriye
    this.root.updateMatrixWorld(true);
    var out = { hy: hy };
    ['L', 'R'].forEach(function (s) {
      var b = self.bacak[s], sg = s === 'L' ? 1 : -1;
      var H = self.govde.worldToLocal(self.B['upperleg01_' + s].getWorldPosition(new T.Vector3()));
      var L = (b.la + b.lb) * 0.975, dy = H.y - b.A0.y;
      var yat = Math.sqrt(Math.max(0, L * L - dy * dy));
      var ileri = Math.min(b.la * (opts.diz != null ? opts.diz : 0.95), yat) + (opts.ayakIleri || 0) * o;
      var ballZ = H.z + ileri + (b.B0.z - b.A0.z);
      var A = self._ayakBilek(s, b.B0.x * (opts.genis || 1.05) + sg * (opts.dizAc || 0) * o, ballZ, 0, 0);
      self._bacak(s, A, 0, false, new T.Vector3(sg * (0.25 + (opts.dizAc || 0) * 2), 0.5, 1));
      out['diz' + s] = self.govde.worldToLocal(self.B['lowerleg01_' + s].getWorldPosition(new T.Vector3()));
    });
    return out;
  };
  // eller dizlerin üstünde
  KP._elDiz = function (s, diz, ofs) {
    var sg = s === 'L' ? 1 : -1, o = this.olcek;
    var h = diz.clone().add(new T.Vector3(-sg * 0.015 * o, 0.075 * o, -0.11 * o));
    if (ofs) h.add(ofs);
    this._kol(s, h, new T.Vector3(sg * 0.6, -0.2, -1));
  };
  // eller ileride, sobaya uzatılmış (avuçlar ateşe)
  KP._elSoba = function (hy, hedefM, t) {
    var o = this.olcek;
    var c = hedefM ? hedefM.clone() : new T.Vector3(0, hy + 0.3 * o, 0.9 * o);
    var self = this;
    ['L', 'R'].forEach(function (s, i) {
      var sg = s === 'L' ? 1 : -1;
      var S = self._omuz(s);
      var d = c.clone().add(new T.Vector3(sg * 0.12 * o, 0, 0)).sub(S);
      var L = Math.min(d.length(), self.kolL * 0.83);
      var W = S.clone().addScaledVector(d.normalize(), L);
      W.y += 0.01 * Math.sin(t * 1.3 + i * 2);
      self._kol(s, W, new T.Vector3(sg * 0.8, -0.6, -0.2));
      self._parmak(s, 0.12, 0.05);
    });
  };

  // ---- her tip: otur ---------------------------------------------------
  // otur: tabureye oturur. opts.yukseklik (oturak, m, varsayılan 0.45), opts.eller: 'diz' (varsayılan) | 'soba', opts.hedef (soba noktası, isteğe bağlı)
  DURUMLAR.otur = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var yuk = o.yukseklik != null ? o.yukseklik : 0.45;
    var nefes = Math.sin(t * 2 * Math.PI / 4.4);
    var soba = o.eller === 'soba';
    var T0 = k._oturTaban(yuk, { dizAc: k.tip === 'nermin' ? 0 : 0.03 });
    k._omurga((soba ? 16 : 10) * DEG + 1 * DEG * nefes, 0, 0);
    k._kafa((soba ? 7 : 3) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    if (soba) k._elSoba(T0.hy, k._yerel(o.hedef), t);
    else {
      k._elDiz('L', T0.dizL); k._elDiz('R', T0.dizR);
      k._parmak('L', 0.35, 0.3); k._parmak('R', 0.35, 0.3);
    }
    k._bak(0.8);
  };

  // ---- bekçi -------------------------------------------------------------
  // diz: tek diz yerde (sağ), sol ayak önde; eller önde çalışıyor (sargı sarma). opts.hedef: ellerin çalıştığı dünya noktası
  DURUMLAR.diz = function (k, st) {
    if (st.opts.destek) return dizDestek(k, st);       // 3. perde: dizinde birini destekler (opts.destek: true)
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.5));
    var bs = k.bacak.L, bd = k.bacak.R;
    var Aon = k._ayakBilek('L', bs.B0.x * 1.4, bs.B0.z + 0.3 * olc * g, 0, 0);
    var Aark = k._ayakBilek('R', bd.B0.x * 1.1, lerp(bd.B0.z, bd.B0.z - 0.4 * olc, g), lerp(0, 62 * DEG, g), 0);
    var hy = lerp(k.hipY0 - 0.02 * olc, bd.la + 0.085 * olc, g);
    k._kalca(0.02 * olc * g, hy - k.hipY0, -0.06 * olc * g);
    var nefes = Math.sin(t * 2.2);
    k._omurga(lerp(5, 26, g) * DEG + 0.8 * DEG * nefes, 0, 4 * DEG * g);
    k._kafa(lerp(0, 38, g) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', Aon, 0, false, new T.Vector3(0.3, 0.3, 1));
    k._bacak('R', Aark, lerp(0, 62 * DEG, g), true, new T.Vector3(-0.1, -0.2, 1));
    var W = k._yerel(o.hedef) || new T.Vector3(0, hy + 0.22 * olc, 0.42 * olc);
    var w = t * 2 * Math.PI * 0.7;
    var hL = W.clone().add(new T.Vector3(0.05 * olc + 0.035 * olc * Math.cos(w), 0.03 * olc * Math.sin(w), -0.02 * olc + 0.02 * olc * Math.sin(w)));
    var hR = W.clone().add(new T.Vector3(-0.06 * olc, -0.01 * olc + 0.005 * Math.sin(w * 0.5), -0.03 * olc));
    var dL = k._omuz('L').add(new T.Vector3(0.1, -0.5, 0.15).multiplyScalar(olc)), dR = k._omuz('R').add(new T.Vector3(-0.1, -0.5, 0.15).multiplyScalar(olc));
    k._kol('L', k._elHedef('L', dL.lerp(hL, g)), new T.Vector3(0.7, -0.4, -0.5));
    k._kol('R', k._elHedef('R', dR.lerp(hR, g)), new T.Vector3(-0.7, -0.4, -0.5));
    k._parmak('L', 0.55, 0.5); k._parmak('R', 0.7, 0.6);
    k._bak(0.6);
  };
  // mikrofon: ayakta, sağ el ağza (mikrofon tutuyor), sol el masada/yanda. opts.konus (bool): baş hafif hareket
  DURUMLAR.mikrofon = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.35));
    var ayak = k._dur(1.05, 0.06, 0.02, 0, 0);
    k._omurga(8 * DEG, 0, -4 * DEG);
    var kon = o.konus === false ? 0 : 1;
    k._kafa(2 * DEG + 1.5 * DEG * Math.sin(t * 5.3) * kon, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var bas = k.govde.worldToLocal(k.bas(new T.Vector3()));
    var agiz = bas.clone().add(new T.Vector3(-0.03 * olc, -0.2 * olc, 0.15 * olc));
    var yan = k._omuz('R').add(new T.Vector3(-0.08, -0.55, 0.12).multiplyScalar(olc));
    k._kol('R', yan.lerp(k._elHedef('R', agiz), g), new T.Vector3(-0.9, -0.7, -0.1));
    var masa = k._yerel(o.hedef) || k._omuz('L').add(new T.Vector3(0.05, -0.48, 0.3).multiplyScalar(olc));
    k._kol('L', k._elHedef('L', masa), new T.Vector3(0.7, -0.5, -0.5));
    k._parmak('R', 0.8, 0.7); k._parmak('L', 0.25, 0.3);
    if (g > 0.5) k._propYerlestir('mikrofon', 'R');
    k._bak(0.7);
  };
  // uzat: bir eli öne uzat (bir şey vermek / kapı açmak). opts.hedef (dünya noktası), opts.kol 'R' (varsayılan) | 'L'
  DURUMLAR.uzat = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = ease(Math.min(1, st.t / 0.4));
    var hM = k._yerel(o.hedef) || new T.Vector3(sg * 0.12 * olc, 1.05 * olc + (k.hipY0 - 0.95 * olc) * 0.5, 0.62 * olc);
    var S = k._omuz(s);
    var uzak = clamp((hM.clone().setY(0).length() - 0.45 * olc) / (0.5 * olc), 0, 1);   // uzaksa öne eğil, adım at
    var ayak = k._dur(1.1, 0.06 + 0.12 * uzak * g, 0.02 + 0.03 * uzak * g, 0, 0.05 * uzak * g);
    k._omurga((5 + 14 * uzak) * DEG * g + 4 * DEG, 0, -sg * 10 * DEG * g);
    k._kafa((3 + 6 * uzak) * DEG * g, 0, -sg * 6 * DEG * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var yan = S.clone().add(new T.Vector3(sg * 0.08, -0.55, 0.12).multiplyScalar(olc));
    k._kol(s, yan.lerp(k._elHedef(s, hM), g), new T.Vector3(sg * 0.8, -0.6, -0.4));
    k._kolYon(d, 10 * DEG, 6 * DEG, 25 * DEG, 6 * DEG);
    k._parmak(s, lerp(0.3, 0.2, g), 0.2); k._parmak(d, 0.3, 0.4);
    if (o.tasi && g > 0.2) k._propGoster(o.tasi, TASI[o.tasi] ? TASI[o.tasi](k, s, hM) : { s: s });
    k._bak(0.8);
  };
  // uzat {tasi}: elde taşınan nesnenin duruşu (uzanılan noktaya göre)
  var TASI = {
    canta: function (k, s, hM) { return { s: s, ofs: new T.Vector3(0, -0.13 * k.olcek, 0.02), yon: new T.Vector3(hM.x, 0, Math.max(0.2, hM.z)).normalize(), ust: new T.Vector3(0, 1, 0) }; },
    defter: function (k, s, hM) { return { s: s, ofs: new T.Vector3(0, 0.0, 0.04 * k.olcek), yon: new T.Vector3(0, 1, 0.3).normalize(), ust: new T.Vector3(hM.x, 0, Math.max(0.2, hM.z)).normalize() }; },
    mektup: function (k, s, hM) { return { s: s, ofs: new T.Vector3(0, 0.07 * k.olcek, 0.02), yon: new T.Vector3(hM.x, 0.3, Math.max(0.2, hM.z)).normalize(), ust: new T.Vector3(0, 1, 0) }; },
    zarf: function (k, s, hM) { return { s: s, ofs: new T.Vector3(0, 0.02 * k.olcek, 0.03 * k.olcek), yon: new T.Vector3(0, 1, 0.2).normalize(), ust: new T.Vector3(hM.x, 0, Math.max(0.2, hM.z)).normalize() }; },
    cizim: function (k, s, hM) { return { s: s, ofs: new T.Vector3(0, 0.07 * k.olcek, 0.02), yon: new T.Vector3(hM.x, 0.3, Math.max(0.2, hM.z)).normalize(), ust: new T.Vector3(0, 1, 0) }; },
    tabaka: function (k, s, hM) { return { s: s, ofs: new T.Vector3(0, 0.03 * k.olcek, 0), yon: new T.Vector3(0, 1, 0), ust: new T.Vector3(hM.x, 0, Math.max(0.2, hM.z)).normalize() }; }
  };
  // kapı: tek seferlik (≈0.8 sn) uzan, kolu kavra, kapıyı kendine çek; sonra 'dur'. opts.hedef (kapı kolu dünya noktası), opts.kol, opts.onBitti(k)
  var KAPI_SURE = 0.8;
  DURUMLAR.kapi = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / KAPI_SURE, 0, 1);
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var hM = k._yerel(o.hedef) || new T.Vector3(sg * 0.1 * olc, 1.0 * olc, 0.6 * olc);
    // [uzanma 0..1, çekme 0..1]
    var K = anahtar([[0, [0, 0]], [0.38, [1, 0]], [0.5, [1, 0]], [0.85, [1, 1]], [1, [0.6, 1]]], u);
    var cek = new T.Vector3(sg * 0.05, 0, -0.32).multiplyScalar(olc).multiplyScalar(K[1]);
    var ayak = k._dur(1.1, 0.08, 0.025, 0, (0.06 * K[0] - 0.06 * K[1]));
    k._omurga((6 + 10 * K[0] - 8 * K[1]) * DEG, 0, -sg * 12 * DEG * K[0]);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var S = k._omuz(s), yan = S.clone().add(new T.Vector3(sg * 0.08, -0.55, 0.12).multiplyScalar(olc));
    var W = k._elHedef(s, hM.clone().add(cek));
    k._kol(s, yan.lerp(W, K[0]), new T.Vector3(sg * 0.8, -0.6, -0.4));
    k._kolYon(d, 10 * DEG, 4 * DEG, 22 * DEG, 6 * DEG);
    k._parmak(s, u > 0.4 && u < 0.9 ? 0.85 : 0.3, 0.6); k._parmak(d, 0.3, 0.4);
    k._bak(0.6);
    if (st.t >= KAPI_SURE && !st.bitti) {
      st.bitti = true;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (k.s === st) k.setDurum('dur', { gecis: 0.25 });
    }
  };

  // ---- Halil -------------------------------------------------------------
  // bilek: öne atılıp (sağ elle) bir bileği yakala. opts.hedef: bilek dünya noktası
  DURUMLAR.bilek = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.28));
    var hM = k._yerel(o.hedef) || new T.Vector3(-0.05, 1.05 * olc, 0.7 * olc);
    var uzak = clamp((hM.clone().setY(0).length() - 0.35 * olc) / (0.5 * olc), 0, 1);
    var bl = k.bacak.L, br = k.bacak.R;
    var Aon = k._ayakBilek('L', bl.B0.x * 1.1, bl.B0.z + (0.08 + 0.3 * uzak) * olc * g, 0, 0);
    var Aark = k._ayakBilek('R', br.B0.x * 1.1, br.B0.z - 0.12 * olc * g, lerp(0, 20 * DEG, g), 0);
    k._kalca(0, -(0.04 + 0.05 * uzak) * olc * g, (0.04 + 0.14 * uzak) * olc * g);
    k._omurga((10 + 18 * uzak) * DEG * g + 6 * DEG, 0, 14 * DEG * g);
    k._kafa(4 * DEG * g, 0, 4 * DEG * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', Aon, 0, false); k._bacak('R', Aark, lerp(0, 20 * DEG, g), true);
    var S = k._omuz('R'), yan = S.clone().add(new T.Vector3(-0.05, -0.45, 0.2).multiplyScalar(olc));
    k._kol('R', yan.lerp(k._elHedef('R', hM, 0.995), g), new T.Vector3(-0.8, -0.5, -0.3));
    // yaralı sol kol karna yakın
    var sL = k._omuz('L');
    k._kol('L', sL.clone().add(new T.Vector3(-0.04, -0.3, 0.22).multiplyScalar(olc)), new T.Vector3(0.6, -0.6, -0.4));
    k._parmak('R', lerp(0.2, 0.9, ss(0.6, 1, Math.min(1, st.t / 0.28))), 0.7); k._parmak('L', 0.4);
    k._bak(0.8);
  };
  // kelepçeli: sağ bilek yukarıda bir boruya bağlı. opts.hedef (bilek/boru dünya noktası), opts.otur (bool) / opts.yukseklik (oturuyorsa)
  DURUMLAR.kelepceli = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var otur = o.otur || o.yukseklik != null;
    var hy;
    if (otur) {
      var T0 = k._oturTaban(o.yukseklik != null ? o.yukseklik : 0.45, { dizAc: 0.04 });
      hy = T0.hy;
      k._omurga(14 * DEG, -5 * DEG, 8 * DEG);
      k._kafa(10 * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      k._elDiz('L', T0.dizL);
    } else {
      var ayak = k._dur(1.1, 0.05, 0.04, -0.01, -0.02);
      hy = k.hipY0;
      k._omurga(10 * DEG, -6 * DEG, 8 * DEG);
      k._kafa(6 * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
      var sL = k._omuz('L');
      k._kol('L', sL.clone().add(new T.Vector3(-0.02, -0.33, 0.2).multiplyScalar(olc)), new T.Vector3(0.6, -0.6, -0.4));
    }
    var S = k._omuz('R');
    var W = k._yerel(o.hedef) || S.clone().add(new T.Vector3(-0.25, 0.15, 0.2).multiplyScalar(olc));
    var d = W.clone().sub(S), L = d.length();
    if (L > k.kolL * 0.99) W = S.clone().addScaledVector(d, k.kolL * 0.99 / L);
    W.x += 0.004 * Math.sin(t * 9);     // çekiştirme
    k._kol('R', W, new T.Vector3(-0.8, -0.6, -0.2));
    k._parmak('R', 0.55 + 0.1 * Math.sin(t * 1.7), 0.5); k._parmak('L', 0.35);
    if (o.kelepce && o.hedef) kelepceGoster(k, 'R', k._yerel(o.hedef));     // isteğe bağlı (2. perde): bilekte ve boruda kelepçe
    k._bak(0.7);
  };
  // yaraliOtur: tabureye kambur oturur, sol önkol kucakta, sağ el onu tutuyor. opts.yukseklik
  DURUMLAR.yaraliOtur = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var nefes = Math.sin(t * 2 * Math.PI / 3.4), tit = Math.sin(t * 41) * 0.5 + Math.sin(t * 29 + 1) * 0.5;
    var T0 = k._oturTaban(o.yukseklik != null ? o.yukseklik : 0.45, { dizAc: 0.05, devir: 10 });
    k._omurga((26 + 2 * nefes) * DEG + 0.4 * DEG * tit, -3 * DEG, 0);
    k._don('clavicle_L', Y, -6 * DEG); k._don('clavicle_R', Y, 6 * DEG);
    k._kafa(16 * DEG, 3 * DEG, 0);
    k.root.updateMatrixWorld(true);
    // sol önkol uylukların üstünde yatay
    var dz = T0.dizL.clone().lerp(T0.dizR, 0.5);
    var elL = dz.clone().add(new T.Vector3(-0.08 * olc, 0.1 * olc, -0.12 * olc));
    k._kol('L', elL, new T.Vector3(0.7, -0.5, -0.5));
    k.root.updateMatrixWorld(true);
    var ow = k.B.lowerarm01_L.getWorldPosition(new T.Vector3()).lerp(k.B.wrist_L.getWorldPosition(new T.Vector3()), 0.5);
    var om = k.govde.worldToLocal(ow).add(new T.Vector3(-0.01, 0.04, 0.03).multiplyScalar(olc));
    om.y += 0.003 * tit;
    k._kol('R', om, new T.Vector3(-0.7, -0.6, -0.4));
    k._parmak('L', 0.4); k._parmak('R', 0.85, 0.6);
    k._bak(0.5);
  };

  // ---- Nermin ------------------------------------------------------------
  // canta: ayakta, iki kol çantayı göğsüne bastırıyor (kollar göğüste çapraz)
  DURUMLAR.canta = function (k, st) {
    var t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.2);
    var ayak = k._dur(0.85, 0.03, 0.02, 0, -0.01);
    k._omurga((9 + 1.2 * nefes) * DEG, 0, 0);
    k._don('clavicle_L', Z, 5 * DEG); k._don('clavicle_R', Z, -5 * DEG);
    k._don('clavicle_L', Y, -6 * DEG); k._don('clavicle_R', Y, 6 * DEG);
    k._kafa(3 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var gog = k.govde.worldToLocal(k.B.spine01.getWorldPosition(new T.Vector3()));
    k._kol('L', gog.clone().add(new T.Vector3(-0.07, -0.08 + 0.004 * nefes, 0.2).multiplyScalar(olc)), new T.Vector3(0.8, -0.6, -0.2));
    k._kol('R', gog.clone().add(new T.Vector3(0.07, -0.16 + 0.004 * nefes, 0.21).multiplyScalar(olc)), new T.Vector3(-0.8, -0.6, -0.2));
    k._parmak('L', 0.75, 0.5); k._parmak('R', 0.75, 0.5);
    k._bak(0.7);
  };
  // donmus: kaskatı, bir el çocuğun omzunu kavrıyor. opts.hedef (omuz dünya noktası), opts.kol ('L' varsayılan)
  DURUMLAR.donmus = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var s = o.kol === 'R' ? 'R' : 'L', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var ayak = k._dur(0.9, 0.0, 0.005, 0, 0);
    k._omurga(-1 * DEG + 0.3 * DEG * Math.sin(t * 1.1), 0, sg * 4 * DEG);
    k._don('clavicle_L', Z, 6 * DEG); k._don('clavicle_R', Z, -6 * DEG);     // omuzlar kalkık
    k._kafa(-1 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var hM = k._yerel(o.hedef);
    if (hM) hM.y += 0.035 * olc;
    else hM = new T.Vector3(sg * 0.32 * olc, 0.95 * olc, 0.18 * olc);
    k._kol(s, k._elHedef(s, hM, 0.99), new T.Vector3(sg * 0.9, -0.5, -0.3));
    k._kolYon(d, 8 * DEG, 2 * DEG, 30 * DEG, 10 * DEG);
    k._parmak(s, 0.6, 0.5); k._parmak(d, 0.7, 0.5);
    k._bak(0.9);
  };
  // yasla: sırtını duvara (arkaya) yaslamış, çanta karnında. Duvar kökün ≈ 0.15 m arkasında varsayılır
  DURUMLAR.yasla = function (k, st) {
    var t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4);
    var b = k.bacak;
    var aL = k._ayakBilek('L', b.L.B0.x * 0.9, b.L.B0.z + 0.2 * olc, 0, 0), aR = k._ayakBilek('R', b.R.B0.x * 1.0, b.R.B0.z + 0.26 * olc, 0, 0);
    k._kalca(0, -0.03 * olc, 0.04 * olc);
    k._don('root', X, -4 * DEG);
    k._omurga(-9 * DEG + 1 * DEG * nefes, 0, 0);
    k._kafa(3 * DEG, 0, -6 * DEG);
    k.root.updateMatrixWorld(true);
    k._bacak('L', aL, 0); k._bacak('R', aR, 0);
    var gog = k.govde.worldToLocal(k.B.spine02.getWorldPosition(new T.Vector3()));
    k._kol('L', gog.clone().add(new T.Vector3(0.02, -0.1, 0.2).multiplyScalar(olc)), new T.Vector3(0.8, -0.6, -0.2));
    k._kol('R', gog.clone().add(new T.Vector3(-0.06, -0.14, 0.19).multiplyScalar(olc)), new T.Vector3(-0.8, -0.6, -0.2));
    k._parmak('L', 0.7, 0.4); k._parmak('R', 0.7, 0.4);
    k._bak(0.7);
  };

  // ---- Can (çocuk) -------------------------------------------------------
  // titre: kollarıyla kendine sarılmış, titriyor
  DURUMLAR.titre = function (k, st) {
    var t = k.t, olc = k.olcek;
    var tit = Math.sin(t * 47) * 0.6 + Math.sin(t * 33 + 1) * 0.4;
    var ayak = k._dur(0.7, 0.0, 0.03, 0, 0);
    k._omurga((12 + 0.8 * tit) * DEG, 0, 0);
    k._don('clavicle_L', Z, 8 * DEG); k._don('clavicle_R', Z, -8 * DEG);
    k._don('clavicle_L', Y, -8 * DEG); k._don('clavicle_R', Y, 8 * DEG);
    k._kafa(6 * DEG + 0.8 * DEG * tit, 0, 0.5 * DEG * tit);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var self = k;
    ['L', 'R'].forEach(function (s) {
      var d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
      var karsi = self._omuz(d);
      var h = karsi.add(new T.Vector3(sg * 0.02, -0.11 + 0.003 * tit, 0.06).multiplyScalar(olc));
      self._kol(s, h, new T.Vector3(sg * 0.6, -0.8, -0.2));
      self._parmak(s, 0.55, 0.4);
    });
    k._bak(0.6);
  };
  // saklan: bir yetişkinin arkasına yarı saklanmış, hafif çömelik, elleri onun paltosunu tutuyor. opts.hedef (palto dünya noktası)
  DURUMLAR.saklan = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var hM = k._yerel(o.hedef) || new T.Vector3(-0.05 * olc, 0.75 * olc, 0.35 * olc);
    var yon = Math.atan2(hM.x, hM.z);
    var ayak = k._dur(1.0, 0.06, 0.07, 0, -0.02);
    k._omurga(14 * DEG, 0, clamp(yon, -0.6, 0.6) * 0.6);
    k._kafa(5 * DEG, -6 * DEG * Math.sign(yon || 1), -0.15 * clamp(yon, -0.6, 0.6) + 0.2 * Math.sin(t * 0.5));
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    k._kol('L', k._elHedef('L', hM.clone().add(new T.Vector3(0.05 * olc, 0.02 * olc, 0))), new T.Vector3(0.8, -0.6, -0.4));
    k._kol('R', k._elHedef('R', hM.clone().add(new T.Vector3(-0.05 * olc, -0.03 * olc, 0))), new T.Vector3(-0.8, -0.6, -0.4));
    k._parmak('L', 0.85, 0.7); k._parmak('R', 0.85, 0.7);
    k._bak(0.9);
  };
  // uyukla: oturduğu yerde başı düşüp kalkıyor. opts.yukseklik
  DURUMLAR.uyukla = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    if (o.duvar != null ? o.duvar !== false : k.tip === 'nermin') return uyuklaDuvar(k, st);
    var c = (t % 5.5) / 5.5;
    var dus = c < 0.82 ? ease(c / 0.82) : 1 - ease((c - 0.82) / 0.06 > 1 ? 1 : (c - 0.82) / 0.06);   // yavaş düş, hızla kalk
    var T0 = k._oturTaban(o.yukseklik != null ? o.yukseklik : 0.45, { dizAc: 0.02, devir: 12 });
    k._omurga((16 + 8 * dus) * DEG, 0, 0);
    k._kafaGoreli((10 + 38 * dus) * DEG, 6 * DEG * dus, 0);
    k.root.updateMatrixWorld(true);
    k._elDiz('L', T0.dizL, new T.Vector3(-0.04, 0, 0.02).multiplyScalar(olc));
    k._elDiz('R', T0.dizR, new T.Vector3(0.04, 0, 0.02).multiplyScalar(olc));
    k._parmak('L', 0.4, 0.3); k._parmak('R', 0.4, 0.3);
  };
  // isaret: bir kolla bir yeri gösterir. opts.hedef (dünya noktası), opts.kol ('R' varsayılan)
  DURUMLAR.isaret = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var hM = k._yerel(o.hedef) || new T.Vector3(-0.4, 1.4 * olc, 3);
    var s = o.kol === 'L' ? 'L' : o.kol === 'R' ? 'R' : (hM.x > 0.1 ? 'L' : 'R'), d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = ease(Math.min(1, st.t / 0.35));
    var S0 = k._omuz(s);
    var yon = Math.atan2(hM.x - S0.x, hM.z - S0.z);
    var ayak = k._dur(1.0, 0.06, 0.02, 0, 0.01);
    k._omurga(2 * DEG, 0, clamp(yon, -1, 1) * 0.35 * g);
    var hd = hM.clone().sub(k._basL), hy0 = Math.sqrt(hd.x * hd.x + hd.z * hd.z);
    k._kafa(clamp(Math.atan2(-hd.y, hy0), -BAK_YUKARI, BAK_ASAGI) * g, 0, clamp(Math.atan2(hd.x, hd.z), -BAK_YAW, BAK_YAW) * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var S = k._omuz(s);
    var dir = hM.clone().sub(S).normalize();
    var W = S.clone().addScaledVector(dir, k.kolL * 0.97);
    var yan = S.clone().add(new T.Vector3(sg * 0.06, -0.55, 0.1).multiplyScalar(olc));
    k._kol(s, yan.lerp(W, g), new T.Vector3(sg * 0.5, -1, -0.2));
    k._kolYon(d, 9 * DEG, 3 * DEG, 20 * DEG, 6 * DEG);
    k._parmak(s, lerp(0.3, 0.05, g), 0.6); k._parmak(d, 0.35, 0.4);
    k._bak(1);
  };

  // ---- Şevket ------------------------------------------------------------
  // kapida: kapıda dimdik, ayaklar açık, başparmaklar kemerde
  DURUMLAR.kapida = function (k, st) {
    var t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.8);
    var ayak = k._dur(1.3, 0.0, 0.015, 0, 0.01);
    k._omurga(-3 * DEG - 0.8 * DEG * nefes, 0, 0);
    k._don('clavicle_L', Y, 4 * DEG); k._don('clavicle_R', Y, -4 * DEG);
    k._kafa(-2 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var self = k;
    var kem = k.govde.worldToLocal(k.B.spine05.getWorldPosition(new T.Vector3()));
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      var h = kem.clone().add(new T.Vector3(sg * 0.14, 0.0, 0.13).multiplyScalar(olc));
      self._kol(s, h, new T.Vector3(sg * 1, -0.2, -0.4));
      self._parmak(s, 0.65, 0.0);
    });
    k._bak(0.8);
  };
  // isin: elleri sobaya uzatıp ısınıyor. opts.otur / opts.yukseklik (oturarak), opts.hedef (soba dünya noktası)
  DURUMLAR.isin = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var hy;
    if (o.otur || o.yukseklik != null) {
      var T0 = k._oturTaban(o.yukseklik != null ? o.yukseklik : 0.45, { dizAc: 0.05 });
      hy = T0.hy;
      k._omurga(20 * DEG, 0, 0);
    } else {
      var ayak = k._dur(1.15, 0.12, 0.05, 0, 0.03);
      hy = k.hipY0;
      k._omurga(16 * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
      hy = hy - 0.05;
    }
    k._kafa(8 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var hM = k._yerel(o.hedef);
    if (!hM) hM = new T.Vector3(0, hy + 0.25 * olc, 1.0 * olc);
    k._elSoba(hy, hM, t);
    k._bak(0.8);
  };
  // silah: tabancayı çekip (≈0.5 sn) önüne doğrultmuş yürür ya da durur. setHiz ile yürüme hızı; opts.hedef nişan noktası
  DURUMLAR.silah = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ss(0.1, 0.55, st.t);
    var v = k.hizAyar ? k.hiz : 0;
    if (v > 0.05) k._yuruyus(st, 0, false, false);
    else {
      var ayak = k._dur(1.2, 0.12, 0.04, 0, 0);
      k._omurga(6 * DEG, 0, -6 * DEG);
      k.root.updateMatrixWorld(true);
      k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    }
    k.root.updateMatrixWorld(true);
    var S = k._omuz('R');
    var hM = k._yerel(o.hedef) || S.clone().add(new T.Vector3(0.05, -0.15, 2));
    var dir = hM.clone().sub(S).normalize();
    var nis = S.clone().addScaledVector(dir, k.kolL * 0.9);
    var kil = S.clone().add(new T.Vector3(-0.08, -0.5, 0.0).multiplyScalar(olc));     // kılıf (sağ kalça)
    var yuk = S.clone().add(new T.Vector3(0.0, -0.28, 0.25).multiplyScalar(olc));
    var W = g < 0.5 ? kil.lerp(yuk, g * 2) : yuk.lerp(nis, (g - 0.5) * 2);
    k._kol('R', W, new T.Vector3(-0.9, -0.6, -0.2));
    k._kolYon('L', 14 * DEG, 8 * DEG + 6 * DEG * Math.sin(k.faz * 2 * Math.PI) * (v > 0.05 ? 1 : 0), 35 * DEG, 8 * DEG);
    k._parmak('R', 0.8, 0.5); k._parmak('L', 0.4, 0.4);
    if (st.t > 0.15) k._propYerlestir('tabanca', 'R');
    k._bak(0.6);
  };
  // kelepce: tek seferlik (≈1.1 sn) uzatılmış bileğe kelepçe takar; sonra 'dur'. opts.hedef (bilek dünya noktası), opts.onTak(k) (takma anı), opts.onBitti(k)
  var KELEPCE_SURE = 1.1, KELEPCE_TAK = 0.55;
  DURUMLAR.kelepce = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / KELEPCE_SURE, 0, 1);
    if (!st.takti && st.t >= KELEPCE_TAK) { st.takti = true; if (o.onTak) try { o.onTak(k); } catch (e) { console.error(e); } }
    var hM = k._yerel(o.hedef) || new T.Vector3(-0.1, 1.0 * olc, 0.55 * olc);
    var K = anahtar([[0, [0, 0]], [0.35, [1, 0]], [0.5, [1, 1]], [0.58, [1, 0.6]], [0.8, [1, 0.6]], [1, [0.3, 0]]], u);
    var uzak = clamp((hM.clone().setY(0).length() - 0.45 * olc) / (0.5 * olc), 0, 1);
    var ayak = k._dur(1.15, 0.08 + 0.1 * uzak * K[0], 0.03 + 0.04 * uzak * K[0], 0, 0.04 * uzak * K[0]);
    k._omurga((6 + 18 * uzak * K[0]) * DEG, 0, 0);
    k._kafa(12 * DEG * K[0], 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var snap = new T.Vector3(0, -0.04 * K[1] * olc, 0);
    var yR = k._omuz('R').add(new T.Vector3(-0.08, -0.55, 0.12).multiplyScalar(olc)), yL = k._omuz('L').add(new T.Vector3(0.08, -0.55, 0.12).multiplyScalar(olc));
    k._kol('R', yR.lerp(k._elHedef('R', hM.clone().add(new T.Vector3(-0.04 * olc, 0.02 * olc, -0.03 * olc)).add(snap)), K[0]), new T.Vector3(-0.8, -0.6, -0.4));
    k._kol('L', yL.lerp(k._elHedef('L', hM.clone().add(new T.Vector3(0.05 * olc, -0.02 * olc, -0.04 * olc))), K[0]), new T.Vector3(0.8, -0.6, -0.4));
    k._parmak('R', 0.6, 0.5); k._parmak('L', 0.8, 0.6);
    if (u < 0.6 && K[0] > 0.2) k._propYerlestir('kelepce', 'R');
    k._bak(0.8);
    if (st.t >= KELEPCE_SURE && !st.bitti) {
      st.bitti = true;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (k.s === st) k.setDurum('dur', { gecis: 0.25 });
    }
  };

  // ================================================================== ARAYUZ3 durumları (2. perde: kule, lojman)
  // ortak yardımcılar -------------------------------------------------------
  // tek seferlik durum bitişi: onBitti çağrılır, sonra (aynı durum hâlâ geçerliyse) iç mekân 'dur'una (rüzgârsız) döner
  function tekBitti(k, st, sure, sonra) {
    if (st.t >= sure && !st.bitti) {
      st.bitti = true;
      var o = st.opts;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (k.s === st && sonra !== false) k.setDurum(o.sonra || 'dur', { gecis: 0.3, ruzgar: o.ruzgar != null ? o.ruzgar : 0 });
    }
  }
  // tek seferlik olay (bir kez): ad = opts'taki geri çağırma adı
  function olay(k, st, ad, an) {
    if (st.t >= an && !st['_' + ad]) { st['_' + ad] = true; var f = st.opts[ad]; if (f) try { f(k); } catch (e) { console.error(e); } }
  }
  // kendi fazını biriktiren döngü sayacı (hız değişince sıçramaz)
  function dongu(st, hiz) {
    var dt = st.t - (st._sonT || 0); st._sonT = st.t;
    st.faz = (st.faz || 0) + Math.max(0, dt) * hiz;
    return st.faz;
  }
  // göğüs önü noktası (model): iki omuz ortası + ofs (olcek ile)
  KP._gogus = function (ofs) {
    var a = this._omuz('L'), b = this._omuz('R');
    return a.add(b).multiplyScalar(0.5).add(ofs ? ofs.clone().multiplyScalar(this.olcek) : new T.Vector3());
  };
  KP._kemikM = function (ad) { return this.govde.worldToLocal(this.B[ad].getWorldPosition(new T.Vector3())); };
  // sarkık, rahat kol
  KP._sarkik = function (s, ileri) { this._kolYon(s, 9 * DEG, (3 + (ileri || 0)) * DEG, 20 * DEG, 6 * DEG); };
  // oturma: yukseklik + 'diz' tipi taban (eller ayrı)
  function oturTaban(k, o, ek) { return k._oturTaban(o.yukseklik != null ? o.yukseklik : 0.45, ek); }
  // uyluk üstü noktası (model): diz ile kalça arası, u: 0 kalça .. 1 diz
  KP._uyluk = function (s, u, yuk) {
    var h = this._kemikM('upperleg01_' + s), d = this._kemikM('lowerleg01_' + s);
    return h.lerp(d, u).add(new T.Vector3(0, (yuk != null ? yuk : 0.075) * this.olcek, 0));
  };
  // önkol uyluğa yaslı, el dizin önünde sarkık
  KP._onkolUyluk = function (s, u, ofs) {
    var sg = s === 'L' ? 1 : -1, o = this.olcek;
    var h = this._uyluk(s, u != null ? u : 0.92, 0.07).add(new T.Vector3(-sg * 0.03 * o, 0, 0.07 * o));
    if (ofs) h.add(ofs);
    this._kol(s, h, new T.Vector3(sg * 0.7, -0.5, -0.6));
  };
  // bekçinin sağ eli göğüs önündeki bir dünya noktasına uzanabildiği kadar (model)
  KP._ulas = function (s, hM, pay) {
    var S = this._omuz(s), d = hM.clone().sub(S), L = d.length(), m = this.kolL * (pay || 0.97);
    return L > m ? S.add(d.multiplyScalar(m / L)) : hM.clone();
  };

  // ---- bekçi: kule --------------------------------------------------------
  // zincir: saat mekanizmasının ağırlık zincirini el üstüne el çeker (döngü). opts.hedef: zincir üstünde bir dünya noktası
  // (yalnız yatay konumu kullanılır; zincir düşey kabul edilir), opts.hiz: çekiş döngüsü / sn (bir döngüde iki el birer kez çeker, varsayılan 0.55)
  DURUMLAR.zincir = function (k, st) {
    var o = st.opts, olc = k.olcek;
    var c = dongu(st, o.hiz != null ? o.hiz : 0.55);
    var Z0 = k._yerel(o.hedef);
    var cx = 0, cz = 0.36 * olc;
    if (Z0) { var r = Math.sqrt(Z0.x * Z0.x + Z0.z * Z0.z), rr = clamp(r, 0.26 * olc, 0.48 * olc); cx = Z0.x * rr / Math.max(r, 1e-4); cz = Z0.z * rr / Math.max(r, 1e-4); if (cz < 0.15 * olc) cz = 0.15 * olc; }
    // her el: 0..0.55 zincirde aşağı çeker, 0.55..1 bırakıp yukarı döner
    var D = 0.56, el = {}, cekis = 0;
    ['L', 'R'].forEach(function (s, i) {
      var p = ((c + i * 0.5) % 1 + 1) % 1, u, y, yan, ileri, tut;
      if (p < D) { u = ease(p / D); y = 1 - u; yan = 0; ileri = 0; tut = 1; cekis += Math.sin(Math.PI * p / D); }
      else { u = (p - D) / (1 - D); y = ease(u); yan = Math.sin(Math.PI * u); ileri = Math.sin(Math.PI * u); tut = u > 0.85 ? 1 : 0; }
      el[s] = { y: y, yan: yan, ileri: ileri, tut: tut };
    });
    var ayak = k._dur(1.25, 0.1, 0.06 + 0.05 * cekis, 0, -0.02 - 0.02 * cekis);
    k._omurga((7 - 4 * cekis) * DEG, 0, 6 * DEG * (el.R.y - el.L.y));
    k._kafa(-14 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var sY = k._omuz('L').y;
    var yUst = sY + 0.34 * olc, yAlt = sY - 0.5 * olc;
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1, e = el[s];
      var h = new T.Vector3(cx + sg * 0.025 * olc + sg * 0.13 * olc * e.yan, lerp(yAlt, yUst, e.y), cz - 0.1 * olc * e.ileri);
      k._kol(s, k._ulas(s, h), new T.Vector3(sg * 0.9, -0.5, -0.3));
      k._parmak(s, e.tut ? 0.9 : 0.3, e.tut ? 0.7 : 0.2);
    });
    k._bak(0.3);
  };

  // oku: ayakta, bir kâğıdı iki eliyle göğüs hizasında tutup okur (kâğıt nesnesi). opts.hedef: ışık (lamba) dünya noktası —
  // gövde ve kâğıt biraz ona döner (isteğe bağlı); opts.katli: true → katlanmış küçük mektup
  DURUMLAR.oku = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.3);
    var L = k._yerel(o.hedef), don = 0;
    if (L) don = clamp(Math.atan2(L.x, L.z), -0.45, 0.45);
    var ayak = k._dur(1.05, 0.05, 0.02, 0, 0);
    k._omurga((11 + 0.8 * nefes) * DEG, 0, don * 0.5);
    k._kafa(34 * DEG + 2 * DEG * Math.sin(t * 0.37), 0, don * 0.55);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var P = k._gogus(new T.Vector3(0, -0.2, 0.33));
    P.applyAxisAngle(Y, don * 0.4);
    P.y += 0.006 * Math.sin(t * 0.5);
    var yanV = new T.Vector3(1, 0, 0).applyAxisAngle(Y, don * 0.4);
    k._kol('L', P.clone().addScaledVector(yanV, 0.125 * olc).add(new T.Vector3(0, -0.02 * olc, -0.045 * olc)), new T.Vector3(0.9, -0.6, -0.3));
    k._kol('R', P.clone().addScaledVector(yanV, -0.125 * olc).add(new T.Vector3(0, -0.02 * olc, -0.045 * olc)), new T.Vector3(-0.9, -0.6, -0.3));
    k._parmak('L', 0.55, 0.1); k._parmak('R', 0.55, 0.1);
    var bas = k.govde.worldToLocal(k.B.head.getWorldPosition(new T.Vector3()));
    var yon = bas.sub(P).normalize();
    k._propGoster(o.katli ? 'zarf' : 'mektup', { s: 'LR', ofs: new T.Vector3(0, 0.035 * olc, 0.005), yon: yon, ust: new T.Vector3(0, 0.25, 1).applyAxisAngle(Y, don * 0.4) });
    k._bak(0.15);
  };

  // perdeCek: tek seferlik (≈0.7 sn) yukarı uzan, perde ipini kavra, aşağı çek. opts.hedef: ipin tutulacağı dünya noktası,
  // opts.tut (true → çekili tutar; sonra setDurum('perdeCek', {tut:false}) bırakıp 'dur'a döner), opts.onCek(k) çekişin başladığı an (≈0.3 sn),
  // opts.onBitti(k) ip aşağıdayken (≈0.7 sn), opts.kol ('R' varsayılan)
  var PERDE_SURE = 0.7, PERDE_CEK = 0.3;
  DURUMLAR.perdeCek = function (k, st) {
    var o = st.opts, olc = k.olcek;
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var H = k._yerel(o.hedef) || new T.Vector3(-sg * 0.08 * olc, 1.75 * olc, 0.4 * olc);
    olay(k, st, 'onCek', PERDE_CEK);
    // bırakma: tutarken tut=false gelirse 0.3 sn'de el yukarı açılır, sonra 'dur'
    if (st._tuttu && !o.tut && st._birakT == null) st._birakT = st.t;
    var bir = st._birakT != null ? ease((st.t - st._birakT) / 0.3) : 0;
    var u = clamp(st.t / PERDE_SURE, 0, 1);
    // [uzanma 0..1, çekme 0..1]
    var K = anahtar([[0, [0, 0]], [0.43, [1, 0]], [0.5, [1, 0.05]], [0.95, [1, 1]], [1, [1, 1]]], u);
    var cekY = 0.42 * olc * K[1];
    var ust = H.clone().add(new T.Vector3(0, 0.1 * olc, 0));
    var tutY = ust.clone(); tutY.y -= cekY;
    var ayak = k._dur(1.15, 0.09, 0.02 + 0.06 * K[1], 0, 0.02 * K[0]);
    var yuk = clamp((H.y - k._omuz(s).y) / (0.5 * olc), 0, 1);
    k._omurga((4 - 7 * K[0] * yuk + 10 * K[1]) * DEG, 0, -sg * 6 * DEG * K[0]);
    var bk = tutY.clone().sub(k._basL);
    k._kafa(clamp(Math.atan2(-bk.y, Math.max(0.2, Math.sqrt(bk.x * bk.x + bk.z * bk.z))), -BAK_YUKARI, BAK_ASAGI) * K[0] * 0.8, 0, clamp(Math.atan2(bk.x, bk.z), -0.6, 0.6) * K[0]);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var yan = k._omuz(s).add(new T.Vector3(sg * 0.08, -0.55, 0.12).multiplyScalar(olc));
    var W = k._ulas(s, tutY.clone().lerp(ust.clone().add(new T.Vector3(0, 0.05 * olc, 0)), bir), 0.985);
    k._kol(s, yan.lerp(W, K[0] * (1 - 0.6 * bir)), new T.Vector3(sg * 0.9, -0.6, -0.2));
    // öbür el çekişe yardım eder (ipin biraz altında)
    var yanD = k._omuz(d).add(new T.Vector3(-sg * 0.08, -0.55, 0.12).multiplyScalar(olc));
    var W2 = k._ulas(d, tutY.clone().add(new T.Vector3(-sg * 0.02 * olc, -0.13 * olc, 0)), 0.985);
    var yard = ss(0.35, 0.6, u) * (1 - bir);
    k._kol(d, yanD.lerp(W2, yard), new T.Vector3(-sg * 0.9, -0.6, -0.2));
    k._parmak(s, u > 0.38 && bir < 0.5 ? 0.9 : 0.3, 0.6); k._parmak(d, yard > 0.6 ? 0.9 : 0.3, 0.5);
    k._bak(0.4);
    if (st.t >= PERDE_SURE && !st.bitti) {
      st.bitti = true; st._tuttu = true;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (!o.tut && st._birakT == null) st._birakT = st.t;
    }
    if (st._birakT != null && st.t - st._birakT >= 0.3 && k.s === st && !st._dondu) {
      st._dondu = true; k.setDurum(o.sonra || 'dur', { gecis: 0.35, ruzgar: o.ruzgar != null ? o.ruzgar : 0 });
    }
  };

  // comel: birinin yanında topuklarının üstüne çömelir, eller dizlerde. opts.bak (dünya noktası) bakış
  DURUMLAR.comel = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4);
    var g = ease(Math.min(1, st.t / 0.5));
    var bl = k.bacak.L, br = k.bacak.R;
    var eg = lerp(0, 38 * DEG, g);
    var AL = k._ayakBilek('L', bl.B0.x * lerp(1.1, 1.75, g), bl.B0.z + 0.04 * olc * g, eg, 0);
    var AR = k._ayakBilek('R', br.B0.x * lerp(1.1, 1.75, g), br.B0.z - 0.07 * olc * g, eg, 0);
    var hy = lerp(k.hipY0 - 0.02 * olc, 0.4 * olc, g);
    k._kalca(0, hy - k.hipY0 + 0.004 * nefes * olc, lerp(0, -0.13, g) * olc);
    k._don('root', X, 12 * DEG * g);
    k._omurga(lerp(5, 22, g) * DEG + 0.8 * DEG * nefes, 0, 0);
    k._kafa(lerp(0, 6, g) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, eg, true, new T.Vector3(0.45, 0.3, 1));
    k._bacak('R', AR, eg, true, new T.Vector3(-0.45, 0.3, 1));
    k.root.updateMatrixWorld(true);
    var dL = k._kemikM('lowerleg01_L'), dR = k._kemikM('lowerleg01_R');
    var yL = k._omuz('L').add(new T.Vector3(0.08, -0.55, 0.12).multiplyScalar(olc)), yR = k._omuz('R').add(new T.Vector3(-0.08, -0.55, 0.12).multiplyScalar(olc));
    k._kol('L', yL.lerp(dL.add(new T.Vector3(-0.01, 0.07, 0.0).multiplyScalar(olc)), g), new T.Vector3(0.7, -0.3, -0.8));
    k._kol('R', yR.lerp(dR.add(new T.Vector3(0.01, 0.07, 0.0).multiplyScalar(olc)), g), new T.Vector3(-0.7, -0.3, -0.8));
    k._parmak('L', 0.5, 0.3); k._parmak('R', 0.5, 0.3);
    k._bak(0.9);
  };

  // sakla: tek seferlik (≈1.0 sn) göğüs hizasında öne, bir aralığa uzanıp elindekini bırakır, eli geri çeker.
  // opts.hedef (aralık dünya noktası), opts.kol ('R'), opts.onBirak(k) (≈0.55 sn, mektup elden çıkar), opts.onBitti(k)
  var SAKLA_SURE = 1.0, SAKLA_BIRAK = 0.55;
  DURUMLAR.sakla = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / SAKLA_SURE, 0, 1);
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    olay(k, st, 'onBirak', SAKLA_BIRAK);
    var H = k._yerel(o.hedef) || new T.Vector3(-sg * 0.1 * olc, 1.2 * olc, 0.6 * olc);
    // [uzanma 0..1, içeri itme 0..1]
    var K = anahtar([[0, [0, 0]], [0.35, [1, 0]], [0.5, [1, 1]], [0.6, [1, 1]], [0.72, [1, 0]], [1, [0, 0]]], u);
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.4 * olc) / (0.4 * olc), 0, 1);
    var ayak = k._dur(1.1, 0.06 + 0.12 * uzak * K[0], 0.02 + 0.04 * uzak * K[0], 0, 0.06 * uzak * K[0]);
    k._omurga((6 + 16 * uzak * K[0]) * DEG, 0, -sg * 10 * DEG * K[0]);
    var bk = H.clone().sub(k._basL);
    k._kafa(clamp(Math.atan2(-bk.y, Math.max(0.2, Math.sqrt(bk.x * bk.x + bk.z * bk.z))), -BAK_YUKARI, BAK_ASAGI) * K[0], 0, clamp(Math.atan2(bk.x, bk.z), -0.7, 0.7) * K[0] * 0.7);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var S = k._omuz(s), dir = H.clone().sub(S).normalize();
    var on = H.clone().addScaledVector(dir, -0.1 * olc), ic = H.clone().addScaledVector(dir, 0.04 * olc);
    var yan = S.clone().add(new T.Vector3(sg * 0.02, -0.4, 0.2).multiplyScalar(olc));
    var W = k._ulas(s, on.lerp(ic, K[1]), 0.995);
    k._kol(s, yan.lerp(W, K[0]), new T.Vector3(sg * 0.8, -0.6, -0.3));
    k._sarkik(d, 4);
    k._parmak(s, 0.6, 0.6); k._parmak(d, 0.3, 0.4);
    if (st.t < SAKLA_BIRAK) k._propGoster('zarf', { s: s, ofs: dir.clone().multiplyScalar(0.03 * olc), yon: new T.Vector3().crossVectors(dir, Y).normalize(), ust: dir });
    k._bak(0.4);
    tekBitti(k, st, SAKLA_SURE);
  };

  // gomlek: tek seferlik (≈0.9 sn) elindekini gömleğinin içine, göğsüne sokar. opts.onBirak(k) (≈0.55 sn), opts.onBitti(k)
  var GOMLEK_SURE = 0.9, GOMLEK_BIRAK = 0.55;
  DURUMLAR.gomlek = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / GOMLEK_SURE, 0, 1);
    olay(k, st, 'onBirak', GOMLEK_BIRAK);
    // [sol el yakayı açar 0..1, sağ el göğse 0..1, içeri 0..1]
    var K = anahtar([[0, [0, 0.25, 0]], [0.3, [1, 0.8, 0]], [0.45, [1, 1, 0.4]], [0.62, [1, 1, 1]], [0.75, [0.6, 0.6, 0.3]], [1, [0, 0, 0]]], u);
    var ayak = k._dur(1.05, 0.05, 0.02, 0, 0);
    k._omurga(9 * DEG, 0, 4 * DEG * K[0]);
    k._kafa(lerp(4, 30, Math.max(K[0], K[1])) * DEG, 0, 6 * DEG * K[1]);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    // göğsün ön yüzü: spine01 önünde
    var gog = k._kemikM('spine01');
    var yaka = gog.clone().add(new T.Vector3(0.07, 0.1, 0.17).multiplyScalar(olc));
    var yakaAcik = yaka.clone().add(new T.Vector3(0.05, -0.01, 0.06).multiplyScalar(olc));
    var yL = k._omuz('L').add(new T.Vector3(0.08, -0.55, 0.12).multiplyScalar(olc));
    k._kol('L', yL.lerp(yaka.lerp(yakaAcik, ss(0.15, 0.4, u)), K[0]), new T.Vector3(0.9, -0.6, -0.2));
    var onu = gog.clone().add(new T.Vector3(0.02, 0.02, 0.26).multiplyScalar(olc));
    var ici = gog.clone().add(new T.Vector3(0.06, 0.03, 0.13).multiplyScalar(olc));
    var yR = k._omuz('R').add(new T.Vector3(-0.04, -0.45, 0.22).multiplyScalar(olc));
    k._kol('R', yR.lerp(onu.lerp(ici, K[2]), K[1]), new T.Vector3(-0.9, -0.6, -0.2));
    k._parmak('L', 0.75, 0.5); k._parmak('R', 0.55, 0.6);
    if (st.t < GOMLEK_BIRAK) k._propGoster('zarf', { s: 'R', ofs: new T.Vector3(0, 0, 0.0), yon: new T.Vector3(0, 0, 1), ust: new T.Vector3(0.4, 1, 0) });
    k._bak(0.2);
    tekBitti(k, st, GOMLEK_SURE);
  };

  // ---- Halil ---------------------------------------------------------------
  // kelepçe nesnesi: bilekte bir halka, borudaki noktada bir halka ve aralarında kısa zincir
  function kelepceGoster(k, s, boruM) {
    k._propGoster('kelepceT', { fn: function (g) {
      var w = k.B['wrist_' + s].getWorldPosition(new T.Vector3()), e = k.B['lowerarm01_' + s].getWorldPosition(new T.Vector3());
      var kol = w.clone().sub(e).normalize();
      var a = w.clone().addScaledVector(kol, -0.02), b = k.govde.localToWorld(boruM.clone());
      k.root.worldToLocal(a); k.root.worldToLocal(b);
      var kolL = kol.transformDirection(new T.Matrix4().copy(k.root.matrixWorld).invert());
      var c = g.children;
      c[0].position.copy(a); c[0].quaternion.setFromUnitVectors(Z, kolL);
      c[1].position.copy(b); c[1].quaternion.setFromUnitVectors(Z, new T.Vector3(0, 1, 0));
      var ab = b.clone().sub(a), L = ab.length();
      c[2].position.copy(a).addScaledVector(ab, 0.5); c[2].scale.set(1, Math.max(0.01, L), 1);
      if (L > 1e-4) c[2].quaternion.setFromUnitVectors(Y, ab.multiplyScalar(1 / L));
      g.position.set(0, 0, 0); g.quaternion.identity();
    } });
  }
  // kelepçeli oturma tabanı (ortak): sağ bilek borudaki noktaya yakın, sol önkol uylukta. dönen: {boru (model), W (bilek hedefi)}
  function kelepceliOturTaban(k, o, egil, yan, burul, kafa) {
    var olc = k.olcek;
    var T0 = oturTaban(k, o, { dizAc: 0.05, devir: 10 });
    k._omurga(egil, yan, burul);
    k._don('clavicle_L', Y, -5 * DEG); k._don('clavicle_L', Z, -3 * DEG);
    if (kafa) kafa();
    k.root.updateMatrixWorld(true);
    var S = k._omuz('R');
    var boru = k._yerel(o.hedef) || S.clone().add(new T.Vector3(-0.3, 0.1, 0.18).multiplyScalar(olc));
    // bilek borunun 6 cm yanında (vücuda doğru), kol boyuyla sınırlı
    var ic = S.clone().sub(boru); ic.y = 0; if (ic.lengthSq() > 1e-6) ic.normalize();
    var W = boru.clone().addScaledVector(ic, 0.06 * olc); W.y -= 0.03 * olc;
    var d = W.clone().sub(S), L = d.length();
    if (L > k.kolL * 0.985) W = S.clone().addScaledVector(d, k.kolL * 0.985 / L);
    return { T0: T0, boru: boru, W: W };
  }
  // kelepceliOtur: tabureye çökmüş oturur, sağ bileği borudaki kelepçede yukarıda, başı önünde. opts.hedef (boru dünya noktası), opts.yukseklik
  DURUMLAR.kelepceliOtur = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.6);
    var R = kelepceliOturTaban(k, o, (24 + 1.5 * nefes) * DEG, -4 * DEG, 10 * DEG, function () {
      k._kafaGoreli((34 + 3 * Math.sin(t * 0.21)) * DEG, -6 * DEG, -10 * DEG);
    });
    var W = R.W; W.y += 0.004 * Math.sin(t * 0.9);
    k._kol('R', W, new T.Vector3(-0.8, -0.7, -0.1));
    k._onkolUyluk('L', 0.9);
    k._parmak('R', 0.45, 0.3); k._parmak('L', 0.35, 0.3);
    kelepceGoster(k, 'R', R.boru);
  };
  // kelepceSars: aynı yerde kelepçeli kolu sarsıp bağırır (döngü). opts.hedef (boru), opts.yukseklik, opts.bak (bağırdığı kişi)
  DURUMLAR.kelepceSars = function (k, st) {
    var o = st.opts, t = st.t, olc = k.olcek;
    var c = (t % 1.7) / 1.7;
    var sar = c < 0.55 ? Math.sin(c / 0.55 * Math.PI * 3) * Math.sin(Math.PI * c / 0.55) : 0;     // 3 sert çekiş, sonra soluk
    var bag = ss(0, 0.12, c) * (1 - ss(0.75, 1, c));
    var R = kelepceliOturTaban(k, o, (6 - 6 * bag) * DEG, 4 * DEG * sar, -8 * DEG - 6 * DEG * sar, function () {
      k._kafa((-12 * bag - 4) * DEG, 3 * DEG * sar, 8 * DEG);
    });
    var S = k._omuz('R');
    var cek = S.clone().sub(R.W).normalize();
    var W = R.W.clone().addScaledVector(cek, 0.05 * olc * Math.max(0, sar)); W.y -= 0.035 * olc * Math.abs(sar);
    k._kol('R', W, new T.Vector3(-0.8, -0.7, -0.1));
    // sol el: yumruk, öne doğru savrulur (bağırırken)
    var yL = k._omuz('L').add(new T.Vector3(0.06, -0.3, 0.3).multiplyScalar(olc)).add(new T.Vector3(0, 0.06 * bag, 0.05 * bag).multiplyScalar(olc));
    k._kol('L', yL, new T.Vector3(0.8, -0.5, -0.4));
    k._parmak('R', 0.9, 0.6); k._parmak('L', 0.95, 0.7);
    kelepceGoster(k, 'R', R.boru);
    k._bak(0.9);
  };
  // fisilda: dinleyene doğru eğilip fısıldar. opts.hedef (dinleyenin başı, dünya), opts.yukseklik (verilirse oturarak),
  // opts.boru (verilirse sağ bilek o noktada kelepçeli)
  DURUMLAR.fisilda = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.5));
    var H = k._yerel(o.hedef) || new T.Vector3(0.2, k._basL.y, 0.7 * olc);
    var yon = clamp(Math.atan2(H.x, H.z), -0.9, 0.9);
    var otur = o.yukseklik != null || o.otur;
    var konus = 0.5 + 0.5 * Math.sin(t * 7.1) * Math.sin(t * 2.3);
    var egil = 0;
    var dy = H.y - k._basL.y;
    if (otur) {
      var T0 = oturTaban(k, o, { dizAc: 0.05, devir: 8 });
      egil = (22 + 10 * clamp(-dy / 0.4, 0, 1)) * g;
      k._omurga(egil * DEG, 0, yon * 0.55 * g);
    } else {
      var ayak = k._dur(1.1, 0.06, 0.04, 0, 0.04 * g);
      egil = (16 + 14 * clamp(-dy / 0.4, 0, 1)) * g;
      k._omurga(egil * DEG, 0, yon * 0.55 * g);
      k.root.updateMatrixWorld(true);
      k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    }
    k._kafa((egil * 0.2 + 2 * konus) * DEG, 6 * DEG * g, yon * 0.3);
    k.root.updateMatrixWorld(true);
    var boru = k._yerel(o.boru);
    if (boru) {
      var S = k._omuz('R'), W = boru.clone(), d = W.clone().sub(S), L = d.length();
      if (L > k.kolL * 0.985) W = S.clone().addScaledVector(d, k.kolL * 0.985 / L);
      k._kol('R', W, new T.Vector3(-0.8, -0.7, -0.1));
      kelepceGoster(k, 'R', boru);
    } else {
      // sağ el yarı kalkık, avuç dinleyene (sus / dinle işareti)
      var yR = k._omuz('R').add(new T.Vector3(-0.02, -0.32, 0.26).multiplyScalar(olc));
      yR.y += 0.02 * olc * konus;
      k._kol('R', yR, new T.Vector3(-0.8, -0.6, -0.3));
    }
    if (otur) k._onkolUyluk('L', 0.85);
    else { var sL = k._omuz('L'); k._kol('L', sL.clone().add(new T.Vector3(-0.04, -0.3, 0.2).multiplyScalar(olc)), new T.Vector3(0.6, -0.6, -0.4)); }
    k._parmak('R', 0.3, 0.3); k._parmak('L', 0.4, 0.3);
    k._bak(0.9);
  };
  // esik: kapı eşiğinde durur, bir eli kasada. opts.hedef (kasa üstünde elin konacağı dünya noktası), opts.kol (yoksa hedefin
  // yanına göre; Halil'de yaralı sol kol karnında kalır, varsayılan sağ el)
  DURUMLAR.esik = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.8);
    var H = k._yerel(o.hedef);
    var s = o.kol === 'L' ? 'L' : o.kol === 'R' ? 'R' : (H ? (H.x > 0 ? 'L' : 'R') : 'R');
    if (k.tip === 'halil' && !o.kol) s = 'R';
    var d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    if (!H) H = new T.Vector3(sg * 0.5 * olc, 1.35 * olc, 0.08 * olc);
    var ayak = k._dur(1.0, -0.06 * sg, 0.03, sg * 0.03, 0);
    k._don('root', Z, sg * 3 * DEG);
    k._omurga((7 + nefes) * DEG, sg * 5 * DEG, sg * 6 * DEG);
    k._kafa(4 * DEG, -sg * 4 * DEG, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    k._kol(s, k._elHedef(s, H, 0.985), new T.Vector3(sg * 0.6, -0.9, -0.3));
    if (k.tip === 'halil') { var sL = k._omuz(d); k._kol(d, sL.clone().add(new T.Vector3(-sg * 0.02, -0.32, 0.2).multiplyScalar(olc)), new T.Vector3(-sg * 0.6, -0.6, -0.4)); }
    else k._sarkik(d);
    k._parmak(s, 0.45, 0.3); k._parmak(d, 0.4, 0.3);
    k._bak(0.8);
  };

  // ---- Nermin -------------------------------------------------------------
  // oturCanta: oturur, çanta kucağında dik durur, iki eli çantanın üstünde, gözleri ileride (kapıda). opts.yukseklik, opts.bak
  DURUMLAR.oturCanta = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.9);
    var T0 = oturTaban(k, o, { dizAc: 0 });
    k._omurga((6 + 1 * nefes) * DEG, 0, 0);
    k._don('clavicle_L', Y, -4 * DEG); k._don('clavicle_R', Y, 4 * DEG);
    k._kafa(0, 0, 0);
    k.root.updateMatrixWorld(true);
    var uL = k._uyluk('L', 0.55, 0), uR = k._uyluk('R', 0.55, 0);
    var C = uL.lerp(uR, 0.5).add(new T.Vector3(0, (0.075 + 0.115) * olc, -0.02 * olc));
    var ust = C.clone().add(new T.Vector3(0, 0.1 * olc, 0.03 * olc));
    k._kol('L', ust.clone().add(new T.Vector3(0.075, -0.035, 0.035).multiplyScalar(olc)).add(new T.Vector3(0, 0.002 * nefes, 0)), new T.Vector3(0.8, -0.4, -0.5));
    k._kol('R', ust.clone().add(new T.Vector3(-0.07, -0.05, 0.05).multiplyScalar(olc)), new T.Vector3(-0.8, -0.4, -0.5));
    k._parmak('L', 0.7, 0.4); k._parmak('R', 0.65, 0.4);
    k._propGoster('canta', { p: C, yon: new T.Vector3(0, -0.15, 1), ust: new T.Vector3(0, 1, 0.15) });
    k._bak(1);
  };
  // yalvar: yakında durur, eller göğüste kenetli, dinleyene doğru eğilir. opts.hedef (dinleyenin başı / göğsü, dünya)
  DURUMLAR.yalvar = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.5));
    var H = k._yerel(o.hedef) || new T.Vector3(0, k._basL.y + 0.15, 0.6);
    var yon = clamp(Math.atan2(H.x, H.z), -0.7, 0.7);
    var vur = Math.pow(Math.max(0, Math.sin(t * 2 * Math.PI / 1.6)), 3);     // sözlerin vurgusu
    var ayak = k._dur(0.9, 0.06, 0.02, 0, -0.03 * g);
    k._don('root', X, 6 * DEG * g);
    k._omurga((18 + 3 * vur) * DEG * g, 0, yon * 0.5 * g);
    k._don('clavicle_L', Y, -8 * DEG * g); k._don('clavicle_R', Y, 8 * DEG * g);
    k._don('clavicle_L', Z, 3 * DEG * g); k._don('clavicle_R', Z, -3 * DEG * g);
    var bk = H.clone().sub(k._basL);
    k._kafa(clamp(Math.atan2(-bk.y, Math.max(0.2, Math.sqrt(bk.x * bk.x + bk.z * bk.z))), -BAK_YUKARI, BAK_ASAGI) * 0.6 * g, 4 * DEG * g, yon * 0.5 * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var P = k._gogus(new T.Vector3(0, -0.2 - 0.015 * vur, 0.22 + 0.03 * vur));
    P.applyAxisAngle(Y, yon * 0.3);
    var yL = k._omuz('L').add(new T.Vector3(0.08, -0.55, 0.12).multiplyScalar(olc)), yR = k._omuz('R').add(new T.Vector3(-0.08, -0.55, 0.12).multiplyScalar(olc));
    k._kol('L', yL.lerp(P.clone().add(new T.Vector3(0.025, 0.01, -0.03).multiplyScalar(olc)), g), new T.Vector3(0.9, -0.6, -0.2));
    k._kol('R', yR.lerp(P.clone().add(new T.Vector3(-0.025, -0.01, -0.03).multiplyScalar(olc)), g), new T.Vector3(-0.9, -0.6, -0.2));
    k._parmak('L', 0.8, 0.6); k._parmak('R', 0.8, 0.6);
    k._bak(1);
  };
  // cantaVer: tek seferlik (≈1.2 sn) çantayı iki eliyle uzatır. opts.hedef (uzattığı nokta, dünya), opts.onVer(k) (≈0.8 sn, el değiştirir),
  // opts.onBitti(k). Bitince çanta verilmiş sayılır: setAksesuar({canta:false}) kendiliğinden (opts.birak === false ise değil)
  var CANTAVER_SURE = 1.2, CANTAVER_VER = 0.8;
  DURUMLAR.cantaVer = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / CANTAVER_SURE, 0, 1);
    olay(k, st, 'onVer', CANTAVER_VER);
    var H = k._yerel(o.hedef) || new T.Vector3(0, 1.0 * olc, 0.75 * olc);
    var g = anahtar([[0, [0]], [0.6, [1]], [1, [1]]], u)[0];
    var yon = clamp(Math.atan2(H.x, H.z), -0.6, 0.6);
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.45 * olc) / (0.4 * olc), 0, 1);
    var ayak = k._dur(0.95, 0.06 + 0.1 * uzak * g, 0.02, 0, 0.05 * uzak * g);
    k._omurga((6 + 12 * uzak * g) * DEG, 0, yon * 0.4 * g);
    k._kafa(10 * DEG * g, 0, yon * 0.4 * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var gog = k._gogus(new T.Vector3(0, -0.22, 0.24));
    var C = gog.lerp(k._ulas('L', H.clone(), 0.85).lerp(k._ulas('R', H.clone(), 0.85), 0.5), g);
    var yanV = new T.Vector3(1, 0, 0).applyAxisAngle(Y, yon);
    var w2 = 0.145 * olc;
    k._kol('L', C.clone().addScaledVector(yanV, w2).add(new T.Vector3(0, -0.02, -0.03).multiplyScalar(olc)), new T.Vector3(0.9, -0.6, -0.2));
    k._kol('R', C.clone().addScaledVector(yanV, -w2).add(new T.Vector3(0, -0.02, -0.03).multiplyScalar(olc)), new T.Vector3(-0.9, -0.6, -0.2));
    k._parmak('L', 0.75, 0.3); k._parmak('R', 0.75, 0.3);
    if (st.t < CANTAVER_SURE) k._propGoster('canta', { p: C, yon: new T.Vector3(0, 0, 1).applyAxisAngle(Y, yon), ust: new T.Vector3(0, 1, 0) });
    k._bak(0.8);
    if (st.t >= CANTAVER_SURE && !st.bitti && o.birak !== false) k.setAksesuar({ canta: false });
    tekBitti(k, st, CANTAVER_SURE);
  };

  // ---- Can --------------------------------------------------------------------
  // yaslanUyu: oturur, yandaki yetişkine yaslanıp uyur. opts.hedef (yetişkinin omuz / kalça dünya noktası: başı oraya yaslanır), opts.yukseklik
  DURUMLAR.yaslanUyu = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.6);
    var H = k._yerel(o.hedef) || new T.Vector3(0.32 * olc, (o.yukseklik != null ? o.yukseklik : 0.45) + 0.5 * olc, 0);
    var yanY = H.x >= 0 ? 1 : -1;
    k._don('root', Z, -yanY * 3 * DEG);           // leğen yaslandığı yana hafif yatık (bacaklar ardından çözülür)
    var T0 = oturTaban(k, o, { dizAc: 0.01, devir: 12 });
    k.root.updateMatrixWorld(true);
    var P = k._kemikM('spine05');
    var R0 = Math.max(0.2, k._basL0.y - k.rp.spine05.y);
    // yanal / önden eğilme: baş merkezi hedefin ≈ 9 cm berisine gelsin
    var dx = H.x - P.x, dz = H.z - P.z, yat = Math.sqrt(dx * dx + dz * dz);
    var hedefYat = Math.max(0, yat - (0.07 + 0.09 * olc));     // yetişkinin kol kalınlığı + çocuğun baş yarıçapı
    var aci = clamp(Math.asin(clamp(hedefYat / R0, 0, 0.99)), 0, 65 * DEG);
    var dy = H.y - P.y;
    if (dy < R0 * Math.cos(aci)) aci = clamp(Math.max(aci, Math.acos(clamp((dy + 0.04 * olc) / R0, -1, 1))), 0, 65 * DEG);
    var yanP = yat > 1e-3 ? Math.abs(dx) / yat : 1, onP = yat > 1e-3 ? dz / yat : 0;
    // yana eğilme Z ekseninde: + = karakterin sağına (−x) doğru; sol (+x) için eksi
    k._omurga(aci * onP * 0.8 + (10 + 0.8 * nefes) * DEG, -yanY * aci * yanP, yanY * 6 * DEG);
    k._kafaGoreli(14 * DEG, -yanY * 22 * DEG, yanY * 8 * DEG);
    k.root.updateMatrixWorld(true);
    // eller kucakta, yetişkine yakın el onun paltosunu tutar
    var sg = yanY, s = sg > 0 ? 'L' : 'R', d = sg > 0 ? 'R' : 'L';
    var uz = k._uyluk(d, 0.5, 0.06).lerp(k._uyluk(s, 0.5, 0.06), 0.5).add(new T.Vector3(0, 0.02 * olc, 0.02 * olc));
    k._kol(d, uz.clone().add(new T.Vector3(sg * 0.02 * olc, 0, 0)), new T.Vector3(-sg * 0.6, -0.4, -0.7));
    var tut = k._uyluk(s, 0.35, 0.12).add(new T.Vector3(sg * 0.11 * olc, 0, 0.0));
    k._kol(s, tut, new T.Vector3(sg * 0.7, -0.4, -0.6));
    k._parmak(s, 0.7, 0.5); k._parmak(d, 0.4, 0.3);
  };
  // kagit: ayakta, buruşuk bir kâğıdı (çizim) tek eliyle bir yetişkine doğru kaldırır. opts.hedef (yetişkinin göğsü / eli, dünya), opts.kol ('R')
  DURUMLAR.kagit = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = ease(Math.min(1, st.t / 0.45));
    var H = k._yerel(o.hedef) || new T.Vector3(0, 1.15, 0.55);
    var yon = clamp(Math.atan2(H.x, H.z), -0.8, 0.8);
    var ayak = k._dur(0.9, 0.05, 0.02, 0, 0.02 * g);
    k._omurga(-3 * DEG * g, 0, yon * 0.4 * g - sg * 8 * DEG * g);
    var bk = H.clone().add(new T.Vector3(0, 0.3, 0)).sub(k._basL);
    k._kafa(clamp(Math.atan2(-bk.y, Math.max(0.2, Math.sqrt(bk.x * bk.x + bk.z * bk.z))), -BAK_YUKARI, BAK_ASAGI) * g, 5 * DEG * g, yon * 0.5 * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var S = k._omuz(s);
    var dir = H.clone().sub(S); var Lh = dir.length(); dir.normalize();
    var W = S.clone().addScaledVector(dir, Math.min(Lh - 0.12 * olc, k.kolL * 0.9));
    W.y += 0.006 * Math.sin(t * 3.1);
    var yan = S.clone().add(new T.Vector3(sg * 0.06, -0.55, 0.1).multiplyScalar(olc));
    k._kol(s, yan.lerp(W, g), new T.Vector3(sg * 0.7, -0.8, -0.3));
    // öbür el: ceket eteğini çekiştirir
    var eL = k._omuz(d).add(new T.Vector3(-sg * 0.02, -0.5, 0.11).multiplyScalar(olc));
    k._kol(d, eL, new T.Vector3(-sg * 0.6, -0.4, -0.6));
    k._parmak(s, 0.65, 0.6); k._parmak(d, 0.75, 0.5);
    var yuz = H.clone().sub(W); yuz.y = 0; if (yuz.lengthSq() < 1e-6) yuz.set(0, 0, 1);
    k._propGoster('cizim', { s: s, ofs: new T.Vector3(0, 0.075 * olc, 0), yon: yuz.normalize().add(new T.Vector3(0, 0.15, 0)), ust: new T.Vector3(0, 1, 0) });
    k._bak(1);
  };

  // ---- Şevket ---------------------------------------------------------------
  // oturSoba: tabureye rahat oturmuş, önkollar uyluklarda, eller dizlerin arasında gevşek. opts.yukseklik, opts.bak
  DURUMLAR.oturSoba = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.8);
    var T0 = oturTaban(k, o, { dizAc: 0.07 });
    k._omurga((24 + 1.2 * nefes) * DEG, 0, 0);
    k._kafa(4 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var orta = k._uyluk('L', 0.95, 0.0).lerp(k._uyluk('R', 0.95, 0.0), 0.5).add(new T.Vector3(0, 0.02 * olc, 0.1 * olc));
    k._kol('L', orta.clone().add(new T.Vector3(0.03, 0.01, 0).multiplyScalar(olc)), new T.Vector3(0.8, -0.3, -0.6));
    k._kol('R', orta.clone().add(new T.Vector3(-0.03, -0.01, 0.01).multiplyScalar(olc)), new T.Vector3(-0.8, -0.3, -0.6));
    k._parmak('L', 0.55, 0.4); k._parmak('R', 0.5, 0.4);
    k._bak(0.9);
  };
  // sigara: oturur, tabakayı (açık sigara tabakası) birine uzatır; öbür elinde sigara. opts.hedef (uzattığı kişi, dünya), opts.yukseklik
  DURUMLAR.sigara = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.8);
    var g = ease(Math.min(1, st.t / 0.5));
    var T0 = oturTaban(k, o, { dizAc: 0.07 });
    var H = k._yerel(o.hedef) || new T.Vector3(-0.5, 1.0, 0.7);
    var yon = clamp(Math.atan2(H.x, H.z), -0.9, 0.9);
    k._omurga((16 + 1.2 * nefes) * DEG, 0, yon * 0.45 * g);
    k._kafa(-2 * DEG, 0, yon * 0.35 * g);
    k.root.updateMatrixWorld(true);
    var S = k._omuz('R');
    var dir = H.clone().sub(S); dir.y = clamp(dir.y, -0.6 * Math.abs(dir.length()), 0.2); dir.normalize();
    var W = S.clone().addScaledVector(dir, k.kolL * 0.9); W.y = Math.min(W.y, S.y - 0.08 * olc);
    var yan = k._uyluk('R', 0.9, 0.06).add(new T.Vector3(0, 0, 0.06 * olc));
    k._kol('R', yan.lerp(W, g), new T.Vector3(-0.8, -0.7, -0.2));
    k._onkolUyluk('L', 0.85, new T.Vector3(0.01, 0.01, 0.01));
    k._parmak('R', 0.35, 0.6); k._parmak('L', 0.55, 0.5);
    if (g > 0.3) k._propGoster('tabaka', { s: 'R', ofs: new T.Vector3(0, 0.03 * olc, 0.0), yon: new T.Vector3(0, 1, 0), ust: dir.clone().setY(0).normalize() });
    k._propGoster('sigara', { s: 'L', ofs: new T.Vector3(0, 0.0, 0.02 * olc), yon: new T.Vector3(0.6, 0.1, 1).normalize(), ust: new T.Vector3(0, 1, 0) });
    k._bak(0.9);
  };
  // elSilahta: ayakta, dimdik, sağ el kılıftaki tabancanın kabzasında, sol yumruk yanda. opts.bak
  DURUMLAR.elSilahta = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.2);
    var ayak = k._dur(1.35, 0.05, 0.02, 0, 0.0);
    k._omurga((-2 - 0.6 * nefes) * DEG, 0, -5 * DEG);
    k._don('clavicle_L', Y, 4 * DEG); k._don('clavicle_R', Y, -2 * DEG);
    k._kafa(-3 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    // kılıf: sağ kalça dışı (modelde kasık + 6 cm hizasında, gövdenin sağ yüzü)
    var hR = k._kemikM('upperleg01_R');
    var kilif = hR.clone().add(new T.Vector3(-0.1 * olc, 0.09 * olc, 0.035 * olc));
    k._kol('R', kilif, new T.Vector3(-1, -0.2, -0.5));
    var yL = k._omuz('L').add(new T.Vector3(0.09, -0.52, 0.06).multiplyScalar(olc));
    k._kol('L', yL, new T.Vector3(0.6, -0.4, -0.7));
    k._parmak('R', 0.7, 0.3); k._parmak('L', 0.95, 0.7);
    k._bak(1);
  };
  // telsizde: telsiz masasının yanında oturur, bir eli cihazın üstünde. opts.hedef (cihaz üstündeki nokta, dünya), opts.yukseklik, opts.kol ('R')
  DURUMLAR.telsizde = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.8);
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var T0 = oturTaban(k, o, { dizAc: 0.06 });
    var H = k._yerel(o.hedef) || new T.Vector3(-sg * 0.45 * olc, 0.8 * olc, 0.35 * olc);
    var yon = clamp(Math.atan2(H.x, H.z), -1.0, 1.0);
    k._omurga((10 + 1 * nefes) * DEG, sg * 4 * DEG, yon * 0.35);
    k._kafa(6 * DEG, 0, yon * 0.4);
    k.root.updateMatrixWorld(true);
    var W = k._elHedef(s, H, 0.97);
    W.x += 0.004 * Math.sin(t * 0.6) * olc;
    k._kol(s, W, new T.Vector3(sg * 0.8, -0.6, -0.4));
    k._onkolUyluk(d, 0.9);
    k._parmak(s, 0.35, 0.3); k._parmak(d, 0.45, 0.4);
    k._bak(0.9);
  };

  // uyukla (duvara yaslı; Nermin'de varsayılan): oturur, başı arkadaki duvara dayalı uyur. opts.duvar: duvarın kökün arkasındaki
  // uzaklığı (m, varsayılan 0.25), opts.yukseklik
  function uyuklaDuvar(k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.6);
    var duvar = typeof o.duvar === 'number' ? o.duvar : 0.25;
    var T0 = oturTaban(k, o, { dizAc: 0.02, devir: 14, ayakIleri: 0.04 });
    k.root.updateMatrixWorld(true);
    var P = k._kemikM('spine05'), R0 = Math.max(0.2, k._basL0.y - k.rp.spine05.y);
    var sn = clamp((P.z + duvar - 0.11 * olc) / R0, -0.2, 0.45);
    var geri = Math.asin(sn);
    k._omurga(-geri + (6 + 0.8 * nefes) * DEG, 0, 0);
    k._kafaGoreli((-8 + 1.2 * nefes) * DEG, 16 * DEG, 12 * DEG);
    k.root.updateMatrixWorld(true);
    k._elDiz('L', T0.dizL, new T.Vector3(-0.05, -0.02, -0.06).multiplyScalar(olc));
    k._elDiz('R', T0.dizR, new T.Vector3(0.05, -0.02, -0.04).multiplyScalar(olc));
    k._parmak('L', 0.35, 0.2); k._parmak('R', 0.3, 0.2);
  }

  // ================================================================== ARAYUZ4 durumları (3. perde: zirve ve sonlar)
  // ---- takma tipler: var olan bir ağın yeniden boyanmış / ölçeklenmiş kopyası (veri büyümez) ----
  function hexLin(h) { var n = parseInt(h, 16); return [Math.pow(((n >> 16) & 255) / 255, 2.2), Math.pow(((n >> 8) & 255) / 255, 2.2), Math.pow((n & 255) / 255, 2.2)]; }
  var ADAM_CESIT = [{ ust: '3b2b20', bere: '141416', alt: '26221d' }, { ust: '252a33', bere: '4a2420', alt: '2b2b2b' }];
  var TAKMA = {
    // Ziya'nın adamları: bekçi ağı; palto, bere, pantolon başka renk; opts.cesit 0 | 1 (iki ayrı görünüş), opts.renk ile ezilebilir
    adam: { tip: 'bekci', ayar: function (o) {
      var c = ADAM_CESIT[Math.abs(o.cesit | 0) % ADAM_CESIT.length];
      return Object.assign({}, o, { olcek: o.olcek || ((o.cesit | 0) % 2 ? 1.025 : 0.985), renk: Object.assign({ sema: 'bekci' }, c, o.renk || {}) });
    } },
    // on altı yaşındaki genç (e_karanlik kurtarma): Can ağı ×1.3 (≈1.62 m), baş küçültülmüş, ıslak koyu giysiler
    genc: { tip: 'can', ayar: function (o) {
      return Object.assign({ olcek: 1.3, basOlcek: 0.86 }, o, { renk: Object.assign({ sema: 'can', ust: '232a36', islak: 1 }, o.renk || {}) });
    } }
  };
  // taban tiplerin asıl giysi renkleri (blender/karakter_uret.py) ve köşe bölgesi sınıflayıcı (doğrusal renk, model y)
  var SEMA = {
    bekci: { ust: '34382b', alt: '34353a', bere: '2c2d31', sac: '3a2a1e',
      bolge: function (r, g, b, y) {
        if (r > 0.09 && r > 1.5 * b) return 'ten';
        if (y > 1.62 && b >= 0.95 * r) return 'bere';
        if (y > 0.5 && y < 1.62 && r < 1.15 * g && g > 1.08 * b) return 'ust';
        if (y > 0.18 && y < 1.0 && b >= 0.98 * g) return 'alt';
        return y > 1.5 ? 'sac' : 'diger';
      } },
    can: { ust: '45463a', alt: '2f3036', sac: '17110c',
      bolge: function (r, g, b, y) {
        if (r > 0.09 && r > 1.4 * b) return 'ten';
        if (y > 0.5 && y < 1.15 && r < 1.15 * g && g > 1.05 * b) return 'ust';
        if (y < 0.7 && b >= 0.98 * g) return 'alt';
        return y > 1.0 ? 'sac' : 'diger';
      } }
  };
  SEMA.adam = SEMA.bekci; SEMA.genc = SEMA.can;
  var RENK_ON = {};
  // renk: { sema, ust, alt, bere, sac: 'rrggbb' (yeni taban rengi), islak: 0..1 (ıslaklık: giysi ve saç koyulaşır, ten solar) }
  function renkGeo(src, r) {
    var key = src.uuid + JSON.stringify(r);
    if (RENK_ON[key]) return RENK_ON[key];
    var S = SEMA[r.sema] || SEMA.bekci, g = src.clone();
    g.userData = Object.assign({}, src.userData);       // oyunun gama bayrağı bu kopyaya özel kalsın
    var c = g.attributes.color, a = c.array, n = c.itemSize, P = g.attributes.position;
    var mx = !c.normalized ? 1 : a instanceof Uint16Array ? 65535 : a instanceof Uint8Array ? 255 : 1;
    var gam = !!src.userData.fenerGamma, R = {};
    ['ust', 'alt', 'bere', 'sac'].forEach(function (b) {
      if (r[b] && S[b]) { var x = hexLin(r[b]), y = hexLin(S[b]); R[b] = [x[0] / y[0], x[1] / y[1], x[2] / y[2]]; }
    });
    var d = clamp(r.islak || 0, 0, 1);
    var WT = [1 - 0.08 * d, 1 - 0.05 * d, 1], WG = [1 - 0.45 * d, 1 - 0.42 * d, 1 - 0.3 * d];
    for (var i = 0; i < c.count; i++) {
      var o = i * n, v = [a[o] / mx, a[o + 1] / mx, a[o + 2] / mx];
      if (gam) v = [Math.pow(v[0], 2.2), Math.pow(v[1], 2.2), Math.pow(v[2], 2.2)];
      var bl = S.bolge(v[0], v[1], v[2], P.getY(i)), m = R[bl] || [1, 1, 1], w = bl === 'ten' ? WT : WG;
      for (var j = 0; j < 3; j++) {
        var x = clamp(v[j] * m[j] * w[j], 0, 1);
        if (gam) x = Math.pow(x, 1 / 2.2);
        a[o + j] = mx === 1 ? x : Math.round(x * mx);
      }
    }
    c.needsUpdate = true;
    RENK_ON[key] = g;
    return g;
  }
  // create(tip, { olcek, renk, basOlcek }) — olcek: tüm beden (kök değil, gövde ölçeklenir; setHiz yine dünya m/sn),
  // renk: yukarıdaki gibi (sema verilmezse taban tipin şeması), basOlcek: kafa kemiği ölçeği (çocuk orantısını gençleştirir)
  KP._ayar4 = function (o) {
    if (o.renk && this.mesh) {
      var r = Object.assign({ sema: this.kaynak }, o.renk);
      if (SEMA[r.sema]) { this.mesh.geometry = renkGeo(this.mesh.geometry, r); this._cantaG = null; }
    }
    if (o.olcek && o.olcek !== 1) { this._dOlc = +o.olcek; this.govde.scale.setScalar(this._dOlc); this.boy *= this._dOlc; this.suY = this.suY; }
    if (o.basOlcek && this.B.head) this.B.head.scale.setScalar(+o.basOlcek);
  };
  KP._pelerinDar = function (acik) {
    if (this.kaynak !== 'sevket' || !this.mesh) return;
    if (!this._pelerinTam) this._pelerinTam = this.mesh.geometry;
    this.mesh.geometry = acik ? pelerinGeo(this._pelerinTam) : this._pelerinTam;
  };

  // Şevket: pelerinDar — iç mekânda pelerinin etek açılmasını azaltan isteğe bağlı ağ kopyası (vars. KAPALI: 1./2. perde görünüşü aynen kalır).
  // Pelerin köşeleri renkten (koyu yeşil, ten değil) ve yükseklikten bulunur; omuz altından eteğe doğru yatayda gövde eksenine çekilir.
  var PELERIN_ON = {};
  function pelerinGeo(src) {
    if (PELERIN_ON[src.uuid]) return PELERIN_ON[src.uuid];
    var g = src.clone(); g.userData = src.userData;       // renk özniteliği değişmez: gama bayrağı ortak kalabilir
    g.attributes.position = src.attributes.position.clone();
    var c = src.attributes.color, a = c.array, n = c.itemSize, P = g.attributes.position;
    var mx = !c.normalized ? 1 : a instanceof Uint16Array ? 65535 : a instanceof Uint8Array ? 255 : 1;
    for (var i = 0; i < P.count; i++) {
      var r = a[i * n] / mx, gg = a[i * n + 1] / mx, y = P.getY(i);
      if (gg > 1.2 * r && y > 0.55 && y < 1.5 && r < 0.3) {
        var f = 0.3 * ss(1.2, 0.75, y);
        P.setX(i, P.getX(i) * (1 - f)); P.setZ(i, -0.02 + (P.getZ(i) + 0.02) * (1 - 0.5 * f));
      }
    }
    P.needsUpdate = true;
    PELERIN_ON[src.uuid] = g;
    return g;
  }
  // ---- ortak yardımcılar (3. perde) ----
  function kemikW(k2, ad, out) { k2.root.updateMatrixWorld(true); return k2.B[ad].getWorldPosition(out || new T.Vector3()); }
  function kisi(h) { return h && h.root && h.B ? h : null; }
  // başka bir karakterin model noktası (onun gövde çerçevesinde, onun ölçeğiyle) → dünya
  function noktaW(k2, ad, x, y, z) { k2.root.updateMatrixWorld(true); return k2.govde.localToWorld(k2._kemikM(ad).add(new T.Vector3(x, y, z).multiplyScalar(k2.olcek))); }
  // baş merkezine göre bir nokta (dinlenme pozundaki model ekseninde x,y,z m; başla birlikte döner) → dünya
  KP._basNoktaW = function (x, y, z) {
    this.root.updateMatrixWorld(true);
    var q = this.B.head.getWorldQuaternion(new T.Quaternion()).multiply(_q3.copy(this.rq.head).invert());
    var s = this.olcek * this._dOlc * this.root.getWorldScale(_v5).y;
    return this.bas().add(new T.Vector3(x, y, z).multiplyScalar(s).applyQuaternion(q));
  };
  KP._basM = function () { this.root.updateMatrixWorld(true); return this.govde.worldToLocal(this.root.localToWorld(this._basL.clone())); };
  // baş, model noktasına döner (yalnız eğilme + sağa/sola dönüş; yana yatma YOK), w: ağırlık, ek: ek eğilme
  KP._kafaHedef = function (H, w, ek) {
    var d = H.clone().sub(this._basM()), yat = Math.sqrt(d.x * d.x + d.z * d.z);
    this._kafa(clamp(Math.atan2(-d.y, Math.max(0.2, yat)), -BAK_YUKARI, BAK_ASAGI) * w + (ek || 0), 0, clamp(Math.atan2(d.x, d.z), -BAK_YAW, BAK_YAW) * w);
  };
  KP._yaw = function () { var q = this.root.getWorldQuaternion(new T.Quaternion()), f = new T.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(f.x, f.z); };
  // yürüyüş bileşimi: durum kendi adım fazını tutar (geri: geri geri yürür); hız setHiz ile (dünya m/sn), yoksa vars (m/sn) ya da 0
  // hız yumuşatılır (durup kalkarken poz sıçramaz). Dönen: yürüyor mu
  KP._yurut = function (st, stil, aksak, kolSerbest, geri, vars) {
    var hedefV = (this.hizAyar ? this.hiz : (vars || 0)) / this._dOlc;
    var dt = st._yt != null ? Math.max(0, st.t - st._yt) : 0; st._yt = st.t;
    st._vs = st._vs == null ? hedefV : st._vs + (hedefV - st._vs) * (1 - Math.exp(-dt / 0.15));
    var v = st._vs;
    if (v < 0.06) return false;
    if (st._yf == null) st._yf = this.faz;
    st._yf += (geri ? -1 : 1) * dt * frekans(this, v, stil);
    var f0 = this.faz, h0 = this.hiz, a0 = this.hizAyar;
    this.faz = ((st._yf % 1) + 1) % 1; this.hiz = v * this._dOlc; this.hizAyar = true;
    this._yuruyus(st, stil, aksak, kolSerbest);
    this.faz = f0; this.hiz = h0; this.hizAyar = a0;
    return true;
  };
  // ayakta taban (yürümüyorsa): bacaklar + kalça
  KP._ayakta = function (genis, onArka, cok, kx, kz) {
    var a = this._dur(genis, onArka, cok, kx, kz);
    this.root.updateMatrixWorld(true);
    this._bacak('L', a.L, 0); this._bacak('R', a.R, 0);
  };
  // iki tam pozu karıştır (fA, fB: pozu kuran işlevler; ikisi de _kafaGoreli kullanmalı), w 0..1
  KP._ikiPoz = function (fA, fB, w) {
    if (w <= 0.001) { fA(); return; }
    if (w >= 0.999) { fB(); return; }
    if (!this._bufP) { this._bufP = new Float32Array(this._buf.length); this._bufQ = new Float32Array(this._buf.length); }
    fA(); this.root.updateMatrixWorld(true); this._yakala(this._bufP);
    this._sifirla(); this.root.updateMatrixWorld(true);
    fB(); this.root.updateMatrixWorld(true); this._yakala(this._bufQ);
    var a = this._bufP, b = this._bufQ, l = this.kemikler.length;
    for (var j = 0; j < 4; j++) b[j] = lerp(a[j], b[j], w);
    for (var i = 0; i < l; i++) {
      var o = 4 + i * 4;
      _q1.set(a[o], a[o + 1], a[o + 2], a[o + 3]); _q2.set(b[o], b[o + 1], b[o + 2], b[o + 3]); _q1.slerp(_q2, w);
      b[o] = _q1.x; b[o + 1] = _q1.y; b[o + 2] = _q1.z; b[o + 3] = _q1.w;
    }
    this._uygula(b); this.root.updateMatrixWorld(true);
    this._kf.goreli = true;
  };
  // yolcu hızını öndekinden al (rehine / kolTutulmus / elTutulan): öndeki setHiz kullanıyorsa onun hızı
  function hizOdunc(k, h, fn) {
    var h0 = k.hiz, a0 = k.hizAyar;
    if (h && h.hizAyar) { k.hiz = h.hiz; k.hizAyar = true; }
    try { return fn(); } finally { k.hiz = h0; k.hizAyar = a0; }
  }
  function yan(k, s, ileri) { return k._omuz(s).add(new T.Vector3((s === 'L' ? 1 : -1) * 0.08, -0.55, 0.12 + (ileri || 0)).multiplyScalar(k.olcek)); }

  // ---- erişimciler ----
  // bilek (el bileği eklemi) dünya konumu — kelepçe sahnelemesi için
  KP.bilek = function (side, hedef) { this.root.updateMatrixWorld(true); return this.B['wrist_' + (side === 'R' ? 'R' : 'L')].getWorldPosition(hedef || new T.Vector3()); };
  // sırtta taşınan çocuğun KÖK noktası (model): bel arkası; çocuk 'sirtta' durumunda leğenini kökünün tam üstüne koyar
  KP._sirtM = function () {
    var a = this._kemikM('spine04'), b = this._kemikM('spine02'), u = b.clone().sub(a).normalize();
    var geri = new T.Vector3(0, u.z, -u.y);
    return a.addScaledVector(geri, 0.2 * this.olcek).addScaledVector(u, 0.08 * this.olcek).add(new T.Vector3(0.035 * this.olcek, 0, 0));
  };
  KP.sirt = function (hedef) { this.root.updateMatrixWorld(true); var p = this.govde.localToWorld(this._sirtM()); return hedef ? hedef.copy(p) : p; };
  KP.sirtYon = function () { return this._yaw(); };
  // kucakta taşınan çocuğun KÖK noktası (model): sol kalçanın önü; çocuk taşıyana dönük durur (yön = kucakYon())
  KP._kucakM = function () { return this._kemikM('root').add(new T.Vector3(0.07, 0.12, 0.27).multiplyScalar(this.olcek)); };
  KP.kucak = function (hedef) { this.root.updateMatrixWorld(true); var p = this.govde.localToWorld(this._kucakM()); return hedef ? hedef.copy(p) : p; };
  KP.kucakYon = function () { return this._yaw() + Math.PI; };
  // diz çökmüş birinin (diz {destek:true}) öndeki uyluğunun üstü: desteklenen BAŞIN MERKEZİ buraya gelir (yatan {bas})
  KP.dizUstu = function (hedef) {
    this.root.updateMatrixWorld(true);
    var p = this.govde.localToWorld(this._uyluk('L', 0.62, 0.075 + 0.04));
    return hedef ? hedef.copy(p) : p;
  };
  // eşleşmiş ikinci karakterin kökünü yerleştir: öndeki (taşıyan / tutan) güncellendikten SONRA, yolcunun update'inden ÖNCE çağrılır.
  // Yolcunun durumuna göre: sirtta → sirt(), kucakta → kucak(), rehine (çocuk) → 0.27 m önde, kolTutulmus → solda,
  // elTutulan → sol arkada. Dönen: yerleştirdi mi. Kökün ebeveyni dönüşsüz (sahne) varsayılır.
  var YOLCU = {
    rehine: [0, 0, 0.27, 0], kolTutulmus: [0.44, 0, 0.1, 0], elTutulan: [0.5, 0, -0.5, 0]
  };
  KP.tasiYerlestir = function (c) {
    if (!kisi(c)) return false;
    var d = c.durum, p, yaw;
    this.root.updateMatrixWorld(true);
    if (d === 'sirtta') { p = this.sirt(); yaw = this.sirtYon(); }
    else if (d === 'kucakta') { p = this.kucak(); yaw = this.kucakYon(); }
    else if (YOLCU[d]) { var y = YOLCU[d]; p = this.root.localToWorld(new T.Vector3(y[0], y[1], y[2])); p.y = this.root.getWorldPosition(_v1).y; yaw = this._yaw() + y[3]; }
    else return false;
    if (c.root.parent) c.root.parent.worldToLocal(p);
    c.root.position.copy(p); c.root.rotation.set(0, yaw, 0);
    c.root.updateMatrixWorld(true);
    return true;
  };

  // ---- 3. perde nesneleri ----
  function propYap3(ad, g) {
    var M = PROP_MAT, m;
    if (!M.alev) {
      M.alev = new T.MeshBasicMaterial({ color: 0xffb648, transparent: true, opacity: 0.95, depthWrite: false });
      M.alevD = new T.MeshBasicMaterial({ color: 0xff7020, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending });
      M.cop = new T.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.9, emissive: 0x0b0c0e });
      M.kutu = new T.MeshStandardMaterial({ color: 0x8a2a1a, roughness: 0.8, emissive: 0x0b0c0e });
      M.cam = new T.MeshStandardMaterial({ color: 0x402810, emissive: 0xffb050, emissiveIntensity: 1.3, roughness: 0.4, transparent: true, opacity: 0.92 });
      M.ip = new T.MeshStandardMaterial({ color: 0x5e4c32, roughness: 0.95, emissive: 0x0c0c0e });
      M.demir = new T.MeshStandardMaterial({ color: 0x232323, roughness: 0.6, metalness: 0.4, emissive: 0x0a0a0c });
      M.para = new T.MeshStandardMaterial({ color: 0x7d8a6a, roughness: 0.9, emissive: 0x0b0c0c });
      M.fincan = new T.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.5, emissive: 0x101214 });
      M.kahve = new T.MeshStandardMaterial({ color: 0x1e120a, roughness: 0.3 });
      M.kor2 = new T.MeshBasicMaterial({ color: 0xff6a18 });
    }
    if (ad === 'kibrit') {          // kibrit çöpü: eksen +Z, alev ucu +Z
      m = new T.Mesh(new T.BoxGeometry(0.004, 0.004, 0.05), M.cop); m.position.z = 0.02; g.add(m);
      m = new T.Mesh(new T.ConeGeometry(0.009, 0.03, 6), M.alev); m.position.set(0, 0.012, 0.047); g.add(m);
      m = new T.Mesh(new T.SphereGeometry(0.03, 8, 6), M.alevD); m.position.set(0, 0.01, 0.047); g.add(m);
    } else if (ad === 'kutu') {     // kibrit kutusu
      m = new T.Mesh(new T.BoxGeometry(0.05, 0.015, 0.035), M.kutu); g.add(m);
    } else if (ad === 'fener') {    // gaz feneri: köken = sap tepesi, aşağı sarkar
      m = new T.Mesh(new T.TorusGeometry(0.05, 0.004, 4, 10, Math.PI), M.demir); m.position.y = -0.05; g.add(m);
      m = new T.Mesh(new T.ConeGeometry(0.05, 0.04, 8), M.demir); m.position.y = -0.1; g.add(m);
      m = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 0.1, 8), M.cam); m.position.y = -0.17; g.add(m);
      m = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.03, 8), M.demir); m.position.y = -0.235; g.add(m);
      m = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), M.alevD); m.position.y = -0.17; g.add(m);
    } else if (ad === 'fincan') {   // kahve fincanı: dik (+Y), kulp +X
      m = new T.Mesh(new T.CylinderGeometry(0.032, 0.026, 0.06, 10, 1, true), M.fincan); m.position.y = 0.03; g.add(m);
      m = new T.Mesh(new T.CircleGeometry(0.03, 10), M.kahve); m.rotation.x = -Math.PI / 2; m.position.y = 0.05; g.add(m);
      m = new T.Mesh(new T.TorusGeometry(0.014, 0.004, 4, 8), M.fincan); m.position.set(0.035, 0.032, 0); g.add(m);
      m = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.006, 12), M.fincan); g.add(m);
    } else if (ad === 'boru') {     // sökülmüş soba borusu parçası (eksen +Z, tutuş kökte) + bilekten borudaki kelepçe
      m = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.5, 10, 1, true), M.demir); m.rotation.x = Math.PI / 2; m.position.z = 0.17; g.add(m);
      m = new T.Mesh(new T.TorusGeometry(0.06, 0.008, 4, 12), M.demir); m.position.z = 0.42; g.add(m);
      m = new T.Mesh(new T.TorusGeometry(0.062, 0.006, 4, 12), M.metal); m.position.z = -0.04; g.add(m);
      m = new T.Mesh(new T.TorusGeometry(0.04, 0.006, 4, 12), M.metal); m.position.set(0, -0.05, -0.08); m.rotation.y = Math.PI / 2; g.add(m);
    } else if (ad === 'para') {     // tomar banknot: yüz +Z
      m = new T.Mesh(new T.BoxGeometry(0.075, 0.15, 0.022), M.para); g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.077, 0.02, 0.024), M.kutu); g.add(m);
    } else if (ad === 'yanan') {    // yanan kâğıt: üst kenar kökte, aşağı sarkar; [0] kâğıt, [1] kor şeridi, [2] alev
      var gm = new T.PlaneGeometry(0.148, 0.205, 2, 3); gm.translate(0, -0.1025, 0);
      m = new T.Mesh(gm, M.kagit); g.add(m);
      m = new T.Mesh(new T.BoxGeometry(0.15, 0.008, 0.004), M.kor2); g.add(m);
      var al = new T.Group(); g.add(al);
      m = new T.Mesh(new T.ConeGeometry(0.035, 0.09, 6), M.alev); m.position.y = 0.045; al.add(m);
      m = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), M.alevD); m.position.y = 0.03; al.add(m);
    } else if (ad === 'halat') {    // omuzdan çapraz ip kangalı: elips (a ekseni 0.3, b ekseni 0.17), yerel XY düzleminde
      var C = new T.Curve();
      C.getPoint = function (t, o) { o = o || new T.Vector3(); var a = t * 2 * Math.PI; return o.set(0.3 * Math.cos(a), 0.2 * Math.sin(a), 0); };
      for (var i = 0; i < 3; i++) {
        m = new T.Mesh(new T.TubeGeometry(C, 36, 0.018, 5, true), M.ip);
        m.position.set(0, 0, (i - 1) * 0.022); m.scale.setScalar(1 + (i - 1) * 0.04); g.add(m);
      }
    }
  }
  // omuzdaki ip kangalı (k.aksesuar('halat', true) ya da 'halatOmuz'): sol omuzdan sağ koltuk altına çapraz
  KP._halatGoster = function () {
    var k = this;
    this._propGoster('halat', { fn: function (g) {
      var a = k._kemikM('spine03'), b = k._kemikM('spine01'), up = b.clone().sub(a).normalize();
      var sol = k._omuz('L').sub(k._omuz('R')).normalize();
      var ile = new T.Vector3().crossVectors(sol, up).normalize();
      sol = new T.Vector3().crossVectors(up, ile).normalize();
      var ax = up.clone().multiplyScalar(Math.cos(35 * DEG)).addScaledVector(sol, Math.sin(35 * DEG));
      var nz = new T.Vector3().crossVectors(ax, ile).normalize();
      var c = k._kemikM('spine02').addScaledVector(up, 0.03 * k.olcek).addScaledVector(ile, 0.075 * k.olcek);
      var m = new T.Matrix4().makeBasis(ax, ile, nz);
      k.govde.localToWorld(c); k.root.worldToLocal(c);
      g.position.copy(c); g.quaternion.setFromRotationMatrix(m);
      g.scale.setScalar(k.olcek * k._dOlc);
    } });
  };

  // ================= Şevket (lamba odası, lojman) =================
  // nisan: tabancayı {hedef}e doğrultmuş, kol dümdüz, gövde hedefe dönük; her kare hedefi izler. opts.hedef (dünya noktası)
  DURUMLAR.nisan = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.6);
    var g = ss(0, 0.35, st.t);
    var H = k._yerel(o.hedef) || new T.Vector3(-0.15 * olc, 1.45 * olc, 3);
    var yon = clamp(Math.atan2(H.x + 0.18 * olc, H.z), -1.1, 1.1);
    var ayak = k._dur(1.3, 0.12, 0.03, 0, 0.01);
    k._don('root', Y, yon * 0.25 * g);
    k._omurga((3 + 0.5 * nefes) * DEG, 0, (yon * 0.5 - 6 * DEG) * g);
    k._kafaHedef(H, g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', ayak.L, 0); k._bacak('R', ayak.R, 0);
    var S = k._omuz('R'), dir = H.clone().sub(S).normalize();
    var W = S.clone().addScaledVector(dir, k.kolL * 0.96);
    W.y += 0.004 * olc * Math.sin(t * 1.3);
    k._kol('R', yan(k, 'R').lerp(W, g), new T.Vector3(-0.9, -0.7, -0.2));
    k._kolYon('L', 12 * DEG, 6 * DEG, 30 * DEG, 8 * DEG);
    k._parmak('R', 0.85, 0.5); k._parmak('L', 0.5, 0.4);
    k._propYerlestir('tabanca', 'R');
    k._bak(0);
  };
  // nisanGevsek: tabanca elde, yanda sarkık; dışarı bakar (bakış hedefi setBak / opts.bak)
  DURUMLAR.nisanGevsek = function (k, st) {
    var t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4.2);
    k._ayakta(1.25, 0.06, 0.02, 0, 0);
    k._omurga((3 + 0.6 * nefes) * DEG, 0, -3 * DEG);
    k.root.updateMatrixWorld(true);
    var W = k._omuz('R').add(new T.Vector3(-0.1, -0.5, 0.16).multiplyScalar(olc));
    W.z += 0.006 * olc * Math.sin(t * 0.7);
    k._kol('R', W, new T.Vector3(-0.8, -0.4, -0.6));
    k._kolYon('L', 10 * DEG, 4 * DEG, 22 * DEG, 6 * DEG);
    k._parmak('R', 0.85, 0.5); k._parmak('L', 0.4, 0.4);
    k._propYerlestir('tabanca', 'R');
    k._bak(0.9);
  };
  // gul: kısa kahkaha (≈1.4 sn): omuzlar sarsılır, baş hafif geriye (yana yatmaz). opts.tabanca (elde tabanca; bitince 'nisanGevsek'), opts.onBitti
  var GUL_SURE = 1.4;
  DURUMLAR.gul = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / GUL_SURE, 0, 1);
    if (o.sonra === undefined && o.tabanca) o.sonra = 'nisanGevsek';
    var zarf = ss(0, 0.12, u) * (1 - ss(0.7, 1, u));
    var sars = Math.abs(Math.sin(st.t * 2 * Math.PI * 3.2)) * zarf;
    k._ayakta(1.25, 0.06, 0.02 + 0.03 * sars, 0, 0);
    k._omurga((-4 * zarf + 4 * sars) * DEG, 0, 0);
    k._don('clavicle_L', Z, 5 * DEG * sars); k._don('clavicle_R', Z, -5 * DEG * sars);
    k._kafa((-12 * zarf + 4 * sars) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var gob = k._gogus(new T.Vector3(0, -0.42, 0.2));
    k._kol('L', gob.clone().add(new T.Vector3(0.06 * olc, 0.01 * sars, 0)), new T.Vector3(0.8, -0.4, -0.6));
    if (o.tabanca) { k._kol('R', k._omuz('R').add(new T.Vector3(-0.1, -0.5, 0.16).multiplyScalar(olc)), new T.Vector3(-0.8, -0.4, -0.6)); k._propYerlestir('tabanca', 'R'); }
    else k._kol('R', gob.clone().add(new T.Vector3(-0.08 * olc, -0.01 * sars, 0)), new T.Vector3(-0.8, -0.4, -0.6));
    k._parmak('L', 0.4, 0.3); k._parmak('R', o.tabanca ? 0.85 : 0.4, 0.4);
    k._bak(0.3 * (1 - zarf));
    tekBitti(k, st, GUL_SURE);
  };
  // bogus: {hedef: öbür karakter} ile boğuşma (döngü): iki kol ileride omuzlarını kavrar, iter, yalpalar.
  // Yerleşim: iki kök yüz yüze, aralarında 0.6 m. opts.faz (salınım fazı; vars. tipe göre)
  DURUMLAR.bogus = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.3));
    var ph = t * 2 * Math.PI * 0.85 + (o.faz != null ? o.faz : (k.tip === 'sevket' ? 0 : 1.3));
    var it = Math.sin(ph), yal = Math.sin(ph * 0.55 + 0.7);
    var hk = kisi(o.hedef), gL, gR, bas;
    if (hk) {
      gL = k._yerel(noktaW(hk, 'upperarm01_R', 0, -0.07, 0.02)); gR = k._yerel(noktaW(hk, 'upperarm01_L', 0, -0.07, 0.02));
      bas = k._yerel(hk.bas());
    } else {
      var H = k._yerel(o.hedef) || new T.Vector3(0, 1.3 * olc, 0.6 * olc);
      gL = H.clone().add(new T.Vector3(0.17 * olc, 0, 0)); gR = H.clone().add(new T.Vector3(-0.17 * olc, 0, 0)); bas = H.clone().add(new T.Vector3(0, 0.3 * olc, 0));
    }
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 1.5, bl.B0.z + (0.16 + 0.05 * yal) * olc * g, 0, 0);
    var AR = k._ayakBilek('R', br.B0.x * 1.5, br.B0.z - (0.22 - 0.05 * yal) * olc * g, 14 * DEG * g, 0);
    k._kalca((0.03 * yal + 0.06) * olc * g, -0.07 * olc * g, (0.02 + 0.04 * it) * olc * g);
    k._don('root', Y, 6 * DEG * yal * g);
    k._omurga((10 + 5 * it) * DEG * g + 3 * DEG, 7 * DEG * g, -8 * DEG * yal * g);
    k._kafaHedef(bas, 0.7 * g, 4 * DEG);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, 0); k._bacak('R', AR, 14 * DEG * g, true);
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1, hd = s === 'L' ? gL : gR;
      k._kol(s, yan(k, s).lerp(k._ulas(s, k._elHedef(s, hd, 0.99), 0.99), g), new T.Vector3(sg * 0.9, -0.4, -0.3));
      k._parmak(s, 0.85, 0.6);
    });
    k._bak(0);
  };
  // it: tek seferlik (≈0.9 sn) iki elle sert itiş. opts.hedef (karakter ya da göğüs noktası), opts.onIt(k) (≈0.4 sn, temas), opts.onBitti
  var IT_SURE = 0.9, IT_AN = 0.4;
  DURUMLAR.it = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / IT_SURE, 0, 1);
    olay(k, st, 'onIt', IT_AN);
    var hk = kisi(o.hedef);
    var H = hk ? k._yerel(noktaW(hk, 'spine02', 0, -0.02, 0.1)) : (k._yerel(o.hedef) || new T.Vector3(0, 1.25 * olc, 0.7 * olc));
    var K = anahtar([[0, [0, 0]], [0.3, [1, 0]], [0.45, [0, 1]], [0.65, [0, 1]], [1, [0, 0]]], u);
    k._ayakta(1.2, 0.08 + 0.12 * K[1], 0.03 + 0.08 * K[1], 0, -0.03 * K[0] + 0.08 * K[1]);
    k._omurga((4 - 6 * K[0] + 11 * K[1]) * DEG, 0, 0);
    k._kafaHedef(H, 0.6);
    k.root.updateMatrixWorld(true);
    var gog = k._gogus(new T.Vector3(0, -0.12, 0.2));
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      var itm = k._ulas(s, k._elHedef(s, H.clone().add(new T.Vector3(sg * 0.13 * olc, 0, 0)), 0.99), 0.99);
      var ger = gog.clone().add(new T.Vector3(sg * 0.14 * olc, 0, 0));
      k._kol(s, yan(k, s).lerp(ger, K[0]).lerp(itm, K[1]), new T.Vector3(sg * 0.9, -0.6, -0.3));
      k._parmak(s, 0.15, 0.3);
    });
    k._bak(0);
    tekBitti(k, st, IT_SURE);
  };
  // kibrit: tek seferlik (≈1.6 sn): sol elde kutu, sağ el çakar (≈0.45 sn opts.onYak), alevi {hedef}e (gömleğe) tutar, sonra 'dur'
  var KIBRIT_SURE = 1.6, KIBRIT_YAK = 0.45;
  DURUMLAR.kibrit = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, u = st.t;
    olay(k, st, 'onYak', KIBRIT_YAK);
    var H = k._yerel(o.hedef) || new T.Vector3(-0.05 * olc, 1.2 * olc, 0.55 * olc);
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.4 * olc) / (0.4 * olc), 0, 1) * ss(0.45, 0.85, u) * (1 - ss(1.35, 1.6, u));
    k._ayakta(1.15, 0.06 + 0.1 * uzak, 0.02 + 0.03 * uzak, 0, 0.05 * uzak);
    k._omurga((8 + 14 * uzak) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var kutu = k._gogus(new T.Vector3(0.03, -0.24, 0.3));
    var c0 = kutu.clone().add(new T.Vector3(-0.07, 0.02, 0.0).multiplyScalar(olc)), c1 = kutu.clone().add(new T.Vector3(0.05, -0.01, 0.02).multiplyScalar(olc));
    var HH = k._ulas('R', k._elHedef('R', H.clone().add(new T.Vector3(0, -0.02 * olc, -0.05 * olc)), 0.99), 0.99);
    var yR = yan(k, 'R'), yL = yan(k, 'L'), W;
    if (u < 0.3) W = yR.lerp(c0, ease(u / 0.3));
    else if (u < 0.45) W = c0.lerp(c1, ease((u - 0.3) / 0.15));
    else if (u < 0.9) W = c1.lerp(HH, ease((u - 0.45) / 0.45));
    else if (u < 1.35) { W = HH; W.y += 0.004 * olc * Math.sin(t * 9); }
    else W = HH.lerp(yR, ease((u - 1.35) / 0.25));
    k._kol('R', W, new T.Vector3(-0.8, -0.6, -0.3));
    var gL = u < 0.3 ? ease(u / 0.3) : 1 - ease((u - 0.6) / 0.3);
    k._kol('L', yL.lerp(kutu.clone().add(new T.Vector3(0.02 * olc, -0.02 * olc, -0.02 * olc)), gL), new T.Vector3(0.8, -0.6, -0.3));
    k._parmak('R', 0.75, 0.8); k._parmak('L', 0.7, 0.5);
    var bakN = u < 0.5 ? kutu : H;
    k._kafaHedef(bakN, 0.9);
    if (u > 0.4 && u < 1.5) k._propGoster('kibrit', { s: 'R', yon: new T.Vector3(-0.2, 0.5, 1).normalize(), ust: new T.Vector3(0, 1, 0) });
    if (u < 0.9 && gL > 0.3) k._propGoster('kutu', { s: 'L', yon: new T.Vector3(0, 0, 1), ust: new T.Vector3(0, 1, 0) });
    k._bak(0);
    tekBitti(k, st, KIBRIT_SURE);
  };
  // kelepcele: tek seferlik (≈1.2 sn) eğilip {hedef} bileğine / parmaklığa kelepçe takar. opts.onTak(k) (≈0.65 sn), opts.onBitti
  var KELEPCELE_SURE = 1.2, KELEPCELE_TAK = 0.65;
  DURUMLAR.kelepcele = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / KELEPCELE_SURE, 0, 1);
    olay(k, st, 'onTak', KELEPCELE_TAK);
    var hM = k._yerel(o.hedef) || new T.Vector3(-0.1 * olc, 0.95 * olc, 0.5 * olc);
    var K = anahtar([[0, [0, 0]], [0.35, [1, 0]], [0.52, [1, 1]], [0.6, [1, 0.6]], [0.82, [1, 0.6]], [1, [0.2, 0]]], u);
    var uzak = clamp((Math.sqrt(hM.x * hM.x + hM.z * hM.z) - 0.4 * olc) / (0.45 * olc), 0, 1);
    var alcak = clamp((1.25 * olc - hM.y) / (0.6 * olc), 0, 1);
    k._ayakta(1.25, 0.1 + 0.1 * uzak * K[0], 0.03 + (0.22 * alcak + 0.04 * uzak) * K[0], 0, (0.03 * uzak - 0.05 * alcak) * K[0]);
    k._omurga((6 + (24 * alcak + 14 * uzak) * K[0]) * DEG, 0, clamp(Math.atan2(hM.x, hM.z), -0.6, 0.6) * 0.4 * K[0]);
    k._kafaHedef(hM, 0.8 * K[0]);
    k.root.updateMatrixWorld(true);
    var snap = new T.Vector3(0, -0.04 * K[1] * olc, 0);
    k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', hM.clone().add(new T.Vector3(-0.04 * olc, 0.02 * olc, -0.03 * olc)).add(snap)), 0.99), K[0]), new T.Vector3(-0.8, -0.6, -0.4));
    k._kol('L', yan(k, 'L').lerp(k._ulas('L', k._elHedef('L', hM.clone().add(new T.Vector3(0.05 * olc, -0.02 * olc, -0.04 * olc))), 0.99), K[0]), new T.Vector3(0.8, -0.6, -0.4));
    k._parmak('R', 0.6, 0.5); k._parmak('L', 0.8, 0.6);
    if (u < 0.6 && K[0] > 0.2) k._propYerlestir('kelepce', 'R');
    k._bak(0.2);
    tekBitti(k, st, KELEPCELE_SURE);
  };
  // cepAra: tek seferlik (≈1.6 sn) {hedef: karakter}in göğüs ve kalça ceplerini yoklar. Yerleşim: yüz yüze ≈0.5 m. opts.onBitti
  var CEPARA_SURE = 1.6;
  DURUMLAR.cepAra = function (k, st) {
    var o = st.opts, t = st.t, olc = k.olcek, u = clamp(t / CEPARA_SURE, 0, 1);
    var hk = kisi(o.hedef), gL, gR, kL, kR;
    if (hk) {
      gL = k._yerel(noktaW(hk, 'spine02', -0.11, -0.04, 0.15)); gR = k._yerel(noktaW(hk, 'spine02', 0.11, -0.04, 0.15));
      kL = k._yerel(noktaW(hk, 'root', -0.19, 0.03, 0.05)); kR = k._yerel(noktaW(hk, 'root', 0.19, 0.03, 0.05));
    } else {
      gL = new T.Vector3(0.12, 1.3, 0.5).multiplyScalar(olc); gR = new T.Vector3(-0.12, 1.3, 0.5).multiplyScalar(olc);
      kL = new T.Vector3(0.18, 0.95, 0.45).multiplyScalar(olc); kR = new T.Vector3(-0.18, 0.95, 0.45).multiplyScalar(olc);
    }
    // [uzanma, aşağı (kalça cepleri) 0..1]
    var K = anahtar([[0, [0, 0]], [0.18, [1, 0]], [0.45, [1, 0]], [0.6, [1, 1]], [0.85, [1, 1]], [1, [0, 1]]], u);
    var vur = Math.abs(Math.sin(t * 2 * Math.PI * 2.6)) * K[0];
    var asa = K[1] * K[0];
    k._ayakta(1.35, 0.08, 0.03 + 0.34 * asa, 0, -0.03 * asa);
    k._omurga((6 + 14 * asa) * DEG, 0, 0);
    var hed = gL.clone().lerp(gR, 0.5).lerp(kL.clone().lerp(kR, 0.5), K[1]);
    k._kafa(14 * DEG * K[0], 0, 28 * DEG * K[0]);
    k.root.updateMatrixWorld(true);
    [['L', gL, kL], ['R', gR, kR]].forEach(function (a, i) {
      var s = a[0], sg = s === 'L' ? 1 : -1;
      var P = a[1].clone().lerp(a[2], K[1]);
      var ofs = Math.abs(Math.sin(t * 2 * Math.PI * 2.6 + i * 1.6)) * K[0];
      P.z -= 0.045 * olc * ofs;
      k._kol(s, yan(k, s).lerp(k._ulas(s, k._elHedef(s, P), 0.99), K[0]), new T.Vector3(sg * 0.9, -0.5, -0.3));
      k._parmak(s, 0.25 + 0.2 * ofs, 0.3);
    });
    k._bak(0);
    tekBitti(k, st, CEPARA_SURE);
  };
  // yak: bir kâğıdı (mektup / defter yaprağı) {hedef} aleve tutar; kâğıt aşağıdan yanıp küçülür. opts.sure (sn, vars. 3),
  // opts.onBitti (kâğıt bitince), sonra 'dur' (opts.sonra)
  DURUMLAR.yak = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, u = st.t, sure = o.sure || 3.0;
    var H = k._yerel(o.hedef) || new T.Vector3(-0.05 * olc, 1.15 * olc, 0.55 * olc);
    var g = ease(Math.min(1, u / 0.5)) * (1 - ease(clamp((u - sure * 0.88) / (sure * 0.12), 0, 1)));
    var kal = 1 - clamp((u - 0.5) / (sure * 0.85 - 0.5), 0, 1);
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.4 * olc) / (0.4 * olc), 0, 1) * g;
    k._ayakta(1.15, 0.06 + 0.1 * uzak, 0.02 + 0.03 * uzak, 0, 0.05 * uzak);
    k._omurga((8 + 14 * uzak) * DEG, 0, 0);
    k._kafaHedef(H, 0.9 * g);
    k.root.updateMatrixWorld(true);
    var tut = H.clone().add(new T.Vector3(0.02 * olc, (0.205 * kal + 0.02) * olc, -0.02 * olc));
    k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', tut), 0.99), g), new T.Vector3(-0.8, -0.6, -0.3));
    k._kolYon('L', 10 * DEG, 6 * DEG, 30 * DEG, 8 * DEG);
    k._parmak('R', 0.6, 0.9); k._parmak('L', 0.4, 0.4);
    if (kal > 0.03 && g > 0.3) k._propGoster('yanan', { s: 'R', yon: new T.Vector3(0.3, 0, 1).normalize(), ust: new T.Vector3(0, 1, 0), sonra: function (gr) {
      var s = Math.max(0.03, kal), ch = gr.children;
      ch[0].scale.y = s; ch[1].position.y = -0.205 * s; ch[2].position.y = -0.205 * s;
      ch[2].scale.setScalar(0.85 + 0.25 * Math.sin(t * 23) * Math.sin(t * 7.1));
    } });
    k._bak(0);
    tekBitti(k, st, sure);
  };
  // rehine — Şevket (opts.cocuk: çocuk karakteri): sol kol çocuğun boynuna dolanmış, sağ elde tabanca çocuğun şakağına,
  // setHiz ile GERİ GERİ yürür. Çocuk (Can) 'rehine' {hedef: Şevket}: dimdik, çenesi yukarıda, elleri onun önkolunda.
  // Yerleşim: çocuğun kökü Şevket'in 0.27 m önünde, aynı yöne bakar (sevket.tasiYerlestir(can) her kare yapar).
  DURUMLAR.rehine = function (k, st) {
    var o = st.opts;
    if (!o.cocuk && (k.kaynak === 'can' || o.esir)) return rehineCocuk(k, st);
    var t = k.t, olc = k.olcek, c = kisi(o.cocuk);
    var g = ease(Math.min(1, st.t / 0.35));
    if (!k._yurut(st, 0, false, false, true)) { k._ayakta(1.2, 0.06, 0.05, 0, -0.02); k._kafa(4 * DEG, 0, 0); }
    k._omurga(-4 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var omz = c ? k._yerel(c.omuz('R')).add(new T.Vector3(0.0, 0.03, 0.03)) : new T.Vector3(-0.12, 1.06, 0.3);
    var hc = c ? k._yerel(c.bas()) : new T.Vector3(0, 1.13, 0.27);
    k._kol('L', yan(k, 'L').lerp(k._ulas('L', k._elHedef('L', omz), 0.99), g), new T.Vector3(1, -0.2, 0.3));
    var el = hc.clone().add(new T.Vector3(-0.13, 0.07, -0.03).multiplyScalar(olc));
    k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', el), 0.99), g), new T.Vector3(-0.9, -0.5, -0.3));
    k._parmak('L', 0.8, 0.5); k._parmak('R', 0.85, 0.5);
    var dir = hc.clone().sub(el).normalize();
    if (g > 0.5) k._propGoster('tabanca', { s: 'R', ofs: new T.Vector3(0, 0, 0), yon: dir, ust: new T.Vector3(0, 0, 1).addScaledVector(dir, -dir.z).normalize() });
    k._bak(0.8);
  };
  function rehineCocuk(k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, cap = kisi(o.hedef);
    var g = ease(Math.min(1, st.t / 0.3));
    var yur = hizOdunc(k, cap, function () { return k._yurut(st, 0, false, false, true); });
    if (!yur) k._ayakta(0.85, 0.0, 0.01, 0, 0.01);
    k._omurga(-7 * DEG, 0, 0);
    k._don('clavicle_L', Z, 6 * DEG); k._don('clavicle_R', Z, -6 * DEG);
    k._kafa(-14 * DEG + 0.6 * DEG * Math.sin(t * 31), 0, 0);
    k.root.updateMatrixWorld(true);
    var a, b;
    if (cap) { var e = kemikW(cap, 'lowerarm01_L'), w = kemikW(cap, 'wrist_L'); a = k._yerel(e.clone().lerp(w, 0.45)); b = k._yerel(e.clone().lerp(w, 0.8)); }
    else { a = new T.Vector3(0.06, 1.0, 0.12).multiplyScalar(olc); b = new T.Vector3(-0.06, 1.0, 0.12).multiplyScalar(olc); }
    var sL = a.x > b.x ? a : b, sR = a.x > b.x ? b : a;
    k._kol('L', yan(k, 'L').lerp(k._ulas('L', k._elHedef('L', sL), 0.99), g), new T.Vector3(0.9, -0.6, -0.2));
    k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', sR), 0.99), g), new T.Vector3(-0.9, -0.6, -0.2));
    k._parmak('L', 0.85, 0.6); k._parmak('R', 0.85, 0.6);
    k._bak(0.4);
  }
  // basGoster: tek seferlik (≈0.9 sn) başıyla {hedef}i işaret eder (dinleyene bakmadan). opts.tabanca (bitince 'nisanGevsek'), opts.onBitti
  var BASGOSTER_SURE = 0.9;
  DURUMLAR.basGoster = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / BASGOSTER_SURE, 0, 1);
    if (o.sonra === undefined && o.tabanca) o.sonra = 'nisanGevsek';
    var j = anahtar([[0, [0]], [0.18, [1]], [0.55, [1]], [1, [0]]], u)[0];
    var H = k._yerel(o.hedef) || new T.Vector3(-1, 1.6 * olc, 1);
    var bm = k._basM(), yaw = clamp(Math.atan2(H.x - bm.x, H.z - bm.z), -70 * DEG, 70 * DEG);
    k._ayakta(1.2, 0.05, 0.02, 0, 0);
    k._omurga(2 * DEG, 0, yaw * 0.15 * j);
    k._kafa(-7 * DEG * j, 0, yaw * 0.85 * j);
    k.root.updateMatrixWorld(true);
    if (o.tabanca) { k._kol('R', k._omuz('R').add(new T.Vector3(-0.1, -0.5, 0.16).multiplyScalar(olc)), new T.Vector3(-0.8, -0.4, -0.6)); k._propYerlestir('tabanca', 'R'); k._parmak('R', 0.85, 0.5); }
    else { k._sarkik('R'); k._parmak('R', 0.4, 0.4); }
    k._sarkik('L'); k._parmak('L', 0.4, 0.4);
    k._bak(0.8 * (1 - j));
    tekBitti(k, st, BASGOSTER_SURE);
  };
  // kolTut: yürürken sol eliyle {hedef: karakter}in sağ üst kolunu kavrar. Yerleşim: tutulan, tutanın 0.44 m solunda, 0.1 m önde
  // (sevket.tasiYerlestir(halil) her kare, halil 'kolTutulmus' iken). opts.tabanca: sağ elde tabanca
  DURUMLAR.kolTut = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, hk = kisi(o.hedef);
    var g = ease(Math.min(1, st.t / 0.3));
    var yur = k._yurut(st, 0, false, false);
    if (!yur) { k._ayakta(1.15, 0.05, 0.02, 0, 0); k._kafa(2 * DEG, 0, 0); }
    k.root.updateMatrixWorld(true);
    var G = hk ? k._yerel(kemikW(hk, 'upperarm01_R').lerp(kemikW(hk, 'lowerarm01_R'), 0.45)) : k._omuz('L').add(new T.Vector3(0.3, -0.25, 0.15).multiplyScalar(olc));
    k._kol('L', yan(k, 'L').lerp(k._ulas('L', G, 0.99), g), new T.Vector3(0.6, -0.5, -0.6));
    var sw = yur ? Math.cos(2 * Math.PI * (((st._yf || 0) % 1 + 1) % 1)) : 0;
    if (o.tabanca) { k._kol('R', k._omuz('R').add(new T.Vector3(-0.1, -0.5, 0.16).multiplyScalar(olc)), new T.Vector3(-0.8, -0.4, -0.6)); k._propYerlestir('tabanca', 'R'); k._parmak('R', 0.85, 0.5); }
    else { k._kolYon('R', 10 * DEG, (4 + 14 * sw) * DEG, 22 * DEG, 6 * DEG); k._parmak('R', 0.4, 0.4); }
    k._parmak('L', 0.85, 0.6);
    k._bak(0.6);
  };

  // ================= Bekçi =================
  // vana: tek seferlik (≈1.0 sn) bir eliyle {hedef}teki küçük vana çarkını çevirir. opts.kol ('R'), opts.onKapat(k) (≈0.8 sn), opts.onBitti
  var VANA_SURE = 1.0;
  DURUMLAR.vana = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / VANA_SURE, 0, 1);
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    olay(k, st, 'onKapat', 0.8);
    var H = k._yerel(o.hedef) || new T.Vector3(-sg * 0.1 * olc, 1.0 * olc, 0.5 * olc);
    var K = anahtar([[0, [0]], [0.3, [1]], [0.85, [1]], [1, [0.2]]], u)[0];
    var don = ss(0.3, 0.82, u) * 2 * Math.PI * 1.1;
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.4 * olc) / (0.4 * olc), 0, 1) * K;
    var alcak = clamp((1.2 * olc - H.y) / (0.6 * olc), 0, 1) * K;
    k._ayakta(1.15, 0.06 + 0.1 * uzak, 0.03 + 0.12 * alcak, 0, 0.04 * uzak);
    k._omurga((5 + 14 * uzak + 14 * alcak) * DEG, 0, -sg * 6 * DEG * K);
    k._kafaHedef(H, 0.9 * K);
    k.root.updateMatrixWorld(true);
    var S = k._omuz(s), ax = H.clone().sub(S).normalize();
    var e1 = new T.Vector3().crossVectors(ax, Y).normalize(), e2 = new T.Vector3().crossVectors(e1, ax).normalize();
    var P = H.clone().addScaledVector(e1, 0.05 * olc * Math.cos(don)).addScaledVector(e2, 0.05 * olc * Math.sin(don)).addScaledVector(ax, -0.03 * olc);
    k._kol(s, yan(k, s).lerp(k._ulas(s, k._elHedef(s, P), 0.99), K), new T.Vector3(sg * 0.8, -0.6, -0.3));
    k._sarkik(d, 4);
    k._parmak(s, u > 0.28 && u < 0.88 ? 0.8 : 0.3, 0.6); k._parmak(d, 0.35, 0.4);
    k._bak(0);
    tekBitti(k, st, VANA_SURE);
  };
  // itildi: tek seferlik (≈1.0 sn) itilip geriye sendeler, arkasındaki parmaklığa çarpar ve iki eliyle tutunur; o pozda KALIR
  // (onBitti; opts.sonra verilirse ona geçer). opts.hedef: parmaklık noktası (dünya; vars. kökün 0.38 m arkası, 1.0 m yükseklik)
  var ITILDI_SURE = 1.0;
  DURUMLAR.itildi = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, u = clamp(st.t / ITILDI_SURE, 0, 1);
    var R = k._yerel(o.hedef);
    var rz = R ? clamp(R.z, -0.6 * olc, -0.25 * olc) : -0.38 * olc, ry = R ? clamp(R.y, 0.75 * olc, 1.15 * olc) : 1.0 * olc;
    var K = anahtar([[0, [0, 4, 0, 0]], [0.25, [-0.1, -14, 1, 0]], [0.45, [-0.17, -20, 0.7, 0.6]], [0.6, [-0.15, -12, 0, 1]], [1, [-0.14, -9, 0, 1]]], u);
    var nef = Math.sin(t * 2 * Math.PI / 2.2) * ss(0.6, 1, u);
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 1.25, bl.B0.z - 0.05 * olc * ss(0, 0.4, u), 0, 0);
    var AR = k._ayakBilek('R', br.B0.x * 1.25, br.B0.z - 0.22 * olc * ss(0.1, 0.45, u), 0, 0.06 * olc * Math.sin(Math.PI * clamp((u - 0.1) / 0.3, 0, 1)));
    k._kalca(0, -0.04 * olc, K[0] * olc);
    k._omurga((K[1] + 1.5 * nef) * DEG, 0, 0);
    k._kafa((6 - K[1] * 0.4) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, 0); k._bacak('R', AR, 0);
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      var sav = k._omuz(s).add(new T.Vector3(sg * 0.35, -0.1, 0.18).multiplyScalar(olc));
      var tut = new T.Vector3(sg * 0.27 * olc, ry + 0.02 * olc, rz + 0.03 * olc);
      var W = yan(k, s).lerp(sav, K[2]).lerp(tut, K[3]);
      k._kol(s, k._ulas(s, W, 0.99), K[3] > 0.5 ? new T.Vector3(sg * 0.7, 0.1, -1) : new T.Vector3(sg * 0.9, -0.3, -0.3));
      k._parmak(s, K[3] > 0.5 ? 0.85 : 0.2, 0.5);
    });
    k._bak(0.6);
    if (st.t >= ITILDI_SURE && !st.bitti) {
      st.bitti = true;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (o.sonra && k.s === st) k.setDurum(o.sonra, { gecis: 0.3, ruzgar: 0 });
    }
  };
  // kelepceliAyakta: ayakta, bir bileği {hedef} parmaklık noktasına kelepçeli, öbür kol serbest, baş dik. opts.kol ('R'), opts.kelepce (vars. true)
  DURUMLAR.kelepceliAyakta = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 4);
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var c = (t % 6) / 6, cek = c > 0.8 ? Math.sin((c - 0.8) / 0.2 * Math.PI * 2) * Math.sin((c - 0.8) / 0.2 * Math.PI) : 0;
    var Rm = k._yerel(o.hedef) || new T.Vector3(-sg * 0.45 * olc, 1.0 * olc, -0.05 * olc);
    k._ayakta(1.15, 0.04, 0.03, sg * 0.02, 0);
    k._omurga((3 + 0.8 * nefes) * DEG, -sg * 3 * DEG, 0);
    k._kafa(-3 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var S = k._omuz(s), W = Rm.clone();
    var dd = W.clone().sub(S), L = dd.length();
    if (L > k.kolL * 0.985) W = S.clone().addScaledVector(dd, k.kolL * 0.985 / L);
    W.addScaledVector(S.clone().sub(W).normalize(), 0.03 * olc * Math.max(0, cek));
    k._kol(s, W, new T.Vector3(sg * 0.8, -0.6, -0.2));
    k._kolYon(d, 10 * DEG, 5 * DEG, 25 * DEG, 6 * DEG);
    k._parmak(s, 0.5, 0.4); k._parmak(d, 0.45, 0.4);
    if (o.kelepce !== false) kelepceGoster(k, s, Rm);
    k._bak(0.9);
  };
  // diz {destek: true} (ya da 'dizDestek'): tek dizi yerde, öndeki uyluğunda birinin başını destekler; sol el başın altında,
  // sağ el göğsünde (opts.hedef: sağ elin konacağı dünya noktası). Başın yeri: k.dizUstu(). Baş aşağı bakar (opts.bak verilirse ona)
  function dizDestek(k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.5));
    var bs = k.bacak.L, bd = k.bacak.R;
    var Aon = k._ayakBilek('L', bs.B0.x * 1.5, bs.B0.z + 0.34 * olc * g, 0, 0);
    var Aark = k._ayakBilek('R', bd.B0.x * 1.1, lerp(bd.B0.z, bd.B0.z - 0.4 * olc, g), lerp(0, 62 * DEG, g), 0);
    var hy = lerp(k.hipY0 - 0.02 * olc, bd.la + 0.085 * olc, g);
    k._kalca(0.03 * olc * g, hy - k.hipY0, -0.06 * olc * g);
    var nefes = Math.sin(t * 2 * Math.PI / 4);
    k._omurga(lerp(5, 24, g) * DEG + 0.8 * DEG * nefes, 0, 0);
    k._kafa(lerp(0, 30, g) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', Aon, 0, false, new T.Vector3(0.3, 0.3, 1));
    k._bacak('R', Aark, lerp(0, 62 * DEG, g), true, new T.Vector3(-0.1, -0.2, 1));
    k.root.updateMatrixWorld(true);
    var U = k._uyluk('L', 0.62, 0.075);
    var hL = U.clone().add(new T.Vector3(-0.03, 0.06, 0.1).multiplyScalar(olc));
    var hR = k._yerel(o.hedef) || U.clone().add(new T.Vector3(-0.16, -0.05, 0.36).multiplyScalar(olc));
    hR.y += 0.004 * olc * Math.sin(t * 1.7);
    k._kol('L', yan(k, 'L').lerp(k._ulas('L', k._elHedef('L', hL), 0.99), g), new T.Vector3(0.9, -0.2, -0.4));
    k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', hR), 0.99), g), new T.Vector3(-0.8, -0.4, -0.5));
    k._parmak('L', 0.35, 0.3); k._parmak('R', 0.3, 0.3);
    k._bak(0.6);
  }
  DURUMLAR.dizDestek = dizDestek;
  // halatOmuz: omzunda ip kangalıyla durur / yürür / koşar (setHiz; opts.kos ya da hız > 2.6 → koşu); sağ eli kangalı tutar.
  // Kangal her durumda da gösterilebilir: k.aksesuar('halat', true)
  DURUMLAR.halatOmuz = function (k, st) {
    var o = st.opts, olc = k.olcek;
    var kos = o.kos || (k.hizAyar && k.hiz > 2.6);
    if (!k._yurut(st, kos ? 1 : 0, false, true)) {
      k._ayakta(1.1, 0.06, 0.03, 0, 0);
      k._omurga(6 * DEG, 0, 0);
      k._kafa(1 * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      k._kolYon('L', 11 * DEG, 4 * DEG, 22 * DEG, 6 * DEG);
    }
    k.root.updateMatrixWorld(true);
    var P = k._gogus(new T.Vector3(0.06, -0.12, 0.15));
    k._kol('R', k._elHedef('R', P), new T.Vector3(-0.9, -0.6, -0.2));
    k._parmak('R', 0.85, 0.6);
    k._halatGoster();
    k._bak(0.5);
  };
  // cek: ipi el üstüne el YATAY çeker (kurtarma; döngü). opts.hedef: ipin geldiği dünya noktası (yön), opts.hiz (döngü/sn, vars. 0.6)
  DURUMLAR.cek = function (k, st) {
    var o = st.opts, olc = k.olcek;
    var c = dongu(st, o.hiz != null ? o.hiz : 0.6);
    var H = k._yerel(o.hedef), yon = H ? clamp(Math.atan2(H.x, H.z), -0.6, 0.6) : 0;
    var dy = H ? clamp((H.y - 1.0 * olc) / Math.max(0.5, Math.sqrt(H.x * H.x + H.z * H.z)), -0.8, 0.3) : -0.3;
    var D = 0.56, el = {}, cekis = 0;
    ['L', 'R'].forEach(function (s, i) {
      var p = ((c + i * 0.5) % 1 + 1) % 1, u, w, tut;
      if (p < D) { u = ease(p / D); w = 1 - u; tut = 1; cekis += Math.sin(Math.PI * p / D); }
      else { u = (p - D) / (1 - D); w = ease(u); tut = u > 0.85 ? 1 : 0; }
      el[s] = { w: w, tut: tut, kalk: (p < D ? 0 : Math.sin(Math.PI * (p - D) / (1 - D))) };
    });
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 1.4, bl.B0.z + 0.22 * olc, 0, 0), AR = k._ayakBilek('R', br.B0.x * 1.4, br.B0.z - 0.18 * olc, 0, 0);
    k._kalca(0, -(0.08 + 0.02 * cekis) * olc, -(0.06 + 0.03 * cekis) * olc);
    k._don('root', Y, yon * 0.3);
    k._omurga((-6 - 5 * cekis) * DEG, 0, yon * 0.4);
    k._kafa(8 * DEG, 0, yon * 0.3);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, 0); k._bacak('R', AR, 0);
    var dir = new T.Vector3(Math.sin(yon), dy, Math.cos(yon)).normalize();
    var G = k._gogus(new T.Vector3(0, -0.3, 0.12));
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1, e = el[s];
      var h = G.clone().addScaledVector(dir, (0.12 + 0.45 * e.w) * olc);
      h.x += sg * (0.03 + 0.09 * e.kalk) * olc; h.y += 0.06 * olc * e.kalk;
      k._kol(s, k._ulas(s, h, 0.985), new T.Vector3(sg * 0.9, -0.5, -0.3));
      k._parmak(s, e.tut ? 0.9 : 0.3, e.tut ? 0.7 : 0.2);
    });
    k._bak(0.4);
  };
  // sirtinda: sırtında çocuk taşır: öne eğik, iki el arkada çocuğun bacaklarının altında; durur / yürür / koşar (setHiz; opts.kos).
  // opts.elTut: karakter → o elle (opts.kol, vars. 'L') onun elini tutar, öbür el çocukta. Çocuk 'sirtta': kök = k.sirt(), yön = k.sirtYon()
  DURUMLAR.sirtinda = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var g = ease(Math.min(1, st.t / 0.35));
    var kos = o.kos || (k.hizAyar && k.hiz > 2.6);
    if (!k._yurut(st, kos ? 1 : 0, false, false)) { k._ayakta(1.2, 0.05, 0.07, 0, -0.02); k._kafa(2 * DEG, 0, 0); }
    k._omurga(16 * DEG * g, 0, 0);
    k.root.updateMatrixWorld(true);
    var oturak = k._sirtM();
    var tk = kisi(o.elTut), ts = o.kol === 'R' ? 'R' : 'L';
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1, W;
      if (tk && s === ts) W = elTutNokta(k, s, tk);
      else W = k._ulas(s, oturak.clone().add(new T.Vector3(sg * 0.2, -0.04, 0.17).multiplyScalar(olc)), 0.99);
      k._kol(s, yan(k, s).lerp(W, g), new T.Vector3(sg * 0.8, 0.1, -0.6));
      k._parmak(s, 0.8, 0.6);
    });
    k._bak(0.5);
  };
  // elTut: yürürken / koşarken {hedef: karakter}in elini tutar (opts.kol, vars. 'L' — geride). Yerleşim: tutulan tutanın 0.5 m solunda,
  // 0.5 m arkasında (bekci.tasiYerlestir(nermin), nermin 'elTutulan' iken). opts.kos (koşu)
  function elTutNokta(k, s, hk) {
    var sg = s === 'L' ? 1 : -1, olc = k.olcek;
    var P = new T.Vector3(sg * 0.3, 0.92, -0.2).multiplyScalar(olc);
    if (hk) { var Q = k._yerel(noktaW(hk, 'upperarm01_' + (s === 'L' ? 'R' : 'L'), 0, -0.4, 0.15)); P.lerp(Q, 0.3); }
    return k._ulas(s, P, 0.99);
  }
  DURUMLAR.elTut = function (k, st) {
    var o = st.opts, olc = k.olcek, hk = kisi(o.hedef), s = o.kol === 'R' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = ease(Math.min(1, st.t / 0.3));
    var kos = o.kos || (k.hizAyar && k.hiz > 2.6);
    if (!k._yurut(st, kos ? 1 : 0, false, true)) {
      k._ayakta(1.1, 0.06, 0.03, 0, 0); k._omurga(5 * DEG, 0, 0); k._kafa(1 * DEG, 0, 0);
      k.root.updateMatrixWorld(true); k._kolYon(s === 'L' ? 'R' : 'L', 11 * DEG, 4 * DEG, 22 * DEG, 6 * DEG);
    }
    k._omurga(0, 0, sg * 8 * DEG * g);
    k.root.updateMatrixWorld(true);
    k._kol(s, yan(k, s).lerp(elTutNokta(k, s, hk), g), new T.Vector3(sg * 0.8, 0, -0.6));
    k._parmak(s, 0.7, 0.6);
    k._bak(0.5);
  };
  // kapiAc: tek seferlik (≈1.5 sn) kapıyı açar (kolu çeker) ve yana çekilip eliyle içeriyi gösterir; o pozda KALIR (onBitti; opts.sonra).
  // opts.hedef (kapı kolu), opts.kol ('R'), opts.yana (+1 sola / −1 sağa çekilir; vars. kolun tersi)
  var KAPIAC_SURE = 1.5;
  DURUMLAR.kapiAc = function (k, st) {
    var o = st.opts, olc = k.olcek, u = st.t;
    var s = o.kol === 'L' ? 'L' : 'R', d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var yn = o.yana != null ? (o.yana >= 0 ? 1 : -1) : -sg;
    var hM = k._yerel(o.hedef) || new T.Vector3(sg * 0.1 * olc, 1.0 * olc, 0.6 * olc);
    var K = anahtar([[0, [0, 0, 0]], [0.3, [1, 0, 0]], [0.4, [1, 0, 0]], [0.75, [1, 1, 0]], [1.0, [0, 1, 0.3]], [1.5, [0, 1, 1]]], u);
    var cek = new T.Vector3(sg * 0.05, 0, -0.32).multiplyScalar(olc * K[1]);
    var ad = K[2];
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 1.1 + yn * 0.18 * olc * ad, bl.B0.z - 0.06 * olc * ad, 0, 0);
    var AR = k._ayakBilek('R', br.B0.x * 1.1 + yn * 0.18 * olc * ad, br.B0.z - 0.04 * olc * ad, 0, 0);
    k._kalca(yn * 0.18 * olc * ad, -0.02 * olc, (0.05 * K[0] - 0.05 * ad) * olc);
    k._don('root', Y, -yn * 25 * DEG * ad);
    k._omurga((6 + 8 * K[0] - 4 * ad) * DEG, 0, -sg * 10 * DEG * K[0] - yn * 10 * DEG * ad);
    k._kafa(4 * DEG * K[0], 0, -yn * 20 * DEG * ad);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, 0); k._bacak('R', AR, 0);
    var W = k._elHedef(s, hM.clone().add(cek));
    var dav = k._ulas(s, k._omuz(s).add(new T.Vector3(sg * 0.18, -0.32, 0.36).multiplyScalar(olc)), 0.98);
    k._kol(s, yan(k, s).lerp(W, K[0]).lerp(dav, ad), new T.Vector3(sg * 0.8, -0.6, -0.4));
    k._sarkik(d);
    k._parmak(s, u > 0.3 && u < 0.85 ? 0.85 : lerp(0.3, 0.08, ad), lerp(0.6, 0.1, ad)); k._parmak(d, 0.35, 0.4);
    k._bak(0.6);
    if (u >= KAPIAC_SURE && !st.bitti) {
      st.bitti = true;
      if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); }
      if (o.sonra && k.s === st) k.setDurum(o.sonra, { gecis: 0.3, ruzgar: 0 });
    }
  };
  // goster: tek seferlik (≈1.3 sn) açık avuçla {hedef}i gösterir. opts.kol (yoksa hedefin yanına göre), opts.onBitti
  var GOSTER_SURE = 1.3;
  DURUMLAR.goster = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / GOSTER_SURE, 0, 1);
    var H = k._yerel(o.hedef) || new T.Vector3(-1.5, 1.0 * olc, 2);
    var s = o.kol === 'L' ? 'L' : o.kol === 'R' ? 'R' : (H.x > 0.1 ? 'L' : 'R'), d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = anahtar([[0, [0]], [0.3, [1]], [0.75, [1]], [1, [0]]], u)[0];
    k._ayakta(1.1, 0.05, 0.02, 0, 0);
    var S0 = k._omuz(s), yon = clamp(Math.atan2(H.x - S0.x, H.z - S0.z), -1.2, 1.2);
    k._omurga(3 * DEG, 0, yon * 0.3 * g);
    k._kafaHedef(H, 0.8 * g);
    k.root.updateMatrixWorld(true);
    var S = k._omuz(s), dir = H.clone().sub(S); dir.y = Math.min(dir.y, 0.1 * dir.length()); dir.normalize();
    var W = S.clone().addScaledVector(dir, k.kolL * 0.85); W.y -= 0.12 * olc;
    k._kol(s, yan(k, s).lerp(W, g), new T.Vector3(sg * 0.6, -1, -0.2));
    k._sarkik(d);
    k._parmak(s, lerp(0.3, 0.05, g), lerp(0.3, 0.0, g)); k._parmak(d, 0.35, 0.4);
    k._bak(0.5 * (1 - g));
    tekBitti(k, st, GOSTER_SURE);
  };
  // basSalla: tek seferlik (≈0.9 sn) başını sallar (onay; yalnız öne-arkaya). opts.onBitti
  var BASSALLA_SURE = 0.9;
  DURUMLAR.basSalla = function (k, st) {
    var o = st.opts, u = clamp(st.t / BASSALLA_SURE, 0, 1);
    var n = anahtar([[0, [0]], [0.22, [14]], [0.42, [2]], [0.64, [11]], [1, [0]]], u)[0];
    var nefes = Math.sin(k.t * 2 * Math.PI / 4.2);
    k._ayakta(1.1, 0.06, 0.025, 0, -0.01);
    k._omurga((5 + 1.2 * nefes) * DEG, 0, 2 * DEG);
    k._kafa(n * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._sarkik('L'); k._sarkik('R'); k._parmak('L', 0.3, 0.4); k._parmak('R', 0.3, 0.4);
    k._bak(0.8);
    tekBitti(k, st, BASSALLA_SURE);
  };
  // dus: tek seferlik (≈1.6 sn) yokuşta kayar, sağ dizi ve sol eliyle yere düşer, kalkar (sırtındaki çocuk k.sirt() ile birlikte gider).
  // opts.onYere(k) (≈0.5 sn), opts.onBitti; sonra opts.sonra || 'dur' (sırtında çocuk varsa 'sirtinda' verin)
  var DUS_SURE = 1.6;
  DURUMLAR.dus = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / DUS_SURE, 0, 1);
    olay(k, st, 'onYere', 0.5);
    // [kalça y düşüşü, kalça z, sol ayak kayması, sağ diz yere 0..1, sol el yere 0..1, öne eğilme]
    var K = anahtar([[0, [0, 0, 0, 0, 0, 4]], [0.12, [0.06, 0.04, 0.32, 0, 0.3, -6]], [0.32, [0.53, -0.04, 0.36, 1, 1, 40]], [0.62, [0.5, -0.04, 0.3, 1, 1, 42]],
      [0.82, [0.18, 0.03, 0.12, 0.2, 0.2, 16]], [1, [0, 0, 0, 0, 0, 5]]], u);
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 1.4, bl.B0.z + K[2] * olc, -12 * DEG * K[2] / 0.36, 0);
    var AR = k._ayakBilek('R', br.B0.x * 1.2, br.B0.z - 0.34 * olc * K[3], 58 * DEG * K[3], 0);
    k._kalca(-0.03 * olc * K[3], -K[0] * olc, K[1] * olc);
    k._omurga(K[5] * DEG, -5 * DEG * K[3], 6 * DEG * K[3]);
    k._kafa(lerp(0, 18, K[4]) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, -12 * DEG * K[2] / 0.36, false, new T.Vector3(0.3, 0.3, 1));
    k._bacak('R', AR, 58 * DEG * K[3], true, new T.Vector3(-0.1, -0.2, 1));
    var yer = new T.Vector3(0.3 * olc, 0.05 * olc, 0.3 * olc);
    var sav = k._omuz('L').add(new T.Vector3(0.3, -0.2, 0.25).multiplyScalar(olc));
    k._kol('L', k._ulas('L', yan(k, 'L').lerp(sav, ss(0, 0.12, u) * (1 - K[4])).lerp(k._elHedef('L', yer), K[4]), 0.99), new T.Vector3(0.9, -0.2, -0.3));
    k._kolYon('R', (14 + 30 * K[3]) * DEG, (10 + 20 * K[3]) * DEG, 30 * DEG, 6 * DEG);
    k._parmak('L', K[4] > 0.5 ? 0.1 : 0.4, 0.1); k._parmak('R', 0.5, 0.4);
    k._bak(0.3);
    tekBitti(k, st, DUS_SURE);
  };

  // ================= Halil =================
  // bagir: yukarı doğru bağırır, baş geride (yalnız eğilme), serbest el ağzında huni. opts.otur / opts.yukseklik (oturarak);
  // oturur + opts.hedef (boru) → sağ bilek kelepçeli, sol el ağızda. Döngü (≈2.4 sn'de bir haykırış)
  DURUMLAR.bagir = function (k, st) {
    var o = st.opts, t = st.t, olc = k.olcek;
    var c = (t % 2.4) / 2.4, bag = ss(0, 0.1, c) * (1 - ss(0.6, 0.85, c));
    var otur = o.otur || o.yukseklik != null, s = 'R';
    if (otur && o.hedef) {
      var R = kelepceliOturTaban(k, o, (4 - 6 * bag) * DEG, 0, -6 * DEG, function () { k._kafa((-16 - 16 * bag) * DEG, 0, 0); });
      k._kol('R', R.W, new T.Vector3(-0.8, -0.7, -0.1));
      kelepceGoster(k, 'R', R.boru);
      k._parmak('R', 0.6, 0.5);
      s = 'L';
    } else if (otur) {
      var T0 = oturTaban(k, o, { dizAc: 0.05, devir: 8 });
      k._omurga((6 - 8 * bag) * DEG, 0, 0); k._kafa((-16 - 16 * bag) * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      k._onkolUyluk('L', 0.85); k._parmak('L', 0.4, 0.3);
    } else {
      k._ayakta(1.15, 0.06, 0.03 + 0.02 * bag, 0, 0);
      k._omurga((2 - 8 * bag) * DEG, 0, 0); k._kafa((-16 - 16 * bag) * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      var sL = k._omuz('L'); k._kol('L', sL.clone().add(new T.Vector3(-0.04, -0.3, 0.2).multiplyScalar(olc)), new T.Vector3(0.6, -0.6, -0.4));
      k._parmak('L', 0.4, 0.3);
    }
    var sg = s === 'L' ? 1 : -1;
    k._kolYon(s, 20 * DEG, 40 * DEG, 100 * DEG, 10 * DEG);
    k._parmak(s, 0.35, 0.1);
    k._basSonra = function () {
      var huni = k._yerel(k._basNoktaW(sg * 0.055, -0.06, 0.15));
      k._kol(s, k._ulas(s, k._elHedef(s, huni), 0.98), new T.Vector3(sg * 0.9, -0.6, -0.2));
    };
    k._bak(0);
  };
  // atil: tek seferlik (≈1.0 sn) {hedef}e (karakter ya da nokta) atılır. opts.boru: sağ elde sökük boru parçası + kelepçe (vurur),
  // opts.onVur(k) (≈0.5 sn, temas / silah sesi anı), opts.onBitti; sonra opts.sonra || 'dur' (vurulduysa 'yigil' verin)
  var ATIL_SURE = 1.0, ATIL_VUR = 0.5;
  DURUMLAR.atil = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / ATIL_SURE, 0, 1);
    olay(k, st, 'onVur', ATIL_VUR);
    var hk = kisi(o.hedef);
    var H = hk ? k._yerel(noktaW(hk, 'spine02', 0, 0.05, 0.05)) : (k._yerel(o.hedef) || new T.Vector3(0, 1.3 * olc, 1.0 * olc));
    var K = anahtar([[0, [0, 0]], [0.25, [1, 0]], [0.55, [1, 1]], [0.75, [1, 1]], [1, [0.4, 0.85]]], u);
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 1.3, bl.B0.z + (0.05 * K[0] + 0.42 * K[1]) * olc, 0, 0);
    var AR = k._ayakBilek('R', br.B0.x * 1.3, br.B0.z - (0.05 * K[0] + 0.25 * K[1]) * olc, 30 * DEG * K[1], 0);
    k._kalca(0, -(0.06 * K[0] + 0.08 * K[1]) * olc, (0.02 * K[0] + 0.2 * K[1]) * olc);
    k._omurga((8 + 6 * K[0] + 22 * K[1]) * DEG, 0, (o.boru ? -10 * K[0] + 12 * K[1] : 0) * DEG);
    k._kafaHedef(H, 0.8);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, 0); k._bacak('R', AR, 30 * DEG * K[1], true);
    if (o.boru) {
      var tepe = k._omuz('R').add(new T.Vector3(-0.08, 0.38, -0.05).multiplyScalar(olc));
      var vur = k._ulas('R', H.clone().add(new T.Vector3(-0.05 * olc, 0.0, -0.28 * olc)), 0.98);
      k._kol('R', yan(k, 'R').lerp(tepe, K[0]).lerp(vur, K[1]), new T.Vector3(-0.9, -0.3, -0.4));
      k.root.updateMatrixWorld(true);
      var f = kemikW(k, 'wrist_R').sub(kemikW(k, 'lowerarm01_R')).normalize();
      k.govde.worldToLocal(f.add(k.govde.getWorldPosition(new T.Vector3()))).normalize();
      var bd = new T.Vector3().crossVectors(f, X).normalize();
      if (bd.lengthSq() < 0.5) bd.set(0, 1, 0);
      bd.multiplyScalar(1 - 0.75 * K[1]).addScaledVector(f.clone().add(new T.Vector3(0, -0.5, 0.2)).normalize(), 0.15 + 0.75 * K[1]).normalize();
      k._propGoster('boru', { s: 'R', yon: bd, ust: f });
      k._kol('L', yan(k, 'L').lerp(k._ulas('L', H.clone().add(new T.Vector3(0.12 * olc, -0.1 * olc, 0)), 0.98), K[1]), new T.Vector3(0.6, -0.6, -0.4));
      k._parmak('R', 0.95, 0.8);
    } else {
      ['L', 'R'].forEach(function (s) {
        var sg = s === 'L' ? 1 : -1;
        k._kol(s, yan(k, s).lerp(k._ulas(s, H.clone().add(new T.Vector3(sg * 0.14 * olc, 0, 0)), 0.99), K[1]), new T.Vector3(sg * 0.8, -0.6, -0.4));
        k._parmak(s, 0.5, 0.4);
      });
    }
    k._parmak('L', 0.5, 0.4);
    k._bak(0);
    tekBitti(k, st, ATIL_SURE);
  };
  // yatan pozu (ortak): sırtüstü, leğen kökte (y ≈ 0.11), baş kökün −Z yönünde (≈0.75 m), ayaklar +Z yönünde.
  // kalk 0..1 (gövdenin kalkışı), basM (model; verilirse baş oraya: kalkış açısı ve leğenin ±0.3 m kayması ondan)
  function yatanPoz(k, kalk, basM, konus, t) {
    var olc = k.olcek;
    var R0 = Math.max(0.3, k._basL0.y - k.rp.root.y);
    var pY = 0.05 * olc, aci = 34 * kalk * DEG, pz = 0, px = 0;
    if (basM) {
      aci = Math.asin(clamp((basM.y - pY - 0.02 * olc) / R0, 0.05, 0.85));
      pz = clamp(basM.z + R0 * Math.cos(aci) * 0.93, -0.3, 0.3);
      px = clamp(basM.x, -0.3, 0.3);
    }
    // baş hedefi verildiyse iki düzeltme turu: pozu kur, başın düştüğü yeri ölç, açıyı ve leğen kaymasını düzelt
    for (var tur = 0; tur < (basM ? 3 : 1); tur++) {
      if (tur) { k._sifirla(); k.root.updateMatrixWorld(true); }
      yatanKur(k, olc, pY, aci, px, pz, kalk, konus, t);
      if (!basM || tur === 2) break;
      var h = k._yerel(k.bas()), e = basM.clone().sub(h);
      aci = clamp(aci + e.y / (R0 * Math.max(0.35, Math.cos(aci))), 0.05, 1.2);
      pz = clamp(pz + e.z, -0.35, 0.35); px = clamp(px + e.x, -0.35, 0.35);
    }
  }
  function yatanKur(k, olc, pY, aci, px, pz, kalk, konus, t) {
    k._kalca(px, pY - k.hipY0, pz);
    k._don('root', X, -86 * DEG);
    k._omurga(aci * 0.85, 0, 0);
    k._kafaGoreli(aci * 0.15 + (-22 + 50 * kalk + (konus ? 2.5 * Math.sin(t * 5.3) * Math.sin(t * 1.7) : 0)) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    ['L', 'R'].forEach(function (s, i) {
      var b = k.bacak[s], sg = s === 'L' ? 1 : -1;
      var Hh = k._kemikM('upperleg01_' + s);
      var A = new T.Vector3(Hh.x + sg * 0.06 * olc, 0.085 * olc, Hh.z + (b.la + b.lb) * (i ? 0.9 : 0.86));
      k._bacak(s, A, -78 * DEG, false, new T.Vector3(sg * 0.2, 1, 0.1));
    });
    var sL = k._kemikM('upperarm01_L');
    k._kol('L', new T.Vector3(sL.x + 0.14 * olc, Math.max(0.045 * olc, sL.y - 0.02 * olc), sL.z + 0.4 * olc), new T.Vector3(0.6, 1, 0));
    var gog = k._kemikM('spine03').add(new T.Vector3(-0.04 * olc, 0.12 * olc, 0));
    if (konus) gog.y += 0.01 * olc * Math.sin(t * 2.1);
    k._kol('R', k._elHedef('R', gog), new T.Vector3(-1, 0.4, 0));
    k._parmak('L', 0.3, 0.3); k._parmak('R', 0.45, 0.3);
  }
  // yatan: sırtüstü yatar, başı biraz kalkık; opts.bas (dünya noktası: başın MERKEZİ oraya — ör. bekci.dizUstu()), opts.konus (vars. true).
  // Kök: leğenin altındaki yer noktası, karakterin +Z'si ayaklarına doğru; baş kökün ≈0.7 m gerisinde (−Z)
  DURUMLAR.yatan = function (k, st) {
    var o = st.opts;
    yatanPoz(k, 0.12, k._yerel(o.bas), o.konus !== false, k.t);
  };
  // yigil: tek seferlik (≈1.3 sn) olduğu yere yığılır (dizleri bükülür, sırtüstü düşer) ve yerde KALIR ('yatan' ile aynı kök kuralı).
  // opts.onYere(k) (≈0.9 sn), opts.onBitti
  var YIGIL_SURE = 1.3;
  DURUMLAR.yigil = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / YIGIL_SURE, 0, 1);
    olay(k, st, 'onYere', 0.9);
    function cokuk() {
      var bl = k.bacak.L, br = k.bacak.R;
      k._kalca(0, (0.5 - k.hipY0 / olc) * olc, -0.04 * olc);
      k._don('root', X, 8 * DEG);
      k._omurga(22 * DEG, 0, 0);
      k._kafaGoreli(25 * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      var AL = new T.Vector3(bl.B0.x * 1.3, 0.13 * olc, -0.3 * olc), AR = new T.Vector3(br.B0.x * 1.3, 0.13 * olc, -0.26 * olc);
      k._bacak('L', AL, 75 * DEG, false, new T.Vector3(0.15, -0.3, 1)); k._bacak('R', AR, 75 * DEG, false, new T.Vector3(-0.15, -0.3, 1));
      k._kolYon('L', 14 * DEG, 10 * DEG, 30 * DEG, 0); k._kolYon('R', 14 * DEG, 10 * DEG, 30 * DEG, 0);
    }
    function ayakta() {
      var a = k._dur(1.1, 0.05, 0.05, 0, 0);
      k._omurga(12 * DEG, 0, 0); k._kafaGoreli(6 * DEG, 0, 0);
      k.root.updateMatrixWorld(true);
      k._bacak('L', a.L, 0); k._bacak('R', a.R, 0);
      k._kolYon('L', 12 * DEG, 8 * DEG, 40 * DEG, 10 * DEG); k._kolYon('R', 12 * DEG, 8 * DEG, 40 * DEG, 10 * DEG);
    }
    if (u < 0.4) k._ikiPoz(ayakta, cokuk, ease(u / 0.4));
    else k._ikiPoz(cokuk, function () { yatanPoz(k, 0, null, false, k.t); }, Math.pow(clamp((u - 0.4) / 0.55, 0, 1), 1.6));
    if (st.t >= YIGIL_SURE && !st.bitti) { st.bitti = true; if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); } }
  };
  // kolTutulmus: kolundan tutulmuş yürür (aksak), başı önde. opts.hedef: tutan karakter (hız ondan alınır; yerleşim için tutan.tasiYerlestir(bu))
  DURUMLAR.kolTutulmus = function (k, st) {
    var o = st.opts, olc = k.olcek, cap = kisi(o.hedef);
    var yur = hizOdunc(k, cap, function () { return k._yurut(st, 0, k.tip === 'halil', false); });
    if (!yur) k._ayakta(1.05, 0.04, 0.04, 0, -0.02);
    k._omurga(10 * DEG, 0, 0);
    k._kafa(24 * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._kolYon('R', 16 * DEG, 8 * DEG, 18 * DEG, 0);
    var sL = k._omuz('L'); k._kol('L', sL.clone().add(new T.Vector3(-0.04, -0.32, 0.2).multiplyScalar(olc)), new T.Vector3(0.6, -0.6, -0.4));
    k._parmak('R', 0.5, 0.3); k._parmak('L', 0.4, 0.3);
    k._bak(0.2);
  };
  // kapiAcOn: tek seferlik (≈1.6 sn) kapıyı açar (sağ el), geriye dönüp el sallayarak ötekileri çağırır; sonra 'dur' (opts.sonra). opts.hedef (kapı kolu)
  var KAPIACON_SURE = 1.6;
  DURUMLAR.kapiAcOn = function (k, st) {
    var o = st.opts, olc = k.olcek, u = st.t;
    var hM = k._yerel(o.hedef) || new T.Vector3(-0.1 * olc, 1.0 * olc, 0.6 * olc);
    var K = anahtar([[0, [0, 0, 0]], [0.3, [1, 0, 0]], [0.75, [1, 1, 0]], [0.95, [0, 1, 1]], [1.45, [0, 1, 1]], [1.6, [0, 1, 0.6]]], u);
    var cek = new T.Vector3(-0.05, 0, -0.3).multiplyScalar(olc * K[1]);
    k._ayakta(1.1, 0.08, 0.025, 0, 0.05 * K[0]);
    k._omurga((6 + 10 * K[0]) * DEG, 0, 12 * DEG * K[0] + 35 * DEG * K[2]);
    k._kafa(4 * DEG * K[0], 0, 45 * DEG * K[2]);
    k.root.updateMatrixWorld(true);
    var W = k._elHedef('R', hM.clone().add(cek));
    var sal = Math.sin(u * 2 * Math.PI * 2.2);
    var cag = k._omuz('R').add(new T.Vector3(0.05, 0.05 + 0.08 * sal, 0.25 - 0.1 * sal).multiplyScalar(olc));
    k._kol('R', yan(k, 'R').lerp(W, K[0]).lerp(cag, K[2]), new T.Vector3(-0.8, -0.6, -0.4));
    var sL = k._omuz('L'); k._kol('L', sL.clone().add(new T.Vector3(-0.04, -0.32, 0.2).multiplyScalar(olc)), new T.Vector3(0.6, -0.6, -0.4));
    k._parmak('R', u > 0.3 && u < 0.85 ? 0.85 : 0.2, 0.4); k._parmak('L', 0.4, 0.3);
    k._bak(0);
    tekBitti(k, st, KAPIACON_SURE);
  };
  // basIkiYana: oturmuş, yavaşça başını iki yana sallar (yalnız dönüş). opts.yukseklik; opts.hedef (boru) → sağ bilek kelepçeli
  DURUMLAR.basIkiYana = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek;
    var yw = Math.sin(st.t * 2 * Math.PI / 2.6) * 24 * DEG * ss(0, 0.6, st.t);
    if (o.hedef) {
      var R = kelepceliOturTaban(k, o, 20 * DEG, 0, 6 * DEG, function () { k._kafa(18 * DEG, 0, yw); });
      k._kol('R', R.W, new T.Vector3(-0.8, -0.7, -0.1));
      kelepceGoster(k, 'R', R.boru);
      k._onkolUyluk('L', 0.9);
    } else {
      oturTaban(k, o, { dizAc: 0.05, devir: 8 });
      k._omurga((22 + Math.sin(t * 1.3)) * DEG, 0, 0);
      k._kafa(18 * DEG, 0, yw);
      k.root.updateMatrixWorld(true);
      k._onkolUyluk('L', 0.9); k._onkolUyluk('R', 0.9);
    }
    k._parmak('L', 0.4, 0.3); k._parmak('R', 0.45, 0.3);
    k._bak(0);
  };

  // ================= Nermin =================
  // pencere: pencere önünde durur, sol eli kasada, dışarı bakar. opts.hedef (elin konacağı kasa noktası), opts.cekil: true (aynı durumda
  // sonradan da verilebilir) → tek seferlik (≈0.9 sn) bir adım geri sıçrar, eli ağzında; o pozda KALIR (opts.onBitti)
  DURUMLAR.pencere = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.4);
    var F_ = k._yerel(o.hedef) || new T.Vector3(0.3 * olc, 1.4 * olc, 0.42 * olc);
    if (o.cekil && st._cekT == null) st._cekT = st.t;
    var c = st._cekT != null ? clamp((st.t - st._cekT) / 0.9, 0, 1) : 0, r = ease(ss(0, 0.35, c));
    var bl = k.bacak.L, br = k.bacak.R;
    var AL = k._ayakBilek('L', bl.B0.x * 0.95, bl.B0.z + 0.04 * olc - 0.3 * olc * r, 0, 0);
    var AR = k._ayakBilek('R', br.B0.x * 0.95, br.B0.z - 0.06 * olc - 0.12 * olc * r, 0, 0);
    k._kalca(0, -0.02 * olc, (0.03 - 0.17 * r) * olc);
    k._omurga(((6 + nefes) * (1 - r) - 4 * r) * DEG, 0, 0);
    k._kafa((-2 + 6 * r) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, 0); k._bacak('R', AR, 0);
    var kasa = k._ulas('L', k._elHedef('L', F_), 0.99);
    var yari = k._omuz('L').add(new T.Vector3(0.12, -0.35, 0.25).multiplyScalar(olc));
    k._kol('L', kasa.lerp(yari, r), new T.Vector3(0.8, -0.6, -0.2));
    k._sarkik('R');
    if (r > 0.001) k._basSonra = function () {
      var agiz = k._yerel(k._basNoktaW(0, -0.085, 0.13));
      k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', agiz), 0.98), r), new T.Vector3(-0.35, -1, 0.1));
    };
    k._parmak('L', lerp(0.4, 0.6, r), 0.3); k._parmak('R', lerp(0.3, 0.55, r), 0.4);
    k._bak(0.9 * (1 - r) + 0.5 * r);
    if (c >= 1 && !st.bitti) { st.bitti = true; if (o.onBitti) try { o.onBitti(k); } catch (e) { console.error(e); } }
  };
  // ciglik: tek seferlik (≈1.1 sn): elleri yüzüne kapanır; opts.hedef verilirse iki kolu ona uzanır (adım atar). opts.onBitti; sonra 'dur'
  var CIGLIK_SURE = 1.1;
  DURUMLAR.ciglik = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / CIGLIK_SURE, 0, 1);
    var hk = kisi(o.hedef), H = hk ? k._yerel(hk.bas()).add(new T.Vector3(0, -0.25, 0)) : k._yerel(o.hedef);
    var K = anahtar([[0, [0]], [0.18, [1]], [0.75, [1]], [1, [0.3]]], u)[0];
    var bag = ss(0.08, 0.2, u) * (1 - ss(0.5, 0.8, u));
    var uz = H ? clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.4) / 0.6, 0, 1) * K : 0;
    k._ayakta(1.0, 0.04 + 0.14 * uz, 0.02 + 0.03 * bag, 0, (H ? 0.06 * uz : -0.04 * K));
    k._omurga((H ? 4 + 14 * uz : 10 * K) * DEG - 6 * DEG * bag, 0, 0);
    k._don('clavicle_L', Z, 6 * DEG * K); k._don('clavicle_R', Z, -6 * DEG * K);
    if (H) k._kafaHedef(H, 0.8, -6 * DEG * bag); else k._kafa((12 * K - 10 * bag) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    function kollar() {
      ['L', 'R'].forEach(function (s) {
        var sg = s === 'L' ? 1 : -1, W;
        if (H) W = k._ulas(s, H.clone().add(new T.Vector3(sg * 0.13 * olc, 0, 0)), 0.99);
        else W = k._elHedef(s, k._yerel(k._basNoktaW(sg * 0.065, -0.05, 0.1)));
        k._kol(s, yan(k, s).lerp(W, K), H ? new T.Vector3(sg * 0.9, -0.6, -0.2) : new T.Vector3(sg * 0.35, -1, 0.1));
        k._parmak(s, H ? 0.2 : 0.3, 0.2);
      });
    }
    if (H) kollar(); else { k._sarkik('L'); k._sarkik('R'); k._basSonra = kollar; }
    k._bak(0);
    tekBitti(k, st, CIGLIK_SURE);
  };
  // kucak: çocuğu kucağında (kalçasının önünde) taşır: sol önkol altında, sağ el sırtında; durur / yürür (setHiz).
  // Çocuk 'kucakta' {hedef: bu}: kök = k.kucak(), yön = k.kucakYon() (taşıyana dönük) — nermin.tasiYerlestir(can) her kare
  DURUMLAR.kucak = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, nefes = Math.sin(t * 2 * Math.PI / 3.6);
    var g = ease(Math.min(1, st.t / 0.35));
    var kos = o.kos || (k.hizAyar && k.hiz > 2.6);
    if (!k._yurut(st, kos ? 1 : 0, false, false)) { k._ayakta(1.05, 0.04, 0.04, 0.02, -0.02); }
    k._omurga((-5 + 0.6 * nefes) * DEG * g, 0, 0);
    k._kafa(6 * DEG, 0, -10 * DEG * g);
    k.root.updateMatrixWorld(true);
    var P = k._kucakM();
    var aL = P.clone().add(new T.Vector3(-0.09, -0.05, 0.03).multiplyScalar(olc));
    var aR = P.clone().add(new T.Vector3(-0.04, 0.24, 0.12).multiplyScalar(olc));
    k._kol('L', yan(k, 'L').lerp(k._ulas('L', k._elHedef('L', aL), 0.99), g), new T.Vector3(0.9, -0.5, -0.2));
    k._kol('R', yan(k, 'R').lerp(k._ulas('R', k._elHedef('R', aR), 0.99), g), new T.Vector3(-0.9, -0.3, -0.2));
    k._parmak('L', 0.6, 0.4); k._parmak('R', 0.5, 0.3);
    k._bak(0.6);
  };
  // elTutulan: yürürken / koşarken bir eli öne, {hedef: tutan}ın eline uzanmış (opts.kol, vars. 'R'; opts.hedefKol, vars. 'L'). Hız tutandan
  DURUMLAR.elTutulan = function (k, st) {
    var o = st.opts, olc = k.olcek, hk = kisi(o.hedef), s = o.kol === 'L' ? 'L' : 'R', sg = s === 'L' ? 1 : -1;
    var g = ease(Math.min(1, st.t / 0.3));
    var kos = o.kos || (hk && hk.hizAyar ? hk.hiz > 2.6 : k.hizAyar && k.hiz > 2.6);
    var yur = hizOdunc(k, hk, function () { return k._yurut(st, kos ? 1 : 0, false, true); });
    if (!yur) { k._ayakta(1.0, 0.06, 0.03, 0, 0); k._kafa(2 * DEG, 0, 0); k.root.updateMatrixWorld(true); k._sarkik(s === 'L' ? 'R' : 'L'); }
    k._omurga(0, 0, -sg * 6 * DEG * g);
    k.root.updateMatrixWorld(true);
    var W = hk ? k._ulas(s, k._yerel(hk.el(o.hedefKol === 'R' ? 'R' : 'L')), 0.995) : k._omuz(s).add(new T.Vector3(-sg * 0.1, -0.25, 0.45).multiplyScalar(olc));
    k._kol(s, yan(k, s).lerp(W, g), new T.Vector3(sg * 0.6, -0.8, -0.3));
    k._parmak(s, 0.7, 0.6);
    k._bak(0.5);
  };
  // saril: diz çöküp (opts.ayakta: ayakta) {hedef: çocuk}a sarılır, kolları onun sırtında. Yerleşim: yüz yüze ≈0.32 m (çocuk 'agla' {hedef: bu})
  DURUMLAR.saril = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, hk = kisi(o.hedef);
    var g = ease(Math.min(1, st.t / 0.45)), nefes = Math.sin(t * 2 * Math.PI / 2.6);
    if (o.ayakta) { k._ayakta(1.0, 0.05, 0.04, 0, 0.03); k._omurga((14 + nefes) * DEG * g, 0, 0); }
    else {
      var bs = k.bacak.L, bd = k.bacak.R;
      var Aon = k._ayakBilek('L', bs.B0.x * 1.5, bs.B0.z + 0.26 * olc * g, 0, 0);
      var Aark = k._ayakBilek('R', bd.B0.x * 1.1, lerp(bd.B0.z, bd.B0.z - 0.4 * olc, g), lerp(0, 62 * DEG, g), 0);
      var hy = lerp(k.hipY0 - 0.02 * olc, bd.la + 0.13 * olc, g);
      k._kalca(0.02 * olc * g, hy - k.hipY0, -0.03 * olc * g);
      k._omurga((6 + nefes) * DEG * g, 0, 0);
      k.root.updateMatrixWorld(true);
      k._bacak('L', Aon, 0, false, new T.Vector3(0.3, 0.3, 1));
      k._bacak('R', Aark, lerp(0, 62 * DEG, g), true, new T.Vector3(-0.1, -0.2, 1));
    }
    k._kafa(8 * DEG * g, 0, 22 * DEG * g);
    k.root.updateMatrixWorld(true);
    var sirt = hk ? k._yerel(noktaW(hk, 'spine03', 0, 0, -0.11)) : k._gogus(new T.Vector3(0, -0.2, 0.45));
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      var W = k._ulas(s, k._elHedef(s, sirt.clone().add(new T.Vector3(sg * 0.07 * olc, (s === 'L' ? 0.06 : -0.06) * olc, 0)), 0.99), 0.99);
      k._kol(s, yan(k, s).lerp(W, g), new T.Vector3(sg * 1, 0.2, 0.1));
      k._parmak(s, 0.6, 0.4);
    });
    k._bak(0);
  };
  // dolapta: dar yerde topuklarının üstüne büzülmüş, kolları {hedef: karakter}in sırtında (yoksa dizlerine sarılı), başı eğik.
  // Yerleşim (Nermin + Can): yüz yüze, kökler arası ≈0.42 m; ikisi de 'dolapta' {hedef: öbürü}
  DURUMLAR.dolapta = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, hk = kisi(o.hedef), nefes = Math.sin(t * 2 * Math.PI / 2.8);
    var g = ease(Math.min(1, st.t / 0.5));
    var bl = k.bacak.L, br = k.bacak.R, eg = lerp(0, 40 * DEG, g);
    var AL = k._ayakBilek('L', bl.B0.x * lerp(1.1, 1.35, g), bl.B0.z, eg, 0);
    var AR = k._ayakBilek('R', br.B0.x * lerp(1.1, 1.35, g), br.B0.z - 0.02 * olc * g, eg, 0);
    var hy = lerp(k.hipY0 - 0.02 * olc, 0.37 * olc, g);
    k._kalca(0, hy - k.hipY0 + 0.004 * nefes * olc, lerp(0, -0.14, g) * olc);
    k._don('root', X, 14 * DEG * g);
    k._omurga(lerp(5, 22, g) * DEG + 0.8 * DEG * nefes, 0, 0);
    var yn = o.yan != null ? o.yan : (k.kaynak === 'can' ? -1 : 1);
    k._kafa(lerp(0, 14, g) * DEG, 0, yn * 14 * DEG * g);
    k.root.updateMatrixWorld(true);
    k._bacak('L', AL, eg, true, new T.Vector3(0.35, 0.3, 1));
    k._bacak('R', AR, eg, true, new T.Vector3(-0.35, 0.3, 1));
    k.root.updateMatrixWorld(true);
    var sirt = hk ? k._yerel(noktaW(hk, 'spine03', 0, 0, -0.1)) : null;
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1, W;
      if (sirt) W = k._ulas(s, k._elHedef(s, sirt.clone().add(new T.Vector3(sg * 0.08 * olc, sg * 0.04 * olc, 0))), 0.99);
      else W = k._kemikM('lowerleg01_' + s).add(new T.Vector3(-sg * 0.06, 0.02, 0.07).multiplyScalar(olc));
      k._kol(s, yan(k, s).lerp(W, g), new T.Vector3(sg * 1, 0.1, 0.1));
      k._parmak(s, 0.6, 0.4);
    });
    k._bak(0);
  };

  // ================= Can =================
  // kosAnne: {hedef}e (karakter ya da nokta) koşar (oyun kökü taşır, setHiz); yakındayken kolları ona uzanır, durunca uzanık kalır
  DURUMLAR.kosAnne = function (k, st) {
    var o = st.opts, olc = k.olcek, hk = kisi(o.hedef);
    var H = hk ? k._yerel(noktaW(hk, 'spine02', 0, -0.05, 0.12)) : k._yerel(o.hedef);
    if (!k._yurut(st, 1, false, true, false, 3.0)) { k._ayakta(0.95, 0.06, 0.03, 0, 0.02); k._omurga(6 * DEG, 0, 0); }
    k.root.updateMatrixWorld(true);
    var yak = H ? 1 - ss(0.6, 1.6, Math.sqrt(H.x * H.x + H.z * H.z)) : 0;
    if (H) k._kafaHedef(H, 0.8);
    if (yak > 0.01) ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      var W = k._ulas(s, H.clone().add(new T.Vector3(sg * 0.12 * olc, 0, 0)), 0.97);
      var A = yan(k, s);
      k._kol(s, A.lerp(W, yak), new T.Vector3(sg * 0.8, -0.6, -0.3));
      k._parmak(s, 0.3, 0.3);
    });
    k._bak(0);
  };
  // agla: ağlar; elleri yüzünde, omuzları hıçkırıkla sarsılır. opts.hedef (karakter): kolları onun boynuna dolanır (sarılma; nermin 'saril' ile)
  DURUMLAR.agla = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, hk = kisi(o.hedef);
    var g = ease(Math.min(1, st.t / 0.35));
    var hic = Math.pow(Math.max(0, Math.sin(t * 2 * Math.PI * 0.9)), 4);
    k._ayakta(0.85, 0.02, 0.03, 0, hk ? 0.04 : 0);
    k._omurga((hk ? 10 : 14 + 3 * hic) * DEG, 0, 0);
    k._don('clavicle_L', Z, (4 + 5 * hic) * DEG); k._don('clavicle_R', Z, -(4 + 5 * hic) * DEG);
    k._kafa((hk ? 10 : 22 + 2 * hic) * DEG, 0, hk ? -20 * DEG * g : 0);
    k.root.updateMatrixWorld(true);
    var boyun = hk ? k._yerel(noktaW(hk, 'neck01', 0, 0, -0.07)) : null;
    function kollar() {
      ['L', 'R'].forEach(function (s) {
        var sg = s === 'L' ? 1 : -1, W;
        if (boyun) W = k._ulas(s, k._elHedef(s, boyun.clone().add(new T.Vector3(sg * 0.07 * olc, 0, 0))), 0.99);
        else W = k._elHedef(s, k._yerel(k._basNoktaW(sg * 0.04, 0.0, 0.13)));
        k._kol(s, yan(k, s).lerp(W, g), boyun ? new T.Vector3(sg * 0.9, -0.4, -0.3) : new T.Vector3(sg * 0.3, -1, 0.15));
        k._parmak(s, 0.4, 0.3);
      });
    }
    if (boyun) kollar(); else { k._sarkik('L'); k._sarkik('R'); k._basSonra = kollar; }
    k._bak(0);
  };
  // sirtta: bir yetişkinin sırtında: kolları boynunda, bacakları beline dolanmış. opts.hedef: taşıyan karakter.
  // KÖK = leğen noktası: taşıyan.tasiYerlestir(bu) her kare kökü taşıyan.sirt()'e, yönü taşıyan.sirtYon()'e koyar
  DURUMLAR.sirtta = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, tk = kisi(o.hedef);
    k._kalca(0, -k.hipY0, 0);
    k._don('root', X, 14 * DEG);
    k._omurga((8 + Math.sin(t * 2.3)) * DEG, 0, 0);
    k._kafa(4 * DEG, 0, 26 * DEG);
    k.root.updateMatrixWorld(true);
    ['L', 'R'].forEach(function (s) {
      var b = k.bacak[s], sg = s === 'L' ? 1 : -1;
      var Hh = k._kemikM('upperleg01_' + s);
      var diz = new T.Vector3(sg * 0.2, Hh.y - 0.02 * olc, Hh.z + b.la * 0.8);
      var A = diz.clone().add(new T.Vector3(sg * 0.01, -b.lb * 0.88, -b.lb * 0.35));
      k._bacak(s, A, 25 * DEG, false, new T.Vector3(sg * 0.5, 0.4, 1));
    });
    k.root.updateMatrixWorld(true);
    var N = tk ? k._yerel(noktaW(tk, 'neck01', 0, -0.1, 0.13)) : k._gogus(new T.Vector3(0, 0.05, 0.35));
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      k._kol(s, k._ulas(s, k._elHedef(s, N.clone().add(new T.Vector3(sg * 0.05 * olc, (s === 'L' ? 0.02 : -0.02) * olc, 0)), 0.99), 0.99), new T.Vector3(sg * 1, 0.2, -0.2));
      k._parmak(s, 0.75, 0.5);
    });
    k._bak(0);
  };
  // kucakta: kucakta (taşıyana dönük): kolları boynunda, bacakları beline dolanmış, başı omzunda. opts.hedef: taşıyan.
  // KÖK = leğen noktası: taşıyan.tasiYerlestir(bu) her kare kökü taşıyan.kucak()'a, yönü taşıyan.kucakYon()'e koyar
  DURUMLAR.kucakta = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, tk = kisi(o.hedef);
    k._kalca(0, -k.hipY0, 0);
    k._don('root', X, 4 * DEG);
    k._omurga((6 + Math.sin(t * 2.1)) * DEG, 0, 0);
    k._kafa(14 * DEG, 0, 28 * DEG);
    k.root.updateMatrixWorld(true);
    ['L', 'R'].forEach(function (s) {
      var b = k.bacak[s], sg = s === 'L' ? 1 : -1;
      var Hh = k._kemikM('upperleg01_' + s);
      var diz = new T.Vector3(sg * 0.19, Hh.y, Hh.z + b.la * 0.78);
      var A = diz.clone().add(new T.Vector3(0, -b.lb * 0.85, b.lb * 0.3));
      k._bacak(s, A, 20 * DEG, false, new T.Vector3(sg * 0.5, 0.4, 1));
    });
    k.root.updateMatrixWorld(true);
    var N = tk ? k._yerel(noktaW(tk, 'neck01', 0, 0.0, -0.07)) : k._gogus(new T.Vector3(0, 0.1, 0.3));
    ['L', 'R'].forEach(function (s) {
      var sg = s === 'L' ? 1 : -1;
      k._kol(s, k._ulas(s, k._elHedef(s, N.clone().add(new T.Vector3(sg * 0.06 * olc, 0, 0)), 0.99), 0.99), new T.Vector3(sg * 1, 0.1, -0.2));
      k._parmak(s, 0.6, 0.4);
    });
    k._bak(0);
  };

  // ================= Ziya ve adamları =================
  // kahve: oturmuş, sağ elinde fincan (ara sıra yudum). opts.yukseklik
  DURUMLAR.kahve = function (k, st) {
    var o = st.opts, t = st.t, olc = k.olcek, nefes = Math.sin(k.t * 2 * Math.PI / 4.8);
    var c = (t % 7) / 7, yud = ss(0.55, 0.68, c) * (1 - ss(0.82, 0.95, c));
    oturTaban(k, o, { dizAc: 0.07 });
    k._omurga((12 + 1.2 * nefes) * DEG - 4 * DEG * yud, 0, 0);
    k._kafa((4 - 10 * yud) * DEG, 0, 0);
    k.root.updateMatrixWorld(true);
    var dinlen = k._uyluk('R', 0.85, 0.1).add(new T.Vector3(0.02, 0.06, 0.06).multiplyScalar(olc));
    k._kol('R', k._ulas('R', k._elHedef('R', dinlen), 0.99), new T.Vector3(-0.9, -0.5, -0.3));
    if (yud > 0.001) k._basSonra = function () {
      var agiz = k._yerel(k._basNoktaW(-0.02, -0.1, 0.1));
      k._kol('R', k._ulas('R', k._elHedef('R', dinlen.clone().lerp(agiz, yud)), 0.99), new T.Vector3(-0.9, -0.5, -0.3));
    };
    k._onkolUyluk('L', 0.85);
    k._parmak('R', 0.55, 0.6); k._parmak('L', 0.45, 0.4);
    k._propGoster('fincan', { s: 'R', ofs: new T.Vector3(0.0, -0.03 * olc, 0.02 * olc), yon: new T.Vector3(0.3, 0, 1).normalize(), ust: new T.Vector3(0, 1, -0.9 * yud).normalize() });
    k._bak(0.9 * (1 - yud));
  };
  // ara: ağır ağır yürür (setHiz; yoksa 0.7 m/sn), sağa sola bakınır (yalnız dönüş), elleri arkasında
  DURUMLAR.ara = function (k, st) {
    var o = st.opts, olc = k.olcek;
    if (!k._yurut(st, 0, false, false, false, 0.7)) { k._ayakta(1.15, 0.05, 0.02, 0, 0); }
    k.root.updateMatrixWorld(true);
    var yw = Math.sin(st.t * 2 * Math.PI / 3.4) * 50 * DEG * ss(0, 0.8, st.t);
    k._kafa(3 * DEG, 0, yw);
    var arka = k._kemikM('spine05').add(new T.Vector3(0, -0.04, -0.2).multiplyScalar(olc));
    k._kol('L', k._ulas('L', arka.clone().add(new T.Vector3(0.03 * olc, 0, 0)), 0.98), new T.Vector3(0.9, 0, -0.6));
    k._kol('R', k._ulas('R', arka.clone().add(new T.Vector3(-0.03 * olc, -0.02 * olc, 0)), 0.98), new T.Vector3(-0.9, 0, -0.6));
    k._parmak('L', 0.5, 0.3); k._parmak('R', 0.7, 0.4);
    k._bak(0);
  };
  // omuz: tek seferlik (≈1.6 sn) elini {hedef: karakter}in omzuna koyar (yakın omuz), bekler, çeker. opts.onBitti; sonra 'dur'
  var OMUZ_SURE = 1.6;
  DURUMLAR.omuz = function (k, st) {
    var o = st.opts, olc = k.olcek, u = clamp(st.t / OMUZ_SURE, 0, 1), hk = kisi(o.hedef);
    var H;
    if (hk) { var a = k._yerel(hk.omuz('L')), b = k._yerel(hk.omuz('R')); H = (a.x < b.x ? a : b).add(new T.Vector3(0, 0.05 * olc, 0)); }
    else H = k._yerel(o.hedef) || new T.Vector3(-0.15 * olc, 1.4 * olc, 0.55 * olc);
    var s = o.kol === 'L' ? 'L' : o.kol === 'R' ? 'R' : (H.x > 0.15 ? 'L' : 'R'), d = s === 'L' ? 'R' : 'L', sg = s === 'L' ? 1 : -1;
    var g = anahtar([[0, [0]], [0.3, [1]], [0.75, [1]], [1, [0]]], u)[0];
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.45 * olc) / (0.4 * olc), 0, 1) * g;
    k._ayakta(1.15, 0.05 + 0.12 * uzak, 0.02 + 0.03 * uzak, 0, 0.05 * uzak);
    k._omurga((5 + 10 * uzak) * DEG, 0, -sg * 6 * DEG * g);
    k._kafaHedef(k._yerel(hk ? hk.bas() : H.clone()), 0.7 * g);
    k.root.updateMatrixWorld(true);
    k._kol(s, yan(k, s).lerp(k._ulas(s, k._elHedef(s, H), 0.99), g), new T.Vector3(sg * 0.8, -0.5, -0.4));
    k._sarkik(d);
    k._parmak(s, lerp(0.3, 0.45, g), 0.2); k._parmak(d, 0.35, 0.4);
    k._bak(0.6 * (1 - g));
    tekBitti(k, st, OMUZ_SURE);
  };
  // paraBirak: tek seferlik (≈1.6 sn) paltosunun içinden bir tomar para çıkarıp {hedef} masaya bırakır. opts.onBirak(k) (≈0.95 sn), opts.onBitti
  var PARA_SURE = 1.6, PARA_BIRAK = 0.95;
  DURUMLAR.paraBirak = function (k, st) {
    var o = st.opts, olc = k.olcek, u = st.t;
    olay(k, st, 'onBirak', PARA_BIRAK);
    var H = k._yerel(o.hedef) || new T.Vector3(-0.1 * olc, 0.8 * olc, 0.6 * olc);
    var K = anahtar([[0, [0, 0]], [0.35, [1, 0]], [0.5, [1, 0]], [0.9, [0, 1]], [1.1, [0, 1]], [1.6, [0, 0]]], u);
    var alcak = clamp((1.1 * olc - H.y) / (0.5 * olc), 0, 1) * K[1];
    var uzak = clamp((Math.sqrt(H.x * H.x + H.z * H.z) - 0.45 * olc) / (0.35 * olc), 0, 1) * K[1];
    k._ayakta(1.15, 0.06 + 0.1 * uzak, 0.02 + 0.08 * alcak, 0, 0.04 * uzak);
    k._omurga((6 + 18 * alcak + 10 * uzak) * DEG, 0, 0);
    k._kafaHedef(H, 0.7 * K[1] + 0.3, 6 * DEG * K[0]);
    k.root.updateMatrixWorld(true);
    var ic = k._gogus(new T.Vector3(0.05, -0.16, 0.1));
    var masa = k._ulas('R', k._elHedef('R', H.clone().add(new T.Vector3(0, 0.03 * olc, 0))), 0.99);
    var A = yan(k, 'R');
    var W = A.clone().lerp(ic, K[0]).lerp(masa, K[1]);
    k._kol('R', W, new T.Vector3(-0.9, -0.5, -0.3));
    var lp = k._gogus(new T.Vector3(0.12, -0.12, 0.16));
    k._kol('L', yan(k, 'L').lerp(lp, K[0] * 0.8), new T.Vector3(0.9, -0.5, -0.3));
    k._parmak('R', 0.6, 0.6); k._parmak('L', 0.5, 0.4);
    if (u > 0.38 && u < PARA_BIRAK) k._propGoster('para', { s: 'R', ofs: new T.Vector3(0, -0.01 * olc, 0.02 * olc), yon: new T.Vector3(0, 1, 0.2).normalize(), ust: new T.Vector3(0, 0, 1) });
    k._bak(0);
    tekBitti(k, st, PARA_SURE);
  };
  // fenerli: elinde gaz feneri (öz ışıklı küçük nesne; gerçek ışık yok) — durur / yürür (setHiz). opts.kol ('R')
  DURUMLAR.fenerli = function (k, st) {
    var o = st.opts, t = k.t, olc = k.olcek, s = o.kol === 'L' ? 'L' : 'R', sg = s === 'L' ? 1 : -1;
    var yur = k._yurut(st, 0, false, true);
    if (!yur) {
      k._ayakta(1.1, 0.06, 0.03, 0, 0); k._omurga(5 * DEG, 0, 0); k._kafa(1 * DEG, 0, 0);
      k.root.updateMatrixWorld(true); k._kolYon(s === 'L' ? 'R' : 'L', 11 * DEG, 4 * DEG, 22 * DEG, 6 * DEG);
    }
    k.root.updateMatrixWorld(true);
    var ph = yur ? 2 * Math.PI * (((st._yf || 0) % 1 + 1) % 1) : t * 1.3;
    var W = k._omuz(s).add(new T.Vector3(sg * 0.1, -0.5, 0.2 + 0.02 * Math.sin(ph)).multiplyScalar(olc));
    k._kol(s, W, new T.Vector3(sg * 0.6, -0.4, -0.8));
    k._parmak(s, 0.85, 0.6);
    var sal = (yur ? 9 : 3) * DEG * Math.sin(ph * (yur ? 2 : 1));
    k._propGoster('fener', { fn: function (g) {
      var p = k._avuc(s, new T.Vector3()); k.root.worldToLocal(p);
      g.position.copy(p).add(new T.Vector3(0, -0.01, 0)); g.rotation.set(sal, 0, 0.4 * sal);
    } });
    k._bak(0.5);
  };

  // ------------------------------------------------------------------ güncelleme
  KP._degerlendir = function (st, buf) {
    this._sifirla();
    this.root.updateMatrixWorld(true);
    for (var p in this.props) this.props[p].userData.goster = false;
    var kf = this._kf; kf.e = kf.y = kf.b = kf.w = 0; kf.goreli = false;
    DURUMLAR[st.ad](this, st);
    if (this._halat) this._halatGoster();
    this._basUygula();
    if (this._basSonra) { var f = this._basSonra; this._basSonra = null; f(); this.root.updateMatrixWorld(true); }   // 3. perde: baş son hâlini aldıktan sonra (ele yüz / ağız hedefi)
    if (buf) this._yakala(buf);
  };
  KP._yakala = function (buf) {
    var l = this.kemikler, r = this.B.root;
    buf[0] = this.govde.position.y; buf[1] = r.position.x; buf[2] = r.position.y; buf[3] = r.position.z;
    for (var i = 0; i < l.length; i++) { var q = l[i].quaternion, o = 4 + i * 4; buf[o] = q.x; buf[o + 1] = q.y; buf[o + 2] = q.z; buf[o + 3] = q.w; }
  };
  KP._uygula = function (buf) {
    var l = this.kemikler, r = this.B.root;
    this.govde.position.y = buf[0];
    r.position.set(buf[1], buf[2], buf[3]);
    for (var i = 0; i < l.length; i++) { var o = 4 + i * 4; l[i].quaternion.set(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]); }
  };

  KP.update = function (dt) {
    dt = clamp(dt || 0, 0, 0.1);
    this.t += dt;
    var s = this.s;
    s.t += dt;
    if (s.ad === 'yuru' || s.ad === 'kos' || s.ad === 'silah') this.faz += frekans(this, this.hizAyar ? this.hiz / this._dOlc : varsayilanHiz(this, s.ad === 'kos' ? 'kos' : 'yuru'), s.ad === 'kos' ? 1 : 0) * dt;
    if (this.onceki && !this.onceki.snap) this.onceki.t += dt;
    this._bakGuncelle(dt);
    var once = this.onceki;
    if (once && this.karisim < 1) {
      this.karisim = Math.min(1, this.karisim + dt / Math.max(0.01, this.gecis));
      if (!once.snap) this._degerlendir(once, this._bufA);
      else this._bufA.set(once.snap);
      var cur = this.s;
      this._degerlendir(cur, this._buf);
      if (this.s !== cur) return;           // durum kendi kendine değişti (ör. 'at' bitti)
      var w = ease(this.karisim), a = this._bufA, b = this._buf, l = this.kemikler.length;
      for (var j = 0; j < 4; j++) b[j] = lerp(a[j], b[j], w);
      for (var i = 0; i < l; i++) {
        var o = 4 + i * 4;
        _q1.set(a[o], a[o + 1], a[o + 2], a[o + 3]);
        _q2.set(b[o], b[o + 1], b[o + 2], b[o + 3]);
        _q1.slerp(_q2, w);
        b[o] = _q1.x; b[o + 1] = _q1.y; b[o + 2] = _q1.z; b[o + 3] = _q1.w;
      }
      this._uygula(b);
      if (this.karisim >= 1) this.onceki = null;
    } else {
      this.onceki = null;
      this._degerlendir(s, this._buf);
    }
    // sahne nesneleri: son değerlendirilen (geçerli) durum gösterdiyse görünür; konum son poza göre yeniden
    this.root.updateMatrixWorld(true);
    this._basL.copy(this.B.head.localToWorld(_v1.copy(this.basOfs)));
    this.root.worldToLocal(this._basL);
    var cantaElde = false;
    for (var p in this.props) {
      var g = this.props[p], vis = g.userData.goster && (!this.onceki || this.karisim > 0.5);
      g.visible = !!vis;
      if (vis) { if (typeof g.userData.goster === 'string') this._propKoy(p, g.userData.goster); else this._propKoy2(g, g.userData.goster); }
      if (p === 'canta' && g.userData.goster) cantaElde = true;
    }
    if (cantaElde && this._cantaG === undefined) this._cantaHazirla();
    if (this._cantaG) {
      var var_ = this._cantaSirt && !cantaElde;
      if (var_ !== this._cantaVar) { this._cantaVar = var_; this.mesh.geometry = var_ ? this._cantaG.tam : this._cantaG.cantasiz; }
    }
  };

  // ------------------------------------------------------------------ dışa açık API
  F.Karakter = {
    yukle: function () {
      if (yukleSozu) return yukleSozu;
      yukleSozu = new Promise(function (coz, red) {
        var veri = window.F_KARAKTER_GLB;
        if (!veri) { red(new Error('F.Karakter: js/karakter_veri.js yüklenmemiş')); return; }
        if (!T.GLTFLoader) { red(new Error('F.Karakter: THREE.GLTFLoader yok')); return; }
        var adlar = Object.keys(veri), kalan = adlar.length;
        adlar.forEach(function (ad) {
          new T.GLTFLoader().parse(b64(veri[ad]), '', function (g) {
            GLB[ad] = g.scene;
            g.scene.traverse(function (o) {
              if (o.isMesh && o.material) { o.material.side = T.DoubleSide; o.material.metalness = 0; }
            });
            if (--kalan === 0) coz(F.Karakter);
          }, function (e) { red(e); });
        });
      });
      return yukleSozu;
    },
    create: function (tip, opts) { return new Karakter(tip, opts); },
    tipler: function () { var l = Object.keys(GLB); for (var a in TAKMA) if (GLB[TAKMA[a].tip] && l.indexOf(a) < 0) l.push(a); return l; },
    durumlar: function () { return Object.keys(DURUMLAR); },
    _Karakter: Karakter
  };
})();
