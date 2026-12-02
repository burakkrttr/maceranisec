/* Fener 3D — SAHTE karakterler (F.Karakter stand-in): kapsül figürler, aynı arayüz.
   Gerçek karakterler js/karakter.js + js/karakter_veri.js'tedir. Bu dosya her zaman yüklenir:
   F.Sahte.Karakter'i tanımlar; F.Karakter yoksa onu da üstlenir. Gerçek modül bir tipi
   (ör. 'nermin') henüz desteklemiyorsa oyun bu tipi buradan alır.
   Test için: ?karakterHata=1 → yukle() reddeder. */
(function () {
  'use strict';
  var F = window.F = window.F || {};

  var TIP = {
    bekci:  { renk: 0x26302a, alt: 0x1a1a1a, sapka: 0x3b2a20, olcek: 1 },
    halil:  { renk: 0x1d2a44, alt: 0x222226, sapka: null, olcek: 1 },
    nermin: { renk: 0x23402c, alt: 0x23402c, sapka: null, olcek: 0.95, sac: 0x1a1412 },
    can:    { renk: 0x4a4a3a, alt: 0x2a2a30, sapka: null, olcek: 0.72, sac: 0x1a1412 },
    sevket: { renk: 0x6b6440, alt: 0x4e4a30, sapka: 0x3a3a22, olcek: 1.08, en: 1.25 },
    // ARAYUZ4 (3. Perde)
    ziya:   { renk: 0x1e2430, alt: 0x1a1c22, sapka: 0x15181e, olcek: 1.12, en: 1.35 },
    adam:   { renk: 0x3a3226, alt: 0x26221c, sapka: 0x2a2a2a, olcek: 1.0, en: 1.05 },
    genc:   { renk: 0x2a3036, alt: 0x1e2228, sapka: null, olcek: 0.9, sac: 0x141010 }
  };
  // ARAYUZ4: tek seferlik durumlar (sn) — bitince onBitti, sonra 'dur' (yigil → 'yatan')
  var TEK4 = { gul: 0.8, it: 0.6, kibrit: 1.5, kelepcele: 1.2, cepAra: 1.5, basGoster: 0.7, vana: 1.0, kapiAc: 1.0, goster: 0.9, basSalla: 0.7,
    dus: 1.6, atil: 0.8, yigil: 1.2, omuz: 1.2, paraBirak: 1.2, ciglik: 0.8 };

  function create(tip, secenek) {
    var o = Object.assign({}, TIP[tip] || TIP.bekci);
    secenek = secenek || {};
    if (secenek.olcek) o.olcek *= secenek.olcek;
    if (secenek.renk) { o.renk = secenek.renk; o.alt = secenek.renk; }
    var halil = tip === 'halil';
    var root = new THREE.Group(); root.name = 'karakter_' + tip;
    var olc = new THREE.Group(); olc.scale.setScalar(o.olcek); root.add(olc);
    var body = new THREE.Group(); olc.add(body);          // durumlara göre eğilen gövde
    var ten = 0xc89a7a, en = o.en || 1;
    function m(c) { return new THREE.MeshLambertMaterial({ color: c }); }
    var bacak = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * en, 0.15 * en, 0.85, 8), m(o.alt)); bacak.position.y = 0.43; body.add(bacak);
    var govde = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * en, 0.2 * en, 0.7, 10), m(o.renk)); govde.position.y = 1.18; body.add(govde);
    var bas = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), m(ten)); bas.position.y = 1.64; body.add(bas);
    if (o.sapka != null) { var sapka = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.1, 10), m(o.sapka)); sapka.position.y = 1.74; body.add(sapka); }
    if (o.sac != null) { var sac = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, 1.6), m(o.sac)); sac.position.y = 1.66; body.add(sac); }
    var burun = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.08), m(ten)); burun.position.set(0, 1.63, 0.13); body.add(burun);
    if (tip === 'nermin') { var canta = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 0.12), m(0x5a3a1e)); canta.position.set(0, 1.15, -0.26); body.add(canta); }
    function kol(side) {
      var piv = new THREE.Group(); piv.position.set(side * 0.3 * en, 1.48, 0); body.add(piv);
      var k = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.62, 6), m(o.renk)); k.position.y = -0.31; piv.add(k);
      var el = new THREE.Object3D(); el.position.y = -0.64; piv.add(el);
      return { piv: piv, el: el, k: k };
    }
    var L = kol(1), R = kol(-1); // model +Z'ye bakıyor; sol el +X tarafında
    // Halil aksesuarları
    var battaniye = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.6, 10, 1, true), new THREE.MeshLambertMaterial({ color: 0x6f6f6a, side: THREE.DoubleSide }));
    battaniye.position.y = 1.2; battaniye.visible = false; body.add(battaniye);
    var sargi = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8), m(0xf2efe6)); sargi.position.y = -0.45; sargi.visible = false; L.piv.add(sargi);

    // halat kangalı (bekçi, ARAYUZ4 'halatOmuz')
    var halatK = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 12), m(0xc9a56e)); halatK.position.set(0, 1.3, -0.2); halatK.rotation.y = Math.PI / 2; halatK.visible = false; body.add(halatK);
    var k = { root: root, durum: halil ? 'suda' : 'dur', hiz: 0, tip: tip, opts: {}, olcek: o.olcek };
    var tek4 = 0, tek4Bitti = true;
    var t = 0, atT = 0, kapiT = 0, kelT = 0, tekT = 0, tekBitti = true;
    var hedef = { lean: 0, la: 0, ra: 0, lz: 0, rz: 0, dy: 0, yat: 0 };
    var cur = { lean: 0, la: 0, ra: 0, lz: 0, rz: 0, dy: 0, yat: 0 };
    k.setDurum = function (ad, opts) {
      opts = opts || {};
      if (ad === 'at') { atT = 1.05; k.atBirakti = false; }
      if (ad === 'kapi') kapiT = 0.8;
      if (ad === 'kelepce') kelT = 0.8;
      if (ad === 'perdeCek' || ad === 'sakla' || ad === 'gomlek' || ad === 'cantaVer') { tekT = ad === 'cantaVer' ? 1.2 : ad === 'sakla' ? 1.0 : ad === 'gomlek' ? 0.9 : 0.7; tekBitti = false; }
      if (TEK4[ad] && !(ad === 'pencere' && !opts.cekil)) { tek4 = TEK4[ad]; tek4Bitti = false; }
      if (ad === 'pencere' && opts.cekil) { tek4 = 0.8; tek4Bitti = false; }
      if (ad === 'halatOmuz') halatK.visible = true;
      k.durum = ad; k.opts = opts;
    };
    k.aksesuar = function (ad, v) { if (ad === 'halat') halatK.visible = !!v; };
    k.sirt = function (hd) { root.updateMatrixWorld(true); var v = hd || new THREE.Vector3(), a = root.rotation.y; v.set(root.position.x - Math.sin(a) * 0.3, root.position.y + 0.62 * o.olcek, root.position.z - Math.cos(a) * 0.3); return v; };
    k.bilek = function (side, hd) { return k.el(side, hd); };
    // ARAYUZ4 taşıma erişimcileri (gerçek modülle aynı sözleşme: taşınan çocuğun KÖKÜ buraya, yönü *Yon())
    k.sirtYon = function () { return root.rotation.y; };
    k.kucak = function (hd) { var v = hd || new THREE.Vector3(), a = root.rotation.y; v.set(root.position.x + Math.cos(a) * 0.2 + Math.sin(a) * 0.15, root.position.y + 0.5 * o.olcek, root.position.z - Math.sin(a) * 0.2 + Math.cos(a) * 0.15); return v; };
    k.kucakYon = function () { return root.rotation.y + Math.PI / 2; };
    k.dizUstu = function (hd) { var v = hd || new THREE.Vector3(), a = root.rotation.y; v.set(root.position.x + Math.sin(a) * 0.3 - Math.cos(a) * 0.1, root.position.y + 0.5, root.position.z + Math.cos(a) * 0.3 + Math.sin(a) * 0.1); return v; };
    k.tasiYerlestir = function (f) {
      if (!f || !f.root) return;
      if (f.durum === 'sirtta') { k.sirt(f.root.position); f.root.rotation.y = k.sirtYon(); }
      else if (f.durum === 'kucakta') { k.kucak(f.root.position); f.root.rotation.y = k.kucakYon(); }
    };
    k.setHiz = function (v) { k.hiz = v; };
    k.setBak = function () {};
    k.setAksesuar = function (a) { if (!a) return; if ('battaniye' in a) battaniye.visible = !!a.battaniye; if ('sargi' in a) sargi.visible = !!a.sargi; if ('halat' in a) halatK.visible = !!a.halat; };
    k.el = function (side, hd) { root.updateMatrixWorld(true); return (side === 'L' ? L : R).el.getWorldPosition(hd || new THREE.Vector3()); };
    k.bas = function (hd) { root.updateMatrixWorld(true); return bas.getWorldPosition(hd || new THREE.Vector3()); };
    k.update = function (dt) {
      t += dt;
      var d = k.durum, ph = t * (k.hiz > 3 ? 9 : 6);
      for (var n in hedef) hedef[n] = 0;
      var suda = (d === 'suda' || d === 'elSalla' || d === 'tutun') && k.opts.suda !== false && halil;
      if (suda) hedef.dy = -1.25;
      var oturuyor = d === 'otur' || d === 'yaraliOtur' || d === 'uyukla' || (d === 'isin' && k.opts.otur) || (d === 'kelepceli' && k.opts.otur) ||
        d === 'kelepceliOtur' || d === 'kelepceSars' || d === 'oturCanta' || d === 'yaslanUyu' || d === 'oturSoba' || d === 'sigara' || d === 'telsizde' ||
        d === 'kahve' || d === 'basIkiYana' || (d === 'bagir' && k.opts.otur);
      if (oturuyor) hedef.dy = -0.42;
      switch (d) {
        case 'dur': hedef.lean = 0.08; hedef.dy = Math.sin(t * 2) * 0.01; break;
        case 'yuru': case 'kos': { var a = d === 'kos' ? 0.9 : 0.5; hedef.la = Math.sin(ph) * a; hedef.ra = -Math.sin(ph) * a; hedef.lean = d === 'kos' ? 0.25 : 0.1; hedef.dy = Math.abs(Math.sin(ph)) * 0.05; break; }
        case 'egil': hedef.lean = 0.7; hedef.ra = -1.5; hedef.la = -0.4; hedef.dy = -0.25; break;
        case 'at': atT -= dt; hedef.ra = atT > 0.55 ? 2.6 : -1.4; hedef.lean = atT > 0.55 ? -0.15 : 0.35;
          if (atT <= 0.55 && !k.atBirakti) { k.atBirakti = true; if (k.opts.onBirak) try { k.opts.onBirak(k); } catch (e) {} }
          if (atT <= 0) { k.durum = 'dur'; if (k.opts.onBitti) try { k.opts.onBitti(k); } catch (e) {} } break;
        case 'tirman': hedef.lean = 0.5; hedef.la = -2.2; hedef.ra = -2.2 + Math.sin(t * 8) * 0.4; break;
        case 'duser': hedef.yat = -1.45; hedef.la = -2.5; hedef.ra = -2.2; break;
        case 'suda': hedef.la = -2.8; hedef.ra = Math.sin(t * 3) * 0.4; hedef.dy += Math.sin(t * 2.2) * 0.06; break;
        case 'elSalla': hedef.la = -2.8; hedef.ra = -2.9; hedef.rz = -0.4 + Math.sin(t * 7) * 0.5; hedef.dy += Math.sin(t * 2.2) * 0.06; break;
        case 'tutun': hedef.la = -1.4; hedef.ra = -1.4; hedef.lz = -0.3; hedef.rz = 0.3; break;
        case 'ayakta': hedef.lean = 0.35; hedef.la = -1.1; hedef.lz = -0.6; break;
        case 'otur': hedef.la = -0.7; hedef.ra = -0.7; hedef.lean = 0.15; break;
        case 'yaraliOtur': hedef.lean = 0.45; hedef.la = -1.1; hedef.lz = -0.5; hedef.ra = -0.5; break;
        case 'diz': hedef.dy = -0.55; hedef.lean = 0.3; hedef.la = -1.2 + Math.sin(t * 5) * 0.2; hedef.ra = -1.2 - Math.sin(t * 5) * 0.2; break;
        case 'mikrofon': hedef.ra = -2.6; hedef.rz = 0.6; break;
        case 'uzat': hedef.ra = -1.5; break;
        case 'kapi': kapiT -= dt; hedef.ra = kapiT > 0.4 ? -1.5 : -0.9; if (kapiT <= 0) k.durum = 'dur'; break;
        case 'bilek': hedef.lean = 0.35; hedef.ra = -1.6; break;
        case 'kelepceli': hedef.ra = -2.4; break;
        case 'canta': hedef.la = -1.3; hedef.ra = -1.3; hedef.lz = -0.6; hedef.rz = 0.6; break;
        case 'donmus': hedef.la = -0.6; hedef.lean = -0.05; break;
        case 'yasla': hedef.lean = -0.12; hedef.la = -1.1; hedef.lz = -0.5; break;
        case 'titre': hedef.la = -1.2; hedef.ra = -1.2; hedef.lz = -0.9; hedef.rz = 0.9; body.position.x = Math.sin(t * 40) * 0.008; break;
        case 'saklan': hedef.dy = -0.12; hedef.lean = 0.25; hedef.la = -0.9; hedef.ra = -0.9; break;
        case 'uyukla': hedef.lean = 0.35 + Math.sin(t * 1.3) * 0.1; break;
        case 'isaret': hedef.ra = -1.7; break;
        case 'kapida': hedef.la = 0.2; hedef.ra = 0.2; hedef.lz = 0.25; hedef.rz = -0.25; break;
        case 'isin': hedef.la = -1.3; hedef.ra = -1.3; hedef.lean = 0.2; break;
        case 'silah': hedef.ra = -1.5; hedef.la = Math.sin(ph) * 0.4; break;
        case 'kelepce': kelT -= dt; hedef.ra = -1.6; hedef.la = -1.4; if (kelT <= 0) k.durum = 'dur'; break;
        // ARAYUZ3 (2. Perde)
        case 'zincir': hedef.la = -2.4 + Math.sin(t * 5) * 0.6; hedef.ra = -2.4 - Math.sin(t * 5) * 0.6; hedef.lean = 0.1; break;
        case 'oku': hedef.la = -1.3; hedef.ra = -1.3; hedef.lz = -0.3; hedef.rz = 0.3; hedef.lean = 0.2; break;
        case 'comel': hedef.dy = -0.6; hedef.lean = 0.3; hedef.la = -0.5; hedef.ra = -0.5; break;
        case 'perdeCek': case 'sakla': case 'gomlek': case 'cantaVer':
          tekT -= dt;
          if (d === 'perdeCek') { hedef.ra = tekT > 0.35 ? -2.9 : -2.2; }
          else if (d === 'sakla') { hedef.ra = tekT > 0.5 ? -1.6 : -1.0; hedef.lean = 0.25; }
          else if (d === 'gomlek') { hedef.ra = -1.2; hedef.rz = 0.8; }
          else { hedef.la = -1.5; hedef.ra = -1.5; }
          if (tekT <= 0 && !tekBitti) { tekBitti = true; if (!(d === 'perdeCek' && k.opts.tut)) k.durum = d === 'cantaVer' ? 'canta' : 'dur'; if (k.opts.onBitti) try { k.opts.onBitti(k); } catch (e) {} }
          break;
        case 'kelepceliOtur': hedef.ra = -2.4; hedef.lean = 0.35; break;
        case 'kelepceSars': hedef.ra = -2.4 + Math.sin(t * 14) * 0.35; hedef.lean = 0.1; break;
        case 'fisilda': hedef.lean = 0.3; break;
        case 'esik': hedef.ra = -1.0; hedef.rz = 0.9; break;
        case 'oturCanta': hedef.la = -1.0; hedef.ra = -1.0; hedef.lz = -0.3; hedef.rz = 0.3; break;
        case 'yalvar': hedef.la = -1.6; hedef.ra = -1.6; hedef.lz = -0.5; hedef.rz = 0.5; hedef.lean = 0.2; break;
        case 'yaslanUyu': body.rotation.z = 0; hedef.lean = 0.2; hedef.lz = 0.3; break;
        case 'kagit': hedef.ra = -2.0; break;
        case 'oturSoba': hedef.la = -0.5; hedef.ra = -0.5; hedef.lean = 0.3; break;
        case 'sigara': hedef.ra = -1.4; hedef.la = -0.5; break;
        case 'elSilahta': hedef.ra = -0.3; hedef.rz = 0.25; hedef.la = 0.1; break;
        case 'telsizde': hedef.ra = -1.3; hedef.la = -0.5; break;
        // ARAYUZ4 (3. Perde) — kaba pozlar
        case 'nisan': hedef.ra = -1.57; break;
        case 'nisanGevsek': hedef.ra = -0.25; break;
        case 'bogus': hedef.la = -1.5 + Math.sin(t * 9) * 0.2; hedef.ra = -1.5 - Math.sin(t * 9) * 0.2; hedef.lean = 0.3; break;
        case 'rehine': if (tip === 'can') { hedef.la = -1.6; hedef.ra = -1.6; } else { hedef.la = -1.4; hedef.ra = -1.1; } break;
        case 'kolTut': hedef.ra = -0.8; hedef.la = Math.sin(ph) * 0.4; break;
        case 'kolTutulmus': hedef.lean = 0.3; hedef.la = -0.4; break;
        case 'kelepceliAyakta': hedef.ra = -2.0; break;
        case 'itildi': hedef.lean = -0.3; hedef.la = 0.5; hedef.ra = 0.5; break;
        case 'sirtinda': hedef.lean = 0.35; hedef.la = 0.6; hedef.ra = 0.6; break;
        case 'sirtta': hedef.la = -1.3; hedef.ra = -1.3; hedef.lz = 0.5; hedef.rz = -0.5; break;
        case 'elTut': hedef.la = -0.6; hedef.ra = Math.sin(ph) * 0.5; break;
        case 'elTutulan': hedef.ra = -0.8; hedef.la = Math.sin(ph) * 0.5; hedef.lean = 0.15; break;
        case 'kucak': hedef.la = -1.0; hedef.ra = -1.0; break;
        case 'kucakta': hedef.la = -1.2; hedef.ra = -1.2; break;
        case 'dolapta': hedef.dy = -0.55; hedef.lean = 0.45; hedef.la = -1.0; hedef.ra = -1.0; break;
        case 'saril': hedef.dy = -0.3; hedef.la = -1.3; hedef.ra = -1.3; hedef.lz = -0.4; hedef.rz = 0.4; break;
        case 'yatan': hedef.yat = -1.45; hedef.la = -0.3; break;
        case 'bagir': hedef.lean = -0.2; hedef.ra = -2.0; break;
        case 'kapiAcOn': hedef.ra = -1.3; hedef.la = -2.2; break;
        case 'basIkiYana': hedef.lean = 0.2; break;
        case 'kahve': hedef.ra = -1.6; hedef.la = -0.5; break;
        case 'ara': hedef.la = Math.sin(ph) * 0.3; hedef.ra = -Math.sin(ph) * 0.3; break;
        case 'fenerli': hedef.ra = -0.6; hedef.la = Math.sin(ph) * 0.4; break;
        case 'pencere': if (k.opts.cekil) { tek4 -= dt; hedef.lean = -0.2; hedef.la = -2.3; if (tek4 <= 0 && !tek4Bitti) { tek4Bitti = true; k.durum = 'dur'; if (k.opts.onBitti) try { k.opts.onBitti(k); } catch (e) {} } } else { hedef.ra = -1.6; hedef.rz = 0.4; } break;
        case 'agla': hedef.lean = 0.3; hedef.la = -2.0; hedef.ra = -2.0; break;
        case 'kosAnne': hedef.la = Math.sin(t * 9) * 0.9; hedef.ra = -Math.sin(t * 9) * 0.9; hedef.lean = 0.25; break;
        case 'cek': hedef.la = -1.4 + Math.sin(t * 5) * 0.5; hedef.ra = -1.4 - Math.sin(t * 5) * 0.5; hedef.lean = -0.15; break;
        case 'gul': case 'it': case 'kibrit': case 'kelepcele': case 'cepAra': case 'basGoster': case 'vana': case 'kapiAc': case 'goster': case 'basSalla':
        case 'dus': case 'atil': case 'yigil': case 'omuz': case 'paraBirak': case 'ciglik':
          tek4 -= dt;
          if (d === 'it' || d === 'atil') { hedef.la = -1.6; hedef.ra = -1.6; hedef.lean = 0.4; }
          else if (d === 'dus') { hedef.yat = tek4 > 0.6 ? -1.2 : -0.2; hedef.la = -1.5; }
          else if (d === 'yigil') { hedef.yat = -1.45 * Math.min(1, (1.2 - tek4) / 1.0); }
          else if (d === 'kelepcele' || d === 'cepAra') { hedef.lean = 0.45; hedef.ra = -1.2; hedef.la = -1.0; }
          else if (d === 'gul') { hedef.lean = -0.1 + Math.sin(t * 18) * 0.05; }
          else if (d === 'ciglik') { hedef.la = -2.2; hedef.ra = -2.2; }
          else hedef.ra = -1.4;
          if (tek4 <= 0 && !tek4Bitti) { tek4Bitti = true; k.durum = d === 'yigil' ? 'yatan' : 'dur'; if (k.opts.onBitti) try { k.opts.onBitti(k); } catch (e) {} }
          break;
      }
      var s = Math.min(1, dt * 10);
      for (var nn in hedef) cur[nn] += (hedef[nn] - cur[nn]) * s;
      body.rotation.x = cur.lean + cur.yat; body.position.y = cur.dy + (cur.yat < -0.5 ? 0.2 : 0);
      L.piv.rotation.x = cur.la; R.piv.rotation.x = cur.ra; L.piv.rotation.z = cur.lz; R.piv.rotation.z = cur.rz;
    };
    if (halil) k.setDurum('suda');
    return k;
  }

  F.Sahte = F.Sahte || {};
  F.Sahte.Karakter = {
    tipler: Object.keys(TIP),
    yukle: function () {
      if (/[?&]karakterHata=1/.test(location.search)) return Promise.reject(new Error('Sahte yükleme hatası (test)'));
      return new Promise(function (res) { setTimeout(res, 50); });
    },
    create: create
  };
  if (!F.Karakter) F.Karakter = F.Sahte.Karakter;
})();
