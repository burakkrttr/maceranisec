/* Fener 3D — oyun kabuğu: renderer, kamera, oyuncu kontrolü, etkileşim, hikâye akışı, arayüz, ses.
   Yalnızca ARAYUZ.md'deki F.Dunya / F.Karakter arayüzlerini kullanır. */
(function () {
  'use strict';
  const F = window.F = window.F || {};
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const aciFark = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  const QS = new URLSearchParams(location.search);

  /* ================= HATA GÖSTERİMİ ================= */
  function hataGoster(msg, dugme) {
    const e = $('hata'); e.hidden = false; e.textContent = msg;
    if (dugme) { const b = el('button', '', dugme.yazi); b.type = 'button'; b.addEventListener('click', dugme.fn); e.appendChild(el('br')); e.appendChild(b); }
    $('startBtn').textContent = 'Başlatılamadı'; $('startBtn').disabled = true;
  }
  const yh = () => (F.yuklemeHatalari && F.yuklemeHatalari.length ? ' Yüklenemeyen dosyalar: ' + F.yuklemeHatalari.join(', ') + '.' : '');
  if (!window.THREE) { hataGoster('three.js yüklenemedi (internet bağlantısını kontrol et).' + yh()); return; }
  if (!F.Hikaye) { hataGoster('Hikâye dosyası (js/hikaye.js) yüklenemedi.' + yh()); return; }
  if (!F.Dunya || !F.Dunya.create) { hataGoster('Ada (js/dunya.js) yüklenemedi; oyun başlatılamıyor.' + yh() + ' Test için adrese ?sahte=1 ekleyebilirsin.'); return; }

  const H = F.Hikaye, SC = H.SC, M = H.METIN;
  const dokunmatik = QS.get('dokun') === '1' || (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
  if (dokunmatik) document.body.classList.add('dokunmatik');

  /* ================= RENDERER / SAHNE ================= */
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { hataGoster('WebGL başlatılamadı: ' + (e && e.message || e)); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  $('sahne').appendChild(renderer.domElement);
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 800);
  scene.add(camera);
  function boyutla() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  addEventListener('resize', boyutla);

  let dunya;
  const oncekiCocuk = scene.children.slice();
  try { dunya = F.Dunya.create({ scene, renderer, camera }); }
  catch (e) { console.error(e); hataGoster('Ada kurulamadı: ' + (e && e.message || e)); return; }
  const dunyaNesne = scene.children.filter(c => oncekiCocuk.indexOf(c) < 0), dunyaArka = scene.background, dunyaSis = scene.fog;

  // İç mekân (lojman). js/icmekan.js yoksa ya da kurulamazsa sahte kutu odalar.
  let ic = null;
  (function () {
    const sahteIc = F.Sahte && F.Sahte.IcMekan;
    let kaynak = F.IcMekan;
    if (kaynak === sahteIc && !(F.SAHTE && F.SAHTE.icmekan)) console.warn('[oyun] js/icmekan.js yüklenmedi; sahte iç mekân kullanılıyor.');
    try { ic = kaynak.create({ scene, renderer, camera }); }
    catch (e) {
      console.warn('[oyun] F.IcMekan.create hata verdi, sahte iç mekâna geçiliyor:', e);
      try { ic = sahteIc ? sahteIc.create({ scene, renderer, camera }) : null; } catch (e2) { ic = null; }
    }
    if (ic) { try { ic.setAktif(false); } catch (e) {} }
    if (typeof dunya.setAktif === 'function') { try { dunya.setAktif(true); } catch (e) {} }
    else { scene.background = dunyaArka; scene.fog = dunyaSis; }
  })();
  // Kule (fenerin içi, ARAYUZ3). js/kule.js yoksa ya da kurulamazsa sahte kule; o da yoksa 2. Perde kulesiz oynanır.
  let kule = null;
  (function () {
    const sahteK = F.Sahte && F.Sahte.Kule;
    const kaynak = F.Kule || sahteK;
    if (!kaynak) { console.warn('[oyun] F.Kule yok; kule sahneleri lojmandan oynanacak.'); return; }
    if (kaynak === sahteK && !(F.SAHTE && F.SAHTE.kule)) console.warn('[oyun] js/kule.js yüklenmedi; sahte kule kullanılıyor.');
    try { kule = kaynak.create({ scene, renderer, camera }); }
    catch (e) {
      console.warn('[oyun] F.Kule.create hata verdi, sahte kuleye geçiliyor:', e);
      try { kule = sahteK && sahteK !== kaynak ? sahteK.create({ scene, renderer, camera }) : null; } catch (e2) { kule = null; }
    }
    if (kule) { try { kule.setAktif(false); } catch (e) {} }
    if (kule) kule.olay = function (ad) { if (ad === 'gemiCarpti' && G.perde3 && P3.gemi === 'kayalarda') gemiCarpti(); };
    if (typeof dunya.setAktif === 'function') { try { dunya.setAktif(true); } catch (e) {} }
    else { scene.background = dunyaArka; scene.fog = dunyaSis; }
  })();
  // ARAYUZ3 işlevlerini güvenle çağır: yoksa bir kez uyar, oyun durmaz
  const uyarilan = {};
  function api(nesne, ad, ...arg) {
    const f = nesne && nesne[ad];
    if (typeof f !== 'function') { const k = (nesne === kule ? 'kule.' : nesne === ic ? 'ic.' : nesne === dunya ? 'dunya.' : '?.') + ad; if (!uyarilan[k]) { uyarilan[k] = 1; console.warn('[oyun] arayüz eksik, atlanıyor:', k); } return undefined; }
    try { return f.apply(nesne, arg); } catch (e) { console.warn('[oyun] ' + ad + ' hata:', e); return undefined; }
  }
  // iç mekân noktaları (eksik olanlar giris'e göre tahmin edilir)
  const IC_ANAHTAR = ['giris', 'kapiIc', 'kapiDis1', 'kapiDis2', 'pencere', 'soba', 'tabure', 'tabureYani', 'telsiz', 'telsizBak', 'mutfak1', 'mutfak2',
    'nerminYer', 'canYer', 'sevketYer', 'halilAyak', 'arkaKapi', 'rizaKapi', 'rizaIc', 'harita', 'dolap', 'sandik', 'boru'];
  const ICN = {};
  if (ic) {
    const n = ic.noktalar || {}, g = n.giris || { x: 300, y: 0, z: 0, yon: Math.PI };
    IC_ANAHTAR.forEach((k, i) => {
      if (n[k]) ICN[k] = n[k];
      else if (k === 'mutfak1' || k === 'mutfak2') ICN[k] = n.mutfak ? { x: n.mutfak.x + (k === 'mutfak1' ? -0.4 : 0.4), y: 0, z: n.mutfak.z } : { x: g.x + 2, y: 0, z: g.z - 1 };
      else ICN[k] = { x: g.x + Math.cos(i) * 1.5, y: 0, z: g.z - 1.5 + Math.sin(i) * 0.8 };
    });
    const eksik = IC_ANAHTAR.filter(k => !n[k] && !(n.mutfak && (k === 'mutfak1' || k === 'mutfak2')));
    if (eksik.length) console.warn('[oyun] ic.noktalar eksik:', eksik.join(', '));
  }

  // Spec'teki koordinatlar: dünya bir noktayı vermezse yedek olarak kullanılır
  const VARSAYILAN = {
    baslangic: { x: 8, z: 5, yon: -0.3 }, defter: { x: 11.2, y: 6, z: 2.6 }, lojmanKapi: { x: 9, y: 6, z: 2.1 },
    iskeleBasi: { x: 4, y: 2.2, z: 18.5 }, baba: { x: 5.0, y: 2.2, z: 30 }, inisUst: { x: 5.0, y: 2.2, z: 30.8 },
    inisAlt: { x: 6.4, y: 0.7, z: 30.8 }, duzKaya: { x: 7.6, y: 0.6, z: 30.8 }, siyahKaya: { x: 11.2, y: 1.2, z: 35.0 },
    halil: { x: 9.6, z: 33.3 }, siyahKayaKenar: { x: 8.6, y: 0.5, z: 32.0 },
    kuleKapi: { x: 0, y: 6, z: -1.1, yon: Math.PI } // ARAYUZ3: kulenin kapısı (güney yüzü, kule tabanı (0,6,−4))
  };
  const N = Object.assign({}, VARSAYILAN, dunya.noktalar || {});
  const eksikNokta = Object.keys(VARSAYILAN).filter(k => !(dunya.noktalar && dunya.noktalar[k]));
  if (eksikNokta.length) console.warn('[oyun] dunya.noktalar eksik, spec varsayılanı kullanılıyor:', eksikNokta.join(', '));
  ['defter', 'lojmanKapi', 'iskeleBasi', 'baba', 'inisUst', 'inisAlt', 'duzKaya', 'siyahKaya', 'siyahKayaKenar', 'kuleKapi'].forEach(k => { if (N[k].y == null) N[k].y = VARSAYILAN[k].y; });

  const zeminHam = (typeof dunya.zemin === 'function') ? dunya.zemin.bind(dunya) : () => null;
  let icModu = false; // true: oyuncu bir iç sette (lojman ya da kule), zemin o setten
  let SET = 'dis';    // etkin set: 'dis' (ada) | 'ic' (lojman) | 'kule' (fenerin içi)
  const zemin = (x, z) => { let h; try { h = SET === 'kule' ? kule.zemin(x, z) : icModu ? ic.zemin(x, z) : zeminHam(x, z); } catch (e) { h = null; } return (typeof h === 'number' && isFinite(h)) ? h : null; };
  // kule: etkin katın taban yüksekliği (merdivenUst / giris noktalarından)
  const kuleKatY = () => { if (!kule) return 0; const n = kule.noktalar || {}; return kule.kat === 'lamba' ? ((n.merdivenUst && n.merdivenUst.y) || 18) : ((n.giris && n.giris.y) || 0); };
  const icTaban = () => SET === 'kule' ? kuleKatY() : 0;
  const denizY = (x, z) => { try { const v = dunya.denizY(x, z); return isFinite(v) ? v : 0; } catch (e) { return 0; } };
  const dalga = dunya.dalga || null;
  const dalgaDurum = () => { try { return dalga ? dalga.durum() : { k: 0, u: 0, h: 0 }; } catch (e) { return { k: 0, u: 0, h: 0 }; } };
  const AMP = (dalga && dalga.AMP) || [.45, .5, .45, .55, .45, .5, 1.75];

  function yakinZemin(x, z, maxR) {
    let h = zemin(x, z); if (h != null) return { x, z, y: h };
    for (let r = 0.25; r <= (maxR || 4); r += 0.25) {
      for (let a = 0; a < 16; a++) {
        const xx = x + Math.cos(a / 16 * Math.PI * 2) * r, zz = z + Math.sin(a / 16 * Math.PI * 2) * r;
        h = zemin(xx, zz); if (h != null) return { x: xx, z: zz, y: h };
      }
    }
    return null;
  }

  /* ================= DURUM ================= */
  const G = {
    sahne: 'kapak',     // kapak | a1 | a2 | a3 | e_dalga | a4
    basladi: false, duraklat: false, kilit: true, mini: null,
    dalgaOyunu: false, eyledi: false, ruzgar: 6,
    sars: 0, su: 0, suHedef: 0, serp: 0, durumYazi: null, durumSure: 0,
    halilCek: null, halilKonum: null,
  };
  let T = 0;
  const zamanlayici = [];
  const zamanla = (sn, fn) => { const z = { t: T + sn, fn }; zamanlayici.push(z); return z; };
  const tweenler = [];
  const tween = (sure, fn, bitince) => { const tw = { s: 0, sure, fn, bitince }; tweenler.push(tw); return tw; };
  function hepsiniTemizle() { zamanlayici.length = 0; tweenler.length = 0; if (bekci && bekci.root.rotation.x) bekci.root.rotation.x = 0; G.inisMerdiven = null; try { $('fade').style.transitionDuration = ''; } catch (e) {} if (typeof YURUYEN !== 'undefined') { YURUYEN.clear(); DONEN.clear(); } }

  /* ================= KARAKTERLER ================= */
  let bekci = null, halil = null, karakterHazir = false;
  // Yedek kapsül figür (F.Karakter yüklenemezse oyun yine oynanabilsin)
  function yedekKarakter(tip) {
    const root = new THREE.Group(), renk = tip === 'halil' ? 0x1d2a44 : 0x26302a;
    const g = new THREE.Group(); root.add(g);
    const mat = new THREE.MeshLambertMaterial({ color: renk });
    const govde = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 1.5, 10), mat); govde.position.y = 0.8; g.add(govde);
    const bas = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshLambertMaterial({ color: 0xc89a7a })); bas.position.y = 1.65; g.add(bas);
    const elR = new THREE.Object3D(); elR.position.set(-0.3, 1.0, 0.2); g.add(elR);
    const elL = new THREE.Object3D(); elL.position.set(0.3, 1.0, 0.2); g.add(elL);
    const k = { root, durum: tip === 'halil' ? 'suda' : 'dur' };
    k.setDurum = d => { k.durum = d; }; k.setHiz = () => {};
    k.el = s => { root.updateMatrixWorld(true); return (s === 'L' ? elL : elR).getWorldPosition(new THREE.Vector3()); };
    k.bas = () => { root.updateMatrixWorld(true); return bas.getWorldPosition(new THREE.Vector3()); };
    k.update = () => {
      const suda = k.durum === 'suda' || k.durum === 'elSalla' || k.durum === 'tutun';
      g.position.y = suda ? -1.25 : 0; g.rotation.x = k.durum === 'duser' ? -1.4 : k.durum === 'egil' ? 0.6 : 0;
      if (k.durum === 'at') k.durum = 'dur';
    };
    return k;
  }
  // Karakterler doğrusal köşe renkleri + sRGB çıkış bekliyor; renderer doğrusal kaldığı için (dünya buna göre ayarlı)
  // köşe renklerini bir kez gamma ile açıyoruz (paylaşılan geometri yalnızca bir kez dönüştürülür).
  function renkDuzelt(k) {
    if (!k || !k.root) return;
    k.root.traverse(o => {
      const g = o.geometry, c = g && g.attributes && g.attributes.color;
      if (c && !g.userData.fenerGamma) {
        g.userData.fenerGamma = true;
        const a = c.array, n = c.itemSize;
        // normalize tamsayı dizilerde (ör. Uint16) değerler 0..max aralığında
        const mx = !c.normalized ? 1 : a instanceof Uint8Array ? 255 : a instanceof Uint16Array ? 65535 : a instanceof Int16Array ? 32767 : a instanceof Int8Array ? 127 : 1;
        for (let i = 0; i < a.length; i++) if (n !== 4 || i % 4 !== 3) a[i] = Math.round(Math.pow(Math.max(0, a[i] / mx), 1 / 2.2) * mx * 1e6) / 1e6;
        if (mx !== 1) for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i]);
        c.needsUpdate = true;
      }
      if (o.isMesh && o.material && !o.material.userData.fenerIsik) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(m => { m.userData.fenerIsik = true; if (m.emissive && m.emissive.getHex() === 0) { m.emissive.setRGB(0.045, 0.05, 0.06); } });
      }
    });
  }
  function karakterleriKur(yedek) {
    const yarat = yedek ? yedekKarakter : (tip => { const k = F.Karakter.create(tip); renkDuzelt(k); return k; });
    try { bekci = yarat('bekci'); halil = yarat('halil'); }
    catch (e) { console.error(e); bekci = yedekKarakter('bekci'); halil = yedekKarakter('halil'); }
    scene.add(bekci.root); scene.add(halil.root);
    // Lojmandaki kişiler: gerçek modül bu tipi desteklemiyorsa sahte figür
    ['nermin', 'can', 'sevket'].forEach(tip => {
      let k = null;
      if (!yedek) { try { k = F.Karakter.create(tip); if (k) renkDuzelt(k); } catch (e) { console.warn('[oyun] F.Karakter.create(\'' + tip + '\') desteklenmiyor, sahte figür kullanılıyor:', e && e.message || e); k = null; } }
      if (!k || !k.root) { try { k = F.Sahte && F.Sahte.Karakter ? F.Sahte.Karakter.create(tip) : yedekKarakter(tip); } catch (e) { k = yedekKarakter(tip); } }
      k.root.visible = false; scene.add(k.root); KISI[tip] = k;
    });
    karakterHazir = true;
    oyuncuyuYerlestir();
    halilSuya('elSalla');
    engelleriTopla();
    $('startBtn').disabled = false; $('startBtn').textContent = 'Oyuna başla';
    G.yedekFigur = !!yedek;
    perde2KapakHazir();
    perde3KapakHazir();
  }
  function yukle() {
    if (!F.Karakter || !F.Karakter.create) {
      hataGoster('Karakter dosyaları (js/karakter.js, js/karakter_veri.js) yüklenemedi.' + yh(),
        { yazi: 'Basit figürlerle oyna', fn: () => { $('hata').hidden = true; karakterleriKur(true); } });
      return;
    }
    let p; try { p = F.Karakter.yukle ? F.Karakter.yukle() : Promise.resolve(); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(() => karakterleriKur(false)).catch(err => {
      console.error('[oyun] F.Karakter.yukle reddetti:', err);
      hataGoster('Karakter modelleri yüklenemedi: ' + (err && err.message || err) + '. Basit figürlerle oynayabilirsin.',
        { yazi: 'Basit figürlerle oyna', fn: () => { $('hata').hidden = true; karakterleriKur(true); } });
    });
  }

  /* ================= OYUNCU ================= */
  const P = { x: 0, y: 6, z: 0, gy: 6, vy: 0, animT: 0, vx: 0, vz: 0, yon: 0, itX: 0, itZ: 0, adimYol: 0, hiz: 0, anim: '' };
  function oyuncuKonum(x, z, yon) {
    const n = yakinZemin(x, z, 5) || { x, z, y: 6 };
    P.x = n.x; P.z = n.z; P.y = P.gy = n.y; P.vx = P.vz = P.itX = P.itZ = 0; P.vy = 0; P.hiz = 0;
    if (yon != null) P.yon = yon;
    if (bekci) { bekci.root.position.set(P.x, P.y, P.z); bekci.root.rotation.y = P.yon; }
  }
  function oyuncuyuYerlestir() {
    const b = N.baslangic;
    oyuncuKonum(b.x, b.z, b.yon || 0);
    // kamera: oyuncunun arkasından Halil'e doğru bak
    const dx = N.halil.x - P.x, dz = N.halil.z - P.z;
    K.yaw = Math.atan2(-dx, -dz); K.pitch = 0.32; K.mesafe = K.hedefMesafe = 5;
  }
  function animAyarla(ad) {
    if (!bekci) return;
    // 3. Perde: sırtında Can — 'sirtinda' destekleniyorsa yürürken/koşarken de o (hız setHiz ile)
    if (G.yukDurum && !desteklenmez['bekci:' + G.yukDurum]) {
      const kos = P.hiz > 2.9, ek = G.yukOpts ? G.yukOpts() : {};
      if (bekci.durum !== G.yukDurum || G.yukKos !== kos) { G.yukKos = kos; zorlaDurum(bekci, G.yukDurum, Object.assign({ kos }, ek)); }
      P.anim = ad; return;
    }
    if (P.anim !== ad || (bekci.durum !== ad && ['dur', 'yuru', 'kos'].indexOf(bekci.durum) >= 0)) { P.anim = ad; try { bekci.setDurum(ad, icModu && ad === 'dur' ? { ruzgar: 0 } : {}); } catch (e) {} }
  }
  // Karakter modülü bir durumu tanımıyorsa (uyarı verip eski pozda kalır) 'dur'/'ayakta'ya düş; her tip+durum için bir kez dene
  const desteklenmez = {};
  // ARAYUZ3 durumları karakter modülünde yoksa en yakın eski poz (bir kez uyarılır)
  const YEDEK_DURUM = {
    kelepceliOtur: ['kelepceli', o => Object.assign({ otur: true }, o)], kelepceSars: ['kelepceliOtur', o => o],
    oturCanta: ['otur', o => Object.assign({ eller: 'diz' }, o)], yaslanUyu: ['uyukla', o => o], uyukla: ['otur', o => o],
    oturSoba: ['isin', o => Object.assign({ otur: true }, o)], sigara: ['otur', o => Object.assign({ eller: 'diz' }, o)], telsizde: ['otur', o => Object.assign({ eller: 'diz' }, o)],
    comel: ['diz', o => o], oku: ['uzat', o => o], zincir: ['uzat', o => o], perdeCek: ['uzat', o => o], sakla: ['uzat', o => o], gomlek: ['dur', () => ({})],
    fisilda: ['dur', () => ({})], esik: ['dur', () => ({})], yalvar: ['canta', () => ({})], cantaVer: ['canta', () => ({})],
    kagit: ['isaret', o => o], elSilahta: ['kapida', () => ({})], uzat: ['dur', () => ({})], otur: ['isin', o => Object.assign({ otur: true }, o)],
    // ARAYUZ4 (3. Perde): modülde yoksa en yakın eski poz
    kos: ['yuru', o => o], nisan: ['elSilahta', () => ({})], nisanGevsek: ['elSilahta', () => ({})], gul: ['dur', () => ({})], bogus: ['uzat', o => o], it: ['uzat', o => o],
    kibrit: ['uzat', o => o], kelepcele: ['kelepce', o => o], cepAra: ['uzat', o => o], yak: ['uzat', o => o], basGoster: ['dur', () => ({})], kolTut: ['yuru', () => ({})],
    vana: ['uzat', o => o], itildi: ['dur', () => ({})], kelepceliAyakta: ['uzat', o => o], sirtinda: ['dur', () => ({})], elTut: ['yuru', () => ({})], kapiAc: ['kapi', () => ({})],
    goster: ['uzat', o => o], basSalla: ['dur', () => ({})], dus: ['dur', () => ({})], cek: ['zincir', o => Object.assign({ hiz: 1 }, o)],
    bagir: ['dur', () => ({})], atil: ['bilek', o => o], yigil: ['dur', () => ({})], yatan: ['dur', () => ({})], kolTutulmus: ['yuru', () => ({})], kapiAcOn: ['esik', () => ({})], basIkiYana: ['yaraliOtur', o => o],
    pencere: ['canta', () => ({})], ciglik: ['canta', () => ({})], kucak: ['canta', () => ({})], elTutulan: ['yuru', () => ({})], saril: ['canta', () => ({})], dolapta: ['otur', o => Object.assign({ yukseklik: 0.3 }, o)],
    kosAnne: ['kos', () => ({})], sirtta: ['titre', () => ({})], kucakta: ['titre', () => ({})], agla: ['titre', () => ({})],
    kahve: ['otur', o => o], ara: ['yuru', () => ({})], omuz: ['uzat', o => o], paraBirak: ['uzat', o => o], fenerli: ['yuru', () => ({})], suda: ['tutun', o => o], titre: ['dur', () => ({})]
  };
  // tipe özgü yedekler (aynı ad başka tipte başka anlam)
  const YEDEK_TIP = { 'can:rehine': ['titre', () => ({})], 'sevket:rehine': ['silah', () => ({})], 'sevket:vana': ['uzat', o => o] };
  const TEK_SEFER = { at: 1, kapi: 1, kelepce: 1, perdeCek: 1, sakla: 1, gomlek: 1, cantaVer: 1,
    // ARAYUZ4 tek seferlikleri (bitince modül durumu kendisi değiştirebilir: desteklenmiyor sanılmasın)
    gul: 1, it: 1, kibrit: 1, kelepcele: 1, cepAra: 1, basGoster: 1, vana: 1, kapiAc: 1, goster: 1, basSalla: 1, dus: 1, atil: 1, yigil: 1, omuz: 1, paraBirak: 1, ciglik: 1 };
  function zorlaDurum(k, ad, opts, derin) {
    if (!k) return;
    const tip = k.tip || (k === bekci ? 'bekci' : k === halil ? 'halil' : '?');
    const yd = YEDEK_TIP[tip + ':' + ad] || YEDEK_DURUM[ad];
    if (desteklenmez[tip + ':' + ad] && yd && (derin || 0) < 3) { const y = yd; zorlaDurum(k, y[0], y[1](Object.assign({}, opts || {})), (derin || 0) + 1); if (k === bekci) P.anim = ad; return; }
    let hedefAd = ad;
    if (desteklenmez[tip + ':' + ad]) hedefAd = tip === 'halil' ? 'ayakta' : 'dur';
    if (icModu && hedefAd === 'dur') opts = Object.assign({ ruzgar: 0 }, opts || {}); // içeride rüzgâra karşı durma yok
    try { k.setDurum(hedefAd, opts || {}); } catch (e) { console.warn(e); }
    if (hedefAd === ad && k.durum !== ad && !TEK_SEFER[ad]) {
      desteklenmez[tip + ':' + ad] = true;
      console.warn('[oyun] karakter durumu desteklenmiyor, yedek poz:', tip, ad);
      if (yd && (derin || 0) < 3) { const y = yd; zorlaDurum(k, y[0], y[1](Object.assign({}, opts || {})), (derin || 0) + 1); if (k === bekci) P.anim = ad; return; }
      try { k.setDurum(tip === 'halil' ? 'ayakta' : 'dur', {}); } catch (e) {}
    }
    if (k === bekci) P.anim = ad;
  }
  // Bakışlar. Kurallar: hedef her zaman baş/göz hizasında (k.bas(), nesnelerde .nesne); yürürken, uyuklarken ya da
  // hedef yüzün 70°'den fazla gerisinde kalıyorsa bakış temizlenir (boyun burulmasın). Eskiden: G.bakHedef'te
  // yerde (y = 0) bir nokta vardı ve arkada kalan bekçiye de bakılıyordu → baş öne/yana bükülüyordu.
  const _bakB = new THREE.Vector3(), _bakH = new THREE.Vector3(), _bakT = new THREE.Vector3();
  const BAKMAZ = { yuru: 1, kos: 1, uyukla: 1, duser: 1, tirman: 1, silah: 0, suda: 0 };
  const bakisSerbest = (k, durum) => !(BAKMAZ[durum] || (typeof YURUYEN !== 'undefined' && YURUYEN.has(k)));
  function onunde(k, yon, hedef, maxAci) {
    const p = k.root.position, a = Math.atan2(hedef.x - p.x, hedef.z - p.z);
    return Math.abs(aciFark(yon, a)) <= (maxAci || 1.22) && Math.hypot(hedef.x - p.x, hedef.z - p.z) > 0.4;
  }
  function bakKoy(k, v) { try { k.setBak && k.setBak(v); } catch (e) {} }
  function bakisAdim() {
    if (!bekci || !halil) return;
    if (icModu) {
      try {
        _bakB.copy(bekci.bas(_bakB));
        // bekçi: önündeki (≤70°) en yakın kişinin başına; yürürken kimseye
        let enk = 3.5, hedefK = null;
        if (bakisSerbest(bekci, bekci.durum)) {
          [halil, KISI.nermin, KISI.can, KISI.sevket].forEach(k => {
            if (!k || !k.root.visible) return;
            const d = Math.hypot(k.root.position.x - P.x, k.root.position.z - P.z);
            if (d < enk && onunde(bekci, P.yon, k.root.position)) { enk = d; hedefK = k; }
          });
        }
        const hb = G.bakHedef || {};
        if (hb.bekci) bakKoy(bekci, onunde(bekci, P.yon, hb.bekci, 1.4) ? nv(hb.bekci) : null);
        else bakKoy(bekci, hedefK ? _bakT.copy(hedefK.bas(_bakT)) : null);
        [['halil', halil], ['nermin', KISI.nermin], ['can', KISI.can], ['sevket', KISI.sevket]].forEach(([ad, k]) => {
          if (!k || !k.root.visible || !k.setBak) return;
          if (!bakisSerbest(k, k.durum)) { bakKoy(k, null); return; }
          const h = hb[ad];
          if (h) { bakKoy(k, onunde(k, k.root.rotation.y, h) ? new THREE.Vector3(h.x, h.y > 0.05 ? h.y : 1.5, h.z) : null); return; }
          const d = Math.hypot(k.root.position.x - P.x, k.root.position.z - P.z);
          bakKoy(k, d < 6 && onunde(k, k.root.rotation.y, P) ? _bakB : null);
        });
      } catch (e) {}
      return;
    }
    try {
      _bakH.copy(halil.bas(_bakH)); _bakB.copy(bekci.bas(_bakB));
      const d = Math.hypot(P.x - halil.root.position.x, P.z - halil.root.position.z);
      const yakin = G.sahne === 'a4' || (d < 16 && G.sahne !== 'kapak');
      bakKoy(bekci, yakin && bakisSerbest(bekci, bekci.durum) && onunde(bekci, P.yon, halil.root.position) ? _bakH : null);
      bakKoy(halil, G.sahne !== 'kapak' && onunde(halil, halil.root.rotation.y, P) ? _bakB : null);
    } catch (e) {}
  }

  /* ================= GİRDİ ================= */
  const tus = {};
  let dokunKos = false;
  const JOY = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, BAK = { id: null, lx: 0, ly: 0 };
  let hassasiyet = 1;
  try { const h = parseFloat(localStorage.getItem('fener3d_hassas')); if (h > 0.2 && h < 3) hassasiyet = h; } catch (e) {}
  $('hassas').value = hassasiyet;
  $('hassas').addEventListener('input', () => { hassasiyet = parseFloat($('hassas').value) || 1; try { localStorage.setItem('fener3d_hassas', String(hassasiyet)); } catch (e) {} });

  const kilitli = () => document.pointerLockElement === canvas;
  let kendiBiraktik = false, kilitEdinildi = false;
  function kilitIste() {
    if (dokunmatik || kilitli()) return;
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  function kilitBirak() { if (kilitli()) { kendiBiraktik = true; try { document.exitPointerLock(); } catch (e) {} } }
  // ROTUS5 #4: fare sıçrama süzgeci. Windows'ta Chrome/Edge işaretçi kilidi alınınca, odak değişince ya da imleç ekran
  // kenarına vuracakken tek bir dev movementX/Y (yüzlerce px) verebiliyor → bakış bir karede 30-90° dönüyordu.
  // Kurallar: kilit değişiminden / odaktan sonraki ilk olay yok sayılır; |d| > 150 px tek olay reddedilir (önceki kabul
  // edilen olay da aynı yönde > 75 px ise gerçek hızlı savuruştur: 150'ye kırpılır); |d| > 40 px ve son 8 olayın
  // ortancasının 6 katından büyük TEK olay reddedilir (ardından aynı yönde büyük bir olay daha gelirse savuruş sayılır).
  const FARE = { atla: 1, gecmis: [], bekleyen: null, savurus: false, red: 0, kabul: 0 };
  function fareSifirla() { FARE.atla = 1; FARE.gecmis.length = 0; FARE.bekleyen = null; FARE.savurus = false; }
  function fareSuz(dx, dy) {
    if (!isFinite(dx) || !isFinite(dy)) return null;
    if (FARE.atla > 0) { FARE.atla--; FARE.red++; return null; }
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    const g = FARE.gecmis, onc = g.length ? g[g.length - 1] : null;
    const ayniYon = (a, b) => a && (a.dx * b.dx + a.dy * b.dy) > 0;
    const cur = { dx, dy, m };
    let kabul = true;
    if (m > 150) {
      if (onc && onc.m > 75 && ayniYon(onc, cur)) { const k = 150 / m; cur.dx = dx * k; cur.dy = dy * k; cur.m = 150; }
      else kabul = false;
    } else if (m > 40 && !(FARE.savurus && ayniYon(onc, cur))) {
      const srt = g.map(e => e.m).sort((a, b) => a - b), ort = srt.length ? srt[srt.length >> 1] : 0;
      if (srt.length >= 3 && m > 6 * Math.max(ort, 1)) {
        // tek başına sıçrama mı, savuruşun başı mı? bir önceki reddedilen aynı yönde büyükse ikisi birden savuruştur:
        // bekleyeni de uygula, savuruş bitene (olay < 20 px) dek aynı yöndeki büyük olayları kabul et
        if (FARE.bekleyen && ayniYon(FARE.bekleyen, cur) && FARE.bekleyen.m > 40 && FARE.bekleyen.m <= 150) {
          FARE.savurus = true; cur.dx += FARE.bekleyen.dx; cur.dy += FARE.bekleyen.dy; g.push(FARE.bekleyen);
        } else kabul = false;
      }
    }
    if (!kabul) { FARE.bekleyen = cur; FARE.red++; return null; }
    if (m < 20) FARE.savurus = false;
    FARE.bekleyen = null; FARE.kabul++;
    g.push(cur); if (g.length > 8) g.shift();
    return cur;
  }
  addEventListener('focus', fareSifirla); addEventListener('blur', fareSifirla);
  document.addEventListener('pointerlockchange', () => {
    fareSifirla();
    if (kilitli()) { kilitEdinildi = true; kendiBiraktik = false; ipucuGuncelle(); return; }
    const kasitli = kendiBiraktik; kendiBiraktik = false; ipucuGuncelle();
    if (!kasitli && G.basladi && !G.duraklat && !sonPanelAcik()) duraklat(true);
  });
  document.addEventListener('pointerlockerror', () => {});

  // sahnelenmiş çekim kamerayı tutuyorken bakış girdisi biriktirilmez (bırakınca görülen yönden devam edilir)
  const bakisKilitli = () => !!(K.kadraj || K.sabit || K.film || K.bati || G.tirman || G.inisMerdiven || K.ust);
  function bakisDondur(dx, dy, carpan) {
    if (bakisKilitli()) return; // sahnelenmiş kadrajda bakış kilitli
    K.yaw -= dx * 0.0026 * hassasiyet * (carpan || 1);
    K.pitch = clamp(K.pitch + dy * 0.0022 * hassasiyet * (carpan || 1), icModu ? -0.15 : -0.3, icModu ? 0.8 : 1.2);
  }
  let surukle = false;
  canvas.addEventListener('mousedown', e => {
    if (!G.basladi || G.duraklat || e.button !== 0) return;
    if (!kilitli()) { if (!surukle) fareSifirla(); surukle = true; if (!PNL.acik) kilitIste(); }
  });
  addEventListener('mouseup', () => { surukle = false; });
  document.addEventListener('mousemove', e => {
    if (!G.basladi || G.duraklat) return;
    if (!(kilitli() || surukle)) return;
    const d = fareSuz(e.movementX || 0, e.movementY || 0);
    if (d) bakisDondur(d.dx, d.dy);
  });
  // Kilitliyken tıklama: panelde "devam", halat oyununda "at"
  document.addEventListener('mousedown', e => {
    if (!kilitli() || G.duraklat || e.button !== 0) return;
    if (PNL.acik) panelDevam(); else if (G.mini && G.mini.tip === 'halat') halatAt(); else if (G.mini && G.mini.tip === 'sarma') sarmaBas(); else if (G.mini && G.mini.tip === 'perde') perdeIndir('K'); else if (G.tirman) merdivenGec();
  });
  document.addEventListener('wheel', e => { if (kilitli() && PNL.acik) $('panel').scrollTop += e.deltaY; }, { passive: true });

  addEventListener('keydown', e => {
    const c = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(c) >= 0 && G.basladi) e.preventDefault();
    if (e.repeat) { tus[c] = true; return; }
    tus[c] = true;
    if (!G.basladi) return;
    if (c === 'Escape') {
      if (G.duraklat) { devamEt(); return; }
      if ($('notes').classList.contains('open')) { $('notes').classList.remove('open'); return; }
      if (G.mini && G.mini.tip === 'halat' && !G.mini.mesgul) { halatVazgec(); return; }
      if (!sonPanelAcik()) duraklat(true);
      return;
    }
    if (G.duraklat) return;
    if (G.tirman && !PNL.acik) { if (c === 'KeyE' || c === 'Enter' || c === 'NumpadEnter') merdivenGec(); return; } // sahnelenmiş merdiven: E/Enter geçer (ilk kezden sonra)
    if (c === 'KeyN') { $('notes').classList.toggle('open'); return; }
    if (c === 'KeyM') { sesDegistir(); return; }
    if (PNL.acik) {
      if (PNL.secim && /^(Digit|Numpad)[1-9]$/.test(c)) { const n = parseInt(c.slice(-1), 10) - 1; if (PNL.gosterilen < PNL.ogeler.length) hepsiniGoster(); secimYap(n); return; }
      if (c === 'KeyE' || c === 'Enter' || c === 'Space' || c === 'NumpadEnter') { e.preventDefault(); panelDevam(); }
      return;
    }
    if (G.mini && G.mini.tip === 'sarma') { if (c === 'KeyE' || c === 'Space' || c === 'Enter' || c === 'KeyF') sarmaBas(); return; }
    if (G.mini && G.mini.tip === 'perde') { if (c === 'KeyE' || c === 'Space' || c === 'Enter') perdeIndir('K'); else if (c === 'KeyF') perdeIndir('U'); else if (c === 'KeyQ' || c === 'Backspace') perdeBirak(); return; }
    if (G.mini && G.mini.tip === 'halat') {
      if (c === 'KeyE' || c === 'Space' || c === 'Enter') halatAt();
      else if (c === 'KeyQ' || c === 'Backspace') halatVazgec();
      return;
    }
    if (c === 'KeyE' || c === 'KeyF') etkiles(c === 'KeyE' ? 'E' : 'F');
  });
  addEventListener('keyup', e => { tus[e.code] = false; });
  addEventListener('blur', () => { for (const k in tus) tus[k] = false; });

  // Dokunmatik: sol başparmak joystick, sağ taraf bakış, E ve Koş düğmeleri
  const dokun = $('dokun'), joy = $('joy'), joyK = $('joyK');
  function joyYerle() { joy.style.left = (70 + 20) + 'px'; joy.style.top = (innerHeight - 110) + 'px'; joyK.style.transform = ''; }
  joyYerle(); addEventListener('resize', joyYerle);
  dokun.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    if (e.clientX < innerWidth * 0.45 && JOY.id == null) {
      JOY.id = e.pointerId; JOY.ox = e.clientX; JOY.oy = e.clientY; JOY.x = JOY.y = 0;
      joy.style.left = e.clientX + 'px'; joy.style.top = e.clientY + 'px';
    } else if (BAK.id == null) { BAK.id = e.pointerId; BAK.lx = e.clientX; BAK.ly = e.clientY; }
    try { dokun.setPointerCapture(e.pointerId); } catch (er) {}
  });
  dokun.addEventListener('pointermove', e => {
    if (e.pointerId === JOY.id) {
      let dx = (e.clientX - JOY.ox) / 55, dy = (e.clientY - JOY.oy) / 55; const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      JOY.x = dx; JOY.y = dy; joyK.style.transform = `translate(${dx * 38}px,${dy * 38}px)`;
    } else if (e.pointerId === BAK.id) {
      bakisDondur((e.clientX - BAK.lx) * 1.6, (e.clientY - BAK.ly) * 1.6); BAK.lx = e.clientX; BAK.ly = e.clientY;
    }
  });
  const dokunBitti = e => {
    if (e.pointerId === JOY.id) { JOY.id = null; JOY.x = JOY.y = 0; joyYerle(); }
    if (e.pointerId === BAK.id) BAK.id = null;
  };
  dokun.addEventListener('pointerup', dokunBitti); dokun.addEventListener('pointercancel', dokunBitti);
  $('btnKos').addEventListener('click', () => { dokunKos = !dokunKos; $('btnKos').classList.toggle('aktif', dokunKos); });
  $('btnE').addEventListener('click', () => {
    if (G.duraklat) return;
    if (G.tirman) { merdivenGec(); return; }
    if (G.mini && G.mini.tip === 'halat') halatAt(); else if (G.mini && G.mini.tip === 'sarma') sarmaBas(); else if (G.mini && G.mini.tip === 'perde') perdeIndir('K'); else etkiles('E');
  });
  // E düğmesini basılı tutmak (dokunmatik): ağırlığı çekerken
  let btnEBasili = false;
  $('btnE').addEventListener('pointerdown', () => { btnEBasili = true; });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('btnE').addEventListener(ev, () => { btnEBasili = false; }));
  

  /* ================= KAMERA ================= */
  const K = { yaw: 0, pitch: 0.3, mesafe: 5, hedefMesafe: 5, sabit: null, rayKare: 0, rayMesafe: 99 };
  const ray = new THREE.Raycaster();
  let engeller = [];
  function engelleriTopla() {
    // Kamera ışını için: opak, makul büyüklükte meshler (araziyi zemin() zaten kapsar)
    engeller = [];
    const karakterKok = [bekci && bekci.root, halil && halil.root].filter(Boolean);
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible) return;
      for (let p = o; p; p = p.parent) if (karakterKok.indexOf(p) >= 0) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.depthWrite === false || m.blending === THREE.AdditiveBlending) return;
      const g = o.geometry; if (!g || !g.attributes || !g.attributes.position) return;
      if (g.attributes.position.count > 40000) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const s = new THREE.Vector3(); o.getWorldScale(s);
      if (g.boundingSphere.radius * Math.max(s.x, s.y, s.z) > 40) return;
      engeller.push(o);
    });
  }
  const _h = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3(), _kb = new THREE.Vector3();
  /* ---- sahnelenmiş kadrajlar: konuşan kişileri yandan, ≥ 2.5 m'den, önlerinde kimse olmadan ---- */
  const basNoktasi = (k, v) => {
    v = v || new THREE.Vector3();
    if (k === bekci) return v.set(P.x, P.y + 1.55, P.z);
    try { if (k.bas) return k.bas(v); } catch (e) {}
    return v.copy(k.root.position).setY(k.root.position.y + 1.5 * (k.olcek || 1));
  };
  function kadrajMerkez(kd) {
    const l = kd.kisiler.filter(k => k && (k === bekci || k.root.visible)); if (!l.length) return null;
    const m = new THREE.Vector3(), v = new THREE.Vector3();
    l.forEach(k => m.add(basNoktasi(k, v))); m.multiplyScalar(1 / l.length); m.y -= 0.12;
    return m;
  }
  // iç mekân kutuları (yerel): kamera hedefle aynı odada olmalı (tek yüzlü duvarlar araya girmesin)
  const ODALAR = [[-3.35, -2.6, 3.35, 2.6], [-6.75, -0.75, -3.8, 2.6]];
  // 2. Perde: arka oda gerçek bir oda (ARAYUZ3 arkaIc) — kutusu noktalarından (yalnız 2. Perde'de eklenir)
  let ODALAR2 = null;
  function odalar() { return G.perde2 && ODALAR2 ? ODALAR2 : ODALAR; }
  // Kule: yuvarlak oda. Kamera, etkin katta yürünebilir halkanın içinde (mercek/sütun ile duvar arasında) kalır.
  const KH = { ic: 0.5, dis: 1.6, kat: null };
  function kuleMerkez() { const n = kule && kule.noktalar || {}; const m = n.mercek && (n.mercek.nesne || n.mercek); return m ? { x: m.x, z: m.z } : { x: 600, z: 0 }; }
  function kuleHalka() {
    if (!kule || KH.kat === kule.kat) return KH;
    KH.kat = kule.kat; const c = kuleMerkez(); let ic0 = 9, dis0 = 0;
    for (let a = 0; a < 24; a++) for (let r = 0.2; r <= 3.4; r += 0.05) {
      const x = c.x + Math.cos(a / 24 * Math.PI * 2) * r, z = c.z + Math.sin(a / 24 * Math.PI * 2) * r;
      let h = null; try { h = kule.zemin(x, z); } catch (e) {}
      if (h != null) { ic0 = Math.min(ic0, r); dis0 = Math.max(dis0, r); }
    }
    if (dis0 > 0) { KH.ic = Math.max(0, ic0 - 0.12); KH.dis = dis0 + 0.15; }
    return KH;
  }
  function kuleIcinde(x, z) { const c = kuleMerkez(), h = kuleHalka(), r = Math.hypot(x - c.x, z - c.z); return r > h.ic && r < h.dis; }
  const odaBul = (x, z) => SET === 'kule' ? (kuleIcinde(x, z) ? 0 : -1) : odalar().findIndex(r => x - 300 > r[0] && x - 300 < r[2] && z > r[1] && z < r[3]);
  // 3. Perde: görüş hattı engel denetimi (mobilya, mercek, ağırlık kafesi) — sahnelenmiş kadrajlar için
  let gorusListe = null, gorusSet = null;
  function gorusEngelleri() {
    if (gorusListe && gorusSet === SET) return gorusListe;
    gorusSet = SET; gorusListe = [];
    const kok = kisiListesi().map(k => k.root);
    const icinde = SET === 'kule' && kule && kule.root ? (o => { for (let p = o; p; p = p.parent) if (p === kule.root) return true; return false; }) : null;
    scene.traverse(o => {
      if (!o.isMesh || !o.visible || o.isSkinnedMesh) return;
      for (let p = o; p; p = p.parent) { if (kok.indexOf(p) >= 0 || !p.visible) return; }
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.depthWrite === false || m.blending === THREE.AdditiveBlending) return;
      if (icinde && !icinde(o)) return;
      const wp = new THREE.Vector3(); o.getWorldPosition(wp);
      if (SET === 'ic' && (wp.x < 280 || wp.x > 320)) return;
      if (SET === 'kule' && (wp.x < 580 || wp.x > 620)) return;
      if (!o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      gorusListe.push(o);
    });
    return gorusListe;
  }
  const _gr = new THREE.Raycaster(), _gA = new THREE.Vector3(), _gB = new THREE.Vector3();
  function gorusAcik(cx, cy, cz, baslar) {
    const l = gorusEngelleri(); if (!l.length) return true;
    for (const b of baslar) {
      _gA.set(cx, cy, cz); _gB.set(b.x - cx, b.y - 0.05 - cy, b.z - cz); const L = _gB.length(); if (L < 0.3) continue; _gB.multiplyScalar(1 / L);
      _gr.set(_gA, _gB); _gr.near = 0.15; _gr.far = L - 0.3;
      let hit = null; try { hit = _gr.intersectObjects(l, false)[0]; } catch (e) {}
      if (hit) return false;
    }
    return true;
  }
  // Kule (lamba odası) için kadraj: kamera halkanın üstünde, mercekten/sütundan geçmeyen görüş hattı, başların dibinde değil
  function kuleKadraj(kisiler, o) {
    o = o || {};
    kisiler = kisiler.filter(k => k && (k === bekci || (k.root && k.root.visible)));
    if (!kisiler.length) return;
    const c = kuleMerkez(), h = kuleHalka(), y0 = kuleKatY();
    const bas = kisiler.map(k => basNoktasi(k).clone());
    const M = new THREE.Vector3(); bas.forEach(b => M.add(b)); M.multiplyScalar(1 / bas.length);
    const digerleri = kisiListesi().filter(k => kisiler.indexOf(k) < 0 && (k === bekci || k.root.visible)).map(k => k === bekci ? { x: P.x, z: P.z } : k.root.position);
    const saft = kule && kule.kat === 'zemin' && kule.noktalar && kule.noktalar.agirlikAlt ? kule.noktalar.agirlikAlt : null;
    const icR = h.ic + 0.06, yarim = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.min(camera.aspect, 1.6));
    const adaylar = [];
    for (let a = 0; a < 72; a++) for (const rr of [0.3, 0.55, 0.8]) {
      const ang = a / 72 * Math.PI * 2, r = lerp(h.ic + 0.1, h.dis - 0.1, rr);
      const cx = c.x + Math.cos(ang) * r, cz = c.z + Math.sin(ang) * r, cy = y0 + (o.yuk || 1.72);
      let puan = 0, ok = true;
      for (const b of bas) {
        const d = Math.hypot(b.x - cx, b.z - cz);
        if (d < 0.9) { ok = false; break; }
        const t = clamp(((c.x - cx) * (b.x - cx) + (c.z - cz) * (b.z - cz)) / (d * d), 0, 1);
        if (Math.hypot(cx + (b.x - cx) * t - c.x, cz + (b.z - cz) * t - c.z) < icR) { ok = false; break; }
        // zemin katta ağırlık kafesi/şaftı görüş hattına girmesin (ince parmaklıklar ışını kaçırabilir)
        if (saft) { const t2 = clamp(((saft.x - cx) * (b.x - cx) + (saft.z - cz) * (b.z - cz)) / (d * d), 0, 1); if (Math.hypot(cx + (b.x - cx) * t2 - saft.x, cz + (b.z - cz) * t2 - saft.z) < 0.5 || Math.hypot(cx - saft.x, cz - saft.z) < 0.6) { ok = false; break; } }
        puan += Math.abs(d - 2.0) * 0.5;
      }
      if (!ok) continue;
      let span = 0; const aci = bas.map(b => Math.atan2(b.x - cx, b.z - cz));
      for (let i = 0; i < aci.length; i++) for (let j = i + 1; j < aci.length; j++) span = Math.max(span, Math.abs(aciFark(aci[i], aci[j])));
      if (span > yarim * 1.45) puan += 4 + span * 3;
      digerleri.forEach(p => {
        if (Math.hypot(p.x - cx, p.z - cz) < 0.7) puan += 10;
        const d = Math.hypot(M.x - cx, M.z - cz) || 1, t = ((p.x - cx) * (M.x - cx) + (p.z - cz) * (M.z - cz)) / (d * d);
        if (t > 0.05 && t < 0.95 && Math.hypot(cx + (M.x - cx) * t - p.x, cz + (M.z - cz) * t - p.z) < 0.35) puan += 10;
      });
      kisiler.forEach(k => { const yon = k === bekci ? P.yon : k.root.rotation.y, p = k === bekci ? P : k.root.position; if (Math.sin(yon) * (cx - p.x) + Math.cos(yon) * (cz - p.z) < 0) puan += 0.6; });
      adaylar.push({ puan, x: cx, y: cy, z: cz });
    }
    adaylar.sort((a, b) => a.puan - b.puan);
    let iyi = null;
    for (let i = 0; i < Math.min(14, adaylar.length); i++) { const a = adaylar[i]; if (gorusAcik(a.x, a.y, a.z, bas)) { iyi = a; break; } }
    if (!iyi) iyi = adaylar[0];
    if (!iyi) return;
    K.kadraj = null; K.bati = null;
    K.film = { p: { x: iyi.x, y: iyi.y, z: iyi.z }, b: () => { const m = kadrajMerkez({ kisiler }); return m || M; }, kule: true, puan: iyi.puan };
    K.filmP = null;
  }
  function kadraj(kisiler, o) {
    if (SET === 'kule' && G.perde3) return kuleKadraj(kisiler, o);
    o = o || {};
    kisiler = kisiler.filter(k => k && (k === bekci || (k.root && k.root.visible)));
    if (!icModu || kisiler.length < 1) return;
    const v = new THREE.Vector3(), bas = kisiler.map(k => basNoktasi(k).clone());
    const M = new THREE.Vector3(); bas.forEach(b => M.add(b)); M.multiplyScalar(1 / bas.length);
    // en uzak çift → konuşma ekseni
    let A = bas[0], B = bas[bas.length - 1], en = -1;
    for (let i = 0; i < bas.length; i++) for (let j = i + 1; j < bas.length; j++) { const d = Math.hypot(bas[i].x - bas[j].x, bas[i].z - bas[j].z); if (d > en) { en = d; A = bas[i]; B = bas[j]; } }
    let ux = B.x - A.x, uz = B.z - A.z; const ul = Math.hypot(ux, uz);
    if (ul < 0.05) { ux = Math.sin(o.yon || 0); uz = Math.cos(o.yon || 0); } else { ux /= ul; uz /= ul; }
    const span = Math.max(0, en);
    const pitch = o.pitch != null ? o.pitch : 0.2;
    // kamera hep bir odanın içinde: merkez odada değilse (kapıdaki ziyaretçiler) ana oda
    let oda = odaBul(M.x, M.z);
    if (oda < 0) { const p0 = kisiler[0] === bekci ? P : kisiler[0].root.position; oda = odaBul(p0.x, p0.z); }
    if (oda < 0) oda = 0;
    const digerleri = kisiListesi().filter(k => kisiler.indexOf(k) < 0 && (k === bekci || k.root.visible)).map(k => k === bekci ? { x: P.x, z: P.z } : k.root.position);
    let iyi = null;
    [0, 0.3, -0.3, 0.55, -0.55, 0.8, -0.8].forEach(sap => [1, -1].forEach(yan => {
      // eksen verildiyse (kapıdakiler: kamera içeriden, kapı aralığından bakar) yalnız o yön ± sapma
      if (o.eksen != null && yan < 0) return;
      // dikey (telefon) ekranda yatay açı dar: kişileri yan yana değil, derinlemesine (omuz üstünden) diz
      const dikey = camera.aspect < 0.9;
      const taban = o.eksen != null ? o.eksen : dikey ? Math.atan2(ux * yan, uz * yan) + 0.45 * yan : Math.atan2(-uz * yan, ux * yan);
      const a = taban + sap * (o.eksen != null || dikey ? 0.45 : 1);
      const nx = Math.sin(a), nz = Math.cos(a);
      const yarimY = Math.tan(camera.fov * Math.PI / 360) * Math.min(camera.aspect, 1.6);
      const d0 = camera.aspect < 0.9 ? Math.min(4.4, span * 0.6 + 2.6) : Math.max(2.5, Math.min(4.4, Math.max(span * 0.85 + 1.7, (span + 0.9) / (2 * yarimY))));
      for (let dist = d0, son = false; !son; dist = Math.max(2.5, dist - 0.3)) {
        son = dist <= 2.5;
        const cx = M.x + nx * dist * Math.cos(pitch), cz = M.z + nz * dist * Math.cos(pitch);
        if (odaBul(cx, cz) !== oda) continue;
        // merceğin önünde başka kimse yok (kamera → merkez doğrusuna 0.45 m'den yakın)
        let engel = false;
        digerleri.forEach(p => {
          const dd = Math.hypot(cx - M.x, cz - M.z) || 1;
          const t = ((p.x - cx) * (M.x - cx) + (p.z - cz) * (M.z - cz)) / (dd * dd);
          const ex = cx + (M.x - cx) * t - p.x, ez = cz + (M.z - cz) * t - p.z, yan = Math.hypot(ex, ez);
          if (t > 0.02 && t < 0.92 && yan < 0.45) engel = true;            // görüş hattında
          if (t > -0.1 && t < 0.6 && yan < 0.3 + Math.max(0, t) * dd * 1.05) engel = true;   // merceğin dibinde, kadraja giriyor
        });
        // yüzler kameraya dönük mü (sırtı dönük her kişi için ceza)
        let sirt = 0;
        kisiler.forEach(k => {
          const yon = k === bekci ? P.yon : k.root.rotation.y, p = k === bekci ? P : k.root.position;
          if (Math.sin(yon) * (cx - p.x) + Math.cos(yon) * (cz - p.z) < 0) sirt++;
        });
        // kadraja alınanlardan biri ötekinin önünde mi (aynı görüş hattında)?
        // 3. Perde: mobilya görüş hattını kesmesin (önce daha yakını dene)
        if (G.perde3 && !engel && !gorusAcik(cx, M.y + Math.sin(pitch) * dist, cz, bas)) { if (!son) continue; engel = true; }
        const puan = Math.abs(sap) * 1.0 + (4.2 - dist) * 0.3 + (engel ? 10 : 0) + sirt * 0.45 + (o.tercihYan && o.tercihYan !== yan ? 0.4 : 0);
        if (!iyi || puan < iyi.puan) iyi = { puan, yaw: a, dist };
        break;
      }
    }));
    if (!iyi) iyi = { yaw: o.eksen != null ? o.eksen : Math.atan2(-uz, ux), dist: 2.5 }; // oda içinde uygun yer yoksa: yandan, kamera odaya kıstırılır
    K.kadraj = { kisiler, yaw: iyi.yaw, pitch, oda };
    K.hedefMesafe = iyi.dist; K.sabitP = null;
  }
  function kadrajBirak() {
    if (K.film && K.film.kule) { filmdenDon(); K.hedefMesafe = 2.3; return; }
    if (!K.kadraj) return;
    K.kadraj = null; K.hedefMesafe = icModu ? (SET === 'kule' ? 2.3 : IC_MESAFE) : 5;
    // bekçinin arkasına dön (yumuşak geçiş: yaw/pitch doğrudan değil, birkaç karede)
    K.pitch = Math.max(K.pitch, IC_PITCH * 0.8);
  }
  function panelKaymasi() {
    const p = $('panel');
    if (!PNL.acik || p.classList.contains('hide') || p.classList.contains('kagit') || innerWidth < 1000 || innerWidth / innerHeight < 1.3) return 0;
    return p.classList.contains('solda') ? -0.3 : 0.3;
  }
  function kameraAdim(dt) {
    if (K.ust) { // debug: tepeden bakış (yol kanıtı ekran görüntüleri)
      camera.position.set(K.ust.x, K.ust.h, K.ust.z + 0.001); camera.up.set(0, 0, -1); camera.lookAt(K.ust.x, 0, K.ust.z); camera.up.set(0, 1, 0);
      return;
    }
    if (K.film) { // 3. Perde: sahnelenmiş sabit çekim (dış sahneler, şafak)
      const f = K.film, fp = typeof f.p === 'function' ? f.p() : f.p, fb = typeof f.b === 'function' ? f.b() : f.b;
      _c.set(fp.x, fp.y, fp.z);
      if (!K.filmP) K.filmP = _c.clone(); else K.filmP.lerp(_c, Math.min(1, dt * 3));
      camera.position.copy(K.filmP);
      // panel sağdayken hedefi sağa, alttayken aşağı kaydır: kişiler panelin altında kalmasın
      const pk = panelKaymasi(); K.panelK = lerp(K.panelK || 0, pk, Math.min(1, dt * 2.5));
      const pv = PNL.acik && !$('panel').classList.contains('hide') && !$('panel').classList.contains('kagit') && pk === 0 ? (innerHeight > innerWidth ? 0.42 : 0.3) : 0;
      K.panelV = lerp(K.panelV || 0, pv, Math.min(1, dt * 2.5));
      let dx = fb.x - K.filmP.x, dz = fb.z - K.filmP.z; const dl = Math.hypot(dx, dz) || 1, ds = Math.hypot(dl, fb.y - K.filmP.y), th = Math.tan(camera.fov * Math.PI / 360);
      dx /= dl; dz /= dl;
      _h.set(fb.x - dz * K.panelK * th * camera.aspect * ds, fb.y - K.panelV * th * ds, fb.z + dx * K.panelK * th * camera.aspect * ds);
      camera.lookAt(_h);
      K.yaw = Math.atan2(K.filmP.x - P.x, K.filmP.z - P.z);
      return;
    }
    if (G.tirman && SET === 'kule') { merdivenKamera(dt); return; }
    K.mdP = null;
    if (K.bati && SET === 'kule') { batiKamera(dt); return; }
    K.bP = null;
    if (G.sahne === 'kapak') {
      const a = T * 0.05 + 0.8;
      camera.position.set(4 + Math.sin(a) * 42, 20, 12 + Math.cos(a) * 42);
      camera.lookAt(4, 4, 14);
      return;
    }
    _h.set(P.x, P.y + 1.55, P.z);
    // 3. Perde (dışarıda koşu): yokuşun kırıklarında kamera hedefinin yüksekliği yumuşak izlenir (sarsıntı olmasın)
    if (G.perde3 && !icModu) { K.hY = K.hY == null || Math.abs(K.hY - P.y) > 2 ? P.y : lerp(K.hY, P.y, Math.min(1, dt * 6)); _h.y = K.hY + 1.55; } else K.hY = null;
    // sahnelenmiş kadraj (iki-üç kişilik anlar) ya da sabit nokta (sandık, süzme): hedef yumuşakça oraya kayar
    const kd = K.kadraj;
    if (kd) {
      const m = kadrajMerkez(kd);
      if (m) { if (!K.sabitP) K.sabitP = m.clone(); else K.sabitP.lerp(m, Math.min(1, dt * 4)); }
      K.yaw += aciFark(K.yaw, kd.yaw) * Math.min(1, dt * 3.5);
      K.pitch += (kd.pitch - K.pitch) * Math.min(1, dt * 3.5);
    } else if (K.sabit) { if (!K.sabitP) K.sabitP = new THREE.Vector3(); K.sabitP.set(K.sabit.x, K.sabit.y, K.sabit.z); }
    K.sabitK = lerp(K.sabitK || 0, (kd || K.sabit) && K.sabitP ? 1 : 0, Math.min(1, dt * (K.sabit && !kd ? 6 : 3)));
    if (K.sabitK > 0.001 && K.sabitP) _h.lerp(K.sabitP, K.sabitK);
    // geniş ekranda panel sağ üçte birdeyken: hedefi sağa kaydır → kişiler ekranın sol/orta kısmında kalır
    const pk = panelKaymasi();
    K.panelK = lerp(K.panelK || 0, pk, Math.min(1, dt * 2.5));
    // halat / dalga anlarında hedefi Halil'e doğru kaydır ki ikisi birden kadrajda olsun
    const odak = !icModu && ((G.mini && G.mini.tip === 'halat') || G.dalgaOyunu || (G.kilit && (G.sahne === 'a2' || G.sahne === 'a3')));
    const odakK = G.mini && G.mini.h3 ? G.mini.h3.k : halil;
    K.odak = lerp(K.odak || 0, odak && odakK ? 1 : 0, Math.min(1, dt * 2.5));
    if (K.odak > 0.01 && odakK) {
      const hp = odakK.root.position;
      _h.x = lerp(_h.x, hp.x, 0.4 * K.odak); _h.z = lerp(_h.z, hp.z, 0.4 * K.odak);
      // Halil'in y'si dalgayla (yedinci dalgada 1.7 m) iner çıkar: kamera hedefi onu değil, yavaş süzülen ortalamasını izler
      K.halilY = K.halilY == null ? hp.y : lerp(K.halilY, hp.y, Math.min(1, dt * 0.6));
      _h.y = lerp(_h.y, Math.min(P.y, K.halilY) - 0.2, 0.55 * K.odak); // hedefi alçalt: olay ekranın üst yarısında, alttaki kutunun üstünde
    }
    const cp = Math.cos(K.pitch);
    _d.set(Math.sin(K.yaw) * cp, Math.sin(K.pitch), Math.cos(K.yaw) * cp);
    // Panel kaydırması (ROTUS5 #3). Eskiden hedef (_h) yana kaydırılıyordu, kayma K.mesafe ile orantılıydı ve çarpışma
    // ışını/örnekleri kaydırılmış hedeften çıkıyordu → ışın kayaya değince mesafe kısalıyor, kayma küçülüyor, ışın boşa
    // çıkıyor, mesafe uzuyor… (geri besleme): düz kayada panel açıkken kamera 2.4↔4 m pompalıyor, görüş 3° sağa sola
    // sallanıyordu. Şimdi çarpışma kaydırılmamış eksende hesaplanır; kayma sonra kameraya (yana öteleme) ve bakış noktasına
    // eklenir. Kameranın yana ötelenmesi engelle sınırlanırsa (K.kayKam) kalan kısım bakış noktasına (çevirme) kalır.
    let kayX = 0, kayZ = 0;
    if (Math.abs(K.panelK) > 0.002) { // ekran-sağı vektörü (kameradan hedefe bakarken): (-cos yaw, 0, sin yaw)
      const kay = K.panelK * Math.tan(camera.fov * Math.PI / 360) * camera.aspect * K.mesafe;
      kayX = Math.cos(K.yaw) * kay; kayZ = -Math.sin(K.yaw) * kay;
    }
    // çarpışma: zemin/deniz örnekleri + (seyrek) ışın
    let izin = K.hedefMesafe, izinD = K.hedefMesafe; K.neden = '';
    for (let s = 0.4; s <= K.hedefMesafe; s += 0.3) {
      const x = _h.x + _d.x * s, y = _h.y + _d.y * s, z = _h.z + _d.z * s;
      const zz = zemin(x, z);
      if (zz != null && y < zz + (icModu && (K.sabit || K.kadraj) ? 0.08 : 0.35)) { izin = Math.max(0.6, s - 0.3); K.neden = 'zemin'; break; }
      // içeride: kamera yürünebilir zeminin üstünde kalsın (kapı, soba, dolap içine girmesin)
      if (icModu && !K.sabit && !K.kadraj && (SET === 'kule' ? !kuleIcinde(x, z) : zz == null)) { izin = Math.max(0.5, s - 0.25); break; }
    }
    if (!icModu) for (let s = 0.4; s <= K.hedefMesafe; s += 0.3) {
      const x = _h.x + _d.x * s, y = _h.y + _d.y * s, z = _h.z + _d.z * s;
      if (y < denizY(x, z) + 0.3) { izinD = Math.max(0.6, s - 0.3); break; }
    }
    // deniz sınırı: dalga yükselince hemen daralır, çekilince yavaş (0.6 m/sn) bırakır — her dalgada içeri-dışarı atma olmasın
    if (K.denizIzin == null || izinD < K.denizIzin) K.denizIzin = izinD;
    else K.denizIzin = Math.min(izinD, K.denizIzin + dt * 0.6);
    if (K.denizIzin < izin) { izin = K.denizIzin; K.neden = 'deniz'; }
    if (icModu) K.rayMesafe = 99; // iç duvarlar tek yüzlü: dışarıdan içerisi görünür
    else if (engeller.length && (K.rayKare++ % 2 === 0)) {
      ray.set(_h, _d); ray.near = 0.2; ray.far = K.hedefMesafe;
      let hit = null; try { hit = ray.intersectObjects(engeller, false)[0]; } catch (e) {}
      K.rayMesafe = hit ? Math.max(0.6, hit.distance - 0.3) : 99;
    }
    // çerçeveli anlarda (halat/dalga) korkuluk ışını kamerayı içeri çekmesin: bekçi, halat ve Halil kadrajda kalsın
    if (!(K.odak > 0.3)) izin = Math.min(izin, K.rayMesafe);
    else izin = Math.max(izin, Math.min(K.hedefMesafe, 3.2));
    // içeride: başka bir karakterin başı merceğin dibindeyse ya da bekçiyle kamera arasındaysa kamerayı öne çek
    if (icModu && !K.sabit && !K.kadraj && !G.suz && typeof KISI !== 'undefined') {
      const liste = kisiListesi().filter(k => k !== bekci);
      for (let i = 0; i < liste.length; i++) {
        const k = liste[i]; if (!k || !k.root || !k.root.visible) continue;
        const b = k.bas ? k.bas(_kb) : _kb.copy(k.root.position).setY(k.root.position.y + 1.5);
        const t = (b.x - _h.x) * _d.x + (b.y - _h.y) * _d.y + (b.z - _h.z) * _d.z; // kamera ekseni üzerindeki izdüşüm
        if (t < 0.3 || t > izin + 0.9) continue;
        const ex = b.x - (_h.x + _d.x * t), ey = b.y - (_h.y + _d.y * t), ez = b.z - (_h.z + _d.z * t);
        if (ex * ex + ey * ey + ez * ez < 0.55 * 0.55) izin = Math.min(izin, Math.max(0.9, t - 0.75));
      }
    }
    // ölü bant: 12 cm'den küçük daralmalar yavaş izlenir (sınırda her kare içeri-dışarı atma olmasın)
    const dar = K.mesafe - izin;
    K.mesafe = dar > 0.12 ? lerp(K.mesafe, izin, Math.min(1, dt * 18)) : lerp(K.mesafe, izin, Math.min(1, dt * 2.5));
    const r = G.ruzgar / 7;
    _c.copy(_h).addScaledVector(_d, K.mesafe);
    // sarsıntı: her kare rastgele sıçrama değil, yumuşak (≈9-13 Hz) gürültü
    // rüzgâr salınımı ve sarsıntı kamerayı ve bakış noktasını BİRLİKTE öteler (ROTUS5 #3): görüş yönü dönmez, girdi yokken
    // yaw sabit kalır (eskiden yalnız kamera oynuyordu, bakış noktası sabitti → görüş ±1° sağa sola dönüyordu)
    const sr = G.sars * 0.5;
    const swX = Math.sin(T * 1.3) * 0.05 * r + (Math.sin(T * 61.3) * 0.6 + Math.sin(T * 37.1 + 1.7) * 0.4) * sr;
    const swY = Math.sin(T * 0.9 + 1) * 0.04 * r + (Math.sin(T * 53.7 + 0.4) * 0.6 + Math.sin(T * 29.3 + 2.1) * 0.4) * sr;
    const swZ = Math.cos(T * 1.1) * 0.04 * r + (Math.sin(T * 47.9 + 2.9) * 0.6 + Math.sin(T * 33.1 + 0.8) * 0.4) * sr * 0.6;
    _c.x += swX; _c.y += swY; _c.z += swZ;
    // panel kayması: kamera yana ötelenebildiği kadar ötelenir (yol açık mı: zemin/deniz/oda/kule halkası + seyrek ışın)
    const kayTop = Math.hypot(kayX, kayZ);
    let kayIzin = 0;
    if (kayTop > 0.01) {
      const ux = kayX / kayTop, uz = kayZ / kayTop;
      kayIzin = kayTop;
      for (let s = 0.15; s <= kayTop + 1e-6; s += 0.15) {
        const x = _c.x + ux * s, z = _c.z + uz * s, zz = zemin(x, z);
        let kotu = zz != null && _c.y < zz + 0.3;
        if (!kotu && !icModu && _c.y < denizY(x, z) + 0.3) kotu = true;
        if (!kotu && icModu && !K.kadraj && !K.sabit) kotu = SET === 'kule' ? !kuleIcinde(x, z) : zz == null;
        if (kotu) { kayIzin = Math.max(0, s - 0.2); break; }
      }
      if (!icModu && engeller.length && (K.rayKare % 2 === 1)) {
        _kb.set(ux, 0, uz); ray.set(_c, _kb); ray.near = 0.05; ray.far = kayTop + 0.3;
        let hit = null; try { hit = ray.intersectObjects(engeller, false)[0]; } catch (e) {}
        K.kayRay = hit ? Math.max(0, hit.distance - 0.3) : 99;
      }
      if (!icModu && K.kayRay != null) kayIzin = Math.min(kayIzin, K.kayRay);
    } else K.kayRay = null;
    // daralma hızlı, genişleme yavaş (sınırda atma olmasın)
    K.kayKam = K.kayKam == null ? kayIzin : (kayIzin < K.kayKam ? lerp(K.kayKam, kayIzin, Math.min(1, dt * 18)) : lerp(K.kayKam, kayIzin, Math.min(1, dt * 2.5)));
    const kayKam = kayTop > 0.01 ? Math.min(K.kayKam, kayTop) / kayTop : 0;
    _c.x += kayX * kayKam; _c.z += kayZ * kayKam;
    const tavan = SET === 'kule' ? kuleKatY() + 2.4 : IC_TAVAN;
    if (icModu && _c.y > tavan && !G.suz) _c.y = tavan; // tavanın üstüne çıkıp dış kulisi görmesin
    if (SET === 'kule') { // kule: kamera yuvarlak odanın içinde (duvar/cam ile mercek arasında)
      const c = kuleMerkez(), h = kuleHalka(); let dx = _c.x - c.x, dz = _c.z - c.z; const r = Math.hypot(dx, dz) || 1e-3;
      const rr = clamp(r, h.ic + 0.05, h.dis - 0.05); if (rr !== r) { _c.x = c.x + dx / r * rr; _c.z = c.z + dz / r * rr; }
    } else {
      const kOda = K.kadraj ? K.kadraj.oda : (K.sabit && icModu ? Math.max(0, odaBul(P.x, P.z)) : -1);
      const OD = odalar();
      if (icModu && OD[kOda]) { // kadrajlı kamera seçilen odanın içinde kalsın (panel kaydırması duvarı aşmasın)
        const r = OD[kOda];
        _c.x = clamp(_c.x, 300 + r[0] + 0.1, 300 + r[2] - 0.1); _c.z = clamp(_c.z, r[1] + 0.1, r[3] - 0.1);
      }
    }
    camera.position.copy(_c);
    // dev dalga: kamera dalga gövdesine girecekse ekranı turkuaz bir duvarla doldurmak yerine hemen su altı örtüsüne geç
    if (G.kotu && !icModu) { try { if (_c.y < denizY(_c.x, _c.z) + 0.6) G.suHedef = Math.max(G.suHedef, 1.15); } catch (e) {} }
    // panel alttayken (dar/dikey ekran): bakışı biraz aşağı eğ → kişiler ekranın üst yarısına çıkar
    const pv = PNL.acik && !$('panel').classList.contains('hide') && !$('panel').classList.contains('kagit') && panelKaymasi() === 0 && G.basladi ? (innerHeight > innerWidth ? 0.42 : 0.3) : 0;
    K.panelV = lerp(K.panelV || 0, pv, Math.min(1, dt * 2.5));
    camera.lookAt(_h.x + kayX + swX, _h.y + swY - K.panelV * Math.tan(camera.fov * Math.PI / 360) * K.mesafe, _h.z + kayZ + swZ);
  }

  /* ================= KONTROL ================= */
  const YURU = 1.8, KOS = 4.5, ADIM = 0.5, YARICAP = 0.28;
  // Bir adım dene. İleri bakış (YARICAP) tek uç örnek değil, merdiven gibi taranır: ardışık örnekler arası fark ≤ ADIM.
  // (Eskiden uç örnek doğrudan merkezle kıyaslanıyordu; 0.26 m'lik son basamakta uç örnek kayaya düşüp
  //  fark 0.77 m çıkınca oyuncu basamağın kenarında kilitleniyor, hız/yön her kare sıfırlanıp titriyordu.)
  function adimDene(dx, dz) {
    const nx = P.x + dx, nz = P.z + dz;
    const h = zemin(nx, nz);
    if (h == null || Math.abs(h - P.gy) > ADIM) return false;
    const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    let onceki = h;
    for (let s = 0.07; s <= YARICAP + 1e-6; s += 0.07) {
      const hs = zemin(nx + ux * s, nz + uz * s);
      if (hs == null || Math.abs(hs - onceki) > ADIM) return false;
      onceki = hs;
    }
    P.x = nx; P.z = nz;
    // basamak kenarında histerezis: yeni yükseklik 2 cm'den az farklıysa eskisini koru (gürültülü kaya yüzeyi titremesin)
    if (Math.abs(h - P.gy) > 0.02 || Math.abs(h - P.gy) < 0.002) P.gy = h; else P.gy += (h - P.gy) * 0.5;
    return true;
  }
  function kontrol(dt) {
    let ix = 0, iz = 0;
    const serbest = !G.kilit && !PNL.acik && !G.mini && !G.duraklat;
    if (serbest) {
      if (tus.KeyW || tus.ArrowUp) iz += 1; if (tus.KeyS || tus.ArrowDown) iz -= 1;
      if (tus.KeyD || tus.ArrowRight) ix += 1; if (tus.KeyA || tus.ArrowLeft) ix -= 1;
      if (JOY.id != null) { ix += JOY.x; iz -= JOY.y; }
    }
    let mag = Math.hypot(ix, iz); if (mag > 1) { ix /= mag; iz /= mag; mag = 1; }
    const kos = serbest && (tus.ShiftLeft || tus.ShiftRight || dokunKos);
    const hedefHiz = (kos ? KOS : YURU) * (mag < 0.15 ? 0 : (JOY.id != null && !kos ? Math.max(0.5, mag) : 1));
    const fx = -Math.sin(K.yaw), fz = -Math.cos(K.yaw), rx = Math.cos(K.yaw), rz = -Math.sin(K.yaw);
    let dx = fx * iz + rx * ix, dz = fz * iz + rz * ix; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const tvx = dx * hedefHiz, tvz = dz * hedefHiz;
    const ivme = Math.min(1, dt * (hedefHiz > 0 ? 7 : 10));
    P.vx += (tvx - P.vx) * ivme; P.vz += (tvz - P.vz) * ivme;
    // itme (dalga)
    P.itX *= Math.pow(0.04, dt); P.itZ *= Math.pow(0.04, dt);
    const mx = (P.vx + P.itX) * dt, mz = (P.vz + P.itZ) * dt;
    if (G.kilit || G.mini) return;
    const x0 = P.x, z0 = P.z, gy0 = P.gy;
    // ince alt adımlar (≤ 0.12 m): dar basamaklar atlanmasın
    const altN = Math.max(1, Math.ceil(Math.max(Math.abs(mx), Math.abs(mz)) / 0.12));
    let blokX = false, blokZ = false;
    for (let i = 0; i < altN; i++) {
      if (mx && !blokX && !adimDene(mx / altN, 0)) blokX = true;
      if (mz && !blokZ && !adimDene(0, mz / altN)) blokZ = true;
    }
    // ROTUS5 #6: eksen eksen deneme kavisli bir kenarda (lamba odası halkası, merdiven ağzı) ikisi birden takılınca
    // oyuncu duruyordu ("sıkışıyor, hareket edemiyor"). Şimdi kalan hareket istenen yönün ±20…80° yelpazesinde,
    // cos(açı) ile kısalmış olarak denenir (son kayılan yan önce): tek tuşa basılı tutan oyuncu kenar boyunca kayar.
    // Yelpaze yalnız GERÇEKTEN takılınca (eksen eksen kayma istenen hızın %25'ini bile veremediyse) ve istenen hız
    // tuştan (hedefHiz) alınır; engelli eksenin hızı her durumda sıfırlanır. (İlk sürümde yelpaze %60 eşikte devreye
    // girip hızı sıfırlamıyordu → batı yokuşunda koşarken her karede eksen engeli/yelpaze sırayla: kamera zikzak, salınım 24.)
    const istenen = hedefHiz * dt, alinan = Math.hypot(P.x - x0, P.z - z0);
    let kaydi = false;
    P.fanKare = false; P.blok = (blokX ? 1 : 0) + (blokZ ? 2 : 0);
    if ((blokX || blokZ) && istenen > 1e-4 && alinan < istenen * 0.25) {
      // eksen sonucunu sakla; her yelpaze açısını x0,z0'dan TAM adımla dene: tamamı geçen ilk açı (yoksa en çok ilerleyen)
      // seçilir → kare kare aynı uzunlukta, aynı yönde kayma (kısmi eksen + kalan karışımı adımları sırayla değiştiriyordu)
      const ax = P.x, az = P.z, agy = P.gy, a0 = Math.atan2(tvx, tvz), sag = P.kayYan || 1;
      let iyi = { x: ax, z: az, gy: agy, ilerleme: alinan, yan: 0 };
      // yapışkan: son kayılan açı önce denenir (sınırdaki iki açı arasında kare kare gidip gelme olmasın)
      const sira = [];
      if (P.fanSon && T - P.fanSon.T < 0.5) sira.push([P.fanSon.derece, P.fanSon.yan]);
      [20, 40, 60, 80].forEach(dd => [sag, -sag].forEach(yy => sira.push([dd, yy])));
      dis: for (const [derece, yan] of sira) {
        {
          P.x = x0; P.z = z0; P.gy = gy0;
          const a = a0 + yan * derece * Math.PI / 180, L = istenen * Math.cos(derece * Math.PI / 180);
          const n = Math.max(1, Math.ceil(L / 0.06)); let ok = 0;
          for (let i = 0; i < n; i++) { if (adimDene(Math.sin(a) * L / n, Math.cos(a) * L / n)) ok++; else break; }
          const il = Math.hypot(P.x - x0, P.z - z0);
          if (il > iyi.ilerleme + 1e-4) iyi = { x: P.x, z: P.z, gy: P.gy, ilerleme: il, yan, derece };
          if (ok === n) break dis;
        }
      }
      P.x = iyi.x; P.z = iyi.z; P.gy = iyi.gy;
      if (iyi.yan) { kaydi = true; P.kayYan = iyi.yan; P.fanKare = true; P.fanSon = { derece: iyi.derece, yan: iyi.yan, T }; }
    }
    if (blokX) { P.vx = 0; P.itX = 0; }
    if (blokZ) { P.vz = 0; P.itZ = 0; }
    if (zemin(P.x, P.z) == null) { const n = yakinZemin(P.x, P.z, 3); if (n) { P.x = n.x; P.z = n.z; P.gy = n.y; } }
    // dikey: kritik sönümlü yay (aşmasız), 3 mm ölü bant
    const ey = P.gy - P.y, w = 16;
    if (Math.abs(ey) < 0.003 && Math.abs(P.vy || 0) < 0.05) { P.y = P.gy; P.vy = 0; }
    else {
      const a = w * w * ey - 2 * w * (P.vy || 0);
      P.vy = (P.vy || 0) + a * dt; P.y += P.vy * dt;
      if ((P.gy - P.y) * ey < 0) { P.y = P.gy; P.vy = 0; } // hedefi geçme
      if (Math.abs(P.gy - P.y) > 0.6) P.y = P.gy + Math.sign(P.y - P.gy) * 0.6;
    }
    // gerçek yer değiştirme hızı (engele dayanınca 0) — yumuşatılmış
    const gercek = dt > 0 ? Math.hypot(P.x - x0, P.z - z0) / dt : 0;
    P.hiz += (gercek - P.hiz) * Math.min(1, dt * 12);
    // yön: istenen hareket yönüne (engelde kaymanın titreşen hız vektörüne değil)
    if (hedefHiz > 0 && gercek > 0.05) P.yon += aciFark(P.yon, Math.atan2(tvx, tvz)) * Math.min(1, dt * 10);
    if (bekci) {
      bekci.root.position.set(P.x, P.y, P.z); bekci.root.rotation.y = P.yon;
      try { bekci.setHiz(P.hiz); } catch (e) {}
      // durum histerezisi + en az 0.18 sn bekleme (dur/yürü sınırında her kare değişmesin)
      const simdiki = P.anim || 'dur';
      let ist = simdiki;
      if (simdiki === 'dur') { if (P.hiz > 0.35) ist = P.hiz > 3.1 ? 'kos' : 'yuru'; }
      else if (simdiki === 'yuru') { if (P.hiz < 0.15) ist = 'dur'; else if (P.hiz > 3.1) ist = 'kos'; }
      else if (simdiki === 'kos') { if (P.hiz < 0.15) ist = 'dur'; else if (P.hiz < 2.6) ist = 'yuru'; }
      else ist = P.hiz > 0.35 ? (P.hiz > 3.1 ? 'kos' : 'yuru') : 'dur';
      P.animT = (P.animT || 0) + dt;
      if (ist !== simdiki && P.animT >= 0.18) { P.animT = 0; animAyarla(ist); }
      else animAyarla(simdiki === 'dur' || simdiki === 'yuru' || simdiki === 'kos' ? simdiki : ist);
    }
    // ROTUS5 #6: tuşa 1.5 sn basılı ve 5 cm bile ilerlemedi → yer denetimi (sıkıştığı cep açıklıksızsa en yakın açık yere)
    if (hedefHiz > 0 && serbest) {
      if (!P.takili) P.takili = { t: 0, x: P.x, z: P.z };
      P.takili.t += dt;
      if (Math.hypot(P.x - P.takili.x, P.z - P.takili.z) > 0.05) P.takili = null;
      else if (P.takili.t > 1.5) { P.takili = null; yerKurtar('takildi'); }
    } else P.takili = null;
    // ayak sesleri
    if (P.hiz > 0.3) {
      P.adimYol += P.hiz * dt;
      const boy = P.hiz > 2.9 ? 1.05 : 0.72;
      if (P.adimYol >= boy) { P.adimYol = 0; ayakSesi(icModu || (P.gy > 1.7 && P.gy < 2.7 && P.z > 17), P.hiz > 2.9); }
    } else P.adimYol = 0.5;
  }
  const yuz = hedef => Math.atan2(hedef.x - P.x, hedef.z - P.z);
  // orkestratörün listesi + dokunma anları (boğuşma, itme, kelepçeleme, cep arama: gövdeler bilerek temas eder)
  const CIFT_DURUM = { rehine: 1, sirtta: 1, sirtinda: 1, kucakta: 1, kucak: 1, yaslanUyu: 1, saril: 1, dolapta: 1, kolTut: 1, kolTutulmus: 1, elTut: 1, elTutulan: 1, bogus: 1, it: 1, itildi: 1, kelepcele: 1, cepAra: 1 };
  function cakismalar(esik) {
    esik = esik || 0.35;
    const l = kisiListesi().filter(k => k && k.root && (k === bekci ? k.root.visible !== false : k.root.visible)), out = [];
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const a = l[i], b = l[j], pa = a === bekci ? P : a.root.position, pb = b === bekci ? P : b.root.position;
      const d = Math.hypot(pa.x - pb.x, pa.z - pb.z); if (d >= esik) continue;
      if (Math.abs((pa.y || 0) - (pb.y || 0)) > 1.6) continue; // farklı katlar
      const da = a.durum, db = b.durum;
      if (CIFT_DURUM[da] || CIFT_DURUM[db] || (da === 'yatan' && db === 'diz') || (db === 'yatan' && da === 'diz')) continue;
      out.push([yurAd(a), yurAd(b), +d.toFixed(2), da, db, +pa.x.toFixed(2), +pa.z.toFixed(2), +pb.x.toFixed(2), +pb.z.toFixed(2)]);
    }
    return out;
  }
  // Açıklık: 8 yönde 0.35 m'ye adım adım (≤ ADIM) yürünebilen yön sayısı
  function aciklik(x, z) {
    const h0 = zemin(x, z); if (h0 == null) return -1;
    let n = 0;
    for (let a = 0; a < 8; a++) {
      const ux = Math.sin(a * Math.PI / 4), uz = Math.cos(a * Math.PI / 4); let onc = h0, ok = true;
      for (let s = 0.07; s <= 0.35 + 1e-6; s += 0.07) { const h = zemin(x + ux * s, z + uz * s); if (h == null || Math.abs(h - onc) > ADIM) { ok = false; break; } onc = h; }
      if (ok) n++;
    }
    return n;
  }
  // Bekçi yürünebilir ve açıklığı olan bir yerde mi? Değilse dışa doğru sarmal arama ile en yakın uygun noktaya taşı.
  const YER_KAYIT = [];
  function yerKurtar(neden) {
    if (!bekci || G.tirman || G.inisMerdiven || YURUYEN.has(bekci)) return false;
    const a0 = aciklik(P.x, P.z);
    if (a0 >= 3) return false;
    const hedefA = 3;
    for (let r = 0.1; r <= 3.0001; r += 0.1) {
      const n = Math.max(8, Math.round(r * 40));
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2, x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r;
        if (aciklik(x, z) >= hedefA) {
          const h = zemin(x, z);
          if (h != null && Math.abs(h - P.gy) > 1.2) continue; // başka bir kata/kayaya sıçratma
          YER_KAYIT.push({ neden, T: +T.toFixed(2), set: SET, kat: kule ? kule.kat : null, from: { x: +P.x.toFixed(2), z: +P.z.toFixed(2), a: a0 }, to: { x: +x.toFixed(2), z: +z.toFixed(2) } });
          if (YER_KAYIT.length > 50) YER_KAYIT.shift();
          P.x = x; P.z = z; P.gy = h; if (Math.abs(P.y - h) > 0.6) P.y = h; P.vx = P.vz = 0; bekciYerle();
          return true;
        }
      }
    }
    return false;
  }

  /* ================= HALİL ================= */
  function tutamak() {
    // siyah kayada Halil'in sol elinin tutunduğu nokta
    const s = N.siyahKaya, h = N.halil; let dx = s.x - h.x, dz = s.z - h.z; const l = Math.hypot(dx, dz) || 1;
    return new THREE.Vector3(h.x + dx / l * 0.55, Math.max(0.9, (s.y || 1.2) - 0.25), h.z + dz / l * 0.55);
  }
  function halilSuya(durum) {
    G.halilKonum = null; G.halilCek = null;
    if (halil) zorlaDurum(halil, durum || 'suda', { tutamak: tutamak() });
  }
  function halilAdim() {
    if (!halil || icModu) return;
    const d = halil.durum;
    const suda = d === 'suda' || d === 'elSalla' || d === 'tutun' || G.halilCek;
    if (G.halilKonum && !suda) return; // ayakta: sabit konum
    let x = N.halil.x, z = N.halil.z;
    if (G.halilCek) { x = G.halilCek.x; z = G.halilCek.z; }
    halil.root.position.set(x, denizY(x, z), z);
    halil.root.rotation.y = Math.atan2(N.duzKaya.x - x, N.duzKaya.z - z);
  }

  /* ================= ETKİLEŞİM ================= */
  const ETK = [
    { id: 'defter', p: () => N.defter, r: 1.8, tus: 'E', yazi: 'Kayıt defterine yaz', aktif: () => G.sahne === 'a1' && !H.has('GEC'), yap: defterYaz },
    { id: 'baba', p: () => N.baba, r: 1.8, tus: 'E', yazi: 'Halatı at', aktif: () => G.sahne === 'a2', yap: halatBasla },
    { id: 'inis', p: () => N.inisUst, r: 1.6, tus: 'E', yazi: 'Düz kayaya in', aktif: () => G.sahne === 'a2', yap: kayayaIn },
    { id: 'uzan', p: () => N.siyahKayaKenar, r: 2.2, tus: 'E', yazi: 'Uzan', aktif: () => G.sahne === 'a3' && G.dalgaOyunu, yap: uzan },
    { id: 'atla', p: () => N.siyahKayaKenar, r: 2.2, tus: 'F', yazi: 'Siyah kayaya atla', koyu: true, aktif: () => G.sahne === 'a3' && G.dalgaOyunu, yap: () => kotuSon('atla') },
    // --- lojman ---
    { id: 'sar', kisi: true, p: () => kisiPos(halil, ICN.tabure), r: 1.6, tus: 'E', yazi: 'Yarasını sar', aktif: () => G.adim === 'a4', yap: () => a4Sar() },
    { id: 'telsiz', p: () => ICN.telsiz, r: 1.5, tus: 'E', yazi: 'Kazayı limana bildir', aktif: () => G.adim === 'a4', yap: () => a4Telsiz() },
    { id: 'kapi7', p: () => ICN.kapiIc, r: 1.6, tus: 'E', yazi: 'Kapıyı aç', aktif: () => G.adim === 'a7_kapi', yap: () => a7KapiAc() },
    { id: 'iceri', p: () => ICN.kapiIc, r: 2.2, tus: 'E', yazi: 'İçeri al', aktif: () => G.adim === 'a7_karar', yap: () => a7Karar(0) },
    { id: 'kapidaSor', p: () => ICN.kapiIc, r: 2.2, tus: 'F', yazi: 'Kapıda sor: «Batı koyunu nereden biliyorsunuz?»', aktif: () => G.adim === 'a7_karar', yap: () => a7Karar(1) },
    { id: 'can', kisi: true, p: () => kisiPos(KISI.can, ICN.canYer), r: 1.6, tus: 'E', yazi: 'Can\'la ilgilen', aktif: () => G.adim === 'a8', yap: () => a8Karar(0) },
    { id: 'nermin', kisi: true, p: () => kisiPos(KISI.nermin, ICN.nerminYer), r: 1.6, tus: 'E', yazi: 'Nermin\'i mutfağa çek', aktif: () => G.adim === 'a8', yap: () => a8Karar(1) },
    { id: 'sor', global: true, tus: 'F', yazi: 'Doğrudan sor: «Siz birbirinizi tanıyor musunuz?»', aktif: () => G.adim === 'a8', yap: () => a8Karar(2) },
    { id: 'rizaKapi', p: () => ICN.rizaKapi, r: 1.7, tus: 'E', yazi: 'Rıza\'nın odasını aç', aktif: () => G.adim === 'a9_kapi', yap: () => a9KapiAc() },
    { id: 'harita', ikincil: true, p: () => ICN.harita, r: 1.9, tus: 'F', yazi: 'Haritaya bak', aktif: () => G.adim === 'a9_oda' && !G.haritaBakti, yap: () => haritaBak() },
    { id: 'dolap', p: () => ICN.dolap, r: 1.7, tus: 'E', yazi: 'Battaniyeleri al', aktif: () => G.adim === 'a9_oda', yap: () => a9Dolap() },
    { id: 'sandik', p: () => ICN.sandik, r: 1.7, tus: 'E', yazi: 'Sandığın dibini yokla', aktif: () => G.adim === 'a9_oda' && sandikIzin(), yap: () => a9Sandik() },
    { id: 'kapiAc12', p: () => ICN.kapiIc, r: 2.2, tus: 'E', yazi: 'Kapıyı aç, içeri buyur et', aktif: () => G.adim === 'a12_karar', yap: () => a12Karar(0) },
    { id: 'suz', p: () => ICN.kapiIc, r: 2.2, tus: 'F', yazi: 'Önce baştan aşağı süz', aktif: () => G.adim === 'a12_karar', yap: () => a12Karar(1) },
    // --- 2. Perde ---
    { id: 'disari', p: () => ICN.kapiIc, r: 1.7, tus: 'E', yazi: 'Dışarı çık', aktif: () => G.adim === 'b1_cik', yap: () => b1Disari() },
    { id: 'kuleGir', p: () => N.kuleKapi, r: 2.0, tus: 'E', yazi: 'Kuleye gir', aktif: () => G.adim === 'b1_kule', yap: () => kuleyeGir() },
    { id: 'merdivenCik', p: () => kn('merdivenAlt'), r: 1.5, tus: 'E', yazi: 'Merdivenden çık', aktif: () => G.adim === 'b1_zemin', yap: () => merdivenCik() },
    { id: 'cark', p: () => kn('cark'), r: 1.4, tus: 'E', yazi: 'Ağırlığı çek', aktif: () => G.adim === 'b1_cark', yap: () => sarmaBasla() },
    { id: 'oku', p: () => kn('okuma'), r: 1.2, tus: 'E', yazi: 'Rıza\'nın mektubunu oku', aktif: () => G.adim === 'b1_secim' && b1Izin(0), yap: () => b1Sec(0) },
    { id: 'pencere', p: () => kn('bati'), r: 1.2, tus: 'E', yazi: 'Pencereden bak', aktif: () => G.adim === 'b1_secim', yap: () => b1Sec(1) },
    { id: 'inB1', p: () => kn('merdivenUst'), r: 1.0, tus: 'E', yazi: 'Merdivenden in', aktif: () => G.adim === 'b1_secim', yap: () => b1Sec(1, 'merdiven') },
    { id: 'kasa', p: () => kn('kasa'), r: 1.2, tus: 'E', yazi: 'Mektubu pirinç kasanın arkasına sakla', aktif: () => G.adim === 'b2_karar', yap: () => b2Karar(0) },
    { id: 'tasi', p: () => kn('merdivenUst'), r: 1.0, tus: 'E', yazi: 'Mektubu üstünde taşı, aşağı in', aktif: () => G.adim === 'b2_karar', yap: () => b2Karar(1) },
    { id: 'perde', p: () => kn('perde'), r: 1.2, tus: 'E', yazi: 'Perdeyi bir kez indirip kaldır', aktif: () => G.adim === 'b3_karar', yap: () => b3Karar(0) },
    { id: 'dokunma', p: () => kn('merdivenUst'), r: 1.0, tus: 'E', yazi: 'Hiçbir şeye dokunma, aşağı in', aktif: () => G.adim === 'b3_karar', yap: () => b3Karar(1) },
    { id: 'lojmanaDon', p: () => kn('kapi'), r: 1.6, tus: 'E', yazi: 'Lojmana dön', aktif: () => G.adim === 'b_don', yap: () => lojmanaDon() },
    { id: 'lambaSok', p: () => (ICN2 ? ICN2.telsizArka : ICN.telsiz), r: 1.3, tus: 'E', yazi: 'Telsizin lambasını sök', aktif: () => lambaIzin(), yap: () => lambaSok() },
    { id: 'konusHalil', kisi: true, p: () => halilKonusYer(), r: 1.7, tus: 'E', yazi: 'Halil\'le konuş', aktif: () => konusIzin('halil'), yap: () => konus('halil') },
    { id: 'konusNermin', kisi: true, p: () => kisiPos(KISI.nermin, ICN.nerminYer), r: 1.6, tus: 'E', yazi: 'Nermin\'le konuş', aktif: () => konusIzin('nermin'), yap: () => konus('nermin') },
    { id: 'konusSevket', kisi: true, p: () => kisiPos(KISI.sevket, ICN.sevketYer), r: 1.6, tus: 'E', yazi: 'Şevket\'le konuş', aktif: () => konusIzin('sevket'), yap: () => konus('sevket') },
    // --- 3. Perde ---
    // seçenek istemleri: metin, görünürlük, hedef ve «dark» kitabın seçenek nesnelerinden (H.secenekler) — elle kopya yok
    secIstem({ id: 'kanal6', sahne: 'c1', to: 'c1g', p: () => ICN.telsiz, r: 1.5, tus: 'E', yap: () => { if (c1Sec('c1g')) c1gBasla(); } }),
    secIstem({ id: 'kacis', sahne: () => G.adim, to: 'e_kacis', kisi: true, p: () => kisiPos(KISI.nermin, ICN.nerminYer), r: 1.7, tus: 'E', yap: () => kacisBasla() }),
    secIstem({ id: 'kuleC1', sahne: 'c1', to: 'c2', p: () => ICN.kapiIc, r: 1.7, tus: 'E', yap: () => { if (c1Sec('c2')) c3Disari(); } }),
    secIstem({ id: 'kuleC1g', sahne: 'c1g', to: 'c2', p: () => ICN.kapiIc, r: 1.7, tus: 'E', yap: () => { if (c1Sec('c2')) c3Disari(); } }),
    { id: 'kuleGir3', p: () => N.kuleKapi, r: 2.0, tus: 'E', yazi: 'Kuleye gir', aktif: () => G.adim === 'c3_kule', yap: () => c3KuleyeGir() },
    { id: 'merdivenCik3', p: () => kn('merdivenAlt'), r: 1.5, tus: 'E', yazi: 'Merdivenden çık', aktif: () => G.adim === 'c3_zemin', yap: () => c3MerdivenCik() },
    { id: 'perdeIp', p: () => ipYeri().yer, r: 1.3, tus: 'E', yazi: 'Perdenin ipini tut, işaret ver', aktif: () => G.adim === 'c2' && (c2Izin('c_liman') || c2Izin('c_don')), yap: () => perdeBasla() },
    secIstem({ id: 'vana', sahne: 'c2', to: 'c_karanlik', p: () => kn('vana'), r: 1.3, tus: 'F', yap: () => vanaKapat() }),
    secIstem({ id: 'saklaDolap', sahne: 'c_liman', i: 0, kisi: true, p: () => kisiPos(KISI.nermin, ICN.nerminYer), r: 1.8, tus: 'E', yap: () => limanSec(0) }),
    secIstem({ id: 'teslimEt', sahne: 'c_liman', i: 1, global: true, tus: 'F', yap: () => limanSec(1) }),
    secIstem({ id: 'halatAl', sahne: 'c_karanlik', i: 0, p: () => kn('merdivenUst'), r: 1.2, tus: 'E', yap: () => karanlikSec(0) }),
    secIstem({ id: 'kuledeKal', sahne: 'c_karanlik', i: 1, global: true, tus: 'F', yap: () => karanlikSec(1) }),
    { id: 'halatAt3', p: () => batiNokta('batiKayalar'), r: 2.0, tus: 'E', yazi: 'Halatı at', aktif: () => G.adim === 'kurtarma', yap: () => kurtarmaHalat() },
    { id: 'kayigaBin', p: () => batiNokta('batiKoy'), r: 2.6, tus: 'E', yazi: 'Kayığa bin', aktif: () => G.adim === 'kacis', yap: () => kacisVaris() }
  ];
  // kitabın seçeneğinden istem: o.sahne (adım = sahne kimliği), o.to ya da o.i; yazı/koyu/görünürlük kitaptan
  function secIstem(o) {
    const bul = () => { const id = typeof o.sahne === 'function' ? o.sahne() : o.sahne; if (G.adim !== id || !SC[id]) return null; return H.secenekler(id).find(x => o.to != null ? H.hedefi(x.c) === o.to || x.c.to === o.to : x.i === o.i) || null; };
    const r = Object.assign({}, o, { aktif: () => !!bul() });
    Object.defineProperty(r, 'yazi', { get: () => { const x = bul(); return x ? x.c.t : ''; } });
    Object.defineProperty(r, 'koyu', { get: () => { const x = bul(); return !!(x && x.c.dark); } });
    return r;
  }
  function kisiPos(k, yedek) { return k && k.root.visible ? { x: k.root.position.x, y: k.root.position.y, z: k.root.position.z } : yedek; }
  let istemler = [], istemAnahtar = '';
  function istemBul() {
    if (G.kilit || PNL.acik || G.mini || !G.basladi) return [];
    let enk = 1e9; const adaylar = [];
    for (const it of ETK) {
      if (it.global || !it.aktif()) continue;
      const p = it.p(), d = Math.hypot(p.x - P.x, p.z - P.z);
      if (d <= it.r && Math.abs((p.y || P.y) - P.y) < 2.2) { adaylar.push({ it, d }); enk = Math.min(enk, d); }
    }
    // aynı tuşa iki eylem düşmesin: her tuş için en yakını (ikincil eylemler — harita — geride kalır)
    const tuslu = {};
    adaylar.filter(a => a.d <= enk + 0.6).forEach(a => {
      const puan = a.d + (a.it.ikincil ? 0.8 : 0);
      if (!tuslu[a.it.tus] || puan < tuslu[a.it.tus].puan) tuslu[a.it.tus] = { it: a.it, puan };
    });
    const sonuc = Object.keys(tuslu).sort().map(k => tuslu[k].it);
    for (const it of ETK) if (it.global && it.aktif()) sonuc.push(it);
    return sonuc;
  }
  function istemCiz() {
    const anahtar = istemler.map(i => i.id).join(',');
    if (anahtar === istemAnahtar) return;
    istemAnahtar = anahtar;
    const kutu = $('istem'); kutu.innerHTML = '';
    istemler.forEach(it => {
      const b = el('button', 'chip'); b.type = 'button';
      b.appendChild(el('kbd', '', it.tus)); b.append(it.yazi);
      b.addEventListener('click', () => { if (!kilitli()) etkiles(it.tus); });
      kutu.appendChild(b);
    });
    istemYeri();
  }
  // oyun anı kutusu açıksa istem çiplerini onun üstüne al
  function istemYeri() {
    const k = $('istem');
    if (OA.classList.contains('gizli')) { k.style.bottom = ''; return; }
    const r = OA.getBoundingClientRect();
    k.style.bottom = Math.round(innerHeight - r.top + 10) + 'px';
  }
  function etkiles(t) {
    if (G.kilit || PNL.acik || G.mini || G.duraklat) return false;
    const it = istemBul().find(i => i.tus === t);
    if (!it) return false;
    it.yap(); return true;
  }

  // Parlayan işaretler
  const isaretDoku = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.25, 'rgba(255,210,122,.75)'); gr.addColorStop(1, 'rgba(255,210,122,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  function isaretYap() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: isaretDoku, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    s.visible = false; scene.add(s); return s;
  }
  const ISARET = [
    { p: () => N.defter, aktif: () => G.sahne === 'a1' && !H.has('GEC'), s: isaretYap(), yuk: 1.5 },
    { p: () => N.iskeleBasi, aktif: () => G.sahne === 'a1', s: isaretYap(), yuk: 1.4 },
    { p: () => N.baba, aktif: () => G.sahne === 'a2' && !G.mini, s: isaretYap(), yuk: 1.2 },
    { p: () => N.inisUst, aktif: () => G.sahne === 'a2' && !G.mini, s: isaretYap(), yuk: 0.9 },
    { p: () => N.siyahKayaKenar, aktif: () => G.sahne === 'a3' && G.dalgaOyunu, s: isaretYap(), yuk: 1.0 },
    { p: () => ({ x: N.halil.x, y: halil ? halil.root.position.y : 0, z: N.halil.z }), aktif: () => G.sahne === 'a1' && !PNL.acik, s: isaretYap(), yuk: 2.0, soluk: true },
    { p: () => N.kuleKapi, aktif: () => G.adim === 'b1_kule', s: isaretYap(), yuk: 2.3 },
    { p: () => N.kuleKapi, aktif: () => G.adim === 'c3_kule', s: isaretYap(), yuk: 2.3 },
    { p: () => kosuHedef('kacis'), aktif: () => G.adim === 'kacis', s: isaretYap(), yuk: 2.0 },
    { p: () => kosuHedef('kurtarma'), aktif: () => G.adim === 'kurtarma', s: isaretYap(), yuk: 2.0 }
  ];
  const isaretHavuz = [];
  function isaretAdim() {
    // lojman: etkin etkileşimlerin üstünde (aynı noktadakiler tek işaret)
    let n = 0;
    if (icModu && G.basladi && !PNL.acik && !G.kilit) {
      const gorulen = [];
      for (const it of ETK) {
        if (it.global || !it.aktif()) continue;
        const p0 = it.p(); if (!p0) continue; const p = nesne(p0);
        if (gorulen.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 0.3)) continue;
        gorulen.push(p);
        const m = isaretHavuz[n] || (isaretHavuz[n] = isaretYap()); n++;
        m.visible = true;
        m.position.set(p.x, (it.kisi ? 2.05 : Math.max(1.25, (p.y || 0) + 0.55)) + Math.sin(T * 2.2) * 0.05, p.z);
        const k = 0.32 * (1 + Math.sin(T * 3) * 0.12); m.scale.set(k, k, k); m.material.opacity = 0.85;
      }
    }
    for (let i = n; i < isaretHavuz.length; i++) isaretHavuz[i].visible = false;
    for (const m of ISARET) {
      const on = G.basladi && !icModu && !PNL.acik && !G.kilit && m.aktif();
      m.s.visible = on; if (!on) continue;
      const p = m.p(); m.s.position.set(p.x, (p.y || 0) + m.yuk + Math.sin(T * 2.2) * 0.08, p.z);
      const d = camera.position.distanceTo(m.s.position);
      const k = (0.45 + d * 0.022) * (1 + Math.sin(T * 3) * 0.12);
      m.s.scale.set(k, k, k);
      m.s.material.opacity = m.soluk ? 0.45 : 0.9;
    }
  }

  /* ================= ARAYÜZ ================= */
  function toast(t) {
    const e = $('toast'); e.textContent = t; e.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('show'), 3400);
  }
  function notlariCiz() {
    const ul = $('notesList'); ul.innerHTML = '';
    if (!H.S.notes.length) ul.appendChild(el('li', 'empty', 'Henüz bir şey yazmadın.'));
    H.S.notes.forEach(n => ul.appendChild(el('li', '', n)));
  }
  H.dinleyici.not = () => { notlariCiz(); };
  H.dinleyici.iliski = (who, n, msg) => { if (msg) toast(msg); };
  H.dinleyici.toast = t => toast(t);
  $('notesBtn').addEventListener('click', () => $('notes').classList.toggle('open'));
  $('pauseBtn').addEventListener('click', () => duraklat(true));
  function ledger(sc) {
    const l = $('ledgerText'); l.innerHTML = '';
    const saat = typeof sc.time === 'function' ? sc.time(H.S) : sc.time;
    l.append(`Saat ${saat.replace(':', '.')} · Rüzgâr ${sc.wind} bofor`, el('br'), `Barometre ${sc.baro} mmHg`);
    G.ruzgar = sc.wind;
    try { dunya.ruzgar = sc.wind; } catch (e) {}
  }
  function hedef(yazi, alt) {
    const e = $('hedef'); e.innerHTML = '';
    if (!yazi) { e.classList.remove('show'); return; }
    e.append(yazi); if (alt) e.appendChild(el('small', '', alt)); e.classList.add('show');
  }
  function ipucuGuncelle() {
    $('ipucu').textContent = (!dokunmatik && G.basladi && !kilitli() && !PNL.acik && !G.duraklat) ? 'Etrafına bakmak için ekrana tıkla (ya da sürükle).' : '';
  }
  let _serbest = null;
  function serbestSinif() {
    const v = !!(G.basladi && !PNL.acik && !G.duraklat && !(G.kilit && !G.mini));
    if (v !== _serbest) { _serbest = v; document.body.classList.toggle('serbest', v); }
  }

  /* ---- hikâye paneli ---- */
  const PNL = { acik: false, ogeler: [], gosterilen: 0, zam: null, kapaninca: null, devam: true };
  function panelAc(o) {
    const panel = $('panel');
    if (!o.kagit) cakismaDenetle(G.sahne + (o.baslik ? ':' + o.baslik : ''));   // ROTUS5 #7: her sahne/parça başında
    zamDurdur();
    panel.classList.toggle('kagit', !!o.kagit);
    // sahnelenmiş an önce görünsün: panel ≈0.6 sn gecikmeyle kayar, metin ondan sonra belirir
    const gecik = !o.kagit && G.basladi;
    panel.classList.toggle('gecik', gecik);
    panel.classList.remove('hide'); $('hideBtn').textContent = 'Sahneyi gör ▾';
    $('time').textContent = o.zaman || '';
    $('title').textContent = o.baslik || '';
    const box = $('text'); box.innerHTML = '';
    PNL.ogeler = [];
    if (o.tur) { const k = el('div', 'kind', o.tur.toLocaleUpperCase('tr')); box.appendChild(k); PNL.ogeler.push(k); }
    o.metin.forEach(p => { const e = typeof p === 'string' ? el('p', '', p) : el('div', 'q', p.q); box.appendChild(e); PNL.ogeler.push(e); });
    const ch = $('choices'); ch.innerHTML = '';
    if (o.alt) o.alt(ch);
    PNL.gosterilen = 0; PNL.kapaninca = o.kapaninca || null; PNL.devam = o.devam !== false; PNL.secim = null;
    $('panelAlt').classList.toggle('gizli', !PNL.devam);
    $('devamBtn').textContent = o.devamYazi || 'Devam ▸';
    $('panelIpucu').textContent = dokunmatik ? '' : (o.kagit ? 'E ya da tıkla — defteri kapat' : 'E / Enter ya da tıkla — devam');
    const goster = () => {
      if (PNL.gosterilen < PNL.ogeler.length) PNL.ogeler[PNL.gosterilen++].classList.add('in');
      else { zamDurdur(); secimGoster(); }
    };
    const ilk = setTimeout(() => { if (PNL.zam === zamId) { goster(); PNL.zam = setInterval(goster, 420); } }, gecik ? 950 : 200);
    const zamId = PNL.zam = { ilk };
    panel.scrollTop = 0;
    panel.classList.add('acik');
    PNL.acik = true;
    $('istem').innerHTML = ''; istemAnahtar = '';
    $('notes').classList.remove('open');
    if (o.kilitBirak) kilitBirak();
    serbestSinif(); ipucuGuncelle();
  }
  function zamDurdur() { if (PNL.zam && PNL.zam.ilk) clearTimeout(PNL.zam.ilk); else clearInterval(PNL.zam); PNL.zam = null; }
  function hepsiniGoster() { zamDurdur(); PNL.ogeler.forEach(e => e.classList.add('in')); PNL.gosterilen = PNL.ogeler.length; secimGoster(); }
  // seçim kartı / son kart metnin altında kalmasın: metin bitince görünür yere kaydır
  function secimGoster() {
    const ch = $('choices'); if (!ch.firstChild || !PNL.secim) return;
    const panel = $('panel');
    setTimeout(() => { try { panel.scrollTo({ top: panel.scrollHeight, behavior: 'smooth' }); } catch (e) { panel.scrollTop = panel.scrollHeight; } }, 250);
  }
  function panelDevam() {
    if (!PNL.acik || G.duraklat) return;
    if (PNL.gosterilen < PNL.ogeler.length) { hepsiniGoster(); return; }
    if (!PNL.devam) return;
    panelKapat();
  }
  function panelKapat() {
    zamDurdur(); PNL.secim = null;
    $('panel').classList.remove('acik');
    PNL.acik = false;
    const f = PNL.kapaninca; PNL.kapaninca = null;
    serbestSinif(); ipucuGuncelle();
    if (f) f();
  }
  const sonPanelAcik = () => PNL.acik && !PNL.devam;
  $('devamBtn').addEventListener('click', () => { panelDevam(); if (!PNL.acik && G.basladi) kilitIste(); });
  $('hideBtn').addEventListener('click', () => {
    const p = $('panel'); p.classList.toggle('hide');
    $('hideBtn').textContent = p.classList.contains('hide') ? 'Metni göster ▴' : 'Sahneyi gör ▾';
  });

  // ROTUS5 #7: her sahne başında (panel açılışı) iç içe karakter denetimi — testler __fener.cakismaKayit() ile okur
  const CAKISMA_KAYIT = [];
  function cakismaDenetle(id) {
    try {
      const c = cakismalar().filter(x => ![x[0], x[1]].some(ad => { const k = ad === 'bekci' ? bekci : ad === 'halil' ? halil : KISI[ad]; return k && YURUYEN.has(k); }));
      if (c.length) { CAKISMA_KAYIT.push({ id, T: +T.toFixed(2), c, adim: G.adim, talked: (H.S.talked || []).slice() }); if (CAKISMA_KAYIT.length > 40) CAKISMA_KAYIT.shift(); }
    } catch (e) {}
  }
  function sahnePaneli(id, kapaninca, ek) {
    const sc = SC[id];
    ledger(sc);
    // metin bir kez üretilir: 2. Perde'nin metin işlevleri bayrak koyar (B4_SEEN, KORUNDU_SHOWN, outShown)
    const o = Object.assign({ zaman: H.zaman(id).replace(':', '.'), baslik: sc.title, kapaninca }, ek || {});
    if (!o.metin) o.metin = H.metin(id);
    if (ek && ek.alt) { /* çağıran içerik verdi (seçim kartı) */ }
    else if (sc.actEnd && sc.act === 2) {
      o.tur = "İkinci Perde'nin sonu"; o.devam = false; o.kilitBirak = true;
      durumKaydet(KAYIT3);
      o.alt = ch => {
        const d = el('div', 'end');
        d.appendChild(el('h3', '', 'GECE DEVAM EDİYOR'));
        d.appendChild(el('p', '', 'Sırada Üçüncü Perde: Fırtınanın Zirvesi. Perde, telsiz ve gece yarısı kayalara yaklaşan Mehtap.'));
        d.appendChild(el('div', 'son', 'İKİNCİ PERDE'));
        if (sc.next && sc.next.to === 'c1') {
          const n3 = el('button', 'big', sc.next.t); n3.type = 'button'; n3.id = 'perde3Btn'; n3.style.marginRight = '10px';
          n3.addEventListener('click', () => perde3Gecis()); d.appendChild(n3);
        }
        const b = el('button', 'big', 'Baştan başla'); b.type = 'button'; b.id = 'bastanBtn'; b.addEventListener('click', bastan);
        if (sc.next && sc.next.to === 'c1') { b.className = 'ikinciBtn'; b.style.cssText = 'min-height:52px;padding:0 20px;border-radius:10px;border:1px solid var(--line);background:none;font:600 18px "Cormorant Garamond",serif;margin-top:8px'; }
        d.appendChild(b); ch.appendChild(d);
      };
    } else if (sc.actEnd) {
      o.tur = "Birinci Perde'nin sonu"; o.devam = false; o.kilitBirak = true;
      if (id === 'act1_end') durumKaydet(KAYIT2);
      o.alt = ch => {
        const d = el('div', 'end');
        d.appendChild(el('h3', '', 'GECE DEVAM EDİYOR'));
        d.appendChild(el('p', '', 'Sırada İkinci Perde: Sırlar. Kurma ağırlığı, Rıza\'nın mektubu ve gece yarısı geçecek Mehtap.'));
        d.appendChild(el('div', 'son', 'BİRİNCİ PERDE'));
        if (sc.next && sc.next.to === 'b1') {
          const n2 = el('button', 'big', sc.next.t); n2.type = 'button'; n2.id = 'perde2Btn'; n2.style.marginRight = '10px';
          n2.addEventListener('click', () => perde2Gecis()); d.appendChild(n2);
        }
        const b = el('button', 'big', 'Baştan başla'); b.type = 'button'; b.id = 'bastanBtn'; b.addEventListener('click', bastan);
        if (sc.next && sc.next.to === 'b1') { b.className = 'ikinciBtn'; b.style.cssText = 'min-height:52px;padding:0 20px;border-radius:10px;border:1px solid var(--line);background:none;font:600 18px "Cormorant Garamond",serif;margin-top:8px'; }
        d.appendChild(b); ch.appendChild(d);
      };
    } else if (sc.end) {
      o.tur = sc.end.kind; o.devam = false; o.kilitBirak = true;
      sonKaydet(sc.end.id);   // kitabın son kimliği (dalga, teslim …) — sonlar listesi
      o.alt = ch => {
        const d = el('div', 'end');
        d.appendChild(el('h3', '', 'SABAH')); d.appendChild(el('p', '', typeof sc.sabah === 'function' ? sc.sabah(H.S) : sc.sabah));
        d.appendChild(el('h3', '', 'KİMİN BAŞINA NE GELDİ'));
        const ul = el('ul'); (typeof sc.akibet === 'function' ? sc.akibet(H.S) : sc.akibet).forEach(([w, t]) => { const li = el('li'); li.appendChild(el('b', '', w + '. ')); li.append(t); ul.appendChild(li); });
        d.appendChild(ul);
        d.appendChild(el('h3', '', 'BİR YIL SONRA')); d.appendChild(el('p', '', typeof sc.yil === 'function' ? sc.yil(H.S) : sc.yil));
        d.appendChild(el('div', 'son', 'SON'));
        const b = el('button', 'big', 'Baştan başla'); b.type = 'button'; b.id = 'bastanBtn'; b.addEventListener('click', bastan);
        d.appendChild(b); ch.appendChild(d);
      };
    } else if (sc.demoEnd || (id === 'a4' && !ic && !(ek && ek.alt))) {
      o.devam = false; o.kilitBirak = true;
      o.alt = ch => {
        const d = el('div', 'mini');
        d.appendChild(el('p', '', M.demoSon));
        const b = el('button', 'big', 'Baştan başla'); b.type = 'button'; b.id = 'bastanBtn'; b.addEventListener('click', bastan);
        d.appendChild(b); ch.appendChild(d);
      };
    }
    panelAc(o);
  }

  /* ---- oyun anı kutusu (halat / dalga) ---- */
  const OA = $('oyunAni');
  function oyunAniGizle() { OA.classList.add('gizli'); OA.innerHTML = ''; istemYeri(); }

  /* ================= SES ================= */
  let AC = null, master, muffle, rainG, windG, surfG, firtina, firtinaF, sesAcik = true;
  function sesBaslat() {
    if (AC) { try { AC.resume(); } catch (e) {} return; }
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = .9;
      muffle = AC.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000;
      master.connect(muffle); muffle.connect(AC.destination);
      const len = AC.sampleRate * 3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const brown = AC.createBuffer(1, len, AC.sampleRate), b = brown.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
      // fırtına veriyolu: içeride boğuklaşır
      firtina = AC.createGain(); firtina.gain.value = 1;
      firtinaF = AC.createBiquadFilter(); firtinaF.type = 'lowpass'; firtinaF.frequency.value = 18000;
      firtina.connect(firtinaF); firtinaF.connect(master);
      const chain = (buffer, type, freq, gain) => {
        const src = AC.createBufferSource(); src.buffer = buffer; src.loop = true;
        const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq;
        const g = AC.createGain(); g.gain.value = gain;
        src.connect(f); f.connect(g); g.connect(firtina); src.start(); return g;
      };
      rainG = chain(buf, 'highpass', 1400, .05);
      windG = chain(brown, 'lowpass', 500, .25);
      surfG = chain(buf, 'lowpass', 600, .05);
      AC.noise = buf;
    } catch (e) { AC = null; }
  }
  function rumble(delay, gain, len, freq) {
    if (!AC || !sesAcik) return;
    try {
      const src = AC.createBufferSource(); src.buffer = AC.noise;
      const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 160;
      const g = AC.createGain(), t = AC.currentTime + delay;
      g.gain.setValueAtTime(0, AC.currentTime); g.gain.linearRampToValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
      src.connect(f); f.connect(g); g.connect(master); src.start(); src.stop(t + len + .2);
    } catch (e) {}
  }
  function ayakSesi(tahta, kos) {
    if (!AC || !sesAcik) return;
    try {
      const src = AC.createBufferSource(); src.buffer = AC.noise;
      const off = Math.random() * 2;
      const f = AC.createBiquadFilter();
      if (tahta) { f.type = 'bandpass'; f.frequency.value = 320 + Math.random() * 80; f.Q.value = 2.2; }
      else { f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 500; f.Q.value = 0.9; }
      const g = AC.createGain(), t = AC.currentTime, len = tahta ? 0.13 : 0.08, v = (tahta ? 0.9 : 0.32) * (kos ? 1.25 : 1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(.001, t + len);
      src.connect(f); f.connect(g); g.connect(master); src.start(t, off, len + 0.05);
    } catch (e) {}
  }
  function sesDegistir() {
    sesAcik = !sesAcik; $('soundBtn').textContent = sesAcik ? 'Ses: açık' : 'Ses: kapalı';
    if (AC) master.gain.value = sesAcik ? .9 : 0;
  }
  $('soundBtn').addEventListener('click', sesDegistir);
  function citirti() {
    try {
      const src = AC.createBufferSource(); src.buffer = AC.noise;
      const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800 + Math.random() * 2500;
      const g = AC.createGain(), t = AC.currentTime, v = 0.04 + Math.random() * 0.12, len = 0.015 + Math.random() * 0.04;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len);
      src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 2, len + 0.02);
    } catch (e) {}
  }
  function sesAdim(dt) {
    if (!AC || !sesAcik) return;
    try {
      const lambaOdasi = SET === 'kule' && kule && kule.kat === 'lamba';
      firtinaF.frequency.value = lambaOdasi ? 900 : icModu ? 420 : 18000; firtina.gain.value = lambaOdasi ? 0.8 : icModu ? 0.6 : 1;
      if (SET === 'ic' && Math.random() < (dt || 0) * 7) citirti();
      kuleSesAdim(dt, lambaOdasi);
    } catch (e) {}
    const w = dalgaDurum();
    const yakin = clamp(1 - Math.hypot(P.x - N.siyahKaya.x, P.z - N.siyahKaya.z) / 35, 0, 1);
    try {
      windG.gain.value = .12 + G.ruzgar * .025 + Math.sin(T * .7) * .05 + (!icModu && G.ruzgar >= 10 ? (G.ruzgar - 9) * .06 * (1 + Math.sin(T * 1.9) * .5) : 0);
      surfG.gain.value = icModu ? .03 : .04 + w.h * (.04 + yakin * .16) + G.su * .3;
      rainG.gain.value = (PNL.acik ? .04 : .05 + G.ruzgar * .002) * (!icModu && G.ruzgar >= 10 ? 1.8 : 1);
      muffle.frequency.value = G.su > 0.4 ? 500 : 18000;
    } catch (e) {}
  }

  /* ================= DÜNYA OLAYLARI ================= */
  dunya.olay = function (ad, veri) {
    if (ad === 'simsek') {
      if (SET === 'kule') { api(kule, 'simsek'); rumble(.6 + Math.random(), .75, 3, 120); }
      else if (icModu) { try { ic.simsek(); } catch (e) {} rumble(.6 + Math.random(), .6, 3, 110); }
      else rumble(.6 + Math.random(), .9, 3, 160);
    }
    else if (ad === 'dalga' && !icModu) {
      const k = veri && veri.k != null ? veri.k : 0, a = AMP[k] || .5;
      const yakin = clamp(1 - Math.hypot(P.x - N.siyahKaya.x, P.z - N.siyahKaya.z) / 30, 0, 1);
      rumble(0, (.15 + a * .25) * (.3 + yakin), 1.6 + a, 300 + a * 150);
      if (G.sahne === 'a3' && yakin > 0.6) G.sars = Math.max(G.sars, a * 0.08);
    } else if (ad === 'devDalgaVurdu') { if (G.kotu && !G.kotu.vurdu) kotuVurdu(); }
    else if (ad === 'gemiCarpti') { if (G.perde3 && P3.gemi === 'kayalarda') gemiCarpti(); }
  };

  /* ================= HİKÂYE AKIŞI ================= */
  function oyunuBaslat() {
    if (G.basladi || !karakterHazir) return;
    sesBaslat();
    kilitIste();
    G.basladi = true; G.kilit = true;
    $('cover').classList.add('gone');
    setTimeout(() => { $('cover').style.display = 'none'; }, 1100); // bulanık kapak katmanını tamamen kaldır
    $('actcard').classList.add('show');
    G.sahne = 'a1'; T = Math.max(T, 0);
    oyuncuyuYerlestir();
    ledger(SC.a1);
    setTimeout(() => {
      $('actcard').classList.remove('show');
      document.body.classList.add('on');
      notlariCiz();
      a1Basla();
    }, 2600);
  }
  $('startBtn').addEventListener('click', oyunuBaslat);

  function a1Basla() {
    G.sahne = 'a1'; G.kilit = false;
    halilSuya('elSalla');
    sahnePaneli('a1', () => { adimAyarla('a1'); hedef('İskelenin dibinde biri var.', 'Rıza\'nın kuralı: Denizde ne görürsen, önce yaz.'); });
  }
  function defterYaz() {
    H.sec('a1', 1);
    toast('Not defterine eklendi.');
    panelAc({
      kagit: true, zaman: SC.a1.time.replace(':', '.'), baslik: 'Kayıt defteri', metin: M.defterSayfa,
      devamYazi: 'Defteri kapat ▸',
      kapaninca: () => hedef('İskelenin dibinde biri var.', 'Merdivenlerden iskeleye in.')
    });
  }
  function a2Basla() {
    if (G.sahne !== 'a1') return;
    G.sahne = 'a2';
    halilSuya('suda');
    hedef('');
    sahnePaneli('a2', () => adimAyarla('a2'));
  }
  /* ---- halat ---- */
  function halatBasla(h3) {
    G.mini = { tip: 'halat', t: 0, x: .5, mesgul: false, h3: h3 && h3.k ? h3 : null };
    P.vx = P.vz = 0; animAyarla('dur');
    P.yon = yuz(G.mini.h3 ? G.mini.h3.nokta : N.halil); if (bekci) bekci.root.rotation.y = P.yon;
    K.yaw = P.yon + Math.PI + 0.35; K.pitch = Math.max(K.pitch, 0.38); // bekçinin omzunun üstünden Halil'e
    OA.innerHTML = '';
    OA.appendChild(el('p', '', M.halatYonerge));
    const m = el('div', 'meter'); m.appendChild(el('div', 'zone')); const nd = el('div', 'needle'); m.appendChild(nd); OA.appendChild(m);
    const msg = el('div', 'msg', ''); OA.appendChild(msg);
    const satir = el('div', 'satir');
    const b = el('button', 'big', 'At!'); b.type = 'button'; b.addEventListener('click', halatAt);
    const v = el('button', 'ikinci', 'Vazgeç'); v.type = 'button'; v.addEventListener('click', halatVazgec);
    satir.appendChild(b); satir.appendChild(v); OA.appendChild(satir);
    if (!dokunmatik) OA.firstChild.appendChild(el('span', 'small', ' (E / Boşluk / tıkla — at · Q — vazgeç)'));
    OA.classList.remove('gizli');
    G.mini.nd = nd; G.mini.msg = msg;
    hedef(''); serbestSinif();
  }
  function halatVazgec() {
    if (!G.mini || G.mini.mesgul) return;
    const h3 = G.mini.h3;
    G.mini = null; oyunAniGizle(); ipRemove();
    if (h3) { hedef(h3.vazgec || ''); adimAyarla(G.adim || 'kurtarma'); if (P3.yuzucu) { P3.yuzucu.k.root.visible = false; P3.yuzucu = null; } G.kilit = false; serbestSinif(); return; }
    hedef('Halatı babadan at ya da düz kayaya in.'); serbestSinif();
  }
  function halatAt() {
    const m = G.mini; if (!m || m.tip !== 'halat' || m.mesgul) return;
    const x = m.x, ok = x >= .38 && x <= .64;
    m.mesgul = true;
    let birakti = false;
    const birak = () => { if (birakti) return; birakti = true; ipFirlat(ok, x < .38 ? .45 : .7, m.h3); };
    zorlaDurum(bekci, 'at', { onBirak: birak });
    zamanla(0.6, birak); // karakter onBirak çağırmazsa yedek
    if (ok && m.h3) {
      zamanla(0.6 + 0.75, () => { if (m.msg) m.msg.textContent = m.h3.tamam || ''; zorlaDurum(m.h3.k, 'tutun', { hedef: bekci ? bekci.el('R') : null }); });
      zamanla(2.7, () => { if (G.mini === m) m.h3.basari(); });
    } else if (ok) {
      zamanla(0.6 + 0.75, () => { if (m.msg) m.msg.textContent = M.halatTamam; zorlaDurum(halil, 'tutun', { hedef: bekci ? bekci.el('R') : null }); });
      zamanla(2.7, () => { a4Gecis(); });
    } else {
      zamanla(0.6 + 0.75, () => { if (m.msg) m.msg.textContent = M.halatSuda; rumble(0, .35, .7, 1400); });
      zamanla(2.6, () => { ipRemove(); if (G.mini === m) { m.mesgul = false; m.sabit = null; m.msg.textContent = ''; zorlaDurum(bekci, 'dur'); } });
    }
  }
  // Halat: yerinde güncellenen ince tüp (GC'siz)
  const IP_N = 26, IP_R = 6;
  let ip = null;
  function ipKur() {
    const pos = new Float32Array(IP_N * IP_R * 3), idx = [];
    for (let i = 0; i < IP_N - 1; i++) for (let j = 0; j < IP_R; j++) {
      const a = i * IP_R + j, b = i * IP_R + (j + 1) % IP_R, c = a + IP_R, d = b + IP_R;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc9a56e, emissive: 0x2a1e0e, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; scene.add(mesh);
    return { mesh, g, pos, pts: Array.from({ length: IP_N }, () => new THREE.Vector3()) };
  }
  const _ipA = new THREE.Vector3(), _ipB = new THREE.Vector3(), _t = new THREE.Vector3(), _n1 = new THREE.Vector3(), _n2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function ipFirlat(ok, oran, h3) { if (!ip) ip = ipKur(); ip.mesh.visible = true; ip.durum = { t: 0, ok, oran, h3: h3 || null }; }
  function ipRemove() { if (ip) { ip.mesh.visible = false; ip.durum = null; } }
  function ipAdim(dt) {
    if (!ip || !ip.durum || !bekci) return;
    const s = ip.durum; s.t = Math.min(1, s.t + dt / 0.75);
    _ipA.copy(bekci.el('R'));
    const ipK = s.h3 ? s.h3.k : halil, ipN = s.h3 ? s.h3.nokta : N.halil;
    if (s.ok && ipK) { _ipB.copy(ipK.el('L')).add(ipK.el('R')).multiplyScalar(0.5); }
    else {
      _ipB.set(lerp(_ipA.x, ipN.x, s.oran), 0, lerp(_ipA.z, ipN.z, s.oran));
      _ipB.y = denizY(_ipB.x, _ipB.z) - 0.05;
    }
    const e = 1 - Math.pow(1 - s.t, 3);
    for (let i = 0; i < IP_N; i++) {
      const u = i / (IP_N - 1), p = ip.pts[i];
      p.set(lerp(_ipA.x, lerp(_ipA.x, _ipB.x, e), u), lerp(_ipA.y, lerp(_ipA.y, _ipB.y, e), u), lerp(_ipA.z, lerp(_ipA.z, _ipB.z, e), u));
      const kavis = Math.sin(Math.PI * u);
      p.y += s.t < 1 ? kavis * 1.6 * (1 - s.t) : -kavis * 0.45;
      const dy = denizY(p.x, p.z) - 0.04; if (p.y < dy && zemin(p.x, p.z) == null) p.y = dy;
    }
    for (let i = 0; i < IP_N; i++) {
      const p = ip.pts[i], a = ip.pts[Math.max(0, i - 1)], b = ip.pts[Math.min(IP_N - 1, i + 1)];
      _t.subVectors(b, a).normalize();
      _n1.crossVectors(_t, _up); if (_n1.lengthSq() < 1e-6) _n1.set(1, 0, 0); _n1.normalize();
      _n2.crossVectors(_t, _n1).normalize();
      for (let j = 0; j < IP_R; j++) {
        const a2 = j / IP_R * Math.PI * 2, c = Math.cos(a2) * 0.035, sn = Math.sin(a2) * 0.035, o = (i * IP_R + j) * 3;
        ip.pos[o] = p.x + _n1.x * c + _n2.x * sn; ip.pos[o + 1] = p.y + _n1.y * c + _n2.y * sn; ip.pos[o + 2] = p.z + _n1.z * c + _n2.z * sn;
      }
    }
    ip.g.attributes.position.needsUpdate = true; ip.g.computeVertexNormals();
    if (s.ok && s.t >= 1) s.oturdu = true;
  }
  /* ---- düz kayaya iniş ---- */
  // ROTUS5 #2 (oyun tarafı): dünya iskeleye demir bir merdiven koyduysa (dunya.noktalar.inisMerdiven = {ust, alt, yon,
  // normal, adim, basamaklar[]}) bekçi ona dönük, basamak basamak (≈0.28 m, her basamak bir ayak adımı) iner/çıkar.
  // Merdiven ≈55° eğik: eller basamak hizasındaki ayaktan 1 m ötede olduğundan gövde merdivene doğru eğilir (yerel X).
  function inisMerdivenYolu() {
    const m = N.inisMerdiven; if (!m || !m.ust || !m.alt) return null;
    let nx = m.normal ? m.normal.x : 0, nz = m.normal ? m.normal.z : 0; const nl = Math.hypot(nx, nz);
    const yon = m.yon != null && isFinite(m.yon) ? m.yon : Math.atan2(m.ust.x - m.alt.x, m.ust.z - m.alt.z);
    if (nl > 1e-3) { nx /= nl; nz /= nl; } else { nx = -Math.sin(yon); nz = -Math.cos(yon); } // dışa (merdivenden uzağa)
    let bs = Array.isArray(m.basamaklar) && m.basamaklar.length ? m.basamaklar.slice() : null;
    if (!bs) { // basamaklar verilmediyse adım aralığıyla üret
      const L = Math.hypot(m.alt.x - m.ust.x, m.alt.y - m.ust.y, m.alt.z - m.ust.z), n = Math.max(1, Math.round(L / (m.adim || 0.28)) - 1);
      bs = []; for (let i = 1; i <= n; i++) { const t = i / (n + 1); bs.push({ x: lerp(m.ust.x, m.alt.x, t), y: lerp(m.ust.y, m.alt.y, t), z: lerp(m.ust.z, m.alt.z, t) }); }
    }
    bs.sort((p, q) => q.y - p.y);
    const ustY = zemin(m.ust.x - nx * 0.28, m.ust.z - nz * 0.28), altY = zemin(m.alt.x + nx * 0.1, m.alt.z + nz * 0.1);
    const tut = [{ x: m.ust.x - nx * 0.28, y: ustY != null ? ustY : m.ust.y, z: m.ust.z - nz * 0.28, egim: 0 }];
    bs.forEach(b => tut.push({ x: b.x + nx * 0.05, y: b.y, z: b.z + nz * 0.05, egim: 0.38 }));
    tut.push({ x: m.alt.x + nx * 0.1, y: altY != null ? altY : m.alt.y, z: m.alt.z + nz * 0.1, egim: 0 });
    return { tut, yon, nx, nz };
  }
  // sahnelenmiş sabit çekimden oyuncu kamerasına: görülen yön korunur (yaw/pitch/mesafe o anki kameradan) → sıçrama yok
  // Kamera o an B'ye bakıyor ve C'de: yörünge pivotu B'den başlar (K.sabitP, K.sabitK = 1), yaw/pitch/mesafe C−B'den →
  // ilk karede görüntü birebir aynı; sonra pivot yumuşakça bekçinin başına kayar, yaw değişmez.
  function filmdenDon() {
    if (!K.film) return;
    const f = K.film, fb = typeof f.b === 'function' ? f.b() : f.b, c = camera.position;
    const B = new THREE.Vector3(fb.x, fb.y, fb.z), dx = c.x - B.x, dz = c.z - B.z, dy = c.y - B.y, yat = Math.hypot(dx, dz) || 1;
    K.film = null; K.filmP = null; K.kadraj = null; K.sabit = null;
    K.yaw = Math.atan2(dx, dz); K.pitch = clamp(Math.atan2(dy, yat), icModu ? -0.15 : -0.3, icModu ? 0.8 : 1.2);
    K.mesafe = clamp(Math.hypot(yat, dy), 0.6, 8);
    K.sabitP = B; K.sabitK = 1;
  }
  const MERDIVEN_ADIM = 0.34; // sn / basamak (tirman yürüyüşünün yarım çevrimi)
  function bekciEgim(v) { if (!bekci) return; const r = bekci.root.rotation; if (v) { if (r.order !== 'YXZ') r.order = 'YXZ'; r.x = v; } else r.x = 0; }
  function inisMerdivenle(yukari, bitince) {
    const y = inisMerdivenYolu(); if (!y) return false;
    const tut = yukari ? y.tut.slice().reverse() : y.tut, n = tut.length - 1;
    G.inisMerdiven = { yukari, t: 0 };
    // sabit, okunur çekim: merdivenin dış (deniz) yanında, biraz yukarıdan ve yandan; iskele kazıklarının içine girmez
    // (eskiden yörünge kamerası halat/dalga odağında ışını yok sayıp ≥3.2 m'de kalıyor, iskele ayağının içine giriyordu)
    const orta = { x: (tut[0].x + tut[n].x) / 2, y: (tut[0].y + tut[n].y) / 2, z: (tut[0].z + tut[n].z) / 2 };
    const yanX = -y.nz, yanZ = y.nx, yanS = (N.halil && ((N.halil.x - orta.x) * yanX + (N.halil.z - orta.z) * yanZ) > 0) ? -1 : 1;
    const kamP = { x: orta.x + y.nx * 3.1 + yanX * yanS * 1.7, y: Math.max(orta.y + 1.5, 2.4), z: orta.z + y.nz * 3.1 + yanZ * yanS * 1.7 };
    K.kadraj = null; K.film = { p: kamP, b: () => ({ x: P.x, y: P.y + 1.05, z: P.z }), merdiven: true }; K.filmP = null;
    const a = { x: P.x, y: P.y, z: P.z }, ilk = tut[0];
    const yon0 = P.yon, yonBak = y.yon;
    // 1) merdivenin başına yürü ve merdivene dön (sırtı denize)
    tween(0.4, k => { const e = k * k * (3 - 2 * k); P.x = lerp(a.x, ilk.x, e); P.z = lerp(a.z, ilk.z, e); P.y = lerp(a.y, ilk.y, e); P.yon = yon0 + aciFark(yon0, yonBak) * e; bekciYerle(); }, () => {
      zorlaDurum(bekci, 'tirman', { hiz: 1 / (2 * MERDIVEN_ADIM) });
      let son = -1;
      // 2) basamak basamak: her aralıkta yumuşak geçiş (ayak kalkar, iner), basamağa basınca metal tık
      tween(n * MERDIVEN_ADIM, k => {
        const f = Math.min(n - 1e-6, k * n), i = Math.floor(f), u = f - i, e = u * u * (3 - 2 * u);
        const p0 = tut[i], p1 = tut[i + 1];
        P.x = lerp(p0.x, p1.x, e) + y.nx * 0.05 * Math.sin(Math.PI * u); P.z = lerp(p0.z, p1.z, e) + y.nz * 0.05 * Math.sin(Math.PI * u);
        P.y = lerp(p0.y, p1.y, e); P.yon = yonBak; bekciYerle(); bekciEgim(lerp(p0.egim, p1.egim, e));
        G.inisMerdiven.t = k;
        if (i !== son) { if (son >= 0) { tikSesi(0.22); rumble(0, .05, .12, 500); } son = i; }
      }, () => {
        tikSesi(0.18); bekciEgim(0);
        const z = tut[n]; P.x = z.x; P.z = z.z; P.y = z.y;
        // 3) aşağıda: kayaya dön (yukarıda: iskeleye) — yön dönüşü yumuşak
        // aşağıda: merdivenin dibinden yana bir adım — kayanın ucundaki «Uzan» isteminden en az eski iniş noktası kadar uzak
        // (yoksa paneli E ile kapatırken ikinci E «Uzan»a düşüp oyuncuyu yanlış zamanda öldürebiliyordu)
        let son = { x: z.x, z: z.z };
        const kk = N.siyahKayaKenar;
        if (!yukari && kk && N.inisAlt) {
          const ister = Math.hypot(N.inisAlt.x - kk.x, N.inisAlt.z - kk.z);
          if (Math.hypot(z.x - kk.x, z.z - kk.z) < ister) {
            const yx = -y.nz, yz = y.nx, isaret = ((kk.x - z.x) * yx + (kk.z - z.z) * yz) > 0 ? -1 : 1;
            for (let d2 = 0.1; d2 <= 0.6001; d2 += 0.05) {
              const x = z.x + yx * isaret * d2, zz = z.z + yz * isaret * d2, h = zemin(x, zz);
              if (h != null && Math.abs(h - z.y) < 0.3 && Math.hypot(x - kk.x, zz - kk.z) >= ister) { son = { x, z: zz }; break; }
            }
          }
        }
        const hedefYon = yukari ? Math.atan2(-y.nx, -y.nz) : Math.atan2(N.duzKaya.x - son.x, N.duzKaya.z - son.z);
        zorlaDurum(bekci, son.x !== z.x || son.z !== z.z ? 'yuru' : 'dur');
        const y0 = P.yon;
        tween(0.35, k => { const e = k * k * (3 - 2 * k); P.yon = y0 + aciFark(y0, hedefYon) * e; P.x = lerp(z.x, son.x, e); P.z = lerp(z.z, son.z, e); const h = zemin(P.x, P.z); if (h != null) P.y = h; bekciYerle(); }, () => {
          zorlaDurum(bekci, 'dur');
          G.inisMerdiven = null; filmdenDon();
          if (bitince) bitince();
        });
      });
    });
    return true;
  }
  function kayayaIn() {
    G.kilit = true; hedef(''); P.vx = P.vz = 0;
    if (inisMerdivenle(false, () => { oyuncuKonum(P.x, P.z, P.yon); a3Basla(); })) return;
    const a = { x: P.x, y: P.y, z: P.z }, u = N.inisUst, b = N.inisAlt;
    P.yon = Math.atan2(b.x - u.x, b.z - u.z);
    tween(0.35, k => { P.x = lerp(a.x, u.x, k); P.z = lerp(a.z, u.z, k); P.y = lerp(a.y, u.y, k); bekciYerle(); }, () => {
      zorlaDurum(bekci, 'tirman', { hiz: 1 });
      tween(1.3, k => {
        P.x = lerp(u.x, b.x, k); P.z = lerp(u.z, b.z, k); P.y = lerp(u.y, b.y, k) + Math.sin(Math.PI * k) * 0.25; bekciYerle();
      }, () => {
        oyuncuKonum(b.x, b.z, P.yon); zorlaDurum(bekci, 'dur');
        a3Basla();
      });
    });
  }
  function bekciYerle() { if (bekci) { bekci.root.position.set(P.x, P.y, P.z); bekci.root.rotation.y = P.yon; } }
  function a3Basla() {
    G.sahne = 'a3'; G.kilit = false; G.adim = null;
    halilSuya('suda');
    sahnePaneli('a3', dalgaOyunuBasla);
  }
  let dalgaOnce = { k: 0, u: 0 };
  function dalgaOyunuBasla() {
    try { dalga && dalga.sifirla(); } catch (e) {}
    dalgaOnce = dalgaDurum();
    G.dalgaOyunu = true; G.eyledi = false;
    OA.innerHTML = '';
    OA.appendChild(el('p', '', M.dalgaYonerge));
    const dots = el('div', 'dots'); for (let i = 0; i < 7; i++) dots.appendChild(el('i', i === 6 ? 'seven' : '')); OA.appendChild(dots);
    const msg = el('div', 'msg', ''); OA.appendChild(msg);
    OA.classList.remove('gizli');
    G.dalgaHUD = { dots, msg };
    hedef(''); istemAnahtar = '-'; 
  }
  function dalgaAdim() {
    if (!G.dalgaOyunu) return;
    const w = dalgaDurum();
    const hud = G.dalgaHUD;
    if (hud) {
      [...hud.dots.children].forEach((d, i) => d.classList.toggle('lit', i <= w.k));
      let m = w.k === 6 ? (w.u < .55 ? M.dalgaUgultu : M.dalgaCekiliyor) : M.dalgaN(w.k + 1);
      if (G.durumSure > 0) m = G.durumYazi;
      if (hud.msg.textContent !== m) hud.msg.textContent = m;
    }
    // Bağışlayıcı itme: 7. dalganın tepesinde kayanın alçak ucundaysan geri savrulursun
    if (w.k === 6 && dalgaOnce.k === 6 && dalgaOnce.u < 0.5 && w.u >= 0.5 && !G.eyledi) {
      const kx = N.siyahKayaKenar.x, kz = N.siyahKayaKenar.z;
      if (Math.hypot(P.x - kx, P.z - kz) < 1.1) {
        let dx = N.duzKaya.x - N.siyahKaya.x, dz = N.duzKaya.z - N.siyahKaya.z; const l = Math.hypot(dx, dz) || 1;
        P.itX = dx / l * 3.2; P.itZ = dz / l * 3.2;
        G.sars = Math.max(G.sars, 0.35); G.serp = 1;
        G.durumYazi = 'Dalga seni geri itti! Geri çekilirken uzan.'; G.durumSure = 1.6;
      }
    }
    dalgaOnce = w;
  }
  function uzan() {
    const w = dalgaDurum();
    G.eyledi = true;
    if (w.k === 6 && w.u >= .55) kayaBasari();
    else kotuSon('uzan');
  }
  function kayaBasari() {
    G.dalgaOyunu = false; G.kilit = true; oyunAniGizle(); P.vx = P.vz = 0;
    H.sec('a3', 0);
    P.yon = yuz(N.halil); bekciYerle();
    zorlaDurum(bekci, 'egil', { hedef: halil ? halil.el('L') : null, kol: 'R' });
    zorlaDurum(halil, 'tutun', { hedef: bekci ? bekci.el('R') : null });
    const a = { x: N.halil.x, z: N.halil.z }, kx = N.siyahKayaKenar.x, kz = N.siyahKayaKenar.z;
    let dx = a.x - kx, dz = a.z - kz; const l = Math.hypot(dx, dz) || 1;
    const b = { x: kx + dx / l * 0.75, z: kz + dz / l * 0.75 };
    G.halilCek = { x: a.x, z: a.z };
    tween(1.4, k => { const e = k * k * (3 - 2 * k); G.halilCek.x = lerp(a.x, b.x, e); G.halilCek.z = lerp(a.z, b.z, e); });
    zamanla(2.3, a4Gecis);
  }
  /* ---- kötü son: yedinci dalga ---- */
  function kotuSon(nasil) {
    if (G.kotu) return;
    G.eyledi = true; G.dalgaOyunu = false; G.kilit = true; oyunAniGizle(); P.vx = P.vz = 0;
    G.kotu = { vurdu: false };
    P.yon = yuz(N.halil); bekciYerle();
    if (nasil === 'atla') {
      const s = N.siyahKaya, a = { x: P.x, y: P.y, z: P.z };
      let dx = a.x - s.x, dz = a.z - s.z; const l = Math.hypot(dx, dz) || 1;
      const b = { x: s.x + dx / l * 0.9, y: s.y, z: s.z + dz / l * 0.9 };
      zorlaDurum(bekci, 'tirman', { hiz: 1.5 });
      tween(0.6, k => { P.x = lerp(a.x, b.x, k); P.z = lerp(a.z, b.z, k); P.y = lerp(a.y, b.y, k) + Math.sin(Math.PI * k) * 0.7; bekciYerle(); },
        () => zorlaDurum(bekci, 'egil', { hedef: halil ? halil.el('L') : null, kol: 'R' }));
    } else zorlaDurum(bekci, 'egil', { hedef: halil ? halil.el('L') : null, kol: 'R' });
    let sure = 3;
    try { const s = dunya.devDalga(); if (s > 0 && isFinite(s)) sure = s; } catch (e) { console.warn(e); }
    G.kotu.sure = sure;
    rumble(.1, 1, 4.5, 110); rumble(.4, .5, 3, 900);
    G.sars = Math.max(G.sars, 0.15);
    zamanla(sure * 0.85, () => { if (G.kotu && !G.kotu.vurdu) kotuVurdu(); }); // dünya olayı gelmezse yedek
  }
  function kotuVurdu() {
    G.kotu.vurdu = true;
    zorlaDurum(bekci, 'duser');
    G.sars = 0.9; G.serp = 1;
    rumble(0, 1, 3.5, 140);
    zamanla(0.5, () => { G.suHedef = 1.15; });
    zamanla(Math.max(1.8, G.kotu.sure * 0.5), () => { G.sahne = 'e_dalga'; sahnePaneli('e_dalga'); });
  }
  /* ---- a4: lojman kapısı ---- */
  function a4Gecis() {
    if (G.sahne === 'a4') return;
    G.kilit = true;
    $('fade').classList.add('show');
    zamanla(1.15, () => {
      if (ic && halil) {
        iceGec();
        G.sahne = 'a4'; hedef('');
        $('fade').classList.remove('show');
        zamanla(0.8, icA4);
        return;
      }
      G.mini = null; oyunAniGizle(); ipRemove(); G.dalgaOyunu = false;
      const kp = N.lojmanKapi;
      oyuncuKonum(kp.x, kp.z + 1.3, 0.25);
      zorlaDurum(bekci, 'dur');
      const hp = yakinZemin(P.x + 1.0, P.z + 0.2, 3) || { x: P.x + 1, y: P.y, z: P.z };
      G.halilCek = null; G.halilKonum = hp;
      zorlaDurum(halil, 'ayakta');
      if (halil) { halil.root.position.set(hp.x, hp.y, hp.z); halil.root.rotation.y = -0.5; }
      K.yaw = 0.35; K.pitch = 0.16; K.mesafe = K.hedefMesafe = 4.6;
      G.sahne = 'a4';
      hedef('');
      $('fade').classList.remove('show');
      zamanla(0.8, () => sahnePaneli('a4'));
    });
  }
  function bastan() {
    $('fade').classList.add('show');
    PNL.acik && panelKapat();
    zamanla(0.9, () => {
      hepsiniTemizle();
      G.perde2 = false; G.tirman = null; K.mdP = null; K.bati = null; actKart(1, false); kuleSifirla(); perde3Sifirla(true); G.yedekFigur = G.yedekFigur;
      if (icModu) disaCik();
      G.halilKonum = null; if (halil) halil.root.visible = true;
      H.sifirla(); notlariCiz();
      G.mini = null; G.kotu = null; G.dalgaOyunu = false; G.eyledi = false; G.suHedef = 0; G.su = 0; G.sars = 0; G.halilCek = null; G.halilKonum = null;
      oyunAniGizle(); ipRemove();
      try { dalga && dalga.sifirla(); } catch (e) {}
      oyuncuyuYerlestir(); zorlaDurum(bekci, 'dur');
      G.sahne = 'a1';
      $('fade').classList.remove('show');
      zamanla(0.6, a1Basla);
    });
    kilitIste();
  }

  /* ================= İÇ MEKÂN: LOJMAN (a4 … act1_end) ================= */
  const KISI = {};   // nermin, can, sevket
  const YOL_KAYIT = []; // test: sahnelenmiş yürüyüşlerin örnekleri
  const IC_MESAFE = 3.0, IC_PITCH = 0.24, IC_TAVAN = 2.3; // tavan 2.6 m: kamera altında kalır
  const kisiListesi = () => [bekci, halil, KISI.nermin, KISI.can, KISI.sevket, KISI.ziya, KISI.adam1, KISI.adam2, KISI.genc].filter(Boolean);
  function dunyaAktif(v) {
    if (typeof dunya.setAktif === 'function') { try { dunya.setAktif(v); return; } catch (e) { console.warn(e); } }
    // yedek: dünyanın sahneye eklediği nesneleri gizle/göster
    dunyaNesne.forEach(o => { o.visible = !!v; });
    if (v) { scene.background = dunyaArka; scene.fog = dunyaSis; }
  }
  function yonNokta(p) { return p && p.yon != null ? p.yon : 0; }
  const nesne = p => (p && p.nesne) || p;          // harita/dolap/sandık: durulacak yer + .nesne (bakış/işaret)
  const koltukY = () => (ICN.tabure && ICN.tabure.koltukY) || 0.45;
  function nv(p) { return new THREE.Vector3(p.x, p.y || 0, p.z); }
  // bir yetişkinin kalça/palto hizası (çocuğun tutunduğu yer) — ayak değil
  function kalcaNoktasi(k) { return k && k.root ? new THREE.Vector3(k.root.position.x, k.root.position.y + 0.95 * (k.olcek || 1), k.root.position.z) : null; }
  // p'den ref'e doğru d metre ilerideki yürünebilir nokta
  function onune(p, ref, d) {
    let dx = ref.x - p.x, dz = ref.z - p.z; const l = Math.hypot(dx, dz) || 1;
    const x = p.x + dx / l * d, z = p.z + dz / l * d;
    return yakinZemin(x, z, 1.5) || { x, z, y: 0 };
  }
  // ROTUS5 #7: merkezin (ör. bekçinin varacağı yer) yanında, 'bak' yönüne dik iki yandan yürünebilir, açıklığı olan ve
  // verilen kişilerden en uzak nokta (kimse kimsenin içinde durmasın)
  function yanindaYer(m, bak, kisiler, d) {
    let ux = bak.x - m.x, uz = bak.z - m.z; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    const diger = kisiler.filter(k => k && k.root && k.root.visible).map(k => k.root.position);
    let en = null, enP = -1;
    [1, -1].forEach(yan => [d, d * 0.85, d * 1.2].forEach(dd => [0, -0.15, 0.15].forEach(ileri => {
      const x = m.x - uz * yan * dd + ux * ileri, z = m.z + ux * yan * dd + uz * ileri;
      if (zemin(x, z) == null || aciklik(x, z) < 4) return;
      const dm = Math.min(Math.hypot(x - m.x, z - m.z), ...diger.map(p => Math.hypot(p.x - x, p.z - z)));
      if (dm > enP) { enP = dm; en = { x, z }; }
    })));
    return en;
  }
  // m'nin arkasında (tehdit tarafının tersinde) d kadar, yürünebilir ve açıklığı olan nokta; olmazsa yanlara açılarak
  function arkasindaYer(m, tehdit, d) {
    const dx0 = m.x - tehdit.x, dz0 = m.z - tehdit.z, l0 = Math.hypot(dx0, dz0) || 1, ux = dx0 / l0, uz = dz0 / l0;
    for (const [ger, yan] of [[d, 0], [d, 0.15], [d, -0.15], [d, 0.3], [d, -0.3], [d * 0.9, 0.45], [d * 0.9, -0.45], [0.2, 0.5], [0.2, -0.5]]) {
      const x = m.x + ux * ger - uz * yan, z = m.z + uz * ger + ux * yan;
      if (Math.hypot(x - m.x, z - m.z) < 0.42) continue;
      if (zemin(x, z) != null && aciklik(x, z) >= 4) return { x, z };
    }
    return null;
  }
  function kisiYer(k, p, durum, opts) {
    if (!k || !p) return;
    k.root.visible = true;
    k.root.position.set(p.x, icTaban(), p.z); // iç mekân zemini y = 0 (kulede etkin katın tabanı)
    if (p.yon != null) k.root.rotation.y = p.yon;
    if (durum) zorlaDurum(k, durum, opts);
  }
  /* ================= SAHNELENMİŞ YÜRÜYÜŞ: ızgara + A* + ip germe ================= */
  // Her sahnelenmiş yürüyüş etkin zemin (iç mekân ya da ada) üzerinde kaba bir ızgarada A* ile planlanır,
  // köşeleri ip germe (görüş hattı) ile düzeltilir ve yürüyüş yönüne dönülerek izlenir. Kapılar: kapı açılana
  // dek beklenir, kapı aralığından adlandırılmış noktalar üzerinden kısa, düz bir bölümle geçilir.
  // Yol yoksa düz çizgi değil, karartmalı kesme (ışınlama).
  const YURUYEN = new Map();   // k → yürüyüş
  const DONEN = new Map();     // k → hedef açı (yerinde yumuşak dönüş)
  const KAPI_T = {};           // kapı → açılma komutunun zamanı
  function kapiAyarla(ad, acik) {
    if (!ic) return;
    try { const once = ic.kapiAcik(ad); ic.kapi(ad, acik); if (acik && !once) KAPI_T[ad] = T; if (!acik) KAPI_T[ad] = null; } catch (e) { console.warn(e); }
  }
  // kapı yeterince açık mı (animasyon ≈0.9 sn)
  function kapiYeter(ad) {
    if (!ic) return true;
    let a = false; try { a = ic.kapiAcik(ad); } catch (e) { return true; }
    return a && (KAPI_T[ad] == null || T - KAPI_T[ad] >= 0.85);
  }
  // kapı aralığı noktaları: ic = ana odada kapının önü, ag = kapı aralığının ortası, dis = öte yan (zemin dışı)
  function kapiNoktalari(ad) {
    // dünya ajanının ek API'si varsa onu kullan (ic: ana odada, merkez: aralığın ortası, dis: öte yan)
    if (ic && typeof ic.kapiNoktalari === 'function') {
      try {
        const r = ic.kapiNoktalari(ad);
        if (r && r.ic && r.dis) return { ic: r.ic, ag: r.merkez || { x: (r.ic.x + r.dis.x) / 2, z: (r.ic.z + r.dis.z) / 2 }, dis: r.dis };
      } catch (e) {}
    }
    if (ad === 'arka') { const a = ICN.arkaKapi; return { ic: a, ag: { x: a.x, z: a.z - 0.55 }, dis: { x: a.x, z: a.z - 1.0 } }; }
    if (ad === 'dis') { const a = ICN.kapiIc; return { ic: a, ag: { x: a.x, z: a.z + 0.6 }, dis: ICN.kapiDis1 }; }
    return { ic: ICN.rizaKapi, ag: ICN.rizaKapi, dis: ICN.rizaIc };
  }
  let yolGevsek = false; // 3. Perde: kulenin dar lamba odası için ince ızgara, sıfır pay (yalnız normal yol bulunamazsa)
  const yolHucre = () => yolGevsek ? 0.07 : icModu ? 0.2 : 0.3;
  const YOL_PAY = 0.08; // zemin zaten duvar/eşyadan ≈0.2 m pay bırakıyor; +0.08 → ≈0.28 m açıklık
  function yolEngeller(haric) {
    const l = [];
    kisiListesi().forEach(k => { if (k && k !== haric && k.root && k.root.visible && !YURUYEN.has(k)) l.push({ x: k.root.position.x, z: k.root.position.z }); });
    return l;
  }
  function yolSerbest(x, z, h0, eng, pay) {
    const h = zemin(x, z); if (h == null) return null;
    if (h0 != null && Math.abs(h - h0) > 0.5) return null;
    for (let a = 0; a < 6; a++) { const xx = x + Math.cos(a * 1.0472) * pay, zz = z + Math.sin(a * 1.0472) * pay; const hh = zemin(xx, zz); if (hh == null || Math.abs(hh - h) > 0.5) return null; }
    for (let i = 0; i < eng.length; i++) { const dx = x - eng[i].x, dz = z - eng[i].z; if (dx * dx + dz * dz < 0.42 * 0.42) return null; }
    return h;
  }
  // a → b: [{x,z,serbest}] (serbest: yürünebilir zemin dışında izin verilen kısa bölüm) ya da null
  function yolBul(a, b, haric, engelsiz) {
    const hc = yolHucre(), eng = engelsiz ? [] : yolEngeller(haric).filter(e => Math.hypot(e.x - a.x, e.z - a.z) > 0.5 && Math.hypot(e.x - b.x, e.z - b.z) > 0.5);
    const pay = yolGevsek ? 0.0 : YOL_PAY;
    // ızgara sınırları
    let x0, z0, x1, z1;
    if (SET === 'kule') { const c = kuleMerkez(), R = yolGevsek ? 2.0 : 3.2; x0 = c.x - R; x1 = c.x + R; z0 = c.z - R; z1 = c.z + R; }
    else if (icModu) { x0 = 292.8; x1 = 303.7; z0 = G.perde2 ? -5.2 : -3.0; z1 = 3.0; }
    else { x0 = Math.min(a.x, b.x) - 5; x1 = Math.max(a.x, b.x) + 5; z0 = Math.min(a.z, b.z) - 5; z1 = Math.max(a.z, b.z) + 5; }
    const nx = Math.min(220, Math.ceil((x1 - x0) / hc) + 1), nz = Math.min(220, Math.ceil((z1 - z0) / hc) + 1);
    const H = new Float32Array(nx * nz).fill(NaN);
    const cx = i => x0 + i * hc, cz = j => z0 + j * hc;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const h = yolSerbest(cx(i), cz(j), null, eng, pay); if (h != null) H[j * nx + i] = h; }
    const enYakin = (p, rMax) => {
      let en = -1, ed = 1e9;
      const pi = Math.round((p.x - x0) / hc), pj = Math.round((p.z - z0) / hc), R = Math.ceil(rMax / hc);
      for (let j = pj - R; j <= pj + R; j++) for (let i = pi - R; i <= pi + R; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz || isNaN(H[j * nx + i])) continue;
        const d = Math.hypot(cx(i) - p.x, cz(j) - p.z); if (d < ed && d <= rMax) { ed = d; en = j * nx + i; }
      }
      return en;
    };
    const bas = enYakin(a, 1.2), son = enYakin(b, 1.2);
    if (bas < 0 || son < 0) return null;
    // A* (8 komşu, köşe kesme yok)
    const g = new Float32Array(nx * nz).fill(Infinity), once = new Int32Array(nx * nz).fill(-1), kapali = new Uint8Array(nx * nz);
    const acik = [bas]; g[bas] = 0;
    const hx = son % nx, hz = (son / nx) | 0;
    const tahmin = n => { const dx = Math.abs(n % nx - hx), dz = Math.abs(((n / nx) | 0) - hz); return (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz)); };
    const f = new Float32Array(nx * nz).fill(Infinity); f[bas] = tahmin(bas);
    let bulundu = false, dongu = 0;
    while (acik.length && dongu++ < 60000) {
      let en = 0; for (let q = 1; q < acik.length; q++) if (f[acik[q]] < f[acik[en]]) en = q;
      const n = acik[en]; acik[en] = acik[acik.length - 1]; acik.pop();
      if (n === son) { bulundu = true; break; }
      if (kapali[n]) continue; kapali[n] = 1;
      const i = n % nx, j = (n / nx) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const m = jj * nx + ii; if (isNaN(H[m]) || kapali[m]) continue;
        if (Math.abs(H[m] - H[n]) > 0.5) continue;
        if (di && dj && (isNaN(H[j * nx + ii]) || isNaN(H[jj * nx + i]))) continue;
        const ng = g[n] + (di && dj ? Math.SQRT2 : 1);
        if (ng < g[m]) { g[m] = ng; once[m] = n; f[m] = ng + tahmin(m); acik.push(m); }
      }
    }
    if (!bulundu) return null;
    const hucreler = []; for (let n = son; n >= 0; n = once[n]) { hucreler.push({ x: cx(n % nx), z: cz((n / nx) | 0) }); if (n === bas) break; }
    hucreler.reverse();
    // uçlar: gerçek başlangıç/bitiş noktaları (taburedeki oturuş gibi zemin dışı noktalar → kısa serbest bölüm)
    const temizMi = p => yolSerbest(p.x, p.z, null, eng, pay) != null;
    const nokta = [{ x: a.x, z: a.z, serbest: false }];
    const aTemiz = temizMi(a), bTemiz = temizMi(b);
    hucreler.forEach(c => nokta.push({ x: c.x, z: c.z, serbest: false }));
    nokta.push({ x: b.x, z: b.z, serbest: !bTemiz });
    if (!aTemiz) nokta[1].serbest = true; // ilk bölüm (a → ilk hücre) serbest
    // ip germe: i'den görüş hattı olan en uzak noktaya atla
    const hat = (p, q) => {
      const L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(L / 0.05));
      for (let s = 1; s < n; s++) { const t = s / n; if (yolSerbest(lerp(p.x, q.x, t), lerp(p.z, q.z, t), null, eng, pay) == null) return false; }
      return true;
    };
    const sonuc = [nokta[0]];
    let i = 0;
    while (i < nokta.length - 1) {
      // serbest bölümler (uçlar) olduğu gibi kalır
      if (nokta[i + 1].serbest) { sonuc.push(nokta[i + 1]); i++; continue; }
      let j = i + 1;
      const pTemiz = i > 0 || aTemiz;
      if (pTemiz) for (let k = nokta.length - 1; k > i + 1; k--) { if (nokta[k].serbest) continue; if (hat(nokta[i], nokta[k])) { j = k; break; } }
      sonuc.push(nokta[j]); i = j;
    }
    // çok kısa ara noktaları at
    const temiz = [sonuc[0]];
    for (let q = 1; q < sonuc.length; q++) { const p = temiz[temiz.length - 1]; if (Math.hypot(sonuc[q].x - p.x, sonuc[q].z - p.z) > 0.03 || q === sonuc.length - 1) temiz.push(sonuc[q]); }
    return temiz;
  }
  // Yürüyücü bağdaştırıcısı: bekçi P üzerinden, diğerleri root üzerinden
  function yurAd(k) { return k === bekci ? 'bekci' : k === halil ? 'halil' : Object.keys(KISI).find(t => KISI[t] === k) || '?'; }
  function konumAl(k) { return k === bekci ? { x: P.x, z: P.z } : { x: k.root.position.x, z: k.root.position.z }; }
  function konumKoy(k, x, z) {
    let h = zemin(x, z);
    if (k === bekci) { P.x = x; P.z = z; if (h != null) { P.gy = h; P.y = icModu ? h : P.y + (h - P.y) * 0.35; } bekciYerle(); return; }
    if (icModu) h = icTaban(); else if (h == null) h = k.root.position.y;
    k.root.position.set(x, h, z);
  }
  function aciAl(k) { return k === bekci ? P.yon : k.root.rotation.y; }
  function aciKoy(k, a) { if (k === bekci) { P.yon = a; bekciYerle(); } else k.root.rotation.y = a; }
  // Plan adımları: {git: nokta} A* · {duz: nokta} kısa sahnelenmiş düz bölüm (kapı aralığı) · {kapi: ad} kapı açılana dek bekle · {fn} çağır
  function planYuru(k, adimlar, o) {
    o = o || {};
    if (!k) { if (o.bitince) o.bitince(); return; }
    if (k !== bekci) k.root.visible = true;
    const eski = YURUYEN.get(k); if (eski) eski.iptal = true;
    DONEN.delete(k);
    const y = { k, ad: yurAd(k), adimlar: adimlar.slice(), yol: null, seg: 0, hiz: o.hiz || (k === bekci ? 1.6 : 1.25), o, bekle: 0, yurudu: false };
    YURUYEN.set(k, y);
    try { k.setBak && k.setBak(null); } catch (e) {}
  }
  function yuruBitir(y) {
    YURUYEN.delete(y.k);
    const k = y.k, o = y.o;
    try { k.setHiz && k.setHiz(0); } catch (e) {}
    if (k === bekci) { P.vx = P.vz = 0; P.hiz = 0; }
    zorlaDurum(k, o.sonDurum || (k === halil && !icModu ? 'ayakta' : 'dur'), o.sonOpts);
    if (o.bitince) o.bitince();
  }
  function yuruAdim(dt) {
    YURUYEN.forEach(y => {
      if (y.iptal) { YURUYEN.delete(y.k); return; }
      const k = y.k;
      let butce = dt;
      if (y.durT > T) { try { k.setHiz && k.setHiz(0); } catch (e) {} return; } // sıra beklemesi (yokuşta arkadaki)
      for (let guv = 0; guv < 8 && butce > 0 && !y.iptal; guv++) {
        if (!y.yol) {
          const a = y.adimlar[0];
          if (!a) {
            // son yön: yumuşak dön, sonra bitir
            const hedefYon = y.o.yon != null ? y.o.yon : null;
            if (hedefYon != null && Math.abs(aciFark(aciAl(k), hedefYon)) > 0.06) {
              if (y.yurudu) { y.yurudu = false; zorlaDurum(k, 'dur'); try { k.setHiz && k.setHiz(0); } catch (e) {} }
              aciKoy(k, aciAl(k) + clamp(aciFark(aciAl(k), hedefYon), -dt * 5, dt * 5)); butce = 0; break;
            }
            if (hedefYon != null) aciKoy(k, hedefYon);
            yuruBitir(y);
            butce = 0; break;
          }
          if (a.fn) { y.adimlar.shift(); try { a.fn(); } catch (e) { console.error(e); } continue; }
          if (a.kapi) {
            y.bekle += butce;
            if (kapiYeter(a.kapi) || y.bekle > 2.5) { y.adimlar.shift(); y.bekle = 0; continue; }
            if (y.yurudu) { y.yurudu = false; zorlaDurum(k, 'dur'); try { k.setHiz && k.setHiz(0); } catch (e) {} }
            butce = 0; break;
          }
          if (a.bekle != null) { y.bekle += butce; if (y.bekle >= a.bekle) { y.adimlar.shift(); y.bekle = 0; continue; } butce = 0; break; }
          const p0 = konumAl(k);
          if (a.gec) { // kapı aralığı: yürünebilirse yol bul, değilse kısa düz bölüm
            if (zemin(a.gec.x, a.gec.z) != null && zemin(p0.x, p0.z) != null) { y.adimlar[0] = { git: a.gec }; continue; }
            y.adimlar[0] = { duz: a.gec }; continue;
          }
          if (a.duz) y.yol = [{ x: p0.x, z: p0.z }, { x: a.duz.x, z: a.duz.z, serbest: true }];
          else {
            let yol = yolBul(p0, a.git, k) || yolBul(p0, a.git, k, true);
            if (!yol && SET === 'kule' && G.perde3) { yolGevsek = true; try { yol = yolBul(p0, a.git, k, true); } finally { yolGevsek = false; } }
            if (!yol) { // yol yok: karartmalı kesme
              y.adimlar.shift(); kesmeIsinla(k, a.git);
              YOL_KAYIT.push({ ad: y.ad, x: a.git.x, z: a.git.z, serbest: true, isinla: true, zm: true, T });
              continue;
            }
            y.yol = yol;
          }
          y.seg = 1; y.adimlar.shift();
          if (Math.hypot(y.yol[y.yol.length - 1].x - p0.x, y.yol[y.yol.length - 1].z - p0.z) < 0.04) { y.yol = null; continue; }
        }
        // yol boyunca ilerle
        const p = konumAl(k), q = y.yol[y.seg];
        const dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz);
        const yonH = Math.atan2(dx, dz), fark = aciFark(aciAl(k), yonH);
        // büyük dönüşte önce yerinde dön (geri geri/yan yan kaymasın)
        if (Math.abs(fark) > 1.3 && L > 0.05) {
          if (y.yurudu) { y.yurudu = false; zorlaDurum(k, 'dur'); try { k.setHiz && k.setHiz(0); } catch (e) {} }
          aciKoy(k, aciAl(k) + clamp(fark, -butce * 6, butce * 6)); butce = 0; break;
        }
        if (!y.yurudu) { y.yurudu = true; zorlaDurum(k, y.o.yuruDurum || 'yuru', y.o.yuruOpts); try { k.setHiz && k.setHiz(y.hiz); } catch (e) {} }
        aciKoy(k, aciAl(k) + fark * Math.min(1, butce * 9));
        const adim = y.hiz * butce;
        if (adim >= L) {
          konumKoy(k, q.x, q.z); butce -= L / y.hiz; y.seg++;
          if (y.seg >= y.yol.length) { y.yol = null; }
        } else { konumKoy(k, p.x + dx / L * adim, p.z + dz / L * adim); butce = 0; }
        const c = konumAl(k);
        YOL_KAYIT.push({ ad: y.ad, x: +c.x.toFixed(3), z: +c.z.toFixed(3), serbest: !!q.serbest, zm: zemin(c.x, c.z) != null, T: +T.toFixed(2) });
        if (YOL_KAYIT.length > 6000) YOL_KAYIT.splice(0, 1000);
      }
    });
    // yerinde yumuşak dönüşler
    DONEN.forEach((a, k) => {
      if (YURUYEN.has(k)) { DONEN.delete(k); return; }
      const f = aciFark(aciAl(k), a);
      if (Math.abs(f) < 0.02) { aciKoy(k, a); DONEN.delete(k); return; }
      aciKoy(k, aciAl(k) + clamp(f, -dt * 4.5, dt * 4.5));
    });
  }
  function kesmeIsinla(k, p) {
    $('fade').classList.add('show');
    const y = YURUYEN.get(k);
    zamanla(0.35, () => { konumKoy(k, p.x, p.z); if (p.yon != null) aciKoy(k, p.yon); zamanla(0.15, () => $('fade').classList.remove('show')); });
    if (y) y.adimlar.unshift({ bekle: 0.5 });
  }
  function kisiBak(k, p, ani) {
    if (!k || !p) return;
    const pos = konumAl(k), a = Math.atan2(p.x - pos.x, p.z - pos.z);
    if (ani || !G.basladi) { DONEN.delete(k); aciKoy(k, a); } else DONEN.set(k, a);
  }
  function kisiYuru(k, p, sonDurum, sonOpts, bitince, hiz) {
    if (!k || !p) { if (bitince) bitince(); return; }
    planYuru(k, [{ git: p }], { sonDurum, sonOpts, bitince, hiz, yon: p.yon });
  }
  function bekciYuru(p, bitince, hiz, bakNokta) {
    if (!p) { if (bitince) bitince(); return; }
    const son = () => { if (bitince) bitince(); };
    let yon = p.yon;
    if (bakNokta) yon = Math.atan2(bakNokta.x - p.x, bakNokta.z - p.z);
    planYuru(bekci, [{ git: p }], { bitince: son, hiz: hiz || 1.6, yon });
  }
  function aksesuar(o) { try { halil && halil.setAksesuar && halil.setAksesuar(o); } catch (e) { console.warn(e); } }

  // Süt tenceresi / bardak (a9, Can yolu)
  let sut = null;
  function sutKur() {
    if (sut) return sut;
    sut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 10), new THREE.MeshLambertMaterial({ color: 0xd8d4c8, emissive: 0x1a1814 }));
    sut.visible = false; scene.add(sut); return sut;
  }
  let sutEl = null; // {k, side}
  function sutAdim() { if (sut && sut.visible && sutEl && sutEl.k) { try { sut.position.copy(sutEl.k.el(sutEl.side)); sut.position.y -= 0.03; } catch (e) {} } }

  // Oturan karakterin altına tabure: gerçek tabure (Halil'in soba başı) dışında oturan herkes için otomatik
  const oturaklar = new Map(), _ok = new THREE.Vector3();
  const OTURAN = { otur: 1, uyukla: 1, yaraliOtur: 1, isin: 1, kelepceli: 1, kelepceliOtur: 1, kelepceSars: 1, oturCanta: 1, yaslanUyu: 1, oturSoba: 1, sigara: 1, telsizde: 1, kahve: 1, basIkiYana: 1 };
  function oturakYap(h) {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x5c3f28, emissive: 0x0d0805 });
    const ust = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.165, 0.04, 14), m); ust.position.y = h - 0.02; g.add(ust);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.5, b = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, h, 6), m);
      b.position.set(Math.cos(a) * 0.12, h / 2 - 0.02, Math.sin(a) * 0.12); b.rotation.z = -Math.cos(a) * 0.12; b.rotation.x = Math.sin(a) * 0.12; g.add(b);
    }
    g.userData.h = h; scene.add(g); return g;
  }
  function gercekKoltuk(x, z) {
    if (ICN && ICN.tabure && Math.hypot(x - ICN.tabure.x, z - ICN.tabure.z) < 0.45) return true;
    if (SET !== 'ic') return false;
    for (const k of GERCEK_KOLTUK) { const p = ic.noktalar && ic.noktalar[k]; if (p && Math.hypot(x - p.x, z - p.z) < (k === 'arkaYatak' ? 0.8 : 0.45)) return true; }
    return false;
  }
  const GERCEK_KOLTUK = ['sobaTabure2', 'nerminOtur', 'canOtur', 'arkaYatak', 'sobaKoltuk'];
  function oturakAdim() {
    const liste = [halil, KISI.nermin, KISI.can, KISI.sevket, bekci, KISI.ziya];
    for (let i = 0; i < liste.length; i++) {
      const k = liste[i]; if (!k || !k.root) continue;
      let g = oturaklar.get(k), goster = false, h = 0;
      if (icModu && k.root.visible && OTURAN[k.durum] && k.B && k.B.root) {
        k.B.root.getWorldPosition(_ok);
        const olc = k.olcek || 1; h = _ok.y - k.root.position.y - 0.095 * olc;
        const gercek = gercekKoltuk(_ok.x, _ok.z); // gerçek tabure / sedir / karyola (ARAYUZ2-3) üstünde değilse otomatik tabure
        goster = !gercek && h > 0.12 && h < 0.62 * olc;
      }
      if (goster) {
        if (!g || Math.abs(g.userData.h - h) > 0.02) { if (g) scene.remove(g); g = oturakYap(h); oturaklar.set(k, g); }
        g.visible = true; g.position.set(_ok.x, k.root.position.y, _ok.z);
      } else if (g) g.visible = false;
    }
  }

  // Hedef satırı + 20 sn sonra ipucu
  const ADIM_HEDEF = {
    a4: ['Halil\'in yarası kötü. Telsiz köşede.', 'Halil\'e git, E: yarasını sar — ya da masadaki telsize git, E: kazayı bildir.'],
    a7_kapi: ['Kapı çalınıyor. Üç kısa vuruş.', 'Ön kapıya git ve E\'ye bas.'],
    a7_karar: ['Kapıdakiler bekliyor.', 'E: içeri al · F: kapıda sor.'],
    a8: ['Odadaki sessizliği kim bozacak?', 'Can\'a ya da Nermin\'e git ve E\'ye bas — ya da F ile doğrudan sor.'],
    a9_kapi: ['Rıza\'nın odasından battaniye al.', 'Sol duvardaki kilitli kapıya git ve E\'ye bas.'],
    a9_oda: ['Rıza\'nın odasından battaniye al.', 'Dolaba git ve E\'ye bas. Haritaya F ile bakabilir, sandığı da yoklayabilirsin.'],
    a12_kapi: ['Dış kapı yumruklanıyor.', 'Ön kapıya git.'],
    a12_karar: ['Kapıdaki adam bekliyor.', 'E: kapıyı aç · F: önce baştan aşağı süz.'],
    a1: ['İskelenin dibinde biri var.', 'Merdivenlerden iskeleye in: parlayan işaretleri izle.'],
    a2: ['Halatı babadan at ya da düz kayaya in.', 'Babaya git ve E\'ye bas — ya da iniş basamaklarından düz kayaya in.'],
    // 2. Perde
    b1_cik: ['Kuleye çık: ağırlığı çekme vakti.', 'Ön kapıya git ve E\'ye bas: dışarı çık.'],
    b1_kule: ['Kuleye çık: ağırlığı çekme vakti.', 'Fenerin dibindeki kapıya git ve E\'ye bas.'],
    b1_zemin: ['Lamba odasına çık.', 'Sarmal merdivenin dibine git ve E\'ye bas.'],
    b1_cark: ['Ağırlığı tepeye çek.', 'Merceğin yanındaki saat mekanizmasına git ve E\'ye bas.'],
    b1_secim: () => H.has('MEKTUP')
      ? ['Yukarıda, birkaç dakikalığına yalnızsın.', 'Lambanın yanında E: Rıza\'nın mektubunu oku · batı camında E: pencereden bak.']
      : ['Yukarıda, birkaç dakikalığına yalnızsın.', 'Batı camına git ve E\'ye bas: pencereden bak.'],
    b2_karar: ['Mektubu nerede tutacaksın?', 'Pirinç kasanın yanında E: arkasına sakla · merdiven ağzında E: üstünde taşı, aşağı in.'],
    b3_karar: ['Denizdeki ışık soruyor.', 'Perdenin ipinde E: bir kez indirip kaldır · merdiven ağzında E: hiçbir şeye dokunma, aşağı in.'],
    b_don: ['Lojmana dön.', 'Kulenin kapısına git ve E\'ye bas.'],
    b4: () => ['İki konuşmaya vaktin var. Kiminle başlayacaksın?', 'Halil\'e' + (H.S.via === 'sakla' ? ' (arka odanın kapısı)' : '') + ', Nermin\'e ya da Şevket\'e git ve E\'ye bas.' + (lambaIzin() ? ' Telsizin arkasında E: lambasını sök.' : '')],
    // 3. Perde
    c1: () => ['Herkes sana bakıyor.', (c1Izin('c1g') ? 'Telsize git, E: 6. kanal · ' : '') + 'Nermin\'e git, E: kayığa koş · ön kapıda E: Şevket\'in peşinden kuleye çık.'],
    c1g: ['Şevket yukarıdan sesleniyor.', 'Ön kapıya git ve E\'ye bas: kuleye çık — ya da Nermin\'e git, E: kayığa koş.'],
    c3_kule: ['Kuleye çık.', 'Fenerin dibindeki kapıya git ve E\'ye bas.'],
    c3_zemin: ['Lamba odasına çık.', 'Sarmal merdivenin dibine git ve E\'ye bas.'],
    c2: () => ['Gözcü kayığı soruyor: uzun, kısa, uzun.', 'Perdenin ipinde E: işaret ver (' + (c2Izin('c_don') ? 'E kısa, F uzun' : 'E kısa') + ') · lambanın kaidesindeki vanada F: vanayı kapat.'],
    c_liman: ['Nermin ile Can için karar ver.', 'Nermin\'e git, E: onları kuleye, dolaba sakla · F: onları Ziya\'ya teslim et.'],
    c_karanlik: ['Kayalardan çığlıklar geliyor.', 'Merdiven ağzında E: halatı al, kayalara in · F: kulede kal.'],
    kacis: ['Batı koyundaki kayığa koş.', 'Parlayan işaretleri izle: yokuştan aşağı, koydaki kayığa (Shift: koş).'],
    kurtarma: ['Batı kayalarına in.', 'Parlayan işareti izle: yokuştan kayalara, kenarda E: halatı at.'],
    b8: () => ['Bir konuşmaya daha vaktin var.', ['halil', 'nermin', 'sevket'].filter(k => konusIzin(k)).map(k => ({ halil: 'Halil', nermin: 'Nermin', sevket: 'Şevket' })[k]).join(' ya da ') + ' ile konuşmak için yanına git ve E\'ye bas.' + (lambaIzin() ? ' Telsizin arkasında E: lambasını sök.' : '')]
  };
  const adimHedef = a => { const h = ADIM_HEDEF[a]; return typeof h === 'function' ? h() : h; };
  function adimAyarla(adim) {
    G.adim = adim; G.ilerleme = T; G.ipucuVerildi = false;
    if (adim) kadrajBirak();
    if (adim && G.bakHedef) { delete G.bakHedef.bekci; delete G.bakHedef.can; }
    const h = adimHedef(adim); hedef(h ? h[0] : '');
  }

  function icSifirla() {
    if (!ic) return;
    try { kapiAyarla('dis', false); kapiAyarla('riza', false); kapiAyarla('arka', false); ic.sandik(false); ic.tahta(false); ic.ates && ic.ates(1); } catch (e) { console.warn(e); }
    ['nermin', 'can', 'sevket'].forEach(t => { if (KISI[t]) { KISI[t].root.visible = false; try { KISI[t].setBak && KISI[t].setBak(null); } catch (e) {} } });
    if (sut) sut.visible = false;
    // 2. Perde aksesuarları (lojman ekleri varsa sessizce)
    try { if (typeof ic.telsizKapak === 'function') ic.telsizKapak(false); if (typeof ic.telsizLamba === 'function') ic.telsizLamba(true); if (typeof ic.kahve === 'function') ic.kahve(false); } catch (e) {}
    if (typeof P2 !== 'undefined') { if (P2.canta) P2.canta.visible = false; P2.cantaEl = null; P2.sevketDisarda = false; }
    try { KISI.can && KISI.can.setAksesuar && KISI.can.setAksesuar({ battaniye: false }); } catch (e) {}
    try { KISI.nermin && KISI.nermin.setAksesuar && KISI.nermin.setAksesuar({ canta: true }); } catch (e) {}
    aksesuar({ battaniye: false, sargi: false });
    G.bakHedef = {}; G.suz = 0; G.haritaBakti = false; K.sabit = null; K.kadraj = null; K.sabitK = 0; if (bekci) bekci.root.visible = true;
  }
  // Dışarıdan lojmana geçiş (karartma altında çağrılır)
  function iceGec() {
    setSet('ic');
    G.mini = null; oyunAniGizle(); ipRemove(); G.dalgaOyunu = false; G.halilCek = null; G.halilKonum = { ic: true };
    icSifirla();
    const g0 = ICN.giris, g = onune(g0, ICN.soba, 1.0); oyuncuKonum(g.x, g.z, yonNokta(g0)); zorlaDurum(bekci, 'dur');
    K.yaw = yonNokta(g0) + Math.PI; K.pitch = IC_PITCH; K.mesafe = K.hedefMesafe = IC_MESAFE; K.sabit = null;
    if (halil) { halil.root.visible = true; kisiYer(halil, ICN.tabure, 'yaraliOtur', { yukseklik: koltukY() }); }
  }
  function disaCik() {
    setSet('dis');
    icSifirla();
    K.hedefMesafe = 5; K.sabit = null; K.kadraj = null; K.sabitK = 0; G.adim = null;
    if (halil) halil.root.visible = true;
  }

  /* ---- seçim kartı: kitaptaki seçenekler (an kararları) ---- */
  function kartliPanel(id, opts) {
    opts = opts || {};
    const secs = H.secenekler(id);
    sahnePaneli(id, null, {
      metin: opts.metin, devam: false, kilitBirak: true,
      alt: ch => {
        const d = el('div', 'kart');
        d.appendChild(el('div', 'decide', 'Ne yapacaksın?'));
        secs.forEach((x, n) => {
          const b = el('button', 'ch'); b.type = 'button'; b.dataset.secim = String(n + 1);
          b.appendChild(el('span', 'no', String(n + 1))); b.append(x.c.t);
          b.addEventListener('click', () => secimYap(n));
          d.appendChild(b);
        });
        ch.appendChild(d);
      }
    });
    PNL.secim = { id, secs, sonra: opts.sonra };
  }
  function secimYap(n) {
    const s = PNL.secim; if (!s || !s.secs[n]) return;
    PNL.secim = null;
    const x = s.secs[n];
    H.sec(s.id, x.i);
    PNL.devam = true; panelKapat();
    G.ilerleme = T;
    kilitIste();
    if (s.sonra) s.sonra(x.i, x.c);
  }

  /* ---- a4: lojmanda ---- */
  function icA4() {
    G.sahne = 'a4'; G.kilit = true; G.adim = null;
    kadraj([bekci, halil]);
    sahnePaneli('a4', () => { G.kilit = false; adimAyarla('a4'); });
  }
  function a4Sar() { H.sec('a4', 0); a5Basla(); }
  function a4Telsiz() { H.sec('a4', 1); a6Basla(); }

  /* ---- a6: mikrofon ---- */
  function a6Basla() {
    G.sahne = 'a6'; G.kilit = true; adimAyarla(null);
    bekciYuru(ICN.telsiz, () => {
      P.yon = yuz(ICN.telsizBak); bekciYerle();
      zorlaDurum(bekci, 'mikrofon');
      const hedefNokta = onune(ICN.telsiz, ICN.tabure, 0.75);
      kisiYuru(halil, hedefNokta, 'bilek', null, () => {
        kisiBak(halil, P);
        zorlaDurum(halil, 'bilek', { hedef: bekci ? bekci.el('R') : null });
        kadraj([bekci, halil]);
        zamanla(0.5, () => kartliPanel('a6', { sonra: () => a5Basla() }));
      }, 1.6);
    });
  }
  /* ---- a5: sargı ---- */
  function a5Basla() {
    G.sahne = 'a5'; G.kilit = true; adimAyarla(null);
    H.gir('a5');
    const otur = () => { kisiYer(halil, ICN.tabure, 'yaraliOtur', { yukseklik: koltukY() }); };
    const tp = halil ? halil.root.position : null;
    const halilDon = (bitince) => {
      if (tp && Math.hypot(tp.x - ICN.tabure.x, tp.z - ICN.tabure.z) > 0.2) kisiYuru(halil, ICN.tabure, 'yaraliOtur', { yukseklik: koltukY() }, bitince, 1.0);
      else { otur(); bitince(); }
    };
    let n = 0; const ikisi = () => { if (++n < 2) return;
      P.yon = yuz(halil ? halil.root.position : ICN.tabure); bekciYerle();
      zorlaDurum(bekci, 'diz');
      kadraj([bekci, halil], { pitch: 0.28 });
      zamanla(1.2, () => aksesuar({ sargi: true }));
      zamanla(1.6, () => kartliPanel('a5', { sonra: () => a7Basla() }));
    };
    halilDon(ikisi);
    bekciYuru(ICN.tabureYani, ikisi);
  }
  /* ---- a7: üç kısa vuruş ---- */
  function a7Basla() {
    G.sahne = 'a7'; G.kilit = true; adimAyarla(null);
    ledger(SC.a7); zorlaDurum(bekci, 'dur');
    const p = H.metin('a7');
    zamanla(0.6, () => vurus(3, false));
    zamanla(1.2, () => kisiYuru(halil, ICN.halilAyak, 'dur', null, () => kisiBak(halil, ICN.kapiIc), 0.9));
    zamanla(1.6, () => { kadraj([bekci, halil]); sahnePaneli('a7', () => { G.kilit = false; adimAyarla('a7_kapi'); }, { metin: p.slice(0, 2) }); });
  }
  function a7KapiAc() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(ICN.kapiDis1); bekciYerle();
    zorlaDurum(bekci, 'kapi');
    kapiAyarla('dis', true);
    kapiSesi();
    kisiYer(KISI.nermin, ICN.kapiDis1, 'canta');
    kisiYer(KISI.can, ICN.kapiDis2, 'titre');
    // kapıyı açınca yarım adım yana: kapı aralığı ve ziyaretçiler görünsün
    const yan = yakinZemin(ICN.kapiIc.x + 0.6, ICN.kapiIc.z - 0.3, 0.6) || ICN.kapiIc;
    zamanla(0.8, () => bekciYuru(yan, () => kadraj([bekci, KISI.nermin, KISI.can], { eksen: Math.PI, pitch: 0.14 }), 1.0, ICN.kapiDis1));
    const p = H.metin('a7');
    zamanla(1.9, () => sahnePaneli('a7', () => { G.kilit = false; adimAyarla('a7_karar'); }, { metin: p.slice(2) }));
  }
  function a7Karar(i) {
    H.sec('a7', i);
    G.kilit = true; adimAyarla(null);
    // bekçi kenara çekilir, ziyaretçiler kapı aralığından (eşik → kapı önü) içeri girer, sonra odada yer bulur
    // bekçi kapının yanına (pencere tarafı) çekilir, aralığı ve odanın ortasını boş bırakır
    const kp = kapiNoktalari('dis'), kenar = yakinZemin(ICN.kapiIc.x + 1.1, ICN.kapiIc.z - 0.55, 1) || onune(ICN.kapiIc, ICN.soba, 1.3);
    bekciYuru(kenar, () => kadraj([KISI.nermin, KISI.can], { eksen: Math.PI, pitch: 0.14 }), 1.4, { x: ICN.kapiIc.x - 0.2, z: ICN.kapiIc.z - 0.8 });
    const ic1 = onune(ICN.giris, ICN.soba, 0.9);
    const canNokta = { x: ic1.x + 0.35, z: ic1.z + 0.35 };
    const cn = yakinZemin(canNokta.x, canNokta.z, 1) || ic1;
    const omuz = () => KISI.can ? KISI.can.bas().add(new THREE.Vector3(0, -0.22, 0)) : null;
    planYuru(KISI.nermin, [{ kapi: 'dis' }, { bekle: 0.9 }, { duz: kp.ag }, { duz: kp.ic }, { git: ic1 }], {
      hiz: 1.1, sonDurum: 'donmus',
      bitince: () => {
        kisiBak(KISI.nermin, halil ? halil.root.position : ICN.soba);
        zorlaDurum(KISI.nermin, 'donmus', { hedef: omuz() });
      }
    });
    planYuru(KISI.can, [{ kapi: 'dis' }, { bekle: 1.7 }, { duz: { x: kp.ag.x + 0.15, z: kp.ag.z } }, { duz: { x: kp.ic.x + 0.15, z: kp.ic.z } }, { git: cn }], {
      hiz: 1.0, sonDurum: 'saklan', sonOpts: { hedef: kalcaNoktasi(KISI.nermin) },
      bitince: () => {
        kisiBak(KISI.can, KISI.nermin ? KISI.nermin.root.position : ICN.soba);
        zorlaDurum(KISI.can, 'saklan', { hedef: kalcaNoktasi(KISI.nermin) });
        kapiAyarla('dis', false); kapiSesi();
        zamanla(0.5, a8Basla);
      }
    });
  }
  /* ---- a8: bir bakış ---- */
  function a8Basla() {
    G.sahne = 'a8'; G.kilit = true; adimAyarla(null);
    if (halil) { kisiBak(halil, KISI.nermin ? KISI.nermin.root.position : ICN.giris); zorlaDurum(halil, 'dur'); }
    if (KISI.nermin) zorlaDurum(KISI.nermin, 'donmus', { hedef: KISI.can ? KISI.can.bas().add(new THREE.Vector3(0, -0.22, 0)) : null });
    kadraj([KISI.nermin, KISI.can, halil]);
    sahnePaneli('a8', () => {
      // Can sobanın yanına, Nermin duvar dibine
      kisiYuru(KISI.can, ICN.canYer, 'titre', null, null, 0.9);
      kisiYuru(KISI.nermin, ICN.nerminYer, 'canta', null, null, 1.0);
      G.kilit = false; adimAyarla('a8');
    });
  }
  function a8Karar(i) {
    H.sec('a8', i);
    G.sahne = 'a9'; G.kilit = true; adimAyarla(null);
    const via = H.S.via, p = H.metin('a9');
    const panelA = () => sahnePaneli('a9', () => { G.kilit = false; adimAyarla('a9_kapi'); }, { metin: p.slice(0, 1) });
    if (via === 'can') {
      const c = KISI.can ? KISI.can.root.position : ICN.canYer;
      bekciYuru(onune(c, ICN.giris, 0.75), () => {
        P.yon = yuz(c); bekciYerle();
        sutKur().visible = true; sutEl = { k: bekci, side: 'R' };
        zorlaDurum(bekci, 'uzat', { hedef: KISI.can ? KISI.can.el('R') : null });
        kadraj([bekci, KISI.can]);
        zamanla(1.2, () => { sutEl = { k: KISI.can, side: 'R' }; zorlaDurum(KISI.can, 'otur', { yukseklik: 0.3, eller: 'diz' }); zorlaDurum(bekci, 'dur'); });
        zamanla(1.8, panelA);
      });
    } else if (via === 'nermin') {
      let n = 0; const iki = () => { if (++n < 2) return; kisiBak(KISI.nermin, P); P.yon = yuz(KISI.nermin ? KISI.nermin.root.position : ICN.mutfak2); bekciYerle(); kadraj([bekci, KISI.nermin]); zamanla(0.4, panelA); };
      bekciYuru(ICN.mutfak1, iki);
      kisiYuru(KISI.nermin, ICN.mutfak2, 'canta', null, iki, 1.1);
    } else {
      // aynı anda inkâr
      if (halil) { kisiBak(halil, P); zorlaDurum(halil, 'dur'); }
      if (KISI.nermin) { kisiBak(KISI.nermin, P); zorlaDurum(KISI.nermin, 'canta'); }
      kadraj([halil, KISI.nermin]);
      zamanla(0.6, panelA);
    }
  }
  /* ---- a9: Rıza'nın odası ---- */
  function a9KapiAc() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(ICN.rizaIc); bekciYerle();
    zorlaDurum(bekci, 'kapi');
    kapiAyarla('riza', true);
    kapiSesi(true);
    H.gir('a9');
    const p = H.metin('a9'), viaVar = ['can', 'nermin', 'sor'].indexOf(H.S.via) >= 0;
    const canGelir = (H.S.r.can || 0) >= 1;
    zamanla(0.2, () => planYuru(bekci, [{ kapi: 'riza' }, { git: ICN.rizaIc }], { hiz: 1.3, yon: yonNokta(ICN.rizaIc), bitince: () => {
      if (canGelir && KISI.can) {
        kadraj([bekci, KISI.can]);
        if (sut) sut.visible = false;
        const sn = onune(ICN.sandik, ICN.rizaIc, 0.6);
        kisiYuru(KISI.can, { x: sn.x, z: sn.z }, 'isaret', { hedef: nv(nesne(ICN.sandik)) }, () => { kisiBak(KISI.can, nesne(ICN.sandik)); zorlaDurum(KISI.can, 'isaret', { hedef: nv(nesne(ICN.sandik)) }); G.bakHedef = Object.assign(G.bakHedef || {}, { can: nesne(ICN.sandik) }); kadraj([bekci, KISI.can]); }, 1.2);
      }
      zamanla(canGelir ? 1.4 : 0.3, () => sahnePaneli('a9', () => { G.kilit = false; adimAyarla('a9_oda'); }, { metin: p.slice(viaVar ? 1 : 0) }));
    } }));
  }
  function haritaBak() {
    const p = H.metin('a9'); let cumle = null;
    p.forEach(x => { if (typeof x === 'string' && x.indexOf('Duvarda Ege') >= 0) cumle = x.slice(x.indexOf('Duvarda Ege')); });
    P.yon = yuz(nesne(ICN.harita)); bekciYerle();
    G.bakHedef = Object.assign(G.bakHedef || {}, { bekci: nesne(ICN.harita) });
    panelAc({ kagit: true, zaman: SC.a9.time.replace(':', '.'), baslik: 'Rıza\'nın haritası', metin: [cumle || ''], devamYazi: 'Kapat ▸',
      kapaninca: () => { G.haritaBakti = true; G.ilerleme = T; if (G.bakHedef) delete G.bakHedef.bekci; } });
  }
  function a9Dolap() { H.sec('a9', 1); a12Basla(); }
  function a9Sandik() { H.sec('a9', 0); a10Basla(); }
  const sandikIzin = () => { const c = SC.a9.choices[0]; return !c.if || c.if(H.S); };
  /* ---- a10: muşamba ---- */
  function a10Basla() {
    G.sahne = 'a10'; G.kilit = true; adimAyarla(null);
    bekciYuru(ICN.sandik, () => {
      const sn = nesne(ICN.sandik);
      P.yon = yuz(sn); bekciYerle();
      zorlaDurum(bekci, 'diz');
      G.bakHedef = Object.assign(G.bakHedef || {}, { bekci: nesne(ICN.sandik).zarf || ICN.sandik.zarf || nesne(ICN.sandik) });
      try { ic.sandik(true); } catch (e) {}
      // Rıza'nın odası loş: kamera sandığa yaklaşır ki zarf görünsün
      K.sabit = { x: sn.x, y: (sn.y || 0) + 0.2, z: sn.z }; K.hedefMesafe = 1.9; K.pitch = 0.9; K.yaw = Math.atan2(P.x - sn.x, P.z - sn.z) + 0.6; // yandan: bekçinin başı zarfı örtmesin
      zamanla(0.9, () => { try { ic.tahta(true); } catch (e) {} });
      zamanla(2.2, () => { H.gir('a10'); kartliPanel('a10', { sonra: () => { K.sabit = null; K.hedefMesafe = IC_MESAFE; K.pitch = IC_PITCH; a12Basla(); } }); });
    });
  }
  /* ---- a12: üniformalı ---- */
  function a12Basla() {
    G.sahne = 'a12'; G.kilit = true; adimAyarla(null);
    $('fade').classList.add('show');
    zamanla(1.0, () => {
      // battaniyeler dağıtıldı: ana oda
      const yer = onune(ICN.soba, ICN.giris, 2.2);
      oyuncuKonum(yer.x, yer.z, Math.atan2(ICN.giris.x - yer.x, ICN.giris.z - yer.z)); zorlaDurum(bekci, 'dur');
      if (sut) sut.visible = false;
      aksesuar({ battaniye: true, sargi: true });
      kisiYer(halil, ICN.pencere, 'dur'); if (halil) halil.root.rotation.y = yonNokta(ICN.pencere);
      kisiYer(KISI.can, ICN.canYer, 'uyukla', { yukseklik: 0.3 });
      kisiYer(KISI.nermin, ICN.nerminYer, 'yasla');
      kapiAyarla('riza', false); try { ic.sandik(false); ic.tahta(false); } catch (e) {}
      K.yaw = Math.atan2(-(ICN.giris.x - yer.x), -(ICN.giris.z - yer.z)); K.pitch = IC_PITCH;
      $('fade').classList.remove('show');
      const p = H.metin('a12'); let k = p.findIndex(x => typeof x === 'string' && x.indexOf('arka odaya geçiyor') >= 0);
      if (k < 0) k = p.length - 3;
      G.bakHedef = {};
      zamanla(0.7, () => {
        kadraj([bekci, halil, KISI.nermin]);
        sahnePaneli('a12', () => {
          kadrajBirak();
          // Halil arka odaya: yol bularak kapının önüne, kapı açılınca aralıktan geçip karanlığa
          const ak = kapiNoktalari('arka');
          planYuru(halil, [{ git: ak.ic }, { fn: () => { kapiAyarla('arka', true); kapiSesi(true); } }, { kapi: 'arka' }, { gec: ak.ag }, { gec: ak.dis }, { gec: { x: ak.dis.x, z: ak.dis.z - 0.25 } }], {
            hiz: 1.0,
            bitince: () => {
              if (halil) halil.root.visible = false;
              kapiAyarla('arka', false);
              G.kilit = false; adimAyarla('a12_kapi'); G.a12Kalan = p.slice(k + 1);
            }
          });
        }, { metin: p.slice(0, k + 1) });
        zamanla(1.4, () => vurus(4, true));
      });
    });
  }
  function a12KapiyaGeldi() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(ICN.kapiDis1); bekciYerle();
    kisiYer(KISI.sevket, ICN.kapiDis1, 'kapida');
    vurus(3, true);
    zamanla(0.6, () => sahnePaneli('a12', () => { G.kilit = false; adimAyarla('a12_karar'); }, { metin: G.a12Kalan || [] }));
  }
  function a12Karar(i) {
    H.sec('a12', i);
    G.kilit = true; adimAyarla(null);
    zorlaDurum(bekci, 'kapi');
    kapiAyarla('dis', true);
    kapiSesi();
    if (H.has('BOT_KURU')) {
      // süz: kamera çizmelerden başa
      zamanla(0.5, () => {
        const s = KISI.sevket ? KISI.sevket.root.position : nv(ICN.kapiDis1);
        // bekçinin gözünden (öznel çekim): bekçi gizlenir, kamera onun göz hizasında, bakış çizmelerden başa
        const hd = Math.max(0.6, Math.hypot(P.x - s.x, P.z - s.z) - 0.05), goz = P.y + 1.6;
        G.suz = 1; K.sabit = { x: s.x, y: 0.35, z: s.z }; K.yaw = Math.atan2(P.x - s.x, P.z - s.z);
        if (bekci) bekci.root.visible = false;
        const ayarla = y => { K.sabit.y = y; K.pitch = Math.atan2(goz - y, hd); K.hedefMesafe = K.mesafe = Math.hypot(goz - y, hd); };
        ayarla(0.3);
        tween(2.4, t => ayarla(lerp(0.3, 1.65, t * t * (3 - 2 * t))));
      });
      zamanla(3.1, () => { if (bekci) bekci.root.visible = true; K.sabit = null; G.suz = 0; K.hedefMesafe = IC_MESAFE; K.pitch = IC_PITCH; a13Basla(); });
    } else zamanla(0.9, a13Basla);
  }
  /* ---- a13: başka kim var ---- */
  function a13Basla() {
    G.sahne = 'a13'; G.kilit = true; adimAyarla(null);
    H.gir('a13');
    const kenar = onune(ICN.kapiIc, ICN.telsiz, 1.2);
    bekciYuru(kenar, null, 1.4, ICN.sevketYer);
    if (KISI.can) {
      const nb = KISI.nermin ? KISI.nermin.root.position : nv(ICN.nerminYer);
      // ROTUS5 #7: onune(nb, soba, -0.5) duvara yakınsa yakinZemin onu annesinin dibine (0.27 m) çekiyordu: arkasında açık yer ara
      kisiYuru(KISI.can, arkasindaYer(nb, ICN.soba, 0.5) || onune(nb, ICN.soba, -0.5), 'saklan', { hedef: kalcaNoktasi(KISI.nermin) }, () => { kisiBak(KISI.can, nb); zorlaDurum(KISI.can, 'saklan', { hedef: kalcaNoktasi(KISI.nermin) }); }, 1.2);
    }
    if (KISI.nermin) zorlaDurum(KISI.nermin, 'donmus', { hedef: null });
    if (KISI.sevket && !KISI.sevket.root.visible) kisiYer(KISI.sevket, ICN.kapiDis1, 'kapida');
    const kp = kapiNoktalari('dis');
    planYuru(KISI.sevket, [{ kapi: 'dis' }, { bekle: 0.4 }, { duz: kp.ag }, { duz: kp.ic }, { fn: () => { kapiAyarla('dis', false); kapiSesi(); } }, { git: ICN.sevketYer }], {
      hiz: 1.2, sonDurum: 'isin',
      bitince: () => {
        kisiBak(KISI.sevket, P);
        kadraj([KISI.sevket, bekci, KISI.nermin]);
        zamanla(0.6, () => kartliPanel('a13', { sonra: () => perdeSonu() }));
      }
    });
  }
  /* ---- act1_end ---- */
  function perdeSonu() {
    G.sahne = 'act1_end'; G.kilit = true; adimAyarla(null);
    const via = H.S.via, s = KISI.sevket, arka = ICN.arkaKapi, ak = kapiNoktalari('arka');
    const final = () => {
      kadraj(via === 'sakla' ? [s, KISI.nermin, KISI.can] : [s, halil, bekci]);
      zamanla(0.5, () => sahnePaneli('act1_end'));
    };
    const kapiYani = { x: arka.x - 0.6, z: arka.z + 0.5 };    // kapının yanında, aralığı kapatmadan
    if (via === 'verdi') {
      zorlaDurum(s, 'silah');
      planYuru(s, [{ git: kapiYani }], {
        hiz: 1.1, yuruDurum: 'silah', sonDurum: 'silah', yon: Math.atan2(arka.x - kapiYani.x, arka.z - kapiYani.z),
        bitince: () => {
          kapiAyarla('arka', true);
          kapiSesi(true);
          zamanla(0.6, () => { rumble(0, .5, 1.2, 300); zamanla(0.9, () => { kelepceSesi(); }); });
          zamanla(1.8, () => {
            const bp = onune(ICN.boru, ICN.giris, 0.45);
            kisiYer(halil, ak.dis, 'yuru'); if (halil) { halil.root.visible = true; kisiBak(halil, ak.ic, true); }
            planYuru(halil, [{ kapi: 'arka' }, { gec: ak.ag }, { gec: ak.ic }, { git: bp }], {
              hiz: 0.9, sonDurum: 'kelepceli', sonOpts: { hedef: nv(ICN.boru) },
              bitince: () => { kisiBak(halil, ICN.giris); zorlaDurum(halil, 'kelepceli', { hedef: nv(ICN.boru) }); }
            });
            planYuru(s, [{ bekle: 1.6 }, { git: onune(bp, ICN.giris, 0.6) }], {
              hiz: 1.0, yuruDurum: 'silah', sonDurum: 'kelepce', sonOpts: { hedef: nv(ICN.boru) },
              bitince: () => {
                kisiBak(s, ICN.boru); zorlaDurum(s, 'kelepce', { hedef: nv(ICN.boru) }); kelepceSesi();
                kapiAyarla('arka', false);
                zamanla(1.2, () => kisiYuru(s, ICN.sevketYer, 'isin', null, final, 1.2));
              }
            });
          });
        }
      });
    } else if (via === 'belirsiz') {
      planYuru(s, [{ git: kapiYani }], {
        hiz: 1.2, yon: Math.atan2(arka.x - kapiYani.x, arka.z - kapiYani.z),
        bitince: () => {
          zorlaDurum(s, 'kapi');
          kapiAyarla('arka', true);
          kapiSesi(true);
          // Halil kapı aralığında belirir (arka odanın karanlığından bir adım)
          zamanla(0.9, () => {
            kisiYer(halil, ak.dis, 'dur'); if (halil) { halil.root.visible = true; kisiBak(halil, s.root.position, true); }
            planYuru(halil, [{ gec: ak.ag }], { hiz: 0.7, yon: Math.atan2(s.root.position.x - ak.ag.x, s.root.position.z - ak.ag.z) });
          });
          zamanla(2.4, () => kisiYuru(s, ICN.sevketYer, 'isin', { otur: true }, () => { kisiBak(s, ICN.arkaKapi); zorlaDurum(s, 'otur', { yukseklik: 0.45, eller: 'diz' }); final(); }, 1.1));
        }
      });
    } else {
      kisiBak(s, ICN.arkaKapi);
      zorlaDurum(s, 'otur', { yukseklik: 0.45, eller: 'soba' });
      G.bakHedef = { sevket: { x: ICN.arkaKapi.x, y: 1.55, z: ICN.arkaKapi.z - 0.5 } };
      if (KISI.can) zorlaDurum(KISI.can, 'saklan', { hedef: kalcaNoktasi(KISI.nermin) });
      zamanla(1.2, final);
    }
  }

  /* ================= 2. PERDE: SIRLAR (b1 … act2_end) =================
     Yerlere ve nesnelere dair seçimler yürüyüş + E/F'ye, o an söylenenler seçim kartlarına dönüştü.
     Kule (F.Kule), lojmanın ARAYUZ3 ekleri ve yeni karakter durumları özellik denetimiyle kullanılır:
     eksikse yedek davranış + tek uyarı. */
  const KAYIT2 = 'fener3d_perde2', KAYIT3 = 'fener3d_perde3';
  const P2_SAHNE = ['b1', 'kule', 'lamba', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'e_teslim', 'act2_end'];
  const P2 = { sevketDisarda: false, canta: null, cantaEl: null };
  function durumKaydet(anahtar) {
    try {
      const s = H.S;
      localStorage.setItem(anahtar, JSON.stringify({ f: s.f, r: s.r, notes: s.notes, via: s.via, talked: s.talked || [], out: s.out || null, halilMektup: !!s.halilMektup, line: s.line || null, t: Date.now() }));
    } catch (e) {}
  }
  function durumOku(anahtar) { try { const v = JSON.parse(localStorage.getItem(anahtar) || 'null'); return v && v.f && v.via ? v : null; } catch (e) { return null; } }
  function durumYukle(v) {
    H.sifirla();
    Object.assign(H.S.f, v.f || {}); Object.assign(H.S.r, v.r || {});
    (v.notes || []).forEach(n => { if (H.S.notes.indexOf(n) < 0) H.S.notes.push(n); });
    H.S.via = v.via || 'verdi'; H.S.talked = (v.talked || []).slice(); H.S.out = v.out || null; H.S.halilMektup = !!v.halilMektup;
    notlariCiz();
  }
  // Hızlı başlangıç: Birinci Perde'yi kitabın kendi efektleriyle, hazır seçimlerle oyna (yalnız son, oyuncunun seçimi)
  function hazirBirinciPerde(son) {
    const d = H.dinleyici, eski = { not: d.not, iliski: d.iliski, toast: d.toast };
    d.not = d.iliski = d.toast = null;
    try {
      H.sifirla();
      H.sec('a4', 0); H.gir('a5'); H.sec('a5', 1); H.sec('a7', 0); H.sec('a8', 0);
      H.gir('a9'); H.sec('a9', 0); H.gir('a10'); H.sec('a10', 0); H.sec('a12', 1);
      H.gir('a13'); H.sec('a13', Math.max(0, ['verdi', 'belirsiz', 'sakla'].indexOf(son)));
    } finally { Object.assign(d, eski); }
    notlariCiz();
  }

  /* ---- kule / lojman ek arayüzü: çağrılar kaydedilir (debug), eksikse bir kez uyarılır ---- */
  const KD = { agirlik: null, mercekHiz: null, perde: null, gozcu: null, gemi: null, kat: null, telsizLamba: true, telsizKapak: false, kahve: false };
  const kuleAgirlik = u => { KD.agirlik = u; api(kule, 'agirlik', u); };
  const kuleMercek = v => { KD.mercekHiz = v; api(kule, 'mercekHiz', v); };
  const kulePerde = u => { KD.perde = u; api(kule, 'perde', u); };
  const kuleGozcu = d => { KD.gozcu = d; api(kule, 'gozcu', d); };
  const kuleGozcuSon = () => { KD.gozcu = 'son'; api(kule, 'gozcuSon'); };
  const kuleKat = k => { KD.kat = k; api(kule, 'setKat', k); KH.kat = null; };
  const telsizLamba = v => { KD.telsizLamba = v; api(ic, 'telsizLamba', v); };
  const telsizKapak = v => { KD.telsizKapak = v; api(ic, 'telsizKapak', v); };
  const kahve = v => { KD.kahve = v; api(ic, 'kahve', v); };
  const gemi = u => { KD.gemi = u; api(dunya, 'gemi', u); if (kule) api(kule, 'gemi', u); };
  function kuleSifirla() { if (!kule) return; kuleKat('zemin'); kuleAgirlik(0.05); kuleMercek(0.35); kulePerde(0); kuleGozcu(null); gemi(null); }

  // Kule noktaları (eksikse makul tahmin + bir kez uyarı)
  const KN_UYARI = {};
  function kn(ad) {
    const n = (kule && kule.noktalar) || {};
    if (n[ad]) return n[ad];
    if (!KN_UYARI[ad]) { KN_UYARI[ad] = 1; console.warn('[oyun] kule.noktalar eksik, tahmin ediliyor:', ad); }
    const c = kuleMerkez(), ust = ['merdivenUst', 'cark', 'okuma', 'kasa', 'perde', 'bati', 'mercek'].indexOf(ad) >= 0, y = ust ? 18 : 0;
    const aci = { merdivenUst: Math.PI, cark: 0.6, okuma: -0.9, kasa: 2.0, perde: Math.PI + 0.75, bati: Math.PI - 0.7, giris: Math.PI / 2, kapi: Math.PI / 2, merdivenAlt: -0.45, agirlikAlt: 2.4 }[ad] || 0;
    const r = ad === 'mercek' ? 0 : ad === 'giris' ? 1.6 : ad === 'kapi' ? 1.85 : 1.25;
    const p = { x: c.x + Math.cos(aci) * r, y, z: c.z + Math.sin(aci) * r, yon: Math.atan2(-Math.cos(aci), -Math.sin(aci)) };
    if (ad === 'bati') p.nesne = { x: c.x - 140, y: -5, z: c.z - 30 };
    return p;
  }

  // ARAYUZ3 iç noktaları (eksikse Act 1 noktalarından tahmin)
  let ICN2 = null; const ICN2_GERCEK = {};
  function ic2Noktalar() {
    if (ICN2) return ICN2;
    const n = (ic && ic.noktalar) || {}, eksik = [];
    ICN2 = {};
    const al = (k, yedek) => { if (n[k]) { ICN2[k] = n[k]; ICN2_GERCEK[k] = true; } else { eksik.push(k); ICN2[k] = yedek(); } };
    const yer = (p, yon, ek) => Object.assign({ x: p.x, y: 0, z: p.z, yon }, ek || {});
    al('telsizArka', () => ICN.telsiz);
    al('kapiOnu', () => { const q = onune(ICN.kapiIc, ICN.soba, 1.2); return yer(q, yonNokta(ICN.kapiIc)); });
    al('halilEsik', () => yer(ICN.arkaKapi, 0));
    al('arkaIc', () => yer({ x: ICN.arkaKapi.x, z: ICN.arkaKapi.z - 1.0 }, Math.PI));
    al('arkaYatak', () => Object.assign({}, ICN2.arkaIc, { koltukY: 0.42 }));
    al('sobaTabure2', () => { const b = { x: ICN.boru.x, z: ICN.boru.z }, q = onune(b, ICN.tabure, 0.6); return yer(q, Math.atan2(ICN.tabure.x - q.x, ICN.tabure.z - q.z), { koltukY: 0.45 }); });
    al('nerminOtur', () => Object.assign({}, ICN.nerminYer, { koltukY: 0.45 }));
    al('canOtur', () => { const p0 = ICN2.nerminOtur, q = yakinZemin(p0.x + Math.cos(p0.yon || 0) * 0.55, p0.z - Math.sin(p0.yon || 0) * 0.55, 1) || p0; return yer(q, p0.yon, { koltukY: 0.45 }); });
    al('mutfakKahve1', () => ICN.mutfak1); al('mutfakKahve2', () => ICN.mutfak2);
    if (eksik.length) console.warn('[oyun] ic.noktalar (ARAYUZ3) eksik, tahmin ediliyor:', eksik.join(', '));
    // arka oda kutusu (kamera kadrajı için) — yalnız gerçek arkaIc varsa
    if (ICN2_GERCEK.arkaIc) { const a = ICN2.arkaIc; ODALAR2 = ODALAR.concat([[a.x - 300 - 1.15, a.z - 1.35, a.x - 300 + 1.15, ODALAR[0][1] - 0.02]]); }
    else ODALAR2 = null;
    return ICN2;
  }

  /* ---- etkin set ---- */
  function setSet(ad) {
    if (ad !== 'ic' && ic) { try { ic.setAktif(false); } catch (e) {} }
    if (ad !== 'kule' && kule) { try { kule.setAktif(false); } catch (e) {} }
    if (ad === 'dis') { dunyaAktif(true); icModu = false; G.icMod = false; }
    else {
      dunyaAktif(false); icModu = true; G.icMod = true;
      if (ad === 'ic') { try { ic.setAktif(true); } catch (e) { console.error(e); } }
      else if (kule) { try { kule.setAktif(true); } catch (e) { console.error(e); } }
    }
    SET = ad; KH.kat = null; gorusListe = null;
    const fov = ad === 'kule' ? 76 : 60; // kule dar: geniş açı, bekçi kadrajı kaplamasın
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  function kisileriGizle() {
    ['nermin', 'can', 'sevket', 'ziya', 'adam1', 'adam2', 'genc'].forEach(t => { if (KISI[t]) { KISI[t].root.visible = false; YURUYEN.delete(KISI[t]); } });
    if (halil) { halil.root.visible = false; YURUYEN.delete(halil); }
    G.halilKonum = { perde2: true };
  }

  /* ---- b1 sahnelemesi (s.via'ya göre, metindeki gibi) ---- */
  const koltukYuk = p => (p && p.koltukY) || 0.45;
  function b1Yerler() {
    const N2 = ic2Noktalar(), via = H.S.via, Y = {};
    const nerminK = () => KISI.nermin;
    if (via === 'verdi') {
      // Halil borunun dibindeki tabureye kelepçeli; Şevket kol mesafesinde, öteki taburede
      const t1 = ICN.tabure, t2 = N2.sobaTabure2, b = ICN.boru;
      const d1 = Math.hypot(t1.x - b.x, t1.z - b.z), d2 = Math.hypot(t2.x - b.x, t2.z - b.z);
      const hs = d2 <= d1 ? t2 : t1, ss = hs === t2 ? t1 : t2;
      Y.halil = { p: hs, d: 'kelepceliOtur', o: () => ({ hedef: nv(ICN.boru), yukseklik: koltukYuk(hs), otur: true }) };
      Y.sevket = { p: ss, d: 'oturSoba', o: () => ({ yukseklik: koltukYuk(ss) }) };
    } else if (via === 'belirsiz') {
      // odanın iki ucu: Şevket telsiz tarafında, Halil mutfak (ocak) tarafında
      const s0 = ICN.sevketYer, m = ICN.mutfak1, mrk = { x: 300, z: 0 };
      const hq = yakinZemin(lerp(m.x, mrk.x, 0.2), lerp(m.z, mrk.z, 0.2), 1.2) || m;
      Y.sevket = { p: { x: s0.x, y: 0, z: s0.z, yon: Math.atan2(hq.x - s0.x, hq.z - s0.z) }, d: 'otur', o: () => ({ yukseklik: 0.45, eller: 'diz' }) };
      Y.halil = { p: { x: hq.x, y: 0, z: hq.z, yon: Math.atan2(s0.x - hq.x, s0.z - hq.z) }, d: 'yaraliOtur', o: () => ({ yukseklik: 0.45 }) };
    } else {
      const s0 = ICN.sevketYer, ak = ICN.arkaKapi;
      Y.sevket = { p: { x: s0.x, y: 0, z: s0.z, yon: Math.atan2(ak.x - s0.x, ak.z - s0.z) }, d: 'otur', o: () => ({ yukseklik: 0.45, eller: 'soba' }) };
      Y.halil = { p: N2.arkaYatak, d: 'yaraliOtur', o: () => ({ yukseklik: koltukYuk(N2.arkaYatak) }) };
    }
    Y.nermin = { p: N2.nerminOtur, d: 'oturCanta', o: () => ({ yukseklik: koltukYuk(N2.nerminOtur) }) };
    Y.can = { p: N2.canOtur, d: 'yaslanUyu', o: () => ({ hedef: omuzNoktasi(nerminK(), N2.canOtur), yukseklik: koltukYuk(N2.canOtur) }) };
    return Y;
  }
  // yetişkinin Can'a yakın omzu (k.omuz varsa), yoksa kalça hizasının biraz üstü
  function omuzNoktasi(k, yakin) {
    if (!k) return null;
    if (typeof k.omuz === 'function') {
      try { const a = k.omuz('L'), b = k.omuz('R'); return Math.hypot(a.x - yakin.x, a.z - yakin.z) <= Math.hypot(b.x - yakin.x, b.z - yakin.z) ? a : b; } catch (e) {}
    }
    const h = kalcaNoktasi(k); return h ? h.add(new THREE.Vector3(0, 0.1, 0)) : null;
  }
  const gercekKarakter = k => !!(k && typeof k.omuz === 'function');
  const B1_SIRA = [['halil', () => halil], ['sevket', () => KISI.sevket], ['nermin', () => KISI.nermin], ['can', () => KISI.can]];
  function b1BakHedef() { return { nermin: { x: ICN.kapiIc.x, y: 1.5, z: ICN.kapiIc.z } }; }
  function b1Sahnele() {
    const Y = b1Yerler();
    aksesuar({ battaniye: true, sargi: true });
    try { KISI.nermin && KISI.nermin.setAksesuar && KISI.nermin.setAksesuar({ canta: true }); } catch (e) {}
    B1_SIRA.forEach(([ad, f]) => { const k = f(), r = Y[ad]; if (!k) return; YURUYEN.delete(k); DONEN.delete(k); kisiYer(k, r.p, r.d, r.o()); });
    G.halilKonum = { ic: true }; P2.sevketDisarda = false;
    kapiAyarla('dis', false); kapiAyarla('riza', false); kapiAyarla('arka', H.S.via === 'sakla');
    telsizKapak(false); telsizLamba(!H.has('KORUNDU')); kahve(false);
    G.bakHedef = b1BakHedef();
    proplariGizle();
  }
  function bekciB1Yer() { const N2 = ic2Noktalar(); return N2.kapiOnu; }
  function bekciB1Koy() {
    const k = bekciB1Yer(); oyuncuKonum(k.x, k.z, Math.atan2(ICN.soba.x - k.x, ICN.soba.z - k.z)); zorlaDurum(bekci, 'dur');
    K.yaw = P.yon + Math.PI; K.pitch = IC_PITCH; K.mesafe = K.hedefMesafe = IC_MESAFE; K.sabit = null; K.kadraj = null;
  }

  /* ---- sahne aksesuarları (oyunun kendi küçük nesneleri: çanta, yemek kâsesi) ---- */
  function cantaKur() {
    if (P2.canta) return P2.canta;
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x5a3a1e, emissive: 0x140c06 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.1), m); g.add(b);
    const k = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 4, 10, Math.PI), m); k.position.y = 0.11; g.add(k);
    g.visible = false; scene.add(g); P2.canta = g; return g;
  }
  function proplariGizle() { if (P2.canta) P2.canta.visible = false; P2.cantaEl = null; if (sut) sut.visible = false; sutEl = null; }
  function propAdim() {
    if (P2.canta && P2.canta.visible && P2.cantaEl && P2.cantaEl.k) { try { P2.canta.position.copy(P2.cantaEl.k.el(P2.cantaEl.side)); P2.canta.position.y -= 0.12; P2.canta.rotation.y = aciAl(P2.cantaEl.k); } catch (e) {} }
  }

  /* ---- giriş: 1. Perde'nin sonundan, kapaktan ya da debug'dan ---- */
  function actKart(n, goster) {
    const c = $('actcard');
    if (goster) c.innerHTML = n === 3 ? '<div><span>ÜÇÜNCÜ PERDE</span>Fırtınanın Zirvesi</div>' : n === 2 ? '<div><span>İKİNCİ PERDE</span>Sırlar</div>' : '<div><span>BİRİNCİ PERDE</span>Fırtına Gelirken</div>';
    c.classList.toggle('show', !!goster);
  }
  function perde2Gecis() {
    PNL.devam = true; PNL.kapaninca = null; panelKapat();
    kilitIste();
    $('fade').classList.add('show');
    zamanla(1.0, () => { actKart(2, true); zamanla(2.4, () => { actKart(2, false); b1Basla(); }); });
  }
  function perde2Kapaktan(v) {
    if (G.basladi || !karakterHazir) return;
    if (v) durumYukle(v);
    sesBaslat(); kilitIste();
    G.basladi = true; G.kilit = true; G.sahne = 'b1';
    $('cover').classList.add('gone');
    setTimeout(() => { $('cover').style.display = 'none'; }, 1100);
    $('fade').classList.add('show');
    actKart(2, true);
    setTimeout(() => { actKart(2, false); document.body.classList.add('on'); notlariCiz(); b1Basla(); }, 2600);
  }
  // Kapakta perde atlama (hazır durumlar, bayrak kutuları) yalnızca ?test=1 ile: oyuncu hikâyede neyin önemli olduğunu görmesin.
  // Oyuncu yalnızca ulaştığı perdeye «devam et» düğmesini görür.
  const KAPAK_TEST = /[?&]test=1(&|$)/.test(location.search);
  function kapakAtlamayiGizle(kutu, varKayit) {
    if (KAPAK_TEST) return true;
    if (!varKayit) { kutu.hidden = true; return false; }
    kutu.querySelectorAll('.sec, .kendi, .small, #bas2Btn, #bas3Btn').forEach(e => { e.style.display = 'none'; });
    return true;
  }
  function perde2KapakHazir() {
    const kutu = $('perde2'); if (!kutu) return;
    kutu.hidden = false;
    const v = durumOku(KAYIT2), d2 = $('devam2Btn'), b2 = $('bas2Btn');
    if (!kapakAtlamayiGizle(kutu, v)) return;
    if (v && d2) { d2.hidden = false; d2.disabled = false; d2.onclick = () => perde2Kapaktan(durumOku(KAYIT2)); }
    if (b2) { b2.disabled = false; b2.onclick = () => { const r = document.querySelector('input[name=p2son]:checked'); hazirBirinciPerde(r ? r.value : 'verdi'); perde2Kapaktan(null); }; }
  }

  /* ---- b1: lojman, 22:05 ---- */
  function b1Basla() {
    hepsiniTemizle();
    G.perde2 = true; G.sahne = 'b1'; G.kilit = true; G.mini = null; G.tirman = null; adimAyarla(null);
    oyunAniGizle(); ipRemove(); G.dalgaOyunu = false;
    if (!H.S.talked) H.S.talked = [];
    if (SET !== 'ic') setSet('ic');
    ICN2 = null; ic2Noktalar();
    icSifirla(); b1Sahnele(); kuleSifirla(); bekciB1Koy();
    ledger(SC.b1);
    $('fade').classList.remove('show');
    zamanla(0.8, () => {
      kadraj(H.S.via === 'sakla' ? [KISI.sevket, KISI.nermin, KISI.can] : [halil, KISI.sevket]);
      sahnePaneli('b1', () => { G.kilit = false; adimAyarla('b1_cik'); });
    });
  }
  function b1Disari() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(ICN.kapiDis1); bekciYerle(); zorlaDurum(bekci, 'kapi');
    kapiAyarla('dis', true); kapiSesi();
    zamanla(0.5, () => $('fade').classList.add('show'));
    zamanla(1.6, () => {
      kapiAyarla('dis', false);
      setSet('dis'); kisileriGizle(); G.adim = null;
      const kp = N.lojmanKapi, kk = N.kuleKapi;
      oyuncuKonum(kp.x, kp.z + 1.1, Math.atan2(kk.x - kp.x, kk.z - (kp.z + 1.1)));
      zorlaDurum(bekci, 'dur');
      K.yaw = P.yon + Math.PI; K.pitch = 0.22; K.mesafe = K.hedefMesafe = 5; K.sabit = null; K.kadraj = null;
      G.ruzgar = SC.b1.wind; try { dunya.ruzgar = SC.b1.wind; } catch (e) {}
      $('fade').classList.remove('show');
      rumble(0.1, .5, 1.5, 200);
      G.kilit = false; adimAyarla('b1_kule');
    });
  }
  function kuleyeGir(ani) {
    G.kilit = true; adimAyarla(null);
    const gir = () => {
      if (!kule) { kuleYok(); return; }
      setSet('kule'); kuleKat('zemin'); kisileriGizle();
      const g = kn('giris'); oyuncuKonum(g.x, g.z, yonNokta(g)); zorlaDurum(bekci, 'dur');
      K.yaw = P.yon + Math.PI; K.pitch = 0.3; K.mesafe = K.hedefMesafe = 2.6; K.sabit = null; K.kadraj = null;
      kapiSesi();
      $('fade').classList.remove('show');
      G.kilit = false; adimAyarla('b1_zemin');
    };
    if (ani) { gir(); return; }
    P.yon = yuz(N.kuleKapi); bekciYerle(); zorlaDurum(bekci, 'kapi'); kapiSesi();
    zamanla(0.4, () => $('fade').classList.add('show'));
    zamanla(1.5, gir);
  }
  // Kule modülü hiç yoksa: kulenin seçimleri seçim kartı olarak (oyun kilitlenmesin)
  function kuleYok() {
    setSet('ic'); b1Sahnele(); bekciB1Koy(); $('fade').classList.remove('show');
    kartliPanel('b1', { metin: [H.metin('b1').slice(-1)[0]], sonra: i => {
      const id = i === 0 ? 'b2' : 'b3'; H.gir(id);
      kartliPanel(id, { sonra: () => b4Basla() });
    } });
  }
  function merdivenNokta(t) {
    try { const p = kule.merdiven(t); if (p && isFinite(p.x) && isFinite(p.y) && isFinite(p.z)) return p; } catch (e) {}
    const a = kn('merdivenAlt'), b = kn('merdivenUst');
    return { x: lerp(a.x, b.x, t), y: lerp(a.y || 0, b.y || 18, t), z: lerp(a.z, b.z, t), yon: Math.atan2(b.x - a.x, b.z - a.z) };
  }
  // ROTUS5 #5 — sahnelenmiş merdiven. Eskiden: 89 basamak 7 sn'de (≈13 basamak/sn, bekçi kayıyordu), kamera yolun 1.5 m
  // gerisinden sarmalla birlikte saniyede ≈126° dönüyordu, sonda lamba odasına sert kesme (duvarın içine). Şimdi: iki kısa
  // bölüm — dipte ilk 8 basamak, tepede son 8 basamak (ya da tersi) — her biri ≈3.2 sn, basamak başına bir adım ve ayak
  // sesi (2.5 basamak/sn, yumuşak hızlanma/yavaşlama, gövde basamak basamak yükselir); aradaki 70 basamak kısa bir
  // karartmayla geçilir. Her bölümde kamera kuyunun içinde SABİT bir yerde (aday tarama: görüş hattı açık, korkuluk/kafes/
  // basamak içinde değil, 1.3–3.2 m), yalnızca bakış bekçiyi yumuşakça izler. İkinci kez ve sonrasında E/Enter geçer.
  const MRD = { tps: 2.5, n: 8, N: 89, dip: 0.32 };
  let merdivenGordu = false;
  try { merdivenGordu = localStorage.getItem('fener3d_merdiven') === '1'; } catch (e) {}
  function merdivenS(sv) { return merdivenNokta(clamp(sv / MRD.N, 0, 1)); }
  // bölüm için sabit kamera yeri
  function merdivenKamYeri(s0, s1) {
    const c = kuleMerkez(), ornek = [];
    for (let i = 0; i <= 5; i++) { const q = merdivenS(lerp(s0, s1, i / 5)); ornek.push({ x: q.x, y: q.y, z: q.z, yon: q.yon }); }
    const yMin = Math.min(ornek[0].y, ornek[5].y), yMax = Math.max(ornek[0].y, ornek[5].y);
    const kn0 = (kule && kule.noktalar) || {}, ag = kn0.agirlikAlt;
    const kafes = ag ? { x: ag.x, z: ag.z } : { x: c.x, z: c.z + 0.42 };
    const eng = gorusEngelleri(), r6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    let iyi = null;
    const ust = yMax > 12, ustSinir = ust ? 19.9 : yMax + 2.6;
    for (let yy = Math.max(0.9, yMin - (yMin > 12 ? 1.6 : -0.4)); yy <= ustSinir; yy += 0.4) for (const r of (ust ? [0.3, 0.55, 0.8, 0.95, 1.25, 1.5] : [0.3, 0.55, 0.8, 0.95])) for (let a = 0; a < 24; a++) {
      if (r > 1 && (yy < 18.4 || yy > 19.9)) continue; // geniş yarıçap yalnız lamba odasında (merdiven ağzından aşağı bakış)
      const ang = a / 24 * Math.PI * 2, x = c.x + Math.sin(ang) * r, z = c.z + Math.cos(ang) * r;
      if (Math.abs(x - kafes.x) < 0.58 && Math.abs(z - kafes.z) < 0.58) continue; // ağırlık kafesi/kuyusu
      let puan = 0, ok = true, acilar = [];
      for (const o of ornek) {
        const hx = o.x - x, hz = o.z - z, d = Math.hypot(hx, hz, o.y + 1.3 - yy);
        if (d < 1.2) { ok = false; break; }
        if (d > 3.2) puan += (d - 3.2) * 2;
        puan += Math.abs(d - 2.0) * 0.4;
        // yüzü görünsün: bekçinin gidiş yönüne göre kamera önde mi
        const ileri = Math.sin(o.yon) * (x - o.x) + Math.cos(o.yon) * (z - o.z);
        if (ileri < 0) puan += 0.5;
        acilar.push(Math.atan2(hx, hz));
      }
      if (!ok) continue;
      let span = 0; for (let i = 1; i < acilar.length; i++) span += Math.abs(aciFark(acilar[i - 1], acilar[i]));
      puan += Math.max(0, span - 1.0) * 3 + span * 0.5;
      // bakış çok dik olmasın (tavana/ayaklara)
      ornek.forEach(o => { const dv = o.y + 1.3 - yy; if (Math.abs(dv) > 1.8) puan += (Math.abs(dv) - 1.8) * 1.5; });
      adayEkle({ x, y: yy, z, puan });
    }
    function adayEkle(a) { if (!iyi || a.puan < iyi[iyi.length - 1].puan || iyi.length < 40) { (iyi = iyi || []).push(a); iyi.sort((p, q) => p.puan - q.puan); if (iyi.length > 40) iyi.length = 40; } }
    if (!iyi) return null;
    const rc = new THREE.Raycaster(), vo = new THREE.Vector3(), vd = new THREE.Vector3();
    for (const a of iyi) {
      // kamera bir şeyin içinde değil (6 yönde 0.22 m boş)
      let bos = true;
      for (const d of r6) { vo.set(a.x, a.y, a.z); vd.set(d[0], d[1], d[2]); rc.set(vo, vd); rc.near = 0; rc.far = 0.22; try { if (rc.intersectObjects(eng, false).length) { bos = false; break; } } catch (e) {} }
      if (!bos) continue;
      // görüş hattı: örneklerin çoğunda göğüs ve baş açık
      let acik = 0;
      for (const o of ornek) { if (gorusAcik(a.x, a.y, a.z, [{ x: o.x, y: o.y + 1.55, z: o.z }])) acik++; if (gorusAcik(a.x, a.y, a.z, [{ x: o.x, y: o.y + 1.05, z: o.z }])) acik++; }
      a.acik = acik;
      if (acik >= 11) return a;
    }
    iyi.sort((p, q) => (q.acik || 0) - (p.acik || 0) || p.puan - q.puan);
    return iyi[0].acik != null ? iyi[0] : null;
  }
  function merdivenYuru(yukari, bitince) {
    G.kilit = true; adimAyarla(null); K.sabit = null; K.kadraj = null; K.film = null; K.bati = null;
    const bol = yukari ? [[0, MRD.n], [MRD.N - MRD.n, MRD.N]] : [[MRD.N, MRD.N - MRD.n], [MRD.n, 0]];
    const p0 = merdivenS(bol[0][0]), a = { x: P.x, y: P.y, z: P.z };
    const kam = [merdivenKamYeri(bol[0][0], bol[0][1]), merdivenKamYeri(bol[1][0], bol[1][1])];
    zorlaDurum(bekci, 'yuru'); try { bekci.setHiz(1.0); } catch (e) {}
    const yon0 = P.yon, yon1 = (p0.yon != null ? p0.yon : P.yon) + (yukari ? 0 : Math.PI);
    tween(0.45, k => { const e = k * k * (3 - 2 * k); P.x = lerp(a.x, p0.x, e); P.z = lerp(a.z, p0.z, e); P.y = P.gy = lerp(a.y, p0.y, e); P.yon = yon0 + aciFark(yon0, yon1) * e; bekciYerle(); }, () => {
      const sureB = MRD.n / MRD.tps;
      G.tirman = { t: bol[0][0] / MRD.N, yukari, bitince, bol, kam, b: 0, u: 0, faz: 'yuru', fazT: 0, adim: 0, son: -1, sureB, gec: merdivenGordu, ilerleme: 0, sure: sureB * 2 + MRD.dip * 2 + 0.3 };
      K.mdP = null; K.mdL = null;
      hedef(yukari ? 'Lamba odasına çıkıyorsun…' : 'Merdivenden iniyorsun…', merdivenGordu ? (dokunmatik ? 'Geçmek için E düğmesine dokun.' : 'Geçmek için E ya da Enter.') : '');
    });
  }
  function fadeKisa(goster) { const f = $('fade'); f.style.transitionDuration = MRD.dip + 's'; f.classList.toggle('show', goster); }
  // E / Enter: ikinci kez ve sonrasında merdiveni geç (kısa karartma, bekçi varış noktasında)
  function merdivenGec() {
    const m = G.tirman; if (!m || !m.gec || m.faz === 'son' || m.faz === 'gec') return;
    m.faz = 'gec'; m.fazT = 0; fadeKisa(true);
  }
  function tirmanAdim(dt) {
    const m = G.tirman; if (!m) return;
    m.fazT += dt;
    const bol = m.bol[m.b], yonIsaret = bol[1] >= bol[0] ? 1 : -1;
    if (m.faz === 'yuru') {
      m.u = Math.min(1, m.fazT / m.sureB);
      // yumuşak başla/dur: hız uçlarda ortalamanın yarısı, ortada 1.5 katı
      const q = MRD.n * (m.u - 0.5 * Math.sin(2 * Math.PI * m.u) / (2 * Math.PI));
      const i = Math.min(MRD.n - 1, Math.floor(q)), f = q - i, e = f * f * (3 - 2 * f);
      const sYat = bol[0] + yonIsaret * q, sDik = bol[0] + yonIsaret * (i + e);
      const pYat = merdivenS(sYat), pDik = merdivenS(sDik);
      P.x = pYat.x; P.z = pYat.z; P.y = P.gy = pDik.y; P.vx = P.vz = 0;
      const yon = (pYat.yon != null ? pYat.yon : P.yon) + (m.yukari ? 0 : Math.PI);
      P.yon += aciFark(P.yon, yon) * Math.min(1, dt * 8);
      bekciYerle();
      m.t = sYat / MRD.N;
      const hizCarpan = 1 - 0.5 * Math.cos(2 * Math.PI * m.u);
      try { bekci.setHiz(0.33 * MRD.tps * hizCarpan); } catch (e2) {}
      if (bekci && bekci.durum !== 'yuru') zorlaDurum(bekci, 'yuru');
      if (i !== m.son) { if (m.son >= 0 || m.b > 0) { ayakSesi(false, false); tikSesi(0.1); } m.son = i; }
      m.ilerleme = clamp((m.b * (m.sureB + MRD.dip * 2) + m.fazT) / m.sure, 0, 1);
      if (m.u >= 1) {
        m.faz = m.b === 0 ? 'dip' : 'son'; m.fazT = 0; fadeKisa(true);
        try { bekci.setHiz(0); } catch (e2) {}
      }
    } else if (m.faz === 'dip') { // karartma: altta ikinci bölümün başına geç
      if (m.fazT >= MRD.dip + 0.05) {
        m.b = 1; m.u = 0; m.son = -1; m.faz = 'yuru'; m.fazT = 0;
        const p = merdivenS(m.bol[1][0]); P.x = p.x; P.z = p.z; P.y = P.gy = p.y;
        P.yon = (p.yon != null ? p.yon : P.yon) + (m.yukari ? 0 : Math.PI); bekciYerle();
        K.mdP = null; K.mdL = null; fadeKisa(false);
      }
    } else if (m.faz === 'son' || m.faz === 'gec') { // son karartma (ya da geçiş): varış
      if (m.fazT >= MRD.dip + 0.05) {
        const z = merdivenS(m.bol[1][1]); P.x = z.x; P.z = z.z; P.y = P.gy = z.y; m.t = m.bol[1][1] / MRD.N; bekciYerle();
        G.tirman = null; hedef(''); K.mdP = null; K.mdL = null;
        try { bekci.setHiz(0); } catch (e2) {}
        zorlaDurum(bekci, 'dur');
        merdivenGordu = true; try { localStorage.setItem('fener3d_merdiven', '1'); } catch (e2) {}
        fadeKisa(false);
        setTimeout(() => { const f = $('fade'); if (!f.classList.contains('show') || f.style.transitionDuration) f.style.transitionDuration = ''; }, MRD.dip * 1000 + 50);
        if (m.bitince) m.bitince();
      }
    }
  }
  const _mk = new THREE.Vector3(), _ml = new THREE.Vector3();
  function merdivenKamera(dt) {
    const m = G.tirman, kam = m.kam[m.b];
    if (kam) _mk.set(kam.x, kam.y, kam.z);
    else { const q = merdivenS(m.t * MRD.N - (m.yukari ? 5 : -5)); _mk.set(q.x, q.y + 2.2, q.z); } // yedek: eski arkadan-yukarıdan
    if (!K.mdP) K.mdP = _mk.clone(); else K.mdP.lerp(_mk, Math.min(1, dt * 5));
    _ml.set(P.x, P.y + 1.3, P.z);
    if (!K.mdL) K.mdL = _ml.clone(); else K.mdL.lerp(_ml, Math.min(1, dt * 4));
    camera.position.copy(K.mdP);
    camera.lookAt(K.mdL);
    K.yaw = Math.atan2(K.mdP.x - P.x, K.mdP.z - P.z); K.mesafe = Math.min(3, Math.hypot(K.mdP.x - P.x, K.mdP.z - P.z) + 0.5);
  }
  function merdivenCik() {
    const a = kn('merdivenAlt');
    G.kilit = true; adimAyarla(null);
    bekciYuru(a, () => merdivenYuru(true, () => {
      kuleKat('lamba');
      const u = kn('merdivenUst'); oyuncuKonum(u.x, u.z, P.yon);
      K.mdP = null; K.yaw = P.yon + Math.PI; K.pitch = 0.32; K.mesafe = K.hedefMesafe = 2.2;
      G.kilit = false; adimAyarla('b1_cark');
    }), 1.3);
  }

  /* ---- kurma: ağırlığı çek (basılı tut ya da art arda bas, ≈3 sn) ---- */
  function sarmaBasla() {
    const c = kn('cark'), cn = nesne(c);
    G.kilit = true; adimAyarla(null);
    bekciYuru(c, () => {
      P.yon = yuz(cn); bekciYerle();
      zorlaDurum(bekci, 'zincir', { hedef: nv(cn), hiz: 0 });
      G.kilit = false;
      G.mini = { tip: 'sarma', u: 0, tik: 0, son: -9, aktif: false };
      OA.innerHTML = '';
      OA.appendChild(el('p', '', dokunmatik ? 'Ağırlığı tepeye çek: E düğmesini basılı tut ya da art arda dokun.' : 'Ağırlığı tepeye çek: E\'yi basılı tut ya da art arda bas.'));
      const mt = el('div', 'meter'), dol = el('div', 'zone'); dol.style.left = '0'; dol.style.width = '0%'; mt.appendChild(dol); OA.appendChild(mt);
      const b = el('button', 'big', 'Çek'); b.type = 'button'; b.addEventListener('click', sarmaBas);
      const sat = el('div', 'satir'); sat.appendChild(b); OA.appendChild(sat);
      OA.classList.remove('gizli');
      G.mini.dol = dol; hedef(''); serbestSinif();
    }, 1.2, cn);
  }
  function sarmaBas() { const m = G.mini; if (!m || m.tip !== 'sarma') return; m.u = Math.min(1, m.u + 0.1); m.son = T; }
  function sarmaAdim(dt) {
    const m = G.mini; if (!m || m.tip !== 'sarma' || G.duraklat) return;
    const basili = !PNL.acik && (tus.KeyE || tus.Space || btnEBasili);
    if (basili) m.u = Math.min(1, m.u + dt / 3);
    const aktif = basili || T - m.son < 0.4;
    if (aktif !== m.aktif) { m.aktif = aktif; zorlaDurum(bekci, 'zincir', { hedef: nv(nesne(kn('cark'))), hiz: aktif ? 1 : 0 }); }
    if (Math.abs((KD.agirlik || 0) - m.u) > 0.01) kuleAgirlik(m.u);
    if (m.u - m.tik >= 0.06) { m.tik = m.u; cirtSesi(); }
    if (m.dol) m.dol.style.width = (m.u * 100).toFixed(1) + '%';
    if (m.u >= 1) sarmaBitti();
  }
  function sarmaBitti() {
    G.mini = null; oyunAniGizle(); zorlaDurum(bekci, 'dur');
    kuleAgirlik(1); kilitSesi();
    tween(1.5, k => kuleMercek(lerp(0.35, 1, k)));
    G.ilerleme = T;
    adimAyarla('b1_secim');
  }
  // b1'in seçimleri lamba odasında eylem: oku → b2 · pencereden bak → b2 değil b3 · aşağı inmeye kalkarsa b3 merdiven başında
  const b1Izin = i => H.secenekler('b1').some(x => x.i === i);
  function b1Sec(i, yer) {
    if (!b1Izin(i)) return;
    H.sec('b1', i);
    if (i === 0) b2Basla(); else b3Basla(yer);
  }
  // Batıya bakış: kamera bekçinin yanında (halka boyunca), bakış bekçi ile batı camının arasına → ikisi de kadrajda
  function batiyaBak() { K.kadraj = null; K.sabit = null; if (K.film && K.film.kule) K.film = null; K.bati = { t0: T }; }
  const _bc = new THREE.Vector3(), _bl = new THREE.Vector3(), _bk = new THREE.Vector3(), _bt = new THREE.Vector3();
  function batiKamera(dt) {
    const b = nesne(kn('bati')), c = kuleMerkez(), h = kuleHalka();
    let dx = b.x - P.x, dz = b.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    // halka teğeti: merkezden bekçiye dik; batı hedefinden uzak tarafı değil, yakın tarafı seç
    let rx = P.x - c.x, rz = P.z - c.z; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    let tx = -rz, tz = rx; if (tx * dx + tz * dz > 0) { tx = -tx; tz = -tz; }
    let cx = P.x + tx * 1.1 - dx * 0.35, cz = P.z + tz * 1.1 - dz * 0.35;
    let qx = cx - c.x, qz = cz - c.z; const ql = Math.hypot(qx, qz) || 1, qr = clamp(ql, h.ic + 0.08, h.dis - 0.08); cx = c.x + qx / ql * qr; cz = c.z + qz / ql * qr;
    _bc.set(cx, P.y + 1.85, cz);
    _bk.set(P.x, P.y + 1.45, P.z); _bt.set(b.x, b.y != null ? b.y : P.y - 20, b.z); // batıdaki gözcü ışığının kendisi
    const a1 = _bk.clone().sub(_bc).normalize(), a2 = _bt.clone().sub(_bc).normalize();
    _bl.copy(_bc).addScaledVector(a1.add(a2).normalize(), 3);
    // panel alttayken bakışı indir: ışık ve bekçi ekranın üst yarısında kalsın
    const pv = PNL.acik && !$('panel').classList.contains('hide') && panelKaymasi() === 0 ? (innerHeight > innerWidth ? 1.2 : 0.6) : 0;
    K.bPv = lerp(K.bPv || 0, pv, Math.min(1, dt * 2.5)); _bl.y -= K.bPv;
    if (!K.bP) K.bP = camera.position.clone();
    K.bP.lerp(_bc, Math.min(1, dt * 4));
    camera.position.copy(K.bP); camera.lookAt(_bl);
    K.yaw = Math.atan2(K.bP.x - P.x, K.bP.z - P.z); K.mesafe = 1.0;
  }
  /* ---- b2: ışık konuşur ---- */
  function b2Basla() {
    G.sahne = 'b2'; G.kilit = true; adimAyarla(null);
    H.gir('b2');
    const p = H.metin('b2'), ok = kn('okuma');
    ledger(SC.b2);
    bekciYuru(ok, () => {
      const lens = nesne(kn('mercek'));
      zorlaDurum(bekci, 'oku', { hedef: nv(lens) });
      kadraj([bekci], { yon: P.yon, pitch: 0.22 });
      zamanla(0.9, () => panelAc({ zaman: H.zaman('b2').replace(':', '.'), baslik: SC.b2.title, metin: p.slice(0, 3), kapaninca: () => b2Isik(p) }));
    }, 1.2, nesne(kn('mercek')));
  }
  function b2Isik(p) {
    G.kilit = true;
    kuleGozcu('UKU');
    const b = kn('bati');
    zorlaDurum(bekci, 'dur');
    bekciYuru(b, () => {
      P.yon = yuz(nesne(b)); bekciYerle(); batiyaBak();
      zamanla(2.2, () => panelAc({ zaman: H.zaman('b2').replace(':', '.'), baslik: SC.b2.title, metin: p.slice(3),
        kapaninca: () => { K.bati = null; K.hedefMesafe = 2.2; G.kilit = false; adimAyarla('b2_karar'); } }));
    }, 1.1, nesne(b));
  }
  function b2Karar(i) {
    H.sec('b2', i);
    G.kilit = true; adimAyarla(null);
    if (i === 0) {
      const ks = nesne(kn('kasa')); P.yon = yuz(ks); bekciYerle();
      zorlaDurum(bekci, 'sakla', { hedef: nv(ks), kol: 'R', onBirak: () => rumble(0, .12, .3, 1200) });
      zamanla(1.3, inisBasla);
    } else {
      zorlaDurum(bekci, 'gomlek', { onBirak: () => rumble(0, .05, .2, 2400) });
      zamanla(1.1, inisBasla);
    }
  }
  /* ---- b3: uzun, kısa, uzun ---- */
  function b3Basla(yer) {
    G.sahne = 'b3'; G.kilit = true; adimAyarla(null);
    H.gir('b3');
    kuleGozcu('UKU');
    const sonra = () => {
      P.yon = yuz(nesne(kn('bati'))); bekciYerle(); batiyaBak();
      zamanla(2.0, () => sahnePaneli('b3', () => { K.bati = null; K.hedefMesafe = 2.2; G.kilit = false; adimAyarla('b3_karar'); }));
    };
    if (yer === 'merdiven') { zorlaDurum(bekci, 'dur'); sonra(); }
    else bekciYuru(kn('bati'), sonra, 1.1, nesne(kn('bati')));
  }
  function b3Karar(i) {
    H.sec('b3', i);
    G.kilit = true; adimAyarla(null);
    if (i === 0) {
      const pr = nesne(kn('perde')); P.yon = yuz(pr); bekciYerle();
      let indi = false; const indir = () => { if (indi) return; indi = true; kulePerde(1); rumble(0, .2, .4, 500); };
      zorlaDurum(bekci, 'perdeCek', { hedef: nv(pr), tut: true, kol: 'R', onCek: indir });
      zamanla(0.45, indir); // karakter onCek çağırmazsa yedek
      zamanla(1.4, () => { zorlaDurum(bekci, 'perdeCek', { hedef: nv(pr), tut: false, kol: 'R' }); kulePerde(0); rumble(0, .15, .4, 500); });
      zamanla(1.9, () => { zorlaDurum(bekci, 'dur'); batiyaBak(); });
      zamanla(2.1, () => kuleGozcuSon());
      zamanla(3.6, () => { K.bati = null; inisBasla(); });
    } else inisBasla();
  }
  /* ---- iniş ve dönüş ---- */
  function inisBasla() {
    G.kilit = true; adimAyarla(null); K.sabit = null; K.bati = null; kadrajBirak();
    bekciYuru(kn('merdivenUst'), () => merdivenYuru(false, () => {
      kuleKat('zemin');
      const a = kn('merdivenAlt'); oyuncuKonum(a.x, a.z, P.yon);
      K.mdP = null; K.yaw = P.yon + Math.PI; K.pitch = 0.3; K.mesafe = K.hedefMesafe = 2.6;
      G.kilit = false; adimAyarla('b_don');
    }), 1.2);
  }
  function lojmanaDon() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(kn('kapi')); bekciYerle(); zorlaDurum(bekci, 'kapi'); kapiSesi();
    zamanla(0.4, () => $('fade').classList.add('show'));
    zamanla(1.5, () => {
      kuleGozcu(null);
      setSet('ic'); b1Sahnele(); bekciB1Koy();
      // içeri yeni girmiş: kapının hemen içinde
      const g = onune(ICN.giris, ICN.soba, 0.9); oyuncuKonum(g.x, g.z, yonNokta(ICN.giris)); K.yaw = P.yon + Math.PI;
      $('fade').classList.remove('show');
      zamanla(0.7, b4Basla);
    });
  }

  /* ---- b4 / b8: konuşma seçimi ---- */
  const KONUS = { halil: 'b5', nermin: 'b6', sevket: 'b7' };
  const lambaIzin = () => (G.adim === 'b4' || G.adim === 'b8') && H.secenekler(G.adim).some(x => x.c.to === G.adim);
  const konusIzin = ad => (G.adim === 'b4' || G.adim === 'b8') && H.secenekler(G.adim).some(x => x.c.to === KONUS[ad]);
  function halilKonusYer() { return H.S.via === 'sakla' ? ICN.arkaKapi : kisiPos(halil, ICN.tabure); }
  function b4Basla() {
    G.sahne = 'b4'; G.kilit = true; adimAyarla(null);
    kadraj(H.has('GARIP_CEVAP') ? [bekci, KISI.sevket] : [bekci, KISI.sevket, halil]);
    if (H.has('GARIP_CEVAP')) G.bakHedef = Object.assign(b1BakHedef(), { sevket: basNoktasi(bekci).clone() });
    sahnePaneli('b4', () => { G.bakHedef = b1BakHedef(); telsizKapak(false); G.kilit = false; adimAyarla('b4'); });
  }
  function lambaSok() {
    const id = G.adim, x = H.secenekler(id).find(x => x.c.to === id); if (!x) return;
    G.kilit = true; adimAyarla(null);
    const tb = ICN.telsizBak;
    P.yon = yuz(tb); bekciYerle();
    zorlaDurum(bekci, 'uzat', { hedef: nv(tb), kol: 'R' });
    G.bakHedef = Object.assign(G.bakHedef || {}, { bekci: tb });
    telsizKapak(true); rumble(0, .18, .3, 900);
    zamanla(1.0, () => { telsizLamba(false); rumble(0, .1, .15, 2600); });
    zamanla(1.6, () => {
      H.sec(id, x.i);
      zorlaDurum(bekci, 'dur'); if (G.bakHedef) delete G.bakHedef.bekci;
      sahnePaneli(id, () => { telsizKapak(false); G.kilit = false; adimAyarla(id); });
    });
  }
  function konus(ad) {
    const id = G.adim, x = H.secenekler(id).find(x => x.c.to === KONUS[ad]); if (!x) return;
    H.sec(id, x.i);
    konusmaBasla(KONUS[ad]);
  }
  /* ---- b5 / b6 / b7: baş başa ---- */
  function konusmaBasla(id) {
    G.sahne = id; G.kilit = true; adimAyarla(null); kadrajBirak();
    H.gir(id);
    const via = H.S.via, N2 = ic2Noktalar();
    // n eylem bitince fn (bir kez)
    const sayac = (n, fn) => { let k = n, oldu = false; return () => { if (--k > 0 || oldu) return; oldu = true; fn(); }; };
    const kart = () => kartliPanel(id, { sonra: (i, c) => konusmaSonu(id, c) });
    if (id === 'b5' && via === 'verdi') {
      // Şevket odun almaya çıkar; bekçi kelepçeli Halil'in yanına çömelir
      const s = KISI.sevket, kp = kapiNoktalari('dis'), hp = halil.root.position;
      const ikisi = sayac(2, () => {
        G.bakHedef = Object.assign(b1BakHedef(), { halil: basNoktasi(bekci).clone() });
        zorlaDurum(halil, 'fisilda', { hedef: basNoktasi(bekci).clone(), yukseklik: koltukYuk(b1Yerler().halil.p), otur: true, boru: nv(ICN.boru) });
        kadraj([bekci, halil], { pitch: 0.26 }); zamanla(0.5, kart);
      });
      zorlaDurum(s, 'dur');
      planYuru(s, [{ git: kp.ic }, { fn: () => { kapiAyarla('dis', true); kapiSesi(); } }, { kapi: 'dis' }, { duz: kp.ag }, { duz: kp.dis }], {
        hiz: 1.2, bitince: () => { s.root.visible = false; kapiAyarla('dis', false); kapiSesi(); P2.sevketDisarda = true; rumble(0.3, .4, 1.2, 180); ikisi(); }
      });
      // bekçi, Şevket kapıdan çıkarken Halil'in yanına geçer
      zamanla(1.2, () => bekciYuru(onune(hp, ICN.giris, 0.7), () => { P.yon = yuz(hp); bekciYerle(); zorlaDurum(bekci, 'comel', { bak: basNoktasi(halil).clone() }); ikisi(); }, 1.3, hp));
      return;
    }
    if (id === 'b5' && via === 'sakla') {
      // yemek bahanesiyle arka odaya: kâse elde
      const kp = kapiNoktalari('arka');
      sutKur().visible = true; sutEl = { k: bekci, side: 'R' };
      kapiAyarla('arka', true);
      planYuru(bekci, [{ git: kp.ic }, { kapi: 'arka' }, { gec: kp.ag }, { gec: N2.arkaIc }], { hiz: 1.2, bitince: () => {
        const hp = halil.root.position; P.yon = yuz(hp); bekciYerle();
        zorlaDurum(bekci, 'uzat', { hedef: halil.el ? halil.el('R') : nv(hp), kol: 'R' });
        kisiBak(halil, P); G.bakHedef = Object.assign(b1BakHedef(), { halil: basNoktasi(bekci).clone() });
        zamanla(1.1, () => { sutEl = { k: halil, side: 'R' }; zorlaDurum(bekci, 'comel', { bak: basNoktasi(halil).clone() }); });
        kadraj([bekci, halil], { pitch: 0.22 });
        zamanla(1.6, kart);
      } });
      return;
    }
    if (id === 'b5') {
      // belirsiz: ağırlık zincirini yağlamak için merdiven boşluğuna (kulenin zemin katı)
      $('fade').classList.add('show');
      zamanla(1.0, () => {
        if (kule) {
          setSet('kule'); kuleKat('zemin'); kisileriGizle();
          const ag = kn('agirlikAlt'), g = kn('giris');
          const by = yakinZemin(lerp(ag.x, g.x, 0.55), lerp(ag.z, g.z, 0.55), 1.5) || g;
          oyuncuKonum(by.x, by.z, Math.atan2(ag.x - by.x, ag.z - by.z));
          zorlaDurum(bekci, 'uzat', { hedef: new THREE.Vector3(ag.x, (ag.y || 1) + 0.3, ag.z), kol: 'R' });
          let hq = null; for (const s of [1, -1]) { const q = yakinZemin(P.x + Math.cos(P.yon) * 0.85 * s, P.z - Math.sin(P.yon) * 0.85 * s, 0.6); if (q) { hq = q; break; } }
          hq = hq || yakinZemin(g.x, g.z, 1) || g;
          halil.root.visible = true; kisiYer(halil, hq, 'fisilda'); kisiBak(halil, P, true);
          zorlaDurum(halil, 'fisilda', { hedef: basNoktasi(bekci).clone() });
          G.bakHedef = { halil: basNoktasi(bekci).clone() };
          K.yaw = P.yon + Math.PI; K.pitch = 0.25; K.mesafe = K.hedefMesafe = 2.4;
        }
        $('fade').classList.remove('show');
        // (ARAYUZ4 geri bildirimi) ağırlık kafesi kadrajı kesmesin: halka üstünde görüş hattı denetimli kule kadrajı
        zamanla(0.6, () => { if (kule && SET === 'kule') kuleKadraj([bekci, halil], { yuk: 1.6 }); else kadraj([bekci, halil], { pitch: 0.22 }); zamanla(0.6, kart); });
      });
      return;
    }
    if (id === 'b6') {
      // kahve bahanesiyle mutfak; Can battaniyeye sarılı soba başında
      kahve(true);
      const n = KISI.nermin, c = KISI.can, sp = onune(ICN.soba, ICN.giris, 1.25);
      const ucu = sayac(3, () => { kisiBak(n, P); P.yon = yuz(n.root.position); bekciYerle(); kadraj([bekci, n], { pitch: 0.2 }); zamanla(0.5, kart); });
      const a = ucu, b = ucu, cc = ucu;
      try { c.setAksesuar && c.setAksesuar({ battaniye: true }); } catch (e) {}
      kisiYuru(c, { x: sp.x, z: sp.z, yon: Math.atan2(ICN.soba.x - sp.x, ICN.soba.z - sp.z) }, 'uyukla', { yukseklik: 0.32 }, cc, 0.9);
      zamanla(1.2, () => kisiYuru(n, N2.mutfakKahve2, 'canta', null, a, 1.1));
      bekciYuru(N2.mutfakKahve1, b, 1.4, N2.mutfakKahve2);
      return;
    }
    // b7: soba başında, Şevket'in yanında
    const s = KISI.sevket, sp = s.root.position, sy = s.root.rotation.y;
    let yer = null;
    for (const yan of [1, -1]) {
      const x = sp.x + Math.cos(sy) * 0.8 * yan, z = sp.z - Math.sin(sy) * 0.8 * yan;
      if (zemin(x, z) != null && !kisiListesi().some(k => k !== bekci && k !== s && k.root.visible && Math.hypot(k.root.position.x - x, k.root.position.z - z) < 0.6)) { yer = { x, z }; break; }
    }
    if (!yer) yer = onune(sp, ICN.giris, 0.85);
    bekciYuru(yer, () => {
      P.yon = sy + aciFark(sy, yuz(sp)) * 0.45; bekciYerle();
      zorlaDurum(bekci, 'otur', { yukseklik: 0.45, eller: 'diz' });
      zamanla(0.5, () => { zorlaDurum(s, 'sigara', { hedef: bekci.el ? bekci.el('R') : null, yukseklik: koltukYuk(b1Yerler().sevket.p) }); kisiBak(s, P); });
      G.bakHedef = Object.assign(b1BakHedef(), { sevket: basNoktasi(bekci).clone() });
      kadraj([bekci, s], { pitch: 0.22 });
      zamanla(1.4, kart);
    }, 1.4, sp);
  }
  function konusmaSonu(id, c) {
    const to = H.hedefi(c);
    if (id === 'b6' && H.S.out === 'n_ver' && KISI.nermin) {
      // Nermin çantadan Ziya'nın defterini çıkarıp uzatır
      G.kilit = true;
      zorlaDurum(KISI.nermin, 'uzat', { hedef: bekci.el ? bekci.el('R') : null, kol: 'R', tasi: 'defter' });
      zamanla(1.2, () => zorlaDurum(bekci, 'uzat', { hedef: KISI.nermin.el ? KISI.nermin.el('R') : null, kol: 'R', tasi: 'defter' }));
      zamanla(1.9, () => { zorlaDurum(KISI.nermin, 'canta'); zorlaDurum(bekci, 'dur'); konusmaSonuDevam(to); });
      return;
    }
    konusmaSonuDevam(to);
  }
  function konusmaSonuDevam(to) {
    if (to === 'e_teslim') teslimBasla();
    else if (to === 'b8') b8Goster();
    else act2SonBasla();
  }
  function b8Goster() {
    G.sahne = 'b8'; G.kilit = true; adimAyarla(null);
    sahnePaneli('b8', () => geriDon(() => { G.kilit = false; adimAyarla('b8'); }));
  }
  // Konuşmadan sonra herkes b1'deki yerine (yürüyerek; set değiştiyse karartma altında)
  function geriDon(sonra) {
    kadrajBirak(); G.bakHedef = b1BakHedef(); proplariGizle();
    try { KISI.can && KISI.can.setAksesuar && KISI.can.setAksesuar({ battaniye: false }); } catch (e) {}
    let tamam = false;
    const bitir = () => { if (tamam) return; tamam = true; kahve(false); if (sonra) sonra(); };
    if (SET !== 'ic') {
      $('fade').classList.add('show');
      zamanla(1.0, () => { setSet('ic'); b1Sahnele(); bekciB1Koy(); $('fade').classList.remove('show'); zamanla(0.5, bitir); });
      return;
    }
    const Y = b1Yerler(); let bekle = 1;
    const bir = () => { if (--bekle <= 0) bitir(); };
    B1_SIRA.forEach(([ad, f]) => {
      const k = f(), r = Y[ad]; if (!k) return;
      const pos = k.root.position, uzak = !k.root.visible || Math.hypot(pos.x - r.p.x, pos.z - r.p.z) > 0.15;
      if (!uzak) { zorlaDurum(k, r.d, r.o()); if (r.p.yon != null) aciKoy(k, r.p.yon); return; }
      bekle++;
      const yerine = () => { kisiYer(k, r.p, r.d, r.o()); bir(); };
      if (ad === 'sevket' && P2.sevketDisarda) {
        const kp = kapiNoktalari('dis'); P2.sevketDisarda = false;
        kisiYer(k, kp.dis, 'yuru'); kisiBak(k, kp.ic, true);
        kapiAyarla('dis', true); kapiSesi();
        planYuru(k, [{ kapi: 'dis' }, { duz: kp.ag }, { duz: kp.ic }, { fn: () => { kapiAyarla('dis', false); kapiSesi(); } }, { git: r.p }], { hiz: 1.1, sonDurum: r.d, sonOpts: r.o(), yon: r.p.yon, bitince: yerine });
      } else kisiYuru(k, r.p, r.d, r.o(), yerine, 1.0);
    });
    // bekçi: ayağa kalkar; arka odadaysa çıkar; odanın ortasına
    zorlaDurum(bekci, 'dur');
    const by = bekciB1Yer();
    const bp = [];
    if (H.S.via === 'sakla' && P.z < ICN.arkaKapi.z - 0.3) { const kp = kapiNoktalari('arka'); bp.push({ gec: kp.ag }, { gec: kp.ic }); }
    bp.push({ git: by });
    bekle++;
    planYuru(bekci, bp, { hiz: 1.4, yon: Math.atan2(ICN.soba.x - by.x, ICN.soba.z - by.z), bitince: bir });
    bir();
    zamanla(14, () => { if (!tamam) { console.warn('[oyun] geri dönüş zaman aşımı; yerlere konuluyor'); hepsiniYerine(); bitir(); } });
  }
  function hepsiniYerine() { B1_SIRA.forEach(([, f]) => { const k = f(); if (k) { YURUYEN.delete(k); } }); YURUYEN.delete(bekci); b1Sahnele(); bekciB1Koy(); }

  /* ---- e_teslim ---- */
  function teslimBasla() {
    G.sahne = 'e_teslim'; G.kilit = true; adimAyarla(null);
    const p = H.metin('e_teslim'), s = KISI.sevket, n = KISI.nermin, N2 = ic2Noktalar();
    ledger(SC.e_teslim);
    zorlaDurum(bekci, 'dur');
    zorlaDurum(s, 'dur'); kisiBak(s, P);
    zamanla(0.4, () => { zorlaDurum(s, 'uzat', { hedef: basNoktasi(bekci).clone().add(new THREE.Vector3(0, -0.25, 0)), kol: 'R' }); rumble(0, .15, .3, 400); });
    kadraj([bekci, s], { pitch: 0.2 });
    zamanla(1.0, () => panelAc({ zaman: H.zaman('e_teslim').replace(':', '.'), baslik: SC.e_teslim.title, metin: p.slice(0, 1), kapaninca: () => {
      // Nermin mutfakta uyukluyor; çanta el değiştirir
      $('fade').classList.add('show');
      zamanla(0.9, () => {
        zorlaDurum(s, 'dur');
        const mk = N2.mutfakKahve2; kisiYer(n, mk, 'uyukla', { yukseklik: 0.45 });
        kahve(true);
        $('fade').classList.remove('show');
        const yer = onune(mk, ICN.soba, 0.75);
        bekciYuru(yer, () => {
          P.yon = yuz(n.root.position); bekciYerle();
          zorlaDurum(bekci, 'uzat', { hedef: kalcaNoktasi(n), kol: 'R' });
          kadraj([bekci, n], { pitch: 0.24 });
          zamanla(1.0, () => {
            if (gercekKarakter(bekci)) { try { n.setAksesuar && n.setAksesuar({ canta: false }); } catch (e) {} zorlaDurum(bekci, 'uzat', { hedef: nv(onune(P, ICN.soba, 0.5)).setY(0.95), kol: 'R', tasi: 'canta' }); }
            else { const c = cantaKur(); c.visible = true; P2.cantaEl = { k: bekci, side: 'R' }; zorlaDurum(bekci, 'dur'); }
          });
          zamanla(1.8, () => {
            const sp = s.root.position, hy = onune(sp, P, 0.75);
            bekciYuru(hy, () => {
              P.yon = yuz(sp); bekciYerle(); kisiBak(s, P);
              const gk = gercekKarakter(bekci);
              zorlaDurum(bekci, 'uzat', Object.assign({ hedef: s.el ? s.el('R') : nv(sp), kol: 'R' }, gk ? { tasi: 'canta' } : {}));
              zorlaDurum(s, 'uzat', { hedef: bekci.el ? bekci.el('R') : null, kol: 'R' });
              kadraj([bekci, s], { pitch: 0.2 });
              zamanla(0.9, () => {
                if (gk) zorlaDurum(s, 'uzat', { hedef: nv(onune(sp, P, 0.4)).setY(0.9), kol: 'R', tasi: 'canta' }); else P2.cantaEl = { k: s, side: 'R' };
                zorlaDurum(bekci, 'dur');
              });
              zamanla(1.6, () => { if (!gk) zorlaDurum(s, 'dur'); sahnePaneli('e_teslim', null, { metin: p.slice(1) }); });
            }, 1.3, sp);
          });
        }, 1.3, n.root.position);
      });
    } }));
  }

  /* ---- act2_end: gece yarısı ---- */
  function act2SonBasla() {
    G.sahne = 'act2_end'; G.kilit = true; adimAyarla(null);
    H.gir('act2_end');
    const p = H.metin('act2_end');
    ledger(SC.act2_end);
    const i12 = p.findIndex(x => typeof x === 'string' && x.indexOf('Saat on iki.') === 0);
    const iNer = p.findIndex(x => typeof x === 'string' && x.indexOf('Nermin önüne geçiyor.') === 0);
    const A0 = p[0] ? [p[0]] : [], A = p.slice(1, i12 + 1), B = p.slice(i12 + 1, iNer), C = p.slice(iNer);
    const zaman = H.zaman('act2_end').replace(':', '.'), baslik = SC.act2_end.title;
    const parca = (metin, kapaninca) => panelAc({ zaman, baslik, metin, kapaninca });
    gemi(0.35);
    const adimA = () => geriDon(() => { G.kilit = true; act2SonA(A, () => act2SonB(B, () => act2SonC(C))); });
    if (A0.length) parca(A0, adimA); else adimA();
    G.act2Parca = { A0, A, B, C };
    function act2SonA(metin, sonra) {
      const t = H.S.talked, via = H.S.via;
      const kisiler = [bekci];
      if (!t.includes('sevket')) {
        // bütün bu süre telsizin yanında oturdu: şimdi kalkıyor
        const s = KISI.sevket, tp = ICN.telsiz, yan = yakinZemin(tp.x - 0.75, tp.z + 0.35, 1) || tp;
        kisiYer(s, { x: yan.x, z: yan.z, yon: Math.atan2(ICN.telsizBak.x - yan.x, ICN.telsizBak.z - yan.z) }, 'telsizde', { yukseklik: 0.45, hedef: nv(ICN.telsizBak), kol: 'R' });
        zamanla(2.2, () => { zorlaDurum(s, 'dur'); rumble(0, .1, .2, 600); });
        kisiler.push(s);
      }
      if (!t.includes('nermin')) {
        const c = KISI.can; zorlaDurum(c, 'dur');
        // ROTUS5 #7: bekçi aynı anda Halil'in yanına yürüyorsa Can onun VARACAĞI yere göre durur (eskiden bekçinin o anki
        // yerine göre 0.6 m → bekçi Can'ın üstüne yürüyüp kökler 0.30 m'ye iniyordu)
        const bSon = !t.includes('halil') ? onune(halil.root.position, ICN.giris, 0.8) : { x: P.x, z: P.z };
        const cHedef = yanindaYer(bSon, !t.includes('halil') ? halil.root.position : ICN.soba, [halil, KISI.nermin, KISI.sevket], 0.7) || onune(bSon, ICN.soba, 0.65);
        kisiYuru(c, cHedef, 'kagit', { hedef: basNoktasi(bekci).clone(), kol: 'R' }, () => { kisiBak(c, P); zorlaDurum(c, 'kagit', { hedef: basNoktasi(bekci).clone(), kol: 'R' }); }, 0.9);
        kisiler.push(c);
      }
      if (!t.includes('halil')) {
        // bekçi Halil'in yanından geçer; Halil fısıldar (kelepçeliyse kelepçesini şıngırdatıp)
        const hp = halil.root.position, gec = onune(hp, ICN.giris, 0.8);
        bekciYuru(gec, () => {
          P.yon = yuz(hp); bekciYerle();
          if (via === 'verdi') { zorlaDurum(halil, 'kelepceSars', { hedef: nv(ICN.boru), yukseklik: koltukYuk(b1Yerler().halil.p) }); kelepceSesi(); zamanla(0.6, () => { kelepceSesi(); zorlaDurum(halil, 'fisilda', { hedef: basNoktasi(bekci).clone(), yukseklik: koltukYuk(b1Yerler().halil.p), otur: true, boru: nv(ICN.boru) }); }); }
          else zorlaDurum(halil, 'fisilda', { hedef: basNoktasi(bekci).clone() });
          G.bakHedef = Object.assign(b1BakHedef(), { halil: basNoktasi(bekci).clone() });
        }, 1.2, hp);
        kisiler.push(halil);
      }
      zamanla(1.6, () => { kadraj(kisiler.length > 1 ? kisiler : [bekci, KISI.nermin], { pitch: 0.2 }); zamanla(0.8, () => parca(metin, sonra)); });
    }
    function act2SonB(metin, sonra) {
      kadrajBirak();
      const tp = ICN.telsiz;
      const s = KISI.sevket; if (s.root.visible && Math.hypot(s.root.position.x - tp.x, s.root.position.z - tp.z) < 0.6) kisiYuru(s, onune(tp, ICN.soba, 1.0), 'dur', null, null, 1.0);
      if (KISI.can && KISI.can.durum === 'kagit') zorlaDurum(KISI.can, 'dur');
      bekciYuru(tp, () => {
        P.yon = yuz(ICN.telsizBak); bekciYerle();
        zorlaDurum(bekci, 'uzat', { hedef: nv(ICN.telsizBak), kol: 'R' });
        G.bakHedef = Object.assign(b1BakHedef(), { bekci: ICN.telsizBak, nermin: basNoktasi(bekci).clone() });
        zorlaDurum(KISI.nermin, 'canta');
        if (H.has('TELSIZ_BOZUK')) { telsizKapak(true); telsizLamba(false); zamanla(0.8, () => rumble(0, .08, .2, 2400)); gemi(0.5); }
        else {
          if (H.has('KORUNDU')) { telsizLamba(true); zamanla(0.4, () => telsizCizirti(1.6)); }
          zamanla(H.has('KORUNDU') ? 2.0 : 0.6, () => telsizSesi(5.5));
        }
        kadraj([bekci, KISI.nermin], { pitch: 0.2 });
        zamanla(1.4, () => parca(metin, sonra));
      }, 1.4, ICN.telsizBak);
    }
    function act2SonC(metin) {
      kadrajBirak();
      const N2 = ic2Noktalar(), ko = N2.kapiOnu, via = H.S.via;
      G.bakHedef = {};
      telsizKapak(false);
      let n = 0; const hepsi = () => { if (++n < 2) return; sahneC(); };
      bekciYuru(ko, () => { zorlaDurum(bekci, 'dur'); hepsi(); }, 1.4, ICN.soba);
      // Nermin önüne geçer
      const nq = onune(ko, ICN.soba, 0.85);
      zorlaDurum(KISI.nermin, 'dur');
      kisiYuru(KISI.nermin, nq, 'yalvar', null, hepsi, 1.2);
      const s = KISI.sevket, sq = yakinZemin(lerp(ko.x, ICN.soba.x, 0.45) + 0.9, lerp(ko.z, ICN.soba.z, 0.45), 1.2) || ko;
      zorlaDurum(s, 'dur');
      kisiYuru(s, sq, 'elSilahta', null, null, 1.0);
      if (via !== 'verdi') {
        const es = N2.halilEsik, kasa = () => ({ hedef: new THREE.Vector3(es.x + 0.45, 1.25, es.z), kol: 'R' });
        zorlaDurum(halil, 'dur'); kisiYuru(halil, es, 'esik', kasa(), () => { kisiBak(halil, P); zorlaDurum(halil, 'esik', kasa()); }, 0.9);
      }
      // ROTUS5 #7: eskiden onune(nq, giriş, 0.55) → bekçinin durduğu kapı önüne (0.30 m) düşüyordu; c1 ile aynı yer
      if (KISI.can) { const cq = canAnneYani(ko, nq); zorlaDurum(KISI.can, 'dur'); kisiYuru(KISI.can, cq, H.S.talked.includes('nermin') ? 'saklan' : 'kagit', H.S.talked.includes('nermin') ? { hedef: kalcaNoktasi(KISI.nermin) } : { hedef: basNoktasi(bekci).clone() }, null, 0.9); }
      function sahneC() {
        P.yon = yuz(KISI.nermin.root.position); bekciYerle();
        kisiBak(KISI.nermin, P);
        zorlaDurum(KISI.nermin, 'yalvar', { hedef: basNoktasi(bekci).clone() });
        zamanla(0.9, () => { kisiBak(s, P); zorlaDurum(s, 'elSilahta'); });
        if (via === 'verdi') zamanla(1.6, () => { zorlaDurum(halil, 'kelepceSars', { hedef: nv(ICN.boru), yukseklik: koltukYuk(b1Yerler().halil.p) }); kelepceSesi(); zamanla(0.35, kelepceSesi); });
        kadraj([bekci, KISI.nermin, s, halil], { pitch: 0.2 }); // (ARAYUZ4 geri bildirimi) kelepçeli Halil de kadrajda
        zamanla(1.8, () => sahnePaneli('act2_end', null, { metin }));
      }
    }
  }

  /* ================= 3. PERDE: FIRTINANIN ZİRVESİ (c1 … yedi son) =================
     2. Perde gibi: yerler ve nesneler yürüyüş + E/F, o an söylenenler seçim kartı. Kitabın metni hikaye.js'te birebir.
     ARAYUZ4 işlevleri (dünya, kule, lojman, karakter) özellik denetimiyle çağrılır: yoksa yedek davranış, oyun durmaz.
     Ziya, iki adamı ve on altı yaşındaki çocuk yalnız gerektiğinde yaratılır, sahne bitince kaldırılır. */
  const KAYIT4 = 'fener3d_perde4', SONLAR_KAYIT = 'fener3d_sonlar3';
  const P3_SAHNE = ['c1', 'c1g', 'c2', 'c_don', 'c_liman', 'c_karanlik', 'e_safak', 'e_bedel', 'e_suclu', 'e_liman', 'e_teslim2', 'e_karanlik', 'e_kacis', 'sabah'];
  const SONLAR3 = ['e_safak', 'e_bedel', 'e_suclu', 'e_liman', 'e_teslim2', 'e_karanlik', 'e_kacis'];
  // Kitaptaki gibi sonlar son kimliğine göre sayılır (e_teslim ve e_teslim2 aynı «teslim»): sekiz son
  const SON_IDLER = (() => { const l = []; Object.keys(SC).forEach(k => { const e = SC[k].end; if (e && !l.some(x => x.id === e.id)) l.push({ id: e.id, sahne: k }); }); return l; })();
  const SAFAK_MOD = { e_safak: 'gumruk', e_bedel: 'gumruk', e_suclu: 'motor', e_liman: 'bos', e_teslim2: 'gidiyor', e_karanlik: 'enkaz', e_kacis: 'ufuk' };
  const EK_KISI = ['ziya', 'adam1', 'adam2', 'genc'];
  const P3 = { iz: [], takip: [], sirt: false, kucak: false, rehine: false, yuzucu: null, sayac: null, kaydi: 0, nisan: false, nisanV: null, nisanTitre: 0,
    gemi: 'yok', carpti: null, halilOnde: null, jeton: 0, lamba: true, perdeDizi: [], olaylar: [] };
  // Sahneye bağlı zamanlayıcı: sahne değişince (jeton) eski sahnenin bekleyen işleri çalışmaz
  function z3(sn, fn) { const j = P3.jeton; return zamanla(sn, () => { if (j === P3.jeton) fn(); }); }
  function t3(sure, fn, bitince) { const j = P3.jeton; return tween(sure, k => { if (j === P3.jeton) fn(k); }, () => { if (j === P3.jeton && bitince) bitince(); }); }
  // sahne kesmesi: önceki tablonun bekleyen işleri ve yürüyüşleri iptal (yeni tabloda kimse eski hedefe yürümesin)
  function kesme3() { P3.jeton++; YURUYEN.clear(); DONEN.clear(); P3.sira = null; }
  function olay3(ad) { P3.olaylar.push(ad); if (P3.olaylar.length > 200) P3.olaylar.shift(); }
  // arayüz işlevi varsa sessizce çağır (yoksa hiçbir şey; uyarı yok)
  function sessiz(o, ad, ...a) { if (o && typeof o[ad] === 'function') { try { return o[ad](...a); } catch (e) { console.warn('[oyun] ' + ad + ' hata:', e); } } return undefined; }
  function ruzgarAyarla(w) { G.ruzgar = w; try { dunya.ruzgar = w; } catch (e) {} }

  /* ---- ek kişiler (gerektiğinde) ---- */
  // Kaldırılan ek kişiler sahneden çıkar ama nesneleri havuzda kalır: yeniden gerektiğinde baştan yaratılmaz (bellek sabit kalır)
  const HAVUZ = {};
  function havuzdan(ad) { const k = HAVUZ[ad]; if (!k) return null; delete HAVUZ[ad]; k.root.visible = false; k.root.scale.setScalar(k.root.userData.olcek0 || 1); scene.add(k.root); KISI[ad] = k; return k; }
  function kisiYarat(ad, tip, secenek) {
    if (KISI[ad]) return KISI[ad];
    const h = havuzdan(ad); if (h) return h;
    let k = null;
    const gercek = F.Karakter && F.Karakter.create && F.Karakter !== (F.Sahte && F.Sahte.Karakter) && !G.yedekFigur;
    if (gercek) { try { k = F.Karakter.create(tip, secenek); if (k && k.root) renkDuzelt(k); else k = null; } catch (e) { console.warn('[oyun] F.Karakter.create(\'' + tip + '\') desteklenmiyor, sahte figür kullanılıyor:', e && e.message || e); k = null; } }
    if (!k) { try { k = F.Sahte && F.Sahte.Karakter ? F.Sahte.Karakter.create(tip, secenek) : yedekKarakter(tip); } catch (e) { k = yedekKarakter(tip); } }
    if (!k.tip) k.tip = tip;
    k.root.visible = false; scene.add(k.root); KISI[ad] = k;
    return k;
  }
  // on altı yaşındaki çocuk: 'genc' tipi yoksa 'can' ×1.25, ıslak koyu renk (ARAYUZ4)
  function gencYarat() {
    if (KISI.genc) return KISI.genc;
    const hv = havuzdan('genc'); if (hv) return hv;
    const gercek = F.Karakter && F.Karakter.create && F.Karakter !== (F.Sahte && F.Sahte.Karakter) && !G.yedekFigur;
    let k = null;
    if (gercek) {
      try { k = F.Karakter.create('genc'); } catch (e) { k = null; }
      if (!k) { try { k = F.Karakter.create('can', { olcek: 1.25, renk: 0x1c242c }); k.gencCan = true; } catch (e) { k = null; } }
      if (k && k.root) renkDuzelt(k); else k = null;
    }
    if (!k) { try { k = F.Sahte.Karakter.create('genc'); } catch (e) { k = yedekKarakter('genc'); } }
    if (!k.tip) k.tip = 'genc';
    k.root.visible = false; scene.add(k.root); KISI.genc = k;
    // 'can' ölçek seçeneğini tanımıyorsa kökü büyüt (baş ≈ 1.55 m)
    if (k.gencCan) { try { k.update(0.016); const b = basNoktasi(k).y - k.root.position.y; if (b > 0.3 && b < 1.35) k.root.scale.setScalar(1.55 / b); } catch (e) {} }
    k.root.userData.olcek0 = k.root.scale.x;
    return k;
  }
  function kisiSil(ad) {
    const k = KISI[ad]; if (!k) return;
    YURUYEN.delete(k); DONEN.delete(k);
    scene.remove(k.root);
    const g = oturaklar.get(k); if (g) { scene.remove(g); oturaklar.delete(k); }
    try { k.setBak && k.setBak(null); } catch (e) {}
    delete KISI[ad]; HAVUZ[ad] = k;
  }
  // dışarıda bir kişiyi zemine koy (iç setlerdeki kisiYer gibi; y adadan)
  function disYer(k, p, durum, opts) {
    if (!k || !p) return;
    k.root.visible = true;
    const h = zemin(p.x, p.z);
    k.root.position.set(p.x, h != null ? h : (p.y || 0), p.z);
    if (p.yon != null) k.root.rotation.y = p.yon;
    if (durum) zorlaDurum(k, durum, opts);
  }
  // göğüs hizası (nişan hedefi): baş − 0.35 m
  function gogus(k, v) { v = basNoktasi(k, v || new THREE.Vector3()); v.y -= 0.35; return v; }

  /* ---- set durumları ---- */
  const GEMI_U = { acikta: 0.35, koyda: 1, kayalarda: 1, uzaklasiyor: 0.2 };
  function gemiDurum3(ad) {
    P3.gemi = ad; KD.gemiDurum = ad; olay3('gemi:' + ad);
    const d1 = typeof dunya.gemiDurum === 'function', d2 = kule && typeof kule.gemiDurum === 'function';
    if (d1) sessiz(dunya, 'gemiDurum', ad); else if (!uyarilan['dunya.gemiDurum']) { uyarilan['dunya.gemiDurum'] = 1; console.warn('[oyun] arayüz eksik, yedek (gemi(u)):', 'dunya.gemiDurum'); }
    if (kule) { if (d2) sessiz(kule, 'gemiDurum', ad); else if (!uyarilan['kule.gemiDurum']) { uyarilan['kule.gemiDurum'] = 1; console.warn('[oyun] arayüz eksik, yedek (gemi(u)):', 'kule.gemiDurum'); } }
    if (!d1 || !d2) {
      const u = ad === 'yok' || ad === 'enkaz' ? null : GEMI_U[ad];
      if (!d1) sessiz(dunya, 'gemi', u == null ? null : u);
      if (kule && !d2) sessiz(kule, 'gemi', u == null ? null : u);
      if (ad === 'uzaklasiyor') z3(7, () => { if (P3.gemi === 'uzaklasiyor') { if (!d1) sessiz(dunya, 'gemi', null); if (kule && !d2) sessiz(kule, 'gemi', null); } });
      if (ad === 'kayalarda') z3(10, () => { if (P3.gemi === 'kayalarda') gemiCarpti(); });
    }
  }
  function lamba3(v) {
    P3.lamba = !!v; KD.lamba = !!v; olay3('lamba:' + (v ? 1 : 0));
    api(kule, 'lamba', !!v);
    api(dunya, 'fenerIsik', !!v);
  }
  function kuleHazirla3() {
    if (kule) { kuleAgirlik(1); kuleMercek(1); kulePerde(0); kuleGozcu(null); sessiz(kule, 'lamba', true); sessiz(kule, 'safak', false); sessiz(kule, 'dolap', false); }
    P3.lamba = true; KD.lamba = true; KD.dolap = false;
    sessiz(dunya, 'fenerIsik', true);
  }
  // 3. Perde'nin bütün izlerini temizle (baştan başlarken, perdeyi yeniden oynarken, debug atlamasında)
  function perde3Sifirla(tam) {
    P3.jeton++;
    EK_KISI.forEach(kisiSil);
    P3.iz.length = 0; P3.takip.length = 0; P3.sirt = P3.kucak = P3.rehine = false; P3.yuzucu = null; P3.sayac = null; P3.kaydi = 0;
    P3.nisan = false; P3.nisanTitre = 0; P3.halilOnde = null; P3.carpti = null; P3.perdeDizi = [];
    G.yukDurum = null; G.perde3 = false; K.film = null; K.filmP = null;
    if (bekci) { bekci.root.visible = true; try { bekci.aksesuar && bekci.aksesuar('halat', false); } catch (e) {} }
    if (KISI.can) KISI.can.root.scale.setScalar(1);
    if (KISI.sevket && KISI.sevket.setAksesuar) sessiz(KISI.sevket, 'setAksesuar', { pelerinDar: false });
    P3.yatan = false; P3.kolTut = false;
    sessiz(dunya, 'safak', null); sessiz(dunya, 'fenerIsik', true);
    if (typeof dunya.gemiDurum === 'function') sessiz(dunya, 'gemiDurum', 'yok');
    if (kule) { sessiz(kule, 'lamba', true); sessiz(kule, 'safak', false); sessiz(kule, 'dolap', false); if (typeof kule.gemiDurum === 'function') sessiz(kule, 'gemiDurum', 'yok'); }
    sessiz(ic, 'boru', true); sessiz(ic, 'para', false); sessiz(ic, 'zarf', false);
    if (tam) sessiz(dunya, 'kayik', false);
    KD.gemiDurum = null; KD.lamba = true; KD.dolap = false; KD.perdeDizi = ''; KD.boru = true; KD.para = false; KD.halat = false; KD.safak = null; KD.pencereFenerler = false;
    P3.olaylar.length = 0;
    P3.gemi = 'yok'; P3.lamba = true;
  }

  /* ---- noktalar (ARAYUZ4; eksikse makul tahmin + tek uyarı) ---- */
  const N4_UYARI = {};
  function n4uyar(k) { if (!N4_UYARI[k]) { N4_UYARI[k] = 1; console.warn('[oyun] ARAYUZ4 noktası eksik, tahmin ediliyor:', k); } }
  function ic4(ad) {
    const n = (ic && ic.noktalar) || {}, N2 = ic2Noktalar();
    if (ad === 'pencere' && n.pencereBati) return n.pencereBati;   // gerçek lojman: batıya bakan mutfak penceresi (.nesne, .cekil)
    if (ad === 'pencere') { const p = n.pencere || ICN.pencere; return p && p.nesne ? p : Object.assign({}, p, { nesne: { x: p.x, y: 1.5, z: p.z + 0.5 } }); }
    if (n[ad]) return n[ad];
    n4uyar('ic.' + ad);
    const yer = (p, yon, ek) => Object.assign({ x: p.x, y: 0, z: p.z, yon }, ek || {});
    switch (ad) {
      case 'kapiIc': return ICN.kapiIc;
      case 'masaYani': { const q = onune(ICN.telsiz, ICN.soba, 0.4); return yer(q, Math.atan2(ICN.telsizBak.x - q.x, ICN.telsizBak.z - q.z)); }
      case 'sobaKoltuk': return Object.assign({}, ICN.tabure, { koltukY: koltukY() });
      case 'rehine': { const q = onune(N2.kapiOnu, ICN.soba, 0.5); return yer(q, Math.atan2(ICN.soba.x - q.x, ICN.soba.z - q.z)); }
      case 'halilYer': { const q = onune(N2.kapiOnu, ICN.telsiz, 1.0); return yer(q, Math.atan2(ICN.telsiz.x - q.x, ICN.telsiz.z - q.z)); }
      case 'bekciDiz': { const h = ic4('halilYer'), a = h.yon || 0, q = yakinZemin(h.x + Math.sin(a) * 1.0 + Math.cos(a) * 0.55, h.z + Math.cos(a) * 1.0 - Math.sin(a) * 0.55, 1) || h; return yer(q, Math.atan2(h.x + Math.sin(a) * 1.0 - q.x, h.z + Math.cos(a) * 1.0 - q.z)); }
    }
    return ICN.giris;
  }
  // kule: dolabın merdivendeki yeri (t) — dolap katlardan birinde değilse sahnelenmiş merdiven noktası
  function dolapT() {
    const d = kn('dolap'); let en = 1e9, et = 1;
    for (let t = 0; t <= 1.0001; t += 0.01) { const q = merdivenNokta(t), dd = Math.hypot(q.x - d.x, q.z - d.z) + Math.abs(q.y - (d.y || 0)) * 1.5; if (dd < en) { en = dd; et = t; } }
    return et;
  }
  // batı noktaları: dünya vermezse plato kenarına doğru tarama (adada yürünebilir son nokta)
  function batiNokta(ad) {
    const n = (dunya.noktalar || {})[ad];
    if (n && zemin(n.x, n.z) != null) return n;
    if (n && ad === 'batiKoyKayik') return n;
    n4uyar('dunya.' + ad);
    // lojman kapısından batıya: en uzak yürünebilir nokta
    const kp = N.lojmanKapi; let son = { x: kp.x, y: zemin(kp.x, kp.z) || 6, z: kp.z + 1 };
    const yonZ = ad === 'batiKayalar' ? -0.35 : 0.0;
    for (let s = 0; s < 60; s += 0.3) { const x = kp.x - s, z = kp.z + 1 + s * yonZ, h = zemin(x, z); if (h != null) son = { x, y: h, z }; }
    const p = Object.assign({ yon: -Math.PI / 2 }, son);
    if (ad === 'batiKayalar') p.nesne = { x: son.x - 6, y: 0, z: son.z - 2 };
    return p;
  }

  /* ---- giriş: 2. Perde'nin sonundan, kapaktan, yeniden oynarken ---- */
  function perde3Gecis() {
    PNL.devam = true; PNL.kapaninca = null; panelKapat();
    kilitIste();
    $('fade').classList.add('show');
    zamanla(1.0, () => { actKart(3, true); zamanla(2.4, () => { actKart(3, false); c1Basla(); }); });
  }
  function perde3Kapaktan(v) {
    if (G.basladi || !karakterHazir) return;
    if (v) durumYukle(v);
    sesBaslat(); kilitIste();
    G.basladi = true; G.kilit = true; G.sahne = 'c1';
    $('cover').classList.add('gone');
    setTimeout(() => { $('cover').style.display = 'none'; }, 1100);
    $('fade').classList.add('show');
    actKart(3, true);
    setTimeout(() => { actKart(3, false); document.body.classList.add('on'); notlariCiz(); c1Basla(); }, 2600);
  }
  function perde3Tekrar() {
    const v = durumOku(KAYIT4) || durumOku(KAYIT3);
    PNL.acik && (PNL.devam = true, PNL.kapaninca = null, panelKapat());
    $('fade').classList.add('show');
    kilitIste();
    zamanla(0.9, () => {
      if (v) durumYukle(v);
      actKart(3, true);
      zamanla(2.0, () => { actKart(3, false); c1Basla(); });
    });
  }
  // Kapaktaki hazır durumlar: 2. Perde nasıl bitti (via + 3. Perde'de önemli bayraklar + ilişkiler)
  const P3_HAZIR = {
    mektup: { via: 'sakla', f: { MEKTUP: true, MEKTUP_SAKLI: true, KOD: true, KANAL6: true, DEFTER: true, RIZA_GERCEK: true }, r: { sevket: 1, halil: 3, nermin: 1, can: 1 } },
    kelepce: { via: 'verdi', f: { MEKTUP: true, KOD: true, KANAL6: true, TELSIZ_BOZUK: true }, r: { sevket: -1, halil: -2, nermin: 0, can: 1 } },
    bilmez: { via: 'belirsiz', f: {}, r: { sevket: 0, halil: 0, nermin: 0, can: 0 } },
    sevket: { via: 'sakla', f: { MEKTUP: true, KOD: true, KANAL6: true, MURETTEBAT: true }, r: { sevket: 2, halil: 2, nermin: 0, can: 0 } }
  };
  const P3_BAYRAK = ['MEKTUP', 'MEKTUP_SAKLI', 'KOD', 'KANAL6', 'TELSIZ_BOZUK', 'DEFTER', 'RIZA_GERCEK', 'MURETTEBAT'];
  function hazirIkinciPerde() {
    const r = document.querySelector('input[name=p3hazir]:checked'), ad = r ? r.value : 'mektup';
    let v;
    if (ad === 'kendi') {
      const via = (document.querySelector('input[name=p3via]:checked') || {}).value || 'verdi';
      const f = {}; P3_BAYRAK.forEach(b => { const c = document.querySelector('input[data-bayrak=' + b + ']'); if (c && c.checked) f[b] = true; });
      const sv = parseInt(($('p3sevket') || {}).value, 10) || 0, hv = parseInt(($('p3halil') || {}).value, 10) || 0;
      v = { via, f, r: { sevket: sv, halil: hv } };
    } else v = JSON.parse(JSON.stringify(P3_HAZIR[ad] || P3_HAZIR.mektup));
    v.f = Object.assign({ ELLER: true }, v.f); if (v.f.MEKTUP_SAKLI) v.f.MEKTUP = true;
    v.talked = ['halil', 'sevket']; v.notes = [];
    return v;
  }
  function perde3KapakHazir() {
    const kutu = $('perde3'); if (!kutu) return;
    kutu.hidden = false;
    const v = durumOku(KAYIT4) || durumOku(KAYIT3), d3 = $('devam3Btn'), b3 = $('bas3Btn');
    if (!kapakAtlamayiGizle(kutu, v)) return;
    if (v && d3) { d3.hidden = false; d3.disabled = false; d3.onclick = () => perde3Kapaktan(durumOku(KAYIT4) || durumOku(KAYIT3)); }
    if (b3) { b3.disabled = false; b3.onclick = () => perde3Kapaktan(hazirIkinciPerde()); }
    const kendi = $('p3kendi');
    const goster = () => { const r = document.querySelector('input[name=p3hazir]:checked'); if (kendi) kendi.hidden = !(r && r.value === 'kendi'); };
    document.querySelectorAll('input[name=p3hazir]').forEach(i => i.addEventListener('change', goster)); goster();
  }

  /* ---- c1: lojman, 00:05 — Şevket kuleye çıkar ---- */
  // Can, annesinin (nq) yanında, bekçiye (ko) göre yarı arkasında: dik iki yandan yürünebilir, herkesten en uzak olanı
  function canAnneYani(ko, nq) {
    const ux0 = nq.x - ko.x, uz0 = nq.z - ko.z, ul0 = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul0, uz = uz0 / ul0;
    const baskalari = [ko, nq];
    let cq = null, cqPuan = -1;
    [1, -1].forEach(yan => [0.5, 0.42, 0.6].forEach(yd => {
      const x = nq.x - uz * yan * yd + ux * 0.18, z = nq.z + ux * yan * yd + uz * 0.18;
      if (zemin(x, z) == null || aciklik(x, z) < 4) return;
      const dmin = Math.min(...baskalari.map(p => Math.hypot(p.x - x, p.z - z)));
      if (dmin > cqPuan) { cqPuan = dmin; cq = { x, z }; }
    }));
    return cq || onune(nq, ICN.soba, 0.5);
  }
  function c1Yerler() {
    const N2 = ic2Noktalar(), via = H.S.via, ko = N2.kapiOnu, Y = {};
    const nq = onune(ko, ICN.soba, 0.85);
    Y.nermin = { p: { x: nq.x, z: nq.z, yon: Math.atan2(ko.x - nq.x, ko.z - nq.z) }, d: 'canta', o: () => ({}) };
    // ROTUS5 #7: Can eskiden «Nermin'den girişe doğru 0.55 m»deydi; giriş kapı önünün tam arkasında olduğundan bu nokta
    // bekçinin durduğu yere (0.30 m) düşüyor, Can bekçinin içinde görünüyordu. Şimdi annesinin yanında, bekçiye göre
    // yarı arkasında (saklan): bekçi→Nermin doğrultusuna dik iki yandan yürünebilir ve herkesten en uzak olanı.
    const cq = canAnneYani(ko, nq);
    Y.can = { p: { x: cq.x, z: cq.z, yon: Math.atan2(ko.x - cq.x, ko.z - cq.z) }, d: 'saklan', o: () => ({ hedef: kalcaNoktasi(KISI.nermin) }) };
    if (via === 'verdi') { const b = b1Yerler().halil; Y.halil = { p: b.p, d: 'kelepceliOtur', o: b.o }; }
    else { const es = N2.halilEsik; Y.halil = { p: { x: es.x, z: es.z, yon: Math.atan2(ko.x - es.x, ko.z - es.z) }, d: 'dur', o: () => ({}) }; }
    const sq = yakinZemin(lerp(ko.x, ICN.soba.x, 0.45) + 0.9, lerp(ko.z, ICN.soba.z, 0.45), 1.2) || ko;
    Y.sevket = { p: { x: sq.x, z: sq.z, yon: Math.atan2(ko.x - sq.x, ko.z - sq.z) }, d: 'elSilahta', o: () => ({}) };
    Y.bekci = { x: ko.x, z: ko.z, yon: Math.atan2(ICN.soba.x - ko.x, ICN.soba.z - ko.z) };
    return Y;
  }
  function c1Sahnele(sevketVar) {
    const Y = c1Yerler();
    aksesuar({ battaniye: true, sargi: true });
    try { KISI.nermin && KISI.nermin.setAksesuar && KISI.nermin.setAksesuar({ canta: true }); } catch (e) {}
    [['halil', halil], ['nermin', KISI.nermin], ['can', KISI.can]].forEach(([ad, k]) => { if (!k) return; YURUYEN.delete(k); DONEN.delete(k); kisiYer(k, Y[ad].p, Y[ad].d, Y[ad].o()); });
    if (KISI.sevket) { if (sevketVar) kisiYer(KISI.sevket, Y.sevket.p, Y.sevket.d, Y.sevket.o()); else KISI.sevket.root.visible = false; }
    G.halilKonum = { ic: true }; P2.sevketDisarda = false;
    kapiAyarla('dis', false); kapiAyarla('riza', false); kapiAyarla('arka', H.S.via !== 'verdi');
    telsizKapak(false); telsizLamba(!H.has('TELSIZ_BOZUK')); kahve(false);
    G.bakHedef = {};
    proplariGizle();
    oyuncuKonum(Y.bekci.x, Y.bekci.z, Y.bekci.yon); zorlaDurum(bekci, 'dur');
    K.yaw = P.yon + Math.PI; K.pitch = IC_PITCH; K.mesafe = K.hedefMesafe = IC_MESAFE; K.sabit = null; K.kadraj = null; K.film = null;
  }
  function c1Hazirla() {
    hepsiniTemizle(); perde3Sifirla();
    G.perde2 = true; G.perde3 = true; G.tirman = null; G.mini = null; G.dalgaOyunu = false; G.kilit = true; adimAyarla(null);
    oyunAniGizle(); ipRemove(); K.bati = null; K.mdP = null;
    if (!H.S.talked) H.S.talked = [];
    if (SET !== 'ic') setSet('ic');
    ICN2 = null; ic2Noktalar(); icSifirla();
    kuleSifirla(); kuleHazirla3(); gemi(null); gemiDurum3('acikta'); sessiz(dunya, 'kayik', true);
    sessiz(KISI.sevket, 'setAksesuar', { pelerinDar: true });   // 3. Perde: daha dar pelerin (ARAYUZ4 geri bildirimi)
    ledger(SC.c1); ruzgarAyarla(SC.c1.wind);
  }
  function c1Basla() {
    c1Hazirla();
    G.sahne = 'c1';
    durumKaydet(KAYIT4);
    c1Sahnele(true);
    $('fade').classList.remove('show');
    const s = KISI.sevket, kp = kapiNoktalari('dis');
    z3(0.6, () => {
      kadraj([bekci, s, KISI.nermin], { pitch: 0.2 });
      // "Ben yukarıdayım, bekçi" — kapıdan çıkıp kuleye
      z3(1.2, () => {
        zorlaDurum(s, 'dur');
        planYuru(s, [{ git: kp.ic }, { fn: () => { kapiAyarla('dis', true); kapiSesi(); } }, { kapi: 'dis' }, { duz: kp.ag }, { duz: kp.dis }], {
          hiz: 1.3, bitince: () => { s.root.visible = false; kapiAyarla('dis', false); kapiSesi(); olay3('sevketKuleye'); }
        });
      });
      sahnePaneli('c1', () => { G.kilit = false; kadrajBirak(); adimAyarla('c1'); });
    });
  }
  const c1Izin = to => (G.adim === 'c1' || G.adim === 'c1g') && H.secenekler(G.adim).some(x => x.c.to === to);
  function c1Sec(to) {
    const id = G.adim, x = H.secenekler(id).find(x => x.c.to === to); if (!x) return false;
    H.sec(id, x.i); H.gir(to);
    return true;
  }
  /* ---- c1g: altıncı kanal ---- */
  function c1gBasla() {
    G.sahne = 'c1g'; G.kilit = true; adimAyarla(null);
    bekciYuru(ICN.telsiz, () => {
      P.yon = yuz(ICN.telsizBak); bekciYerle();
      zorlaDurum(bekci, 'mikrofon');
      G.bakHedef = { bekci: ICN.telsizBak, nermin: basNoktasi(bekci).clone() };
      telsizCizirti(1.4);
      kadraj([bekci, KISI.nermin], { pitch: 0.2 });
      z3(0.8, () => {
        sahnePaneli('c1g', () => { zorlaDurum(bekci, 'dur'); G.bakHedef = {}; G.kilit = false; adimAyarla('c1g'); });
        // Nazmi'nin sesi: metnin altında filtrelenmiş gürültü patlamaları; sonunda Şevket yukarıdan seslenir
        z3(3.0, () => telsizSesi(1.8)); z3(7.5, () => telsizSesi(5.0)); z3(14, () => bagirSesi(0.35));
      });
    }, 1.4, ICN.telsizBak);
  }
  /* ---- kuleye: dışarı, kule kapısı, merdiven ---- */
  function c3Disari() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(ICN.kapiDis1); bekciYerle(); zorlaDurum(bekci, 'kapi');
    kapiAyarla('dis', true); kapiSesi();
    z3(0.5, () => $('fade').classList.add('show'));
    z3(1.6, () => {
      kapiAyarla('dis', false);
      setSet('dis'); kisileriGizle(); G.adim = null;
      const kp = N.lojmanKapi, kk = N.kuleKapi;
      oyuncuKonum(kp.x, kp.z + 1.1, Math.atan2(kk.x - kp.x, kk.z - (kp.z + 1.1)));
      zorlaDurum(bekci, 'dur');
      K.yaw = P.yon + Math.PI; K.pitch = 0.22; K.mesafe = K.hedefMesafe = 5; K.sabit = null; K.kadraj = null;
      ruzgarAyarla(11);
      $('fade').classList.remove('show');
      rumble(0.1, .6, 1.5, 200);
      G.kilit = false; adimAyarla('c3_kule');
    });
  }
  function c3KuleyeGir() {
    G.kilit = true; adimAyarla(null);
    P.yon = yuz(N.kuleKapi); bekciYerle(); zorlaDurum(bekci, 'kapi'); kapiSesi();
    z3(0.4, () => $('fade').classList.add('show'));
    z3(1.5, () => {
      if (!kule) { c2Basla(true); $('fade').classList.remove('show'); return; }
      setSet('kule'); kuleKat('zemin'); kisileriGizle();
      const g = kn('giris'); oyuncuKonum(g.x, g.z, yonNokta(g)); zorlaDurum(bekci, 'dur');
      K.yaw = P.yon + Math.PI; K.pitch = 0.3; K.mesafe = K.hedefMesafe = 2.6; K.sabit = null; K.kadraj = null;
      kapiSesi();
      $('fade').classList.remove('show');
      G.kilit = false; adimAyarla('c3_zemin');
    });
  }
  function c3MerdivenCik() {
    const a = kn('merdivenAlt');
    G.kilit = true; adimAyarla(null);
    bekciYuru(a, () => merdivenYuru(true, () => { kuleKat('lamba'); c2Basla(false); }), 1.3);
  }

  /* ---- c2: lamba odası ---- */
  function c2Yerlestir() {
    const s = KISI.sevket, sc = kn('sevketCam');
    kisiYer(s, sc, 'nisanGevsek');
    if (sc.yon == null) kisiBak(s, nesne(kn('bati')), true);
    kuleGozcu('UKU'); gemiDurum3('acikta');
  }
  function c2Basla(ani) {
    G.sahne = 'c2'; G.kilit = true; adimAyarla(null);
    if (kule) { setSet('kule'); kuleKat('lamba'); }
    const u = kn('merdivenUst'); oyuncuKonum(u.x, u.z, ani ? yonNokta(u) : P.yon);
    K.mdP = null; K.yaw = P.yon + Math.PI; K.pitch = 0.32; K.mesafe = K.hedefMesafe = 2.2;
    ledger(SC.c2);
    c2Yerlestir();
    const s = KISI.sevket, b = kn('bekciC2');
    bekciYuru(b, () => {
      if (b.yon != null) { P.yon = b.yon; bekciYerle(); }
      if (H.has('GUMRUK')) { kisiBak(s, P); P3.nisanV = gogus(bekci); P3.nisan = true; zorlaDurum(s, 'nisan', { hedef: P3.nisanV }); }
      kadraj([bekci, s], { pitch: 0.24 });
      z3(0.8, () => sahnePaneli('c2', () => { G.kilit = false; adimAyarla('c2'); }));
    }, 1.2);
  }
  const c2Izin = to => (G.adim === 'c2' || G.mini && G.mini.tip === 'perde') && H.secenekler('c2').some(x => x.c.to === to);
  function c2Sec(to) {
    const x = H.secenekler('c2').find(x => x.c.to === to); if (!x) return false;
    H.sec('c2', x.i); H.gir(to); G.sahne = to;
    return true;
  }
  // Perdenin ipi: işareti perdeyle ver (E kısa, F uzun — KOD varsa; Q bırak). Üç kısa → c_liman · iki uzun → c_don.
  // bekciC2: ip sol elin altında, vana sağ elin yanında (gerçek kule .ip / .vanaNesne); yoksa perde noktası
  function ipYeri() { const b = kn('bekciC2'); return b && b.ip ? { yer: b, ip: b.ip, kol: 'L' } : { yer: kn('perde'), ip: nesne(kn('perde')), kol: 'R' }; }
  function perdeBasla() {
    const iy = ipYeri(), pr = iy.yer, pn = iy.ip, kod0 = c2Izin('c_don'), kisa0 = c2Izin('c_liman');
    G.kilit = true; adimAyarla(null);
    bekciYuru(pr, () => {
      P.yon = pr.yon != null && iy.kol === 'L' ? pr.yon : yuz(pn); bekciYerle();
      zorlaDurum(bekci, 'uzat', { hedef: nv(pn), kol: iy.kol });
      G.kilit = false;
      const kod = kod0;   // iki uzun yalnız kitabın c_don seçeneği görünürse (KOD)
      G.mini = { tip: 'perde', dizi: '', mesgul: false, kod, kisa: kisa0 };
      OA.innerHTML = '';
      OA.appendChild(el('p', '', kod ? 'Perdenin ipi elinde. Perdeyi kısa ya da uzun indir: denizdekiler ışığın kesilişini görecek.' : 'Perdenin ipi elinde. Perdeyi kısa indir: denizdekiler ışığın kesilişini görecek.'));
      const dots = el('div', 'dots isaret'); OA.appendChild(dots);
      const msg = el('div', 'msg', ''); OA.appendChild(msg);
      const sat = el('div', 'satir');
      const bk = el('button', 'big', 'Kısa indir'); bk.type = 'button'; bk.id = 'perdeKisaBtn'; bk.addEventListener('click', () => perdeIndir('K')); sat.appendChild(bk);
      if (kod) { const bu = el('button', 'big', 'Uzun indir'); bu.type = 'button'; bu.id = 'perdeUzunBtn'; bu.addEventListener('click', () => perdeIndir('U')); sat.appendChild(bu); }
      const bv = el('button', 'ikinci', 'Bırak'); bv.type = 'button'; bv.addEventListener('click', perdeBirak); sat.appendChild(bv);
      OA.appendChild(sat);
      if (!dokunmatik) OA.firstChild.appendChild(el('span', 'small', kod ? ' (E — kısa · F — uzun · Q — bırak)' : ' (E — kısa · Q — bırak)'));
      OA.classList.remove('gizli');
      G.mini.dots = dots; G.mini.msg = msg;
      batiyaBak();
      hedef(''); serbestSinif(); istemYeri();
    }, 1.0, pn);
  }
  function perdeDotCiz(m) {
    if (!m.dots) return; m.dots.innerHTML = '';
    for (const c of m.dizi) { const i = el('i', 'lit' + (c === 'U' ? ' uzun' : '')); m.dots.appendChild(i); }
  }
  function perdeIndir(t) {
    const m = G.mini; if (!m || m.tip !== 'perde' || m.mesgul || G.duraklat) return;
    if (t === 'U' && !m.kod) return;
    m.mesgul = true; if (m.msg) m.msg.textContent = '';
    const iy = ipYeri(), pn = iy.ip, sure = t === 'K' ? 0.5 : 1.5;
    let indi = false; const indir = () => { if (indi) return; indi = true; kulePerde(1); rumble(0, .2, .35, 500); };
    zorlaDurum(bekci, 'perdeCek', { hedef: nv(pn), tut: true, kol: iy.kol, onCek: indir });
    z3(0.35, indir);
    z3(0.35 + sure, () => { kulePerde(0); rumble(0, .12, .3, 600); zorlaDurum(bekci, 'perdeCek', { hedef: nv(pn), tut: false, kol: iy.kol }); });
    z3(0.35 + sure + 0.45, () => {
      if (G.mini !== m) return;
      m.dizi += t; P3.perdeDizi.push(t); KD.perdeDizi = m.dizi; perdeDotCiz(m);
      m.mesgul = false;
      zorlaDurum(bekci, 'uzat', { hedef: nv(pn), kol: iy.kol });
      if (m.dizi === 'KKK' && m.kisa) perdeBitti('c_liman');
      else if (m.kod && m.dizi === 'UU') perdeBitti('c_don');
      else if (!['KKK'].concat(m.kod ? ['UU'] : []).some(h => h.indexOf(m.dizi) === 0)) {
        if (m.msg) m.msg.textContent = 'Bu bir işaret değil. Baştan dene.';
        m.dizi = ''; KD.perdeDizi = ''; z3(1.4, () => { if (G.mini === m) perdeDotCiz(m); });
      }
    });
  }
  function perdeBirak() {
    const m = G.mini; if (!m || m.tip !== 'perde' || m.mesgul) return;
    G.mini = null; oyunAniGizle(); K.bati = null; KD.perdeDizi = '';
    zorlaDurum(bekci, 'dur'); adimAyarla('c2'); serbestSinif();
  }
  function perdeBitti(to) {
    if (!c2Izin(to)) { const m = G.mini; if (m && m.msg) m.msg.textContent = 'Bu bir işaret değil. Baştan dene.'; if (m) { m.dizi = ''; perdeDotCiz(m); } return; }
    G.mini = null; oyunAniGizle(); G.kilit = true;
    if (!c2Sec(to)) { G.kilit = false; adimAyarla('c2'); return; }
    if (to === 'c_liman') cLimanBasla(); else cDonBasla();
  }
  function vanaKapat() {
    if (!c2Izin('c_karanlik') || !c2Sec('c_karanlik')) return;
    cKaranlikBasla();
  }

  /* ---- c_don: iki uzun ---- */
  function cDonBasla() {
    G.sahne = 'c_don'; G.kilit = true; adimAyarla(null);
    ledger(SC.c_don);
    const s = KISI.sevket;
    batiyaBak();
    // gözcü ışığı bir an duraklar, sonra söner; Mehtap açık denize döner
    kuleGozcu(null);
    z3(1.0, () => kuleGozcuSon());
    z3(1.4, () => gemiDurum3('uzaklasiyor'));
    z3(3.4, () => {
      K.bati = null;
      kisiBak(s, P); P3.nisanV = gogus(bekci); P3.nisan = true;
      zorlaDurum(s, 'nisan', { hedef: P3.nisanV });
      kadraj([bekci, s], { pitch: 0.22 });
    });
    z3(4.4, () => kartliPanel('c_don', { sonra: (i, c) => donSec(c) }));
  }
  const parca3 = (id, metin, kapaninca) => panelAc({ zaman: '', baslik: SC[id].title, metin, kapaninca });
  function donSec(c) {
    const to = H.hedefi(c); H.gir(to); G.sahne = to; G.kilit = true; adimAyarla(null);
    const p = H.metin(to), s = KISI.sevket;
    const ac = () => { kadraj([bekci, s], { pitch: 0.22 }); z3(0.7, () => parca3(to, [p[0]], () => DON_SON[to](p))); };
    if (H.S.line === 'mektup') {
      // mektubu pirinç kasanın arkasından çıkar, lambanın ışığında oku
      const ks = kn('kasa'), kn2 = nesne(ks);
      bekciYuru(ks, () => {
        P.yon = yuz(kn2); bekciYerle();
        zorlaDurum(bekci, 'sakla', { hedef: nv(kn2), kol: 'R' }); rumble(0, .1, .3, 1400);
        z3(1.1, () => { zorlaDurum(bekci, 'oku', { hedef: nv(nesne(kn('mercek'))) }); olay3('mektupOku'); ac(); });
      }, 1.0, kn2);
    } else ac();
  }
  // Şevket merdivenden iner (görünmez olur)
  function sevketInis(s, sonra, hiz) {
    const j = P3.jeton;
    P3.nisan = false;
    zorlaDurum(s, 'dur');
    planYuru(s, [{ git: kn('merdivenUst') }], { hiz: hiz || 2.4, yuruDurum: 'kos', bitince: () => {
      if (j !== P3.jeton) return;
      zorlaDurum(s, 'yuru'); try { s.setHiz && s.setHiz(1.4); } catch (e) {}
      t3(1.1, k => { const q = merdivenNokta(1 - k * 0.1); s.root.position.set(q.x, q.y, q.z); s.root.rotation.y = (q.yon || 0) + Math.PI; },
        () => { if (j !== P3.jeton) return; s.root.visible = false; olay3('sevketIndi'); if (sonra) sonra(); });
    } });
  }

  /* ---- e_safak: Halil'in sesi, Şevket kaçar ---- */
  function eSafak(p) {
    const s = KISI.sevket;
    bagirSesi(1);
    z3(0.6, () => parca3('e_safak', [p[1]], () => {
      P3.nisanTitre = 1;
      // panel erken kapansa da kaçış (merdiven, kapı, karaltı) oynanıp biter; şafak ondan sonra
      let kapandi = false, karalti = false;
      const bitir = () => { if (kapandi && karalti) safakBasla('e_safak'); };
      parca3('e_safak', [p[2]], () => { kapandi = true; bitir(); });
      z3(1.8, () => { P3.nisanTitre = 0; P3.nisan = false; zorlaDurum(s, 'nisanGevsek'); });
      z3(2.5, () => sevketInis(s, () => { kapiCarpSesi(); z3(0.7, () => { karaltiCekimi(s); z3(3.0, () => { karalti = true; bitir(); }); }); }));
    }));
  }
  // Fırtınanın içinde koya doğru koşan bir karaltı: kule kapısının dışından, batıya bakan sabit çekim
  function karaltiCekimi(s) {
    setSet('dis'); kisileriGizle(); bekci.root.visible = false;
    const kk = N.kuleKapi, U = batiNokta('batiYokusUst');
    disYer(s, { x: kk.x, z: kk.z, yon: Math.atan2(U.x - kk.x, U.z - kk.z) }, 'kos');
    planYuru(s, [{ git: U }], { hiz: 4.0, yuruDurum: 'kos', sonDurum: 'kos', bitince: () => { s.root.visible = false; } });
    const lk = N.lojmanKapi;
    K.film = { p: { x: lerp(kk.x, lk.x, 0.45), y: (kk.y || 6) + 3.2, z: lerp(kk.z, lk.z, 0.45) + 3.5 }, b: () => (s.root.visible ? { x: s.root.position.x, y: s.root.position.y + 1.0, z: s.root.position.z } : { x: U.x, y: (U.y || 6) + 1, z: U.z }) };
    K.filmP = null; olay3('karalti');
  }

  /* ---- e_bedel: rehine, Halil, silah sesi ---- */
  function eBedel(p) {
    const s = KISI.sevket;
    parca3('e_bedel', [p[1]], () => bedelLojman(p));
    z3(0.8, () => { zorlaDurum(s, 'nisanGevsek'); sevketInis(s, null, 2.8); });
    z3(3.2, () => ciglikSesi());
  }
  function bedelLojman(p) {
    $('fade').classList.add('show');
    z3(1.0, () => {
      kesme3();
      setSet('ic'); K.film = null; K.bati = null; kisileriGizle(); kadrajBirak();
      const s = KISI.sevket, c = KISI.can, n = KISI.nermin, N2 = ic2Noktalar(), kp = kapiNoktalari('dis');
      const rh = ic4('rehine'), hy = ic4('halilYer');
      // Şevket rehineyle odanın ortasında, kapıya dönük sırtı; Can önünde
      kisiYer(s, rh, 'rehine', { cocuk: c });
      kisiYer(c, rh, 'rehine', { hedef: s }); P3.rehine = true;
      // Nermin ve bekçi mutfak tarafında, Halil soba tarafında
      const nm = N2.mutfakKahve2, bk = N2.mutfakKahve1;
      kisiYer(n, nm, 'ciglik'); kisiBak(n, rh, true);
      oyuncuKonum(bk.x, bk.z, Math.atan2(rh.x - bk.x, rh.z - bk.z)); zorlaDurum(bekci, 'dur');
      if (H.halilFree()) { const ha = ICN.halilAyak; kisiYer(halil, ha, 'dur'); kisiBak(halil, rh, true); }
      else { const b = b1Yerler().halil; kisiYer(halil, b.p, 'kelepceliOtur', b.o()); }
      aksesuar({ battaniye: false, sargi: true });
      G.bakHedef = { nermin: basNoktasi(c).clone(), halil: basNoktasi(s).clone() };
      kadraj([s, c, halil], { pitch: 0.2 });   // rehine ve çocuk yüzden: kamera Şevket'in önünde
      $('fade').classList.remove('show');
      z3(0.8, () => geriYuru(s, rh.bitis || kp.ic, 4.5, 0.35));
      z3(1.0, () => parca3('e_bedel', [p[2]], () => bedelDiz(p)));
      z3(2.4, () => { // Halil atılır (kelepçeliyse boruyu söküp)
        if (!H.halilFree()) { api(ic, 'boru', false); KD.boru = false; kelepceSesi(); rumble(0, .7, .6, 260); olay3('boruSokuldu'); }
        zorlaDurum(halil, 'dur');
        planYuru(halil, [{ git: hy }], { hiz: 3.0, yuruDurum: 'kos', bitince: () => {
          kisiBak(halil, s.root.position, true);
          zorlaDurum(halil, 'atil', { hedef: s, boru: !H.halilFree() });
        } });
      });
      z3(4.0, () => { // silah sesi
        silahSesi(); G.sars = Math.max(G.sars, 0.25); olay3('silah');
        P3.rehine = false;
        const np = n.root.position, hedefYer = onune(np, kisiPos(c, np), 0.32);
        planYuru(c, [{ git: hedefYer }], { hiz: 2.6, yuruDurum: 'kosAnne', yuruOpts: { hedef: n }, bitince: () => { kisiBak(c, np, true); kisiBak(n, c.root.position, true); zorlaDurum(n, 'saril', { hedef: c, ayakta: true }); zorlaDurum(c, 'agla', { hedef: n }); } });
      });
      z3(4.3, () => { YURUYEN.delete(halil); DONEN.set(halil, hy.yon != null ? hy.yon : Math.PI / 2); zorlaDurum(halil, 'yigil'); olay3('halilYigildi'); });
      z3(4.8, () => {
        kapiAyarla('dis', true); kapiSesi(); YURUYEN.delete(s);
        planYuru(s, [{ kapi: 'dis' }, { duz: kp.ag }, { duz: kp.dis }], { hiz: 2.4, yuruDurum: 'kos', bitince: () => { s.root.visible = false; z3(0.8, () => kapiAyarla('dis', false)); } });
      });
    });
  }
  // yüzü sabit, geri geri: düz çizgi (yalnız yürünebilir kısmı); hız ≈ m/sn
  function geriYuru(k, p, sure, hiz) {
    const a = { x: k.root.position.x, z: k.root.position.z };
    let b = { x: p.x, z: p.z };
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.05));
    for (let i = 1; i <= n; i++) { const x = lerp(a.x, b.x, i / n), z = lerp(a.z, b.z, i / n); if (zemin(x, z) == null) { b = { x: lerp(a.x, b.x, (i - 1) / n), z: lerp(a.z, b.z, (i - 1) / n) }; break; } }
    const Lg = Math.min(Math.hypot(b.x - a.x, b.z - a.z), (hiz || 0.4) * sure);
    const ux = (b.x - a.x) / (Math.hypot(b.x - a.x, b.z - a.z) || 1), uz = (b.z - a.z) / (Math.hypot(b.x - a.x, b.z - a.z) || 1);
    try { k.setHiz && k.setHiz(-(hiz || 0.4)); } catch (e) {}
    t3(sure, q => { const e = q; konumKoy(k, a.x + ux * Lg * e, a.z + uz * Lg * e); YOL_KAYIT.push({ ad: yurAd(k), x: k.root.position.x, z: k.root.position.z, serbest: false, zm: zemin(k.root.position.x, k.root.position.z) != null, T }); },
      () => { try { k.setHiz && k.setHiz(0); } catch (e) {} });
  }
  function bedelDiz(p) {
    // Bekçi dünyanın diz noktasına (bekciDiz) diz çöker; Halil kısa bir kararmanın altında ARAYUZ4 çiftine yerleşir:
    // bekçinin yerel (0.23, 0, 0.75) noktası, aynı yön; başı her kare bekci.dizUstu()'nde (P3.yatan)
    const bd = ic4('bekciDiz'), hp = halil.root.position;
    kadrajBirak();
    bekciYuru(bd, () => {
      $('fade').classList.add('show');
      z3(0.5, () => {
        const yon = bd.yon != null ? bd.yon : yuz(hp);
        P.x = bd.x; P.z = bd.z; P.yon = yon; bekciYerle();
        zorlaDurum(bekci, 'diz', { destek: true });
        const lx = 0.23, lz = 0.75;
        const hx = P.x + lx * Math.cos(yon) + lz * Math.sin(yon), hz = P.z - lx * Math.sin(yon) + lz * Math.cos(yon);
        DONEN.delete(halil); YURUYEN.delete(halil);
        halil.root.position.set(hx, 0, hz); halil.root.rotation.y = yon;
        const diz = typeof bekci.dizUstu === 'function' ? bekci.dizUstu() : new THREE.Vector3(P.x + Math.sin(yon) * 0.3, 0.52, P.z + Math.cos(yon) * 0.3);
        zorlaDurum(halil, 'yatan', { bas: diz, konus: true }); P3.yatan = true;
        G.bakHedef = {};
        kadraj([bekci, halil], { pitch: 0.34 });
        $('fade').classList.remove('show');
        z3(1.2, () => parca3('e_bedel', [p[3]], () => safakBasla('e_bedel')));
      });
    }, 1.2, hp);
  }

  /* ---- e_suclu: kelepçe, arama, alev ---- */
  function eSuclu(p) {
    const s = KISI.sevket;
    P3.nisan = false; zorlaDurum(s, 'gul', { tabanca: true }); gulSesi();
    z3(0.4, () => parca3('e_suclu', [p[1]], () => {
      const kr = kn('korkuluk'), kn2 = nesne(kr);
      zorlaDurum(s, 'nisan', { hedef: P3.nisanV || gogus(bekci) }); P3.nisan = true;
      // ARAYUZ4 çifti: korkuluk noktası bekçinin yerel (−0.45, 1.0, −0.05) noktasında; Şevket karşısında 0.56 m
      const yerelA = Math.atan2(-0.45, -0.05);
      let ky = Math.atan2(kn2.x - kr.x, kn2.z - kr.z) - yerelA;
      let kp = { x: kn2.x - (-0.45 * Math.cos(ky) - 0.05 * Math.sin(ky)), z: kn2.z - (0.45 * Math.sin(ky) - 0.05 * Math.cos(ky)), yon: ky };
      if (zemin(kp.x, kp.z) == null) kp = Object.assign({}, kr, { yon: kr.yon != null ? kr.yon : ky });
      const sp = { x: kp.x + Math.sin(kp.yon) * 0.56, z: kp.z + Math.cos(kp.yon) * 0.56 };
      bekciYuru(kp, () => {
        P.x = kp.x; P.z = kp.z; P.yon = kp.yon; bekciYerle();
        zorlaDurum(bekci, 'kelepceliAyakta', { hedef: nv(kn2), kol: 'R' });
        P3.nisan = false; zorlaDurum(s, 'dur');
        planYuru(s, [{ git: zemin(sp.x, sp.z) != null ? sp : onune(kp, kuleMerkez(), 0.6) }], { hiz: 1.2, bitince: () => {
          kisiBak(s, P, true); let takildi = false; const tak = () => { if (takildi) return; takildi = true; kelepceSesi(); olay3('kelepce'); }; zorlaDurum(s, 'kelepcele', { hedef: nv(kn2), onTak: tak }); z3(1.4, tak);
        } });
        kadraj([bekci, s], { pitch: 0.24 });
        z3(2.4, () => parca3('e_suclu', [p[2]], () => p.length > 3 ? sucluArama(p) : safakBasla('e_suclu')));
      }, 1.0);
    }));
  }
  function sucluArama(p) {
    const s = KISI.sevket;
    kisiBak(s, P); zorlaDurum(s, 'cepAra', { hedef: bekci }); rumble(0, .08, .4, 1200);
    z3(1.7, () => {
      const ok = kn('okuma'), lamba = nesne(kn('mercek'));
      let acildi = false; const ac = () => { if (acildi) return; acildi = true; z3(0.6, () => parca3('e_suclu', [p[3]], () => safakBasla('e_suclu'))); };
      planYuru(s, [{ git: ok }], { hiz: 1.1, bitince: () => {
        kisiBak(s, lamba, true); zorlaDurum(s, 'yak', { hedef: nv(lamba), sure: 3 }); olay3('yakti'); kagitYanSesi(); ac();
      } });
      kadraj([bekci, s], { pitch: 0.24 });
      z3(9, ac);   // yürüyüş takılırsa yine de
    });
  }
  const DON_SON = { e_safak: eSafak, e_bedel: eBedel, e_suclu: eSuclu };

  /* ---- c_liman: üç kısa, Mehtap koyda, Ziya yokuşta ---- */
  function cLimanBasla() {
    G.sahne = 'c_liman'; G.kilit = true; adimAyarla(null);
    const p = H.metin('c_liman'), s = KISI.sevket;
    ledger(SC.c_liman);
    P3.nisan = false; zorlaDurum(s, 'nisanGevsek'); kisiBak(s, P); z3(0.3, () => zorlaDurum(s, 'basSalla'));
    batiyaBak();
    z3(1.0, () => kuleGozcu('KKK'));        // gözcü kayığı cevap veriyor
    z3(5.6, () => kuleGozcuSon());
    z3(1.0, () => gemiDurum3('koyda'));      // Mehtap'ın ışıkları koya dönüyor
    z3(1.4, () => panelAc({ zaman: H.zaman('c_liman').replace(':', '.'), baslik: SC.c_liman.title, metin: p.slice(0, 1), kapaninca: () => limanYokus(p) }));
  }
  function limanYokus(p) {
    $('fade').classList.add('show');
    z3(1.0, () => {
      kesme3();
      K.bati = null; setSet('dis'); kisileriGizle(); bekci.root.visible = false;
      kuleGozcuSon(); if (P3.gemi !== 'koyda') gemiDurum3('koyda');
      ruzgarAyarla(SC.c_liman.wind);
      const U = batiNokta('batiYokusUst'), Kk = batiNokta('batiKoy');
      const z = kisiYarat('ziya', 'ziya'), a1 = kisiYarat('adam1', 'adam', { cesit: 0 }), a2 = kisiYarat('adam2', 'adam', { cesit: 1 });
      // koydan yokuşa tırmanan üç adam; önde Ziya
      const dx = U.x - Kk.x, dz = U.z - Kk.z, l = Math.hypot(dx, dz) || 1;
      // üçü arka arkaya, aralıklı: başlangıç noktaları zemine oturtulduktan sonra en az 0.9 m ayrık; varış noktaları da ayrı (üst üste binmesinler)
      const konan = [];
      [[z, 0.46, 0], [a1, 0.28, 1.3], [a2, 0.10, 2.6]].forEach(([k, u0, geri]) => {
        let q = null;
        for (let u = u0; u >= -0.05 && !q; u -= 0.04) {
          const c = yakinZemin(lerp(Kk.x, U.x, u), lerp(Kk.z, U.z, u), 2);
          if (c && konan.every(o => Math.hypot(o.x - c.x, o.z - c.z) >= 0.9)) q = c;
        }
        q = q || Kk; konan.push(q);
        const son = yakinZemin(U.x - dx / l * geri, U.z - dz / l * geri, 1.5) || U;
        disYer(k, { x: q.x, z: q.z, yon: Math.atan2(U.x - q.x, U.z - q.z) }, k === z ? 'yuru' : 'fenerli');
        planYuru(k, [{ git: { x: son.x, z: son.z } }], { hiz: 0.75, yuruDurum: k === z ? 'yuru' : 'fenerli', yuruOpts: k === z ? {} : { kol: 'R' }, sonDurum: k === z ? 'dur' : 'fenerli', sonOpts: k === z ? {} : { kol: 'R' } });
      });
      P3.sira = [z, a1, a2]; P3.siraU = { x: U.x, z: U.z }; // ROTUS5 #7: arkadaki öndekine 0.7 m'den yaklaşırsa kısa bekler (yollar kesişince iç içe girmesinler)
      K.film = { p: { x: U.x + dx / l * 3.0 - dz / l * 3.5, y: (U.y || 6) + 3.4, z: U.z + dz / l * 3.0 + dx / l * 3.5 }, b: { x: lerp(U.x, Kk.x, 0.55), y: lerp(U.y || 6, Kk.y || 0.5, 0.55) + 0.6, z: lerp(U.z, Kk.z, 0.55) } };
      K.filmP = null;
      $('fade').classList.remove('show');
      olay3('ziyaYokusta');
      z3(1.2, () => panelAc({ zaman: H.zaman('c_liman').replace(':', '.'), baslik: SC.c_liman.title, metin: p.slice(1, 2), kapaninca: () => limanLojman(p) }));
    });
  }
  function limanLojman(p) {
    $('fade').classList.add('show');
    z3(1.0, () => {
      kesme3();
      K.film = null; K.filmP = null;
      ['ziya', 'adam1', 'adam2'].forEach(a => { const k = KISI[a]; if (k) { YURUYEN.delete(k); k.root.visible = false; } });
      setSet('ic'); bekci.root.visible = true;
      c1Sahnele(false);
      const n = KISI.nermin, pe = ic4('pencere'), pn = nesne(pe);
      api(ic, 'pencereFenerler', true); KD.pencereFenerler = true;
      kisiYer(n, pe, 'pencere', { hedef: nv(pn) }); kisiBak(n, pn, true);
      const cq = onune(pe, ICN.soba, 0.8); kisiYer(KISI.can, { x: cq.x, z: cq.z }, 'dur'); kisiBak(KISI.can, n.root.position, true);
      kadraj([bekci, n], { pitch: 0.2 });
      $('fade').classList.remove('show');
      z3(1.6, () => { // geri çekiliş
        zorlaDurum(n, 'pencere', { cekil: true, hedef: nv(pn) }); olay3('nerminCekildi');
        const a = { x: n.root.position.x, z: n.root.position.z }, b = pe.cekil && zemin(pe.cekil.x, pe.cekil.z) != null ? pe.cekil : onune(a, ICN.soba, 0.35);
        t3(0.5, k => konumKoy(n, lerp(a.x, b.x, k), lerp(a.z, b.z, k)));
      });
      z3(2.8, () => sahnePaneli('c_liman', () => {
        zorlaDurum(n, 'canta'); kisiBak(n, P);
        G.kilit = false; adimAyarla('c_liman');
        P3.sayac = { bitis: T + 120, son: -1 };
        z3(30, () => sessiz(ic, 'pencereFenerler', false));
      }, { metin: p.slice(2) }));
    });
  }
  function limanSec(i) {
    if (G.adim !== 'c_liman') return;
    const x = H.secenekler('c_liman').find(x => x.i === i); if (!x) return;
    H.sec('c_liman', x.i);
    const to = H.hedefi(x.c); H.gir(to);
    P3.sayac = null; hedef('');
    if (to === 'e_liman') eLimanBasla(); else eTeslim2Basla();
  }

  /* ---- kulenin dolabı: Nermin ile Can ---- */
  function dolapSahne(metin, sonra) {
    $('fade').classList.add('show');
    z3(1.0, () => {
      if (!kule) { $('fade').classList.remove('show'); parca3(G.sahne, metin, sonra); return; }
      kesme3();
      setSet('kule'); kisileriGizle(); K.film = null;
      const d = kn('dolap'), dn = nesne(d), dy = d.y || 0;
      kuleKat(dy > 9 ? 'lamba' : 'zemin');
      // bekçi dolabın önünde (merdivende ya da katta), Nermin ile Can içeride
      // bekçi kapının bir basamak yukarısında (aşağıdaki kamera ile dolabın arasına girmesin)
      const tB = Math.max(0, (d.t != null ? d.t : dolapT()) - 0.04), qB = d.t != null ? merdivenNokta(tB) : d;
      P.x = qB.x; P.z = qB.z; P.y = P.gy = d.t != null ? qB.y : dy; P.vx = P.vz = 0; P.yon = Math.atan2(dn.x - qB.x, dn.z - qB.z); bekciYerle(); zorlaDurum(bekci, 'dur');
      let ix = dn.x - d.x, iz = dn.z - d.z; const il = Math.hypot(ix, iz) || 1; ix /= il; iz /= il;
      const n = KISI.nermin, c = KISI.can;
      // dolapta çifti: yüz yüze, kökler 0.5 m arada, dolabın içinde (gerçek kule: .ic / .ic2 çömelme yerleri)
      if (d.ic && d.ic2) {
        n.root.visible = true; n.root.position.set(d.ic.x, d.ic.y != null ? d.ic.y : dy, d.ic.z); n.root.rotation.y = d.ic.yon != null ? d.ic.yon : Math.atan2(d.ic2.x - d.ic.x, d.ic2.z - d.ic.z);
        c.root.visible = true; c.root.position.set(d.ic2.x, d.ic2.y != null ? d.ic2.y : dy, d.ic2.z); c.root.rotation.y = d.ic2.yon != null ? d.ic2.yon : Math.atan2(d.ic.x - d.ic2.x, d.ic.z - d.ic2.z);
      } else {
        const mx = dn.x + ix * 0.3, mz = dn.z + iz * 0.3, tx = -iz, tz = ix;
        n.root.visible = true; n.root.position.set(mx + tx * 0.25, dy, mz + tz * 0.25); n.root.rotation.y = Math.atan2(-tx, -tz);
        c.root.visible = true; c.root.position.set(mx - tx * 0.25, dy, mz - tz * 0.25); c.root.rotation.y = Math.atan2(tx, tz);
      }
      zorlaDurum(n, 'dolapta', { hedef: c, yan: true }); zorlaDurum(c, 'dolapta', { hedef: n });
      sessiz(kule, 'dolap', true); KD.dolap = true;
      // kamera bir basamak yukarıda (lamba odasının döşemesinin altında kalacak yükseklikte), dolaba aşağı doğru bakar
      const t0 = d.t != null ? d.t : dolapT(), q = merdivenNokta(Math.min(1, t0 + 0.02)), tavan = (d.tavanY || (q.y + 1.3)) + 0.25;
      K.film = { p: { x: q.x, y: Math.min(q.y + 1.0, tavan, 17.85), z: q.z }, b: { x: dn.x, y: (dn.y != null ? dn.y : dy + 0.8) - 0.2, z: dn.z } }; K.filmP = null;
      $('fade').classList.remove('show');
      olay3('dolap');
      z3(0.8, () => zorlaDurum(bekci, 'uzat', { hedef: c.el ? c.el('R') : nv(dn), kol: 'R' }));   // Can'ın elini sıkıp
      z3(2.4, () => { zorlaDurum(bekci, 'dur'); api(kule, 'dolap', false); KD.dolap = false; kapiSesi(); });
      z3(1.2, () => parca3(G.sahne, metin, sonra));
    });
  }
  // Ziya lojmanı arar (Şevket yanında); bitince sonra()
  function ziyaArama(sonra, oturmadan) {
    const z = kisiYarat('ziya', 'ziya'), s = KISI.sevket, kp = kapiNoktalari('dis'), N2 = ic2Noktalar();
    kisiYer(z, kp.dis, 'yuru'); kisiBak(z, kp.ic, true);
    kisiYer(s, kp.dis, 'dur'); s.root.visible = false;
    kapiAyarla('dis', true); kapiSesi();
    const arkaYer = onune(ICN.arkaKapi, ICN.soba, 0.7);
    const rota = [{ kapi: 'dis' }, { duz: kp.ag }, { duz: kp.ic }, { git: N2.mutfakKahve1 }, { bekle: 0.8 }, { git: arkaYer }, { bekle: 0.8 }];
    const koltuk = ziyaKoltuk();
    if (!oturmadan) rota.push({ git: koltuk });
    planYuru(z, rota, { hiz: 0.8, yuruDurum: 'ara', yon: oturmadan ? null : koltuk.yon, bitince: () => {
      if (!oturmadan) { kisiYer(z, koltuk, 'kahve', { yukseklik: koltukYuk(koltuk) }); kahve(true); olay3('ziyaKahve'); }
      if (sonra) sonra();
    } });
    // Şevket bir buçuk sn arkadan
    z3(1.6, () => {
      s.root.visible = true; kisiYer(s, kp.dis, 'yuru'); kisiBak(s, kp.ic, true);
      planYuru(s, [{ duz: kp.ag }, { duz: kp.ic }, { fn: () => { kapiAyarla('dis', false); kapiSesi(); } }, { git: onune(N2.kapiOnu, ICN.telsiz, 0.6) }], { hiz: 0.9, sonDurum: 'dur' });
    });
  }
  // Ziya'nın oturacağı yer: sobaKoltuk; Halil oradaysa öteki tabure
  function ziyaKoltuk() {
    const k = ic4('sobaKoltuk'), hp = halil && halil.root.visible ? halil.root.position : null;
    if (hp && Math.hypot(hp.x - k.x, hp.z - k.z) < 0.45) { const N2 = ic2Noktalar(), alt = Math.hypot(N2.sobaTabure2.x - k.x, N2.sobaTabure2.z - k.z) < 0.3 ? ICN.tabure : N2.sobaTabure2; return Object.assign({ koltukY: koltukYuk(alt) }, alt); }
    return k;
  }
  function lojmanAramaHazir() {
    kesme3();
    setSet('ic'); K.film = null; kisileriGizle(); kadrajBirak();
    const N2 = ic2Noktalar(), Y = c1Yerler();
    kisiYer(halil, Y.halil.p, Y.halil.d, Y.halil.o());
    const bk = ic4('masaYani'); oyuncuKonum(bk.x, bk.z, Math.atan2(ICN.soba.x - bk.x, ICN.soba.z - bk.z)); zorlaDurum(bekci, 'dur');
    K.yaw = P.yon + Math.PI; K.pitch = IC_PITCH; K.mesafe = K.hedefMesafe = IC_MESAFE;
    G.bakHedef = {};
  }
  /* ---- e_liman: sessiz liman ---- */
  function eLimanBasla() {
    G.sahne = 'e_liman'; G.kilit = true; adimAyarla(null);
    const p = H.metin('e_liman');
    dolapSahne([p[0]], () => {
      $('fade').classList.add('show');
      z3(1.0, () => {
        lojmanAramaHazir(); $('fade').classList.remove('show');
        let panelKapandi = false, oturdu = false;
        const devam = () => { if (panelKapandi && oturdu) limanHalil(p); };
        ziyaArama(() => { oturdu = true; kadraj([bekci, KISI.ziya], { pitch: 0.22 }); devam(); });
        z3(1.4, () => { kadraj([bekci, KISI.ziya], { pitch: 0.2 }); });
        z3(2.0, () => parca3('e_liman', [p[1]], () => { panelKapandi = true; devam(); }));
      });
    });
  }
  function limanHalil(p) {
    const s = KISI.sevket, kp = kapiNoktalari('dis');
    zorlaDurum(halil, 'dur');
    kisiYuru(s, onune(halil.root.position, ICN.giris, 0.65), 'dur', null, () => {
      kisiBak(s, halil.root.position);
      if (H.S.via === 'verdi') { zorlaDurum(s, 'kelepce', { hedef: nv(ICN.boru) }); kelepceSesi(); }
      z3(1.0, () => {
        zorlaDurum(halil, 'dur');
        kapiAyarla('dis', true); kapiSesi();
        YURUYEN.delete(halil); P3.kolTut = true; olay3('kolTut');
        zorlaDurum(halil, 'kolTutulmus', { hedef: s });
        planYuru(s, [{ git: kp.ic }, { kapi: 'dis' }, { duz: kp.ag }, { duz: kp.dis }], { hiz: 0.85, yuruDurum: 'kolTut', yuruOpts: { hedef: halil, tabanca: false }, bitince: () => { s.root.visible = false; P3.kolTut = false; halil.root.visible = false; z3(0.5, () => { kapiAyarla('dis', false); kapiSesi(); }); } });
        kadraj([s, halil], { pitch: 0.2 });
        z3(0.8, () => parca3('e_liman', [p[2]], () => safakBasla('e_liman')));
      });
    }, 1.0);
  }
  /* ---- e_teslim2: teslim ---- */
  function eTeslim2Basla() {
    G.sahne = 'e_teslim2'; G.kilit = true; adimAyarla(null);
    const p = H.metin('e_teslim2');
    if (H.S.line === 'ver') teslimVer(p);
    else dolapSahne([p[0]], () => teslimSakla(p));
  }
  function teslimVer(p) {
    const n = KISI.nermin, c = KISI.can, N2 = ic2Noktalar(), kp = kapiNoktalari('dis'), z = kisiYarat('ziya', 'ziya');
    // Nermin ile Can mutfakta; Ziya kapının dışında
    kisiYuru(n, N2.mutfakKahve2, 'canta', null, null, 1.1);
    kisiYuru(c, N2.mutfakKahve1, 'saklan', { hedef: kalcaNoktasi(n) }, null, 1.0);
    kisiYer(z, kp.dis, 'dur'); kisiBak(z, kp.ic, true); z.root.visible = false;
    bekciYuru(kp.ic, () => {
      P.yon = yuz(kp.dis); bekciYerle(); zorlaDurum(bekci, 'kapiAc'); kapiAyarla('dis', true); kapiSesi(); olay3('kapiAcildi');
      z3(0.5, () => { z.root.visible = true; planYuru(z, [{ kapi: 'dis' }, { duz: kp.ag }, { duz: kp.ic }], { hiz: 0.9 }); });
      // bekçi kenara çekilir, mutfağı gösterir
      const yan = onune(kp.ic, ICN.telsiz, 1.1);
      z3(1.0, () => bekciYuru(yan, () => {
        P.yon = yuz(n.root.position); bekciYerle();
        zorlaDurum(bekci, 'goster', { hedef: basNoktasi(n).clone() }); olay3('goster');
        kisiBak(z, n.root.position);
        kadraj([bekci, z, n], { pitch: 0.2 });
        z3(1.0, () => parca3('e_teslim2', [p[0]], () => teslimVer2(p)));
      }, 1.2, n.root.position));
    }, 1.3);
  }
  function teslimVer2(p) {
    const n = KISI.nermin, c = KISI.can, z = KISI.ziya, kp = kapiNoktalari('dis');
    // Nermin Can'ı kucağına alıp kendisi çıkar
    zorlaDurum(n, 'kucak'); zorlaDurum(c, 'kucakta', { hedef: n }); P3.kucak = true; olay3('kucak');
    z3(0.8, () => planYuru(n, [{ git: kp.ic }, { kapi: 'dis' }, { duz: kp.ag }, { duz: kp.dis }], { hiz: 0.9, yuruDurum: 'kucak', bitince: () => { n.root.visible = false; c.root.visible = false; P3.kucak = false; } }));
    // Ziya parayı masaya bırakır
    const my = ic4('masaYani');
    z3(1.6, () => planYuru(z, [{ git: my }], { hiz: 0.9, bitince: () => {
      const masa = my.nesne || onune(my, ICN.telsizBak, 0.55); kisiBak(z, masa, true);
      let birakti = false; const birak = () => { if (birakti) return; birakti = true; api(ic, 'para', true); KD.para = true; olay3('para'); rumble(0, .05, .2, 1800); };
      zorlaDurum(z, 'paraBirak', { hedef: new THREE.Vector3(masa.x, masa.y != null && masa.y > 0.3 ? masa.y : 0.78, masa.z), onBirak: birak });
      z3(1.1, birak);
      z3(1.4, () => { zorlaDurum(z, 'dur'); kisiBak(z, P); });
      kadraj([bekci, z], { pitch: 0.22 });
      z3(1.5, () => parca3('e_teslim2', [p[1]], () => safakBasla('e_teslim2')));
    } }));
  }
  function teslimSakla(p) {
    $('fade').classList.add('show');
    z3(1.0, () => {
      lojmanAramaHazir(); $('fade').classList.remove('show');
      ziyaArama(null, true);
      const s = KISI.sevket;
      // Şevket, bekçiye bakmadan, başıyla kuleyi gösterir (kule lojmanın batısında)
      z3(6.5, () => {
        const sp = s.root.position, kuleYon = { x: sp.x + (N.kuleKapi.x - N.lojmanKapi.x), y: 1.6, z: sp.z + (N.kuleKapi.z - N.lojmanKapi.z) };
        YURUYEN.delete(s); kisiBak(s, kuleYon); zorlaDurum(s, 'basGoster', { hedef: nv(kuleYon), tabanca: false }); olay3('basGoster');
        kadraj([bekci, s, KISI.ziya], { pitch: 0.2 });
      });
      z3(7.4, () => parca3('e_teslim2', [p[1]], () => teslimOmuz(p)));
      // merdiven, dolabın kapağı, Can'ın ağlaması
      z3(9.5, () => { for (let i = 0; i < 8; i++) z3(i * 0.45, () => ayakSesi(true, false)); });
      z3(13.5, () => { kapiSesi(); }); z3(14.4, () => aglamaSesi());
    });
  }
  function teslimOmuz(p) {
    $('fade').classList.add('show');
    z3(1.0, () => {
      kesme3();
      setSet('kule'); kuleKat('zemin'); kisileriGizle(); K.film = null; kadrajBirak();
      const z = KISI.ziya || kisiYarat('ziya', 'ziya'), g = kn('giris'), a = kn('merdivenAlt');
      const by = yakinZemin(lerp(g.x, a.x, 0.45), lerp(g.z, a.z, 0.45), 1) || g;
      oyuncuKonum(by.x, by.z, Math.atan2(a.x - by.x, a.z - by.z)); zorlaDurum(bekci, 'dur');
      K.yaw = P.yon + Math.PI; K.pitch = 0.3; K.mesafe = K.hedefMesafe = 2.6;
      // Ziya merdivenden iner
      z.root.visible = true; zorlaDurum(z, 'yuru'); try { z.setHiz && z.setHiz(1); } catch (e) {}
      const t0 = 0.12;
      t3(2.0, k => { const q = merdivenNokta(t0 * (1 - k)); z.root.position.set(q.x, q.y, q.z); z.root.rotation.y = (q.yon || 0) + Math.PI; }, () => {
        const yan = onune(P, a, 0.6);
        planYuru(z, [{ git: yan }], { hiz: 0.9, bitince: () => {
          kisiBak(z, P, true); zorlaDurum(z, 'omuz', { hedef: bekci }); olay3('omuz');
          kadraj([bekci, z], { pitch: 0.22 });
          z3(1.0, () => parca3('e_teslim2', [p[2]], () => safakBasla('e_teslim2')));
        } });
      });
      $('fade').classList.remove('show');
    });
  }

  /* ---- c_karanlik: vana ---- */
  function cKaranlikBasla() {
    G.sahne = 'c_karanlik'; G.kilit = true; adimAyarla(null);
    const b2 = kn('bekciC2'), yakin = b2 && b2.vanaNesne && Math.hypot(P.x - b2.x, P.z - b2.z) < 0.6;
    const p = H.metin('c_karanlik'), v = yakin ? b2 : kn('vana'), vn = yakin ? b2.vanaNesne : nesne(kn('vana'));
    ledger(SC.c_karanlik);
    const iSaat = p.findIndex(x => typeof x === 'string' && x.indexOf('Saat yarımda') === 0);
    bekciYuru(v, () => {
      if (yakin && b2.yon != null) P.yon = b2.yon; else P.yon = yuz(vn); bekciYerle();
      let kapandi = false; const kapat = () => { if (kapandi) return; kapandi = true; lamba3(false); };
      zorlaDurum(bekci, 'vana', { hedef: nv(vn), kol: 'R', onKapat: kapat }); rumble(0, .15, .4, 900); olay3('vana');
      z3(0.9, kapat);
      kadraj([bekci, KISI.sevket], { pitch: 0.22 });
      z3(1.8, () => panelAc({ zaman: H.zaman('c_karanlik').replace(':', '.'), baslik: SC.c_karanlik.title, metin: [p[0]], kapaninca: () => karanlikBogus(p, iSaat) }));
    }, 1.2, vn);
  }
  function karanlikBogus(p, iSaat) {
    const s = KISI.sevket, zt = H.zaman('c_karanlik').replace(':', '.'), bs = SC.c_karanlik.title;
    kadrajBirak(); P3.nisan = false;
    zorlaDurum(s, 'dur');
    const hedefYer = onune(P, s.root.position, 0.72);
    planYuru(s, [{ git: hedefYer }], { hiz: 2.4, yuruDurum: 'kos', bitince: () => {
      kisiBak(s, P, true); P.yon = yuz(s.root.position); bekciYerle();
      zorlaDurum(s, 'bogus', { hedef: bekci }); zorlaDurum(bekci, 'bogus', { hedef: s }); olay3('bogus');
      rumble(0, .5, .8, 220); G.sars = Math.max(G.sars, 0.12);
      kadraj([bekci, s], { pitch: 0.22 });
      z3(1.7, () => { // korkuluğa itilir: dışa (cama/korkuluğa) doğru kısa bir savrulma; sırtı korkuluğa, 0.38 m önünde
        const c = kuleMerkez(), h = kuleHalka(), a = Math.atan2(P.z - c.z, P.x - c.x), r1 = Math.max(Math.hypot(P.x - c.x, P.z - c.z), h.dis - 0.3);
        const q = yakinZemin(c.x + Math.cos(a) * r1, c.z + Math.sin(a) * r1, 0.4) || { x: P.x, z: P.z };
        const ar = Math.atan2(q.z - c.z, q.x - c.x), rd = Math.hypot(q.x - c.x, q.z - c.z) + 0.38;
        const ray = new THREE.Vector3(c.x + Math.cos(ar) * rd, kuleKatY() + 1.0, c.z + Math.sin(ar) * rd);
        const a0 = { x: P.x, z: P.z }, yon0 = Math.atan2(c.x - q.x, c.z - q.z);
        let itildi = false;
        const itil = () => { if (itildi) return; itildi = true; olay3('itildi'); zorlaDurum(bekci, 'itildi', { hedef: ray }); t3(0.4, k => { P.x = lerp(a0.x, q.x, k); P.z = lerp(a0.z, q.z, k); P.yon = P.yon + aciFark(P.yon, yon0) * k; bekciYerle(); }); };
        zorlaDurum(s, 'it', { hedef: bekci, onIt: itil }); rumble(0, .6, .5, 300);
        z3(0.5, itil);
      });
      z3(2.6, () => { // Şevket vanayı açar, kibrit çakar; gömlek soğumuş
        const v = kn('vana'), vn = nesne(v);
        planYuru(s, [{ git: v }], { hiz: 1.8, bitince: () => {
          kisiBak(s, vn, true); zorlaDurum(s, 'vana', { hedef: nv(vn) });
          z3(1.0, () => { const lm = nesne(kn('mercek')); kisiBak(s, lm, true); zorlaDurum(s, 'kibrit', { hedef: nv(lm), onYak: () => rumble(0, .04, .3, 2600) }); kibritSesi(); olay3('kibrit'); });
          z3(2.6, () => { zorlaDurum(s, 'dur'); kisiBak(s, P); });
        } });
      });
      z3(3.0, () => panelAc({ zaman: zt, baslik: bs, metin: [p[1]], kapaninca: () => karanlikGemi(p, iSaat) }));
    } });
  }
  function karanlikGemi(p, iSaat) {
    const zt = H.zaman('c_karanlik').replace(':', '.'), bs = SC.c_karanlik.title;
    zorlaDurum(bekci, 'dur');
    P.yon = yuz(nesne(kn('bati'))); bekciYerle();
    batiyaBak();
    gemiDurum3('kayalarda');
    let panelBitti = false;
    const son = () => {
      if (!P3.carpti || !panelBitti) return;
      if (P3.carpti === 'gosterildi') return; P3.carpti = 'gosterildi';
      panelAc({ zaman: zt, baslik: bs, metin: p.slice(iSaat), kapaninca: () => { K.bati = null; G.kilit = false; adimAyarla('c_karanlik'); } });
    };
    P3.carpti = null; P3.carpSonra = son;
    z3(0.8, () => panelAc({ zaman: zt, baslik: bs, metin: p.slice(2, iSaat), kapaninca: () => { panelBitti = true; son(); } }));
    z3(12, () => { if (!P3.carpti) gemiCarpti(); });   // dünya olayı gelmezse
  }
  // gemi kayalara oturdu: metalin taşa sürtünmesi, çığlıklar (soyut)
  function gemiCarpti() {
    if (P3.carpti) return;
    P3.carpti = 'oldu'; olay3('gemiCarpti');
    carpmaSesi(); z3(1.4, () => uzakCigliklar());
    G.sars = Math.max(G.sars, 0.08);
    if (P3.carpSonra) { const f = P3.carpSonra; z3(1.5, f); }
  }
  const karanlikIzin = () => G.adim === 'c_karanlik';
  function karanlikSec(i) {
    if (!karanlikIzin()) return;
    const x = H.secenekler('c_karanlik').find(x => x.i === i); if (!x) return;
    H.sec('c_karanlik', x.i);
    const to = H.hedefi(x.c); H.gir(to);
    if (to === 'e_karanlik') eKaranlikBasla(); else console.warn('[oyun] c_karanlik: beklenmeyen hedef', to);
  }

  /* ---- e_karanlik ---- */
  function eKaranlikBasla() {
    G.sahne = 'e_karanlik'; G.kilit = true; adimAyarla(null); K.bati = null;
    const p = H.metin('e_karanlik'), s = KISI.sevket;
    if (!H.has('KURTARMA')) {
      // kulede kalır; Şevket yanından geçip merdivenden iner, ona bakmadan
      zorlaDurum(bekci, 'dur');
      kadraj([bekci, s], { pitch: 0.22 });
      z3(0.6, () => sevketInis(s, null, 1.1));
      z3(1.0, () => parca3('e_karanlik', [p[0]], () => {
        P.yon = yuz(nesne(kn('bati'))); bekciYerle(); batiyaBak();
        z3(1.0, () => parca3('e_karanlik', [p[1]], () => safakBasla('e_karanlik')));
      }));
      return;
    }
    // halatı omzuna atıp merdivenlerden iner
    halatOmuz(true); olay3('halatOmuz');
    const inis = () => merdivenYuru(false, () => {
      kuleKat('zemin');
      $('fade').classList.add('show');
      z3(1.0, () => {
        setSet('dis'); kisileriGizle();
        const kk = N.kuleKapi, R = batiNokta('batiKayalar');
        oyuncuKonum(kk.x, kk.z, Math.atan2(R.x - kk.x, R.z - kk.z)); zorlaDurum(bekci, 'dur');
        K.yaw = P.yon + Math.PI; K.pitch = 0.24; K.mesafe = K.hedefMesafe = 5; K.sabit = null; K.kadraj = null; K.film = null;
        ruzgarAyarla(11);
        // Halil peşinden geliyor (serbestse ve r.halil ≥ 1): lojmanın kapısından bekçinin izine
        if (H.halilFree() && (H.S.r.halil || 0) >= 1) {
          izHazirla([N.lojmanKapi, { x: P.x, z: P.z }]);
          const b = izNokta(2.2); disYer(halil, b, 'dur'); kisiBak(halil, P, true);
          P3.takip.push({ k: halil, geri: 2.2 }); olay3('halilPesinde');
        } else izHazirla([{ x: P.x, z: P.z }]);
        $('fade').classList.remove('show');
        z3(0.8, () => parca3('e_karanlik', [p[0]], () => { G.kilit = false; adimAyarla('kurtarma'); }));
      });
    });
    bekciYuru(kn('merdivenUst'), inis, 1.3);
  }
  function halatOmuz(v) {
    let ok = false;
    try { if (bekci && typeof bekci.aksesuar === 'function') { bekci.aksesuar('halat', !!v); ok = true; } } catch (e) {}
    if (!ok) try { if (bekci && typeof bekci.setAksesuar === 'function') bekci.setAksesuar({ halat: !!v }); } catch (e) {}
    KD.halat = !!v;
  }
  function kurtarmaHalat() {
    const bk = batiNokta('batiKayalar'), hn = nesne(bk);
    G.kilit = true; adimAyarla(null); P.vx = P.vz = 0;
    const g = gencYarat(); g.root.visible = true; g.root.rotation.y = Math.atan2(P.x - hn.x, P.z - hn.z);
    zorlaDurum(g, 'suda');
    const sudaYok = desteklenmez[(g.tip || 'genc') + ':suda'] || g.durum !== 'suda';
    P3.yuzucu = { k: g, x: hn.x, z: hn.z, dy: sudaYok ? -1.05 * (g.root.scale.x || 1) : 0 };
    if (sudaYok) zorlaDurum(g, 'tutun');
    halatOmuz(false); olay3('yuzucu');
    G.kilit = false;
    halatBasla({ k: g, nokta: hn, basari: kurtarmaBasari, vazgec: 'Kayaların kenarında E: halatı at.', tamam: 'Tutunuyor.' });
  }
  function kurtarmaBasari() {
    G.mini = null; oyunAniGizle(); G.kilit = true;
    const g = KISI.genc, y = P3.yuzucu, p = H.metin('e_karanlik');
    zorlaDurum(bekci, 'cek', { hedef: g ? g.el('R') : null });
    olay3('cekiyor');
    const a = { x: y.x, z: y.z }, b = onune(P, a, 0.95);
    t3(3.4, k => { const e = k * k * (3 - 2 * k); y.x = lerp(a.x, b.x, e); y.z = lerp(a.z, b.z, e); y.dy = lerp(y.dy || 0, 0, Math.min(1, k * 0.2)); }, () => {
      P3.yuzucu = null; ipRemove();
      const q = yakinZemin(b.x, b.z, 1.6) || { x: P.x + Math.sin(P.yon) * 0.8, z: P.z + Math.cos(P.yon) * 0.8 };
      disYer(g, { x: q.x, z: q.z, yon: Math.atan2(P.x - q.x, P.z - q.z) }, 'titre');
      zorlaDurum(bekci, 'dur'); P.yon = yuz(g.root.position); bekciYerle();
      olay3('kurtarildi');
      kameraYanina(g);
      z3(0.8, () => parca3('e_karanlik', [p[1]], () => safakBasla('e_karanlik')));
    });
  }
  // dışarıda iki kişilik yakın çekim: bekçinin yan-arkası
  function kameraYanina(k) {
    const m = { x: (P.x + k.root.position.x) / 2, z: (P.z + k.root.position.z) / 2 };
    let dx = k.root.position.x - P.x, dz = k.root.position.z - P.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let en = null;
    for (const yan of [1, -1]) for (const d of [3.2, 2.6, 2.0]) {
      const x = m.x - dz * yan * d + dx * 0.2, z = m.z + dx * yan * d + dz * 0.2, h = zemin(x, z);
      if (h != null) { en = { x, z, y: h, yan }; break; }
    }
    if (!en) en = { x: P.x - dx * 2.8, z: P.z - dz * 2.8, y: P.y, yan: 1 };
    // peşinden gelen Halil kadrajın önüne düşmesin: bekçinin kameraya göre öbür yanına, biraz geriye
    if (halil && halil.root.visible && k !== halil) {
      P3.takip.length = 0;
      const hq = yakinZemin(P.x + dz * en.yan * 0.9 - dx * 0.5, P.z - dx * en.yan * 0.9 - dz * 0.5, 1.2);
      if (hq) { disYer(halil, { x: hq.x, z: hq.z }, 'dur'); kisiBak(halil, k.root.position, true); }
    }
    K.film = { p: { x: en.x, y: Math.max(en.y, P.y) + 1.9, z: en.z }, b: { x: m.x, y: P.y + 1.0, z: m.z } }; K.filmP = null;
  }

  /* ---- e_kacis: kaçış ---- */
  function kacisBasla() {
    if (!c1Izin('e_kacis')) return;
    c1Sec('e_kacis');
    G.sahne = 'e_kacis'; G.kilit = true; adimAyarla(null);
    const p = H.metin('e_kacis'), n = KISI.nermin, c = KISI.can, rh = H.S.r.halil || 0, free = H.halilFree();
    const np = n.root.position, yan = onune(np, P, 0.75);
    bekciYuru(yan, () => {
      P.yon = yuz(np); bekciYerle(); kisiBak(n, P);
      zorlaDurum(bekci, 'uzat', { hedef: n.el ? n.el('R') : nv(np), kol: 'R' });
      zorlaDurum(n, 'elTutulan', { hedef: bekci, kol: 'R', hedefKol: 'L' });
      z3(0.8, () => { // Can sırtına
        const a = { x: c.root.position.x, y: c.root.position.y, z: c.root.position.z };
        zorlaDurum(c, 'sirtta', { hedef: bekci });
        t3(0.5, k => { const q = sirtNoktasi(); c.root.position.set(lerp(a.x, q.x, k), lerp(a.y, q.y, k), lerp(a.z, q.z, k)); c.root.rotation.y = P.yon; }, () => { P3.sirt = true; olay3('sirtta'); });
        G.yukDurum = 'sirtinda'; G.yukOpts = () => ({ elTut: KISI.nermin, kol: 'L' }); G.yukKos = false; zorlaDurum(bekci, 'sirtinda', G.yukOpts());
      });
      // Halil: kelepçeli / önden çıkar / soba başında kalır
      if (!free) { z3(1.2, () => { zorlaDurum(halil, 'kelepceSars', { hedef: nv(ICN.boru), yukseklik: koltukYuk(b1Yerler().halil.p) }); kelepceSesi(); z3(0.35, kelepceSesi); z3(0.8, kelepceSesi); }); }
      else if (rh >= 1) {
        const kp = kapiNoktalari('dis');
        z3(1.2, () => kisiYuru(halil, kp.ic, 'dur', null, () => { kisiBak(halil, kp.dis); zorlaDurum(halil, 'kapiAcOn', { hedef: nv(kp.ag) }); kapiAyarla('dis', true); kapiSesi(); olay3('halilKapi'); }, 1.2));
      } else {
        const t = ICN.tabure;
        z3(1.2, () => kisiYuru(halil, t, 'basIkiYana', { yukseklik: koltukY() }, () => { kisiBak(halil, P); zorlaDurum(halil, 'basIkiYana', { yukseklik: koltukY() }); olay3('halilKalir'); }, 0.9));
      }
      kadraj([bekci, n, halil], { pitch: 0.2 });
      z3(1.6, () => parca3('e_kacis', p.slice(0, 2), kacisDisari));
    }, 1.5, np);
  }
  function sirtNoktasi() {
    let q = null;
    try { if (bekci && typeof bekci.sirt === 'function') q = bekci.sirt(new THREE.Vector3()); } catch (e) { q = null; }
    if (!q || !isFinite(q.x)) q = new THREE.Vector3(P.x - Math.sin(P.yon) * 0.28, P.y + 0.75, P.z - Math.cos(P.yon) * 0.28); // çocuğun kökü leğeni (ARAYUZ4 notu)
    return q;
  }
  function kacisDisari() {
    $('fade').classList.add('show');
    z3(1.0, () => {
      kesme3();
      const n = KISI.nermin, c = KISI.can, rh = H.S.r.halil || 0, lider = H.halilFree() && rh >= 1;
      kapiAyarla('dis', false);
      setSet('dis'); kisileriGizle();
      const kp = N.lojmanKapi, U = batiNokta('batiYokusUst');
      oyuncuKonum(kp.x, kp.z + 1.1, Math.atan2(U.x - kp.x, U.z - (kp.z + 1.1))); zorlaDurum(bekci, 'sirtinda', { elTut: n, kol: 'L' });
      K.yaw = P.yon + Math.PI; K.pitch = 0.22; K.mesafe = K.hedefMesafe = 5; K.sabit = null; K.kadraj = null; K.film = null;
      ruzgarAyarla(11);
      // Nermin bekçinin izinden, eli onun elinde
      izHazirla([{ x: kp.x, z: kp.z + 0.2 }, { x: P.x, z: P.z }]);
      disYer(n, izNokta(0.75), 'elTutulan', { hedef: bekci, kol: 'R', hedefKol: 'L' }); kisiBak(n, P, true);
      P3.takip.push({ k: n, geri: 0.75, yuru: 'elTutulan', kos: 'elTutulan', dur: 'elTutulan', opts: t => ({ hedef: bekci, kol: 'R', hedefKol: 'L', kos: (t.v || 0) > 2.7 }) });
      c.root.visible = true; P3.sirt = true;
      if (lider) { // Halil önden: yokuş başına, orada bekler
        const q = yakinZemin(P.x + Math.sin(P.yon) * 1.6, P.z + Math.cos(P.yon) * 1.6, 1.5) || { x: P.x, z: P.z };
        disYer(halil, { x: q.x, z: q.z, yon: P.yon }, 'kos');
        P3.halilOnde = { asama: 0 };
        planYuru(halil, [{ git: U }], { hiz: 3.0, yuruDurum: 'kos', bitince: () => { P3.halilOnde.asama = 1; kisiBak(halil, P); } });
      }
      $('fade').classList.remove('show');
      rumble(0.1, .6, 1.5, 200);
      G.kilit = false; adimAyarla('kacis');
    });
  }
  // Koşu işareti: yokuş başına, sonra yokuştan (A* ara noktaları; yokuş kıvrılıyorsa işaret de kıvrılır) hedefe
  const KOSU_YOL = {};
  function kosuHedef(ad) {
    const U = batiNokta('batiYokusUst'), Kk = batiNokta(ad === 'kurtarma' ? 'batiKayalar' : 'batiKoy');
    if (P.y > (U.y || 6) - 0.6 && Math.hypot(P.x - U.x, P.z - U.z) > 2.0) return U;
    let yol = KOSU_YOL[ad];
    if (yol === undefined) { try { yol = SET === 'dis' ? yolBul({ x: U.x, z: U.z }, { x: Kk.x, z: Kk.z }, null, true) : null; } catch (e) { yol = null; } KOSU_YOL[ad] = yol || null; }
    if (!yol || yol.length < 2) return Kk;
    let en = 0, ed = 1e9; for (let i = 0; i < yol.length; i++) { const d = Math.hypot(yol[i].x - P.x, yol[i].z - P.z); if (d < ed) { ed = d; en = i; } }
    for (let i = en; i < yol.length; i++) { if (Math.hypot(yol[i].x - P.x, yol[i].z - P.z) > 1.6) { const h = zemin(yol[i].x, yol[i].z); return { x: yol[i].x, y: h != null ? h : P.y, z: yol[i].z }; } }
    return Kk;
  }
  function kacisVaris() {
    G.kilit = true; adimAyarla(null); P.vx = P.vz = 0; P.hiz = 0;
    const n = KISI.nermin, Kk = batiNokta('batiKoy'), ky = (dunya.noktalar || {}).batiKoyKayik || { x: Kk.x - 2.5, z: Kk.z };
    P3.takip.length = 0;
    zorlaDurum(bekci, 'sirtinda', { elTut: n, kol: 'L' }); try { bekci.setHiz(0); } catch (e) {}
    P.yon = yuz(ky); bekciYerle();
    zorlaDurum(n, 'dur'); kisiBak(n, ky);
    if (P3.halilOnde) { YURUYEN.delete(halil); P3.halilOnde = null; const hq = yakinZemin(lerp(Kk.x, ky.x, 0.6), lerp(Kk.z, ky.z, 0.6), 1.5) || Kk; kisiYuru(halil, hq, 'dur', null, () => kisiBak(halil, ky), 1.6); }
    gemiDurum3('koyda'); olay3('kayikta');
    // arkalarında fener dönüyor; Mehtap koya giriyor: yokuşun ortasından aşağıya, denize bakan çekim
    // geniş çekim: önde kayıktakiler, bir yanda hâlâ dönen fener, öbür yanda koya giren Mehtap (gemiKoy)
    const Sg = (dunya.noktalar || {}).gemiKoy || { x: Kk.x - 16, z: Kk.z + 1 }, Tw = { x: 0, z: -4 };
    let lx = Tw.x - Sg.x, lz = Tw.z - Sg.z; const L = Math.hypot(lx, lz) || 1; lx /= L; lz /= L;
    let nx = -lz, nz = lx; const Mx = (Sg.x + Tw.x) / 2, Mz = (Sg.z + Tw.z) / 2;
    if ((Kk.x - Mx) * nx + (Kk.z - Mz) * nz < 0) { nx = -nx; nz = -nz; }   // kamera kayık tarafında
    K.film = { p: { x: Mx + nx * L * 0.75, y: 8, z: Mz + nz * L * 0.75 }, b: { x: lerp(Mx, Kk.x, 0.5), y: 2.5, z: lerp(Mz, Kk.z, 0.5) } }; K.filmP = null;
    const p = H.metin('e_kacis');
    z3(1.2, () => parca3('e_kacis', p.slice(2), () => safakBasla('e_kacis')));
  }

  /* ---- iz ve takipçiler (oyuncunun yürüdüğü yol: duvardan geçmez) ---- */
  function izHazirla(noktalar) {
    P3.iz.length = 0;
    for (let i = 0; i < noktalar.length; i++) {
      const a = noktalar[i], b = noktalar[i + 1];
      if (!b) { P3.iz.push({ x: a.x, z: a.z }); break; }
      const yol = yolBul(a, b, null, true) || [a, b];
      for (let j = 0; j < yol.length - 1; j++) {
        const p = yol[j], q = yol[j + 1], L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.ceil(L / 0.15));
        for (let s = 0; s < n; s++) P3.iz.push({ x: lerp(p.x, q.x, s / n), z: lerp(p.z, q.z, s / n) });
      }
    }
  }
  function izKaydet() {
    const s = P3.iz, son = s[s.length - 1];
    if (!son || Math.hypot(P.x - son.x, P.z - son.z) > 0.12) { s.push({ x: P.x, z: P.z }); if (s.length > 3000) s.splice(0, 500); }
  }
  function izNokta(geri) {
    const s = P3.iz; if (!s.length) return { x: P.x, z: P.z };
    let kalan = geri, a = { x: P.x, z: P.z };
    for (let i = s.length - 1; i >= 0; i--) {
      const b = s[i], L = Math.hypot(a.x - b.x, a.z - b.z);
      if (L >= kalan && L > 1e-6) { const t = kalan / L; return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) }; }
      kalan -= L; a = b;
    }
    return { x: s[0].x, z: s[0].z };
  }
  function takipAdim(t, dt) {
    const k = t.k; if (!k || !k.root.visible || YURUYEN.has(k)) return;
    const p = izNokta(t.geri), pos = k.root.position;
    const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
    const h = zemin(p.x, p.z);
    pos.x = p.x; pos.z = p.z; if (h != null) pos.y += (h - pos.y) * Math.min(1, dt * 14);
    const v = dt > 0 ? Math.min(6, d / dt) : 0; t.v = lerp(t.v || 0, v, Math.min(1, dt * 6));
    if (d > 0.004) k.root.rotation.y += aciFark(k.root.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
    const tip = k.tip || yurAd(k), ad = (a, y) => (a && !desteklenmez[tip + ':' + a]) ? a : y;
    const ist = t.v > 2.7 ? ad(t.kos, 'kos') : t.v > 0.25 ? ad(t.yuru, 'yuru') : ad(t.dur, 'dur'), anahtar = ist + (t.v > 2.7 ? '+' : '');
    if (anahtar !== t.son && T - (t.dT || 0) > 0.25) { t.son = anahtar; t.dT = T; zorlaDurum(k, ist, typeof t.opts === 'function' ? t.opts(t) : (t.opts || {})); }
    try { k.setHiz && k.setHiz(t.v); } catch (e) {}
    YOL_KAYIT.push({ ad: yurAd(k), x: +pos.x.toFixed(3), z: +pos.z.toFixed(3), serbest: false, zm: zemin(pos.x, pos.z) != null, T: +T.toFixed(2) });
    if (YOL_KAYIT.length > 6000) YOL_KAYIT.splice(0, 1000);
  }
  function halilOndeAdim() {
    const o = P3.halilOnde; if (!halil || !o || YURUYEN.has(halil)) return;
    if (o.asama === 1) {
      if (Math.hypot(P.x - halil.root.position.x, P.z - halil.root.position.z) < 5) {
        o.asama = 2;
        const Kk = batiNokta('batiKoy');
        planYuru(halil, [{ git: Kk }], { hiz: 2.6, yuruDurum: 'kos', bitince: () => { o.asama = 3; kisiBak(halil, P); } });
      } else if (Math.random() < 0.02) kisiBak(halil, P);
    } else if (o.asama === 3 && Math.random() < 0.02) kisiBak(halil, P);
  }
  function kaymaAdim() {
    if (P3.kaydi >= 1 || P.hiz < 1.0) return;
    const U = batiNokta('batiYokusUst'), Kk = batiNokta('batiKoy');
    if (!(P.y < (U.y || 6) - 1.3 && P.y > (Kk.y || 0.5) + 1.3)) return;
    P3.kaydi++; olay3('kaydi'); G.kilit = true; P.vx = P.vz = 0; P.hiz = 0;
    zorlaDurum(bekci, 'dus', { sonra: G.yukDurum || 'dur' }); rumble(0, .5, .6, 400); rumble(0.15, .3, .4, 1200);
    G.sars = Math.max(G.sars, 0.2);
    z3(1.7, () => { if (G.adim === 'kacis') G.kilit = false; P.anim = ''; G.yukKos = null; animAyarla('dur'); });
  }
  function sayacAdim() {
    const s = P3.sayac; if (!s || G.adim !== 'c_liman' || PNL.acik) return;
    const kalan = Math.max(0, Math.ceil(s.bitis - T));
    if (kalan === s.son) return; s.son = kalan;
    const h = adimHedef('c_liman');
    const yazi = kalan > 0 ? 'Ziya ve adamları yokuşu tırmanıyor · ' + Math.floor(kalan / 60) + ':' + String(kalan % 60).padStart(2, '0') : 'Süre doldu; karar hâlâ senin.';
    hedef(h[0], (G.ipucuVerildi ? 'İpucu: ' + h[1] + ' · ' : '') + yazi);
    if (kalan === 0 && !s.vurdu) { s.vurdu = true; olay3('sureDoldu'); }
  }
  const _p3v = new THREE.Vector3();
  function perde3Adim(dt) {
    if (!G.perde3) return;
    EK_KISI.forEach(ad => { const k = KISI[ad]; if (k && k.root.visible) { try { k.update(dt); } catch (e) { if (!perde3Adim.h++) console.error(e); } } });
    // yokuştaki sıra: iki yürüyen 0.7 m'den yakınsa yokuşun tepesine (P3.siraU) daha UZAK olan (geride kalan) kısa bekler
    if (P3.sira && P3.siraU) {
      const U = P3.siraU, l = P3.sira.filter(o => o && o.root.visible), du = o => Math.hypot(o.root.position.x - U.x, o.root.position.z - U.z);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
        const a = l[i], b = l[j];
        if (Math.hypot(a.root.position.x - b.root.position.x, a.root.position.z - b.root.position.z) >= 0.7) continue;
        const geri = du(a) > du(b) ? a : b, y = YURUYEN.get(geri);
        if (y) y.durT = T + 0.25;
      }
    }
    const c = KISI.can, n = KISI.nermin, s = KISI.sevket;
    if (P3.sirt && c && bekci) {
      let ok = false; try { if (typeof bekci.tasiYerlestir === 'function') { bekci.tasiYerlestir(c); ok = true; } } catch (e) { ok = false; }
      if (!ok) { const q = sirtNoktasi(); c.root.position.copy(q); let y = P.yon; try { if (typeof bekci.sirtYon === 'function') y = bekci.sirtYon(); } catch (e) {} c.root.rotation.y = y; }
    }
    if (P3.kucak && c && n) {
      let q = null, tamam = false;
      try { if (typeof n.tasiYerlestir === 'function') { n.tasiYerlestir(c); tamam = true; } } catch (e) { tamam = false; }
      try { q = !tamam && typeof n.kucak === 'function' ? n.kucak(_p3v) : null; } catch (e) { q = null; }
      let a = n.root.rotation.y; try { if (typeof n.kucakYon === 'function') a = n.kucakYon(); } catch (e) {}
      if (!q || !isFinite(q.x)) q = _p3v.set(n.root.position.x + Math.cos(a) * 0.2 + Math.sin(a) * 0.12, n.root.position.y + 0.42, n.root.position.z - Math.sin(a) * 0.2 + Math.cos(a) * 0.12);
      if (!tamam) { c.root.position.copy(q); c.root.rotation.y = a; }
    }
    if (P3.rehine && c && s) { const a = s.root.rotation.y; c.root.position.set(s.root.position.x + Math.sin(a) * 0.27, s.root.position.y, s.root.position.z + Math.cos(a) * 0.27); c.root.rotation.y = a; }
    // yatan Halil'in başı bekçinin dizinde (her kare güncellenir: durum yeniden başlamaz)
    if (P3.yatan && halil && bekci && typeof bekci.dizUstu === 'function') { try { halil.setDurum('yatan', { bas: bekci.dizUstu(), konus: true }); } catch (e) {} }
    // kolundan tutulan Halil: Şevket'in yerel (0.44, 0, 0.10) noktasında, aynı yöne
    if (P3.kolTut && halil && s && s.root.visible) { const a = s.root.rotation.y, lx = 0.44, lz = 0.10; halil.root.position.set(s.root.position.x + lx * Math.cos(a) + lz * Math.sin(a), s.root.position.y, s.root.position.z - lx * Math.sin(a) + lz * Math.cos(a)); halil.root.rotation.y = a; try { halil.setHiz && halil.setHiz(s.hiz || 0.85); } catch (e) {} }
    if (P3.nisan && s && bekci && s.root.visible) {
      if (!P3.nisanV) P3.nisanV = new THREE.Vector3();
      gogus(bekci, P3.nisanV);
      if (P3.nisanTitre > 0) { P3.nisanV.x += Math.sin(T * 23) * 0.14 * P3.nisanTitre; P3.nisanV.y += Math.sin(T * 31) * 0.12 * P3.nisanTitre; }
      if (!YURUYEN.has(s)) s.root.rotation.y += aciFark(s.root.rotation.y, Math.atan2(P.x - s.root.position.x, P.z - s.root.position.z)) * Math.min(1, dt * 3);
    }
    if (P3.yuzucu) { const y = P3.yuzucu; y.k.root.position.set(y.x, denizY(y.x, y.z) + (y.dy || 0), y.z); }
    if (P3.takip.length) { if (!G.kilit) izKaydet(); P3.takip.forEach(t => takipAdim(t, dt)); }
    if (P3.halilOnde) halilOndeAdim();
    if (G.adim === 'kacis' && !G.kilit && !PNL.acik) {
      kaymaAdim();
      const Kk = batiNokta('batiKoy');
      if (!G.kilit && Math.hypot(P.x - Kk.x, P.z - Kk.z) < 2.2) kacisVaris();
    }
    if (P3.sayac) sayacAdim();
  }
  perde3Adim.h = 0;

  /* ---- şafak ve son kartı ---- */
  function safakKamerasi(mod) {
    const sk = N.safakKamera, uk = N.ufukKamera;
    let c = null;
    if (mod === 'ufuk' && uk) c = uk;
    else if (sk && sk[mod]) c = sk[mod];
    else if (sk && sk.x != null) c = sk;
    if (c) { const b = c.bak || c.hedef || (uk && mod === 'ufuk' && uk.bak) || (sk && sk.bak) || { x: 0, y: 10, z: -4 }; return { p: { x: c.x, y: c.y, z: c.z }, b }; }
    n4uyar('dunya.safakKamera');
    return { p: { x: -6, y: 17, z: 42 }, b: { x: 0, y: 8, z: -4 } };
  }
  function safakBasla(id) {
    G.sahne = id; G.kilit = true; adimAyarla(null); P3.sayac = null; hedef('');
    P3.jeton++; YURUYEN.clear(); DONEN.clear();
    $('fade').classList.add('show');
    zamanla(1.2, () => {
      YURUYEN.clear(); DONEN.clear(); K.bati = null; K.kadraj = null; K.sabit = null; G.tirman = null; G.mini = null; oyunAniGizle(); ipRemove();
      P3.sirt = P3.kucak = P3.rehine = false; P3.takip.length = 0; P3.halilOnde = null; P3.yuzucu = null; G.yukDurum = null; P3.nisan = false;
      halatOmuz(false);
      setSet('dis'); kisileriGizle(); EK_KISI.forEach(kisiSil); bekci.root.visible = false;
      const mod = SAFAK_MOD[id];
      KD.safak = mod; olay3('safak:' + mod);
      // önce gece (önceki şafak kipinin gemisi kalmasın), gemi açıkça, sonra sonun şafak kipi
      sessiz(dunya, 'safak', null);
      if (id === 'e_karanlik') { sessiz(dunya, 'fenerIsik', false); gemiDurum3('enkaz'); }
      else { sessiz(dunya, 'fenerIsik', true); gemiDurum3('yok'); }
      api(dunya, 'safak', mod);
      const sc = SC[id]; ledger(sc); ruzgarAyarla(sc.wind);
      const kam = safakKamerasi(mod); K.film = { p: kam.p, b: kam.b }; K.filmP = null;
      $('fade').classList.remove('show');
      zamanla(2.0, () => sonKarti(id));
    });
  }
  function sonlarOku() { try { const v = JSON.parse(localStorage.getItem(SONLAR_KAYIT) || '[]'); return Array.isArray(v) ? v.filter(x => SON_IDLER.some(s => s.id === x)) : []; } catch (e) { return []; } }
  function sonKaydet(id) { try { const v = sonlarOku(); if (v.indexOf(id) < 0) v.push(id); localStorage.setItem(SONLAR_KAYIT, JSON.stringify(v)); } catch (e) {} }
  function sonKarti(id) {
    const sc = SC[id];
    sonKaydet(sc.end.id);
    const bulunan = sonlarOku();
    panelAc({
      zaman: H.zaman(id).replace(':', '.'), baslik: sc.title, tur: sc.end.kind, metin: [], devam: false, kilitBirak: true,
      alt: ch => {
        const d = el('div', 'end son3');
        d.appendChild(el('h3', '', 'SABAH')); d.appendChild(el('p', 'sabah', H.deger(id, 'sabah')));
        d.appendChild(el('h3', '', 'KİMİN BAŞINA NE GELDİ'));
        const ul = el('ul', 'akibet'); (H.deger(id, 'akibet') || []).forEach(([w, t]) => { const li = el('li'); li.appendChild(el('b', '', w + '. ')); li.append(t); ul.appendChild(li); });
        d.appendChild(ul);
        d.appendChild(el('h3', '', 'BİR YIL SONRA')); d.appendChild(el('p', 'yil', H.deger(id, 'yil')));
        d.appendChild(el('div', 'son', 'SON'));
        const sat = el('div', 'sonBtn');
        const b = el('button', 'big', 'Baştan başla'); b.type = 'button'; b.id = 'bastanBtn'; b.addEventListener('click', bastan); sat.appendChild(b);
        const b3 = el('button', 'ikinciBtn', '3. Perde\'yi yeniden oyna'); b3.type = 'button'; b3.id = 'perde3TekrarBtn'; b3.addEventListener('click', perde3Tekrar); sat.appendChild(b3);
        d.appendChild(sat);
        d.appendChild(el('h3', '', 'SONLAR · ' + bulunan.length + ' / ' + SON_IDLER.length));
        const sl = el('ul', 'sonlar'); sl.id = 'sonlarListe';
        SON_IDLER.forEach(({ id: sid, sahne: sk }) => {
          const var_ = bulunan.indexOf(sid) >= 0, li = el('li', (var_ ? 'bulundu' : 'yok') + (sid === sc.end.id ? ' bu' : ''));
          li.dataset.son = sid;
          li.appendChild(el('span', 'isaret', var_ ? '✓' : '·'));
          li.append(var_ ? SC[sk].title : '— — —');
          if (var_) li.appendChild(el('small', '', ' ' + SC[sk].end.kind));
          sl.appendChild(li);
        });
        d.appendChild(sl);
        ch.appendChild(d);
      }
    });
  }

  /* ---- 3. Perde sesleri (WebAudio, sentez; gerçekçi çığlık yok — soyut) ---- */
  function gurultu(gecik, sure, tip, frekans, Q, kazanc, egri) {
    if (!AC || !sesAcik) return;
    try {
      const src = AC.createBufferSource(); src.buffer = AC.noise;
      const f = AC.createBiquadFilter(); f.type = tip; f.frequency.value = frekans; if (Q) f.Q.value = Q;
      const g = AC.createGain(), t = AC.currentTime + (gecik || 0);
      g.gain.setValueAtTime(0.0001, AC.currentTime); g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(kazanc, t + (egri || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + sure);
      src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 2, sure + 0.1);
    } catch (e) {}
  }
  function silahSesi() { gurultu(0, 0.18, 'highpass', 900, 0.7, 1.2, 0.002); rumble(0, 1.1, 0.9, 140); gurultu(0.05, 1.4, 'lowpass', 500, 0.5, 0.25, 0.02); }
  function kibritSesi() { gurultu(0, 0.09, 'bandpass', 3800, 1.5, 0.35, 0.004); gurultu(0.07, 0.5, 'bandpass', 1200, 0.8, 0.08, 0.05); }
  function kapiCarpSesi() { rumble(0, 1.0, 0.6, 180); gurultu(0, 0.12, 'bandpass', 900, 1, 0.5, 0.003); }
  function kagitYanSesi() { for (let i = 0; i < 10; i++) gurultu(i * 0.12 + Math.random() * 0.08, 0.05, 'highpass', 2500, 0.7, 0.05 + Math.random() * 0.05, 0.003); }
  // metalin taşa sürtünmesi: tırmalayan bant gürültüsü + derin gümbürtü
  function carpmaSesi() {
    rumble(0, 1.0, 2.6, 90); rumble(0.3, 0.6, 2.0, 160);
    if (!AC || !sesAcik) return;
    try {
      const t = AC.currentTime, src = AC.createBufferSource(); src.buffer = AC.noise; src.loop = true;
      const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 9; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1500, t + 1.2); f.frequency.linearRampToValueAtTime(520, t + 2.6);
      const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.35, t + 0.15);
      for (let i = 0; i < 10; i++) g.gain.linearRampToValueAtTime(0.12 + Math.random() * 0.3, t + 0.3 + i * 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + 3.1);
    } catch (e) {}
  }
  // uzak çığlıklar: rüzgârın içinde kaybolan ince, titrek perdeler (soyut)
  function uzakCigliklar() {
    if (!AC || !sesAcik) return;
    try {
      for (let i = 0; i < 4; i++) {
        const t = AC.currentTime + 0.2 + i * (0.5 + Math.random() * 0.6), o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
        o.type = 'triangle'; const f0 = 700 + Math.random() * 400;
        o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.25, t + 0.25); o.frequency.linearRampToValueAtTime(f0 * 0.8, t + 0.9);
        f.type = 'lowpass'; f.frequency.value = 1300;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
        o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 1.1);
      }
    } catch (e) {}
  }
  // bağırış (Halil aşağıdan; Şevket yukarıdan): boğuk, hece zarflı bant gürültüsü
  function bagirSesi(v) {
    v = v == null ? 0.6 : v;
    for (let i = 0; i < 5; i++) { const d = i * 0.24 + Math.random() * 0.06; gurultu(d, 0.22, 'bandpass', 420 + Math.random() * 200, 3, 0.5 * v, 0.03); gurultu(d, 0.2, 'bandpass', 1100 + Math.random() * 300, 4, 0.18 * v, 0.03); }
  }
  function ciglikSesi() { // Nermin'in çığlığı (aşağıdan, boğuk): tek, yükselen ince bant
    if (!AC || !sesAcik) return;
    try {
      const t = AC.currentTime, o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(620, t); o.frequency.linearRampToValueAtTime(900, t + 0.35); o.frequency.linearRampToValueAtTime(700, t + 0.9);
      f.type = 'lowpass'; f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
      o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + 1.05);
    } catch (e) {}
  }
  function aglamaSesi() { for (let i = 0; i < 5; i++) gurultu(i * 0.55, 0.35, 'bandpass', 900 + (i % 2) * 150, 5, 0.12, 0.08); }
  function gulSesi() { for (let i = 0; i < 4; i++) gurultu(i * 0.16, 0.12, 'bandpass', 300, 3, 0.35, 0.02); }

  /* ---- debug: 3. Perde sahnelerine atlama — ayar {f, r, via, line, talked, son} ---- */
  function perde3Atla(id, ayar) {
    ayar = ayar || {};
    H.sifirla();
    Object.assign(H.S.f, { ELLER: true }, ayar.f || {}); Object.assign(H.S.r, ayar.r || {});
    H.S.via = ayar.via || 'verdi'; H.S.talked = (ayar.talked || ['halil', 'sevket']).slice(); H.S.line = ayar.line || null;
    (ayar.notes || []).forEach(n => H.S.notes.push(n));
    notlariCiz();
    c1Hazirla(); G.kilit = false;
    const s = KISI.sevket;
    const lambaOdasi = () => {
      c1Sahnele(false); setSet('kule'); kisileriGizle(); kuleKat('lamba');
      const b = kn('bekciC2'); oyuncuKonum(b.x, b.z, yonNokta(b));
      K.yaw = P.yon + Math.PI; K.pitch = 0.32; K.mesafe = K.hedefMesafe = 2.2;
      ledger(SC.c2); c2Yerlestir(); G.sahne = 'c2';
    };
    const don = (to) => {
      H.S.f.KOD = true; lambaOdasi(); c2Sec('c_don'); gemiDurum3('uzaklasiyor'); kuleGozcuSon();
      if (!H.S.line) H.S.line = 'sessiz';
      H.gir(to); G.sahne = to; G.kilit = true;
      kisiBak(s, P, true); P3.nisanV = gogus(bekci); P3.nisan = true; zorlaDurum(s, 'nisan', { hedef: P3.nisanV });
      donSec({ to: to });
    };
    switch (id) {
      case 'c1': c1Basla(); break;
      case 'c1g': H.S.f.KANAL6 = true; delete H.S.f.TELSIZ_BOZUK; G.sahne = 'c1'; c1Sahnele(false); G.adim = 'c1'; c1Sec('c1g'); c1gBasla(); break;
      case 'c2': c1Sahnele(false); setSet('kule'); kisileriGizle(); c2Basla(true); break;
      case 'c_don': H.S.f.KOD = true; lambaOdasi(); c2Sec('c_don'); cDonBasla(); break;
      case 'c_liman': lambaOdasi(); c2Sec('c_liman'); cLimanBasla(); break;
      case 'c_karanlik': lambaOdasi(); c2Sec('c_karanlik'); cKaranlikBasla(); break;
      case 'e_safak': case 'e_bedel': case 'e_suclu': don(id); break;
      case 'e_liman': case 'e_teslim2':
        G.sahne = 'c_liman'; c1Sahnele(false); H.S.line = ayar.line || 'sakla'; H.gir(id);
        if (id === 'e_liman') eLimanBasla(); else eTeslim2Basla();
        break;
      case 'e_karanlik':
        lambaOdasi(); c2Sec('c_karanlik'); lamba3(false); gemiDurum3('kayalarda'); P3.carpti = 'gosterildi';
        H.gir('e_karanlik'); eKaranlikBasla(); break;
      case 'e_kacis': G.sahne = 'c1'; c1Sahnele(false); G.adim = 'c1'; kacisBasla(); break;
      case 'sabah': { const son = ayar.son || 'e_safak'; G.sahne = son; safakBasla(son); break; }
    }
  }

  /* ---- kule / telsiz sesleri ---- */
  let humG = null, kuleTik = 0;
  function kuleSesAdim(dt, lambaOdasi) {
    if (!AC) return;
    try {
      if (!humG && lambaOdasi) {
        humG = AC.createGain(); humG.gain.value = 0; humG.connect(master);
        [98, 196.5, 147].forEach((f, i) => { const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = AC.createGain(); g.gain.value = [1, .35, .2][i]; o.connect(g); g.connect(humG); o.start(); });
      }
      const hz = KD.mercekHiz == null ? 1 : KD.mercekHiz;
      if (humG) humG.gain.value += ((lambaOdasi ? 0.035 * (0.4 + 0.6 * hz) : 0) - humG.gain.value) * Math.min(1, dt * 3);
      if (SET === 'kule') {
        kuleTik -= dt * (lambaOdasi ? 1 : 0.6) * (0.4 + 0.6 * hz);
        if (kuleTik <= 0) { kuleTik = 0.5; tikSesi(lambaOdasi ? 0.07 : 0.03); }
      }
    } catch (e) {}
  }
  function tikSesi(v) {
    if (!AC || !sesAcik) return;
    try {
      const src = AC.createBufferSource(); src.buffer = AC.noise;
      const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 6;
      const g = AC.createGain(), t = AC.currentTime;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + 0.03);
      src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random() * 2, 0.05);
    } catch (e) {}
  }
  function cirtSesi() { tikSesi(0.28); setTimeout(() => tikSesi(0.18), 45); rumble(0, .05, .12, 700); }
  function kilitSesi() { rumble(0, .4, .35, 260); tikSesi(0.4); setTimeout(() => tikSesi(0.3), 80); }
  function telsizCizirti(sure) {
    if (!AC || !sesAcik) return;
    try {
      const src = AC.createBufferSource(); src.buffer = AC.noise; src.loop = true;
      const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
      const g = AC.createGain(), t = AC.currentTime;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.3); g.gain.setValueAtTime(0.12, t + sure - 0.3); g.gain.linearRampToValueAtTime(0, t + sure);
      src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + sure + 0.1);
    } catch (e) {}
  }
  // sese benzer telsiz: dar bantlı gürültü, hece zarfı + iki formant + cızırtı
  function telsizSesi(sure) {
    if (!AC || !sesAcik) return;
    try {
      const t = AC.currentTime;
      telsizCizirti(sure + 0.6);
      const src = AC.createBufferSource(); src.buffer = AC.noise; src.loop = true;
      const g = AC.createGain(); g.gain.setValueAtTime(0, t);
      let u = t + 0.4;
      while (u < t + sure) {
        const hece = 0.12 + Math.random() * 0.16, v = 0.25 + Math.random() * 0.25;
        g.gain.linearRampToValueAtTime(v, u + 0.03); g.gain.linearRampToValueAtTime(v * 0.6, u + hece * 0.7); g.gain.linearRampToValueAtTime(0.02, u + hece);
        u += hece + (Math.random() < 0.18 ? 0.25 + Math.random() * 0.3 : 0.03);
      }
      g.gain.linearRampToValueAtTime(0, u + 0.05);
      [[520, 5], [1350, 6], [2400, 8]].forEach(([fr, q], i) => {
        const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q;
        const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 3 + i * 1.7; lg.gain.value = fr * 0.18; lfo.connect(lg); lg.connect(f.frequency); lfo.start(t); lfo.stop(u + 0.2);
        const k = AC.createGain(); k.gain.value = [1.6, 1.0, 0.5][i];
        src.connect(f); f.connect(k); k.connect(g);
      });
      g.connect(master); src.start(t); src.stop(u + 0.2);
    } catch (e) {}
  }

  function perde2Adim(dt) {
    if (!G.perde2) return;
    tirmanAdim(dt); sarmaAdim(dt); propAdim();
  }

  /* ---- debug: 2. Perde sahnelerine atlama ---- */
  function perde2Atla(id, ayar) {
    ayar = ayar || {};
    H.sifirla();
    Object.assign(H.S.f, { ELLER: true }, ayar.f || {}); Object.assign(H.S.r, ayar.r || {});
    H.S.via = ayar.via || 'verdi'; H.S.talked = (ayar.talked || []).slice(); H.S.out = ayar.out || null; H.S.halilMektup = !!ayar.halilMektup;
    (ayar.notes || []).forEach(n => H.S.notes.push(n));
    notlariCiz();
    G.perde2 = true; G.tirman = null; G.mini = null; K.mdP = null; K.bati = null; K.sabit = null; K.kadraj = null;
    setSet('ic'); ICN2 = null; ic2Noktalar(); icSifirla(); b1Sahnele(); kuleSifirla(); bekciB1Koy();
    G.kilit = false; G.adim = null; hedef('');
    ledger(SC.b1);
    const lamba = (sarili) => {
      setSet('kule'); kisileriGizle(); kuleKat('lamba');
      if (sarili) { kuleAgirlik(1); kuleMercek(1); }
      const u = kn('merdivenUst'); oyuncuKonum(u.x, u.z, yonNokta(u));
      K.yaw = P.yon + Math.PI; K.pitch = 0.32; K.mesafe = K.hedefMesafe = 2.2;
    };
    switch (id) {
      case 'b1': b1Basla(); break;
      case 'kule': G.sahne = 'b1'; kuleyeGir(true); break;
      case 'lamba': G.sahne = 'b1'; lamba(false); adimAyarla('b1_cark'); break;
      case 'b2': if (!ayar.f || ayar.f.MEKTUP !== false) H.S.f.MEKTUP = true; else delete H.S.f.MEKTUP; G.sahne = 'b1'; lamba(true); b2Basla(); break;
      case 'b3': G.sahne = 'b1'; lamba(true); b3Basla(ayar.yer); break;
      case 'b4': b4Basla(); break;
      case 'b5': case 'b6': case 'b7': G.adim = H.S.talked.length ? 'b8' : 'b4'; konusmaBasla(id); break;
      case 'b8': b8Goster(); break;
      case 'e_teslim': teslimBasla(); break;
      case 'act2_end': act2SonBasla(); break;
    }
  }

  /* ---- iç mekân sesleri ---- */
  function vurus(n, agir) {
    if (!AC || !sesAcik) return;
    for (let i = 0; i < n; i++) {
      const d = i * (agir ? 0.42 : 0.26);
      rumble(d, agir ? 1.2 : 0.7, agir ? 0.35 : 0.22, agir ? 140 : 220);
      rumble(d, agir ? 0.4 : 0.3, 0.08, 1400);
    }
  }
  function kapiSesi(ic2) { rumble(0, .35, .6, 300); rumble(0.05, .12, .5, 1800); }
  function kelepceSesi() {
    if (!AC || !sesAcik) return;
    try {
      [0, 0.09].forEach(d => {
        const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + d;
        o.type = 'square'; o.frequency.value = 2400 + Math.random() * 400;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.1);
      });
    } catch (e) {}
  }

  /* ---- debug: iç sahnelere atlama (testler için; makul varsayılan bayraklarla) ---- */
  function icSahneAtla(id, ayar) {
    if (!ic) { console.warn('[oyun] iç mekân yok; sahne atlanamadı:', id); return; }
    H.sifirla(); notlariCiz();
    Object.assign(H.S.f, ayar.f || {}); Object.assign(H.S.r, ayar.r || {});
    G.perde2 = false; G.tirman = null; G.mini = null;
    if (SET !== 'ic') iceGec();
    else { icSifirla(); const g = ICN.giris; oyuncuKonum(g.x, g.z, yonNokta(g)); kisiYer(halil, ICN.tabure, 'yaraliOtur', { yukseklik: koltukY() }); }
    G.halilKonum = { ic: true }; if (halil) halil.root.visible = true;
    G.kilit = false; G.adim = null; hedef('');
    const sonra = ['a7', 'a8', 'a9', 'a10', 'a12', 'a13', 'act1_end'].indexOf(id) >= 0;
    if (sonra) { aksesuar({ sargi: true }); H.S.f.ELLER = true; }
    const ziyaret = ['a9', 'a10', 'a12', 'a13', 'act1_end'].indexOf(id) >= 0;
    if (ziyaret || id === 'a8') kisiYer(halil, ICN.halilAyak, 'dur');
    if (ziyaret) { kisiYer(KISI.nermin, ICN.nerminYer, 'canta'); kisiYer(KISI.can, ICN.canYer, 'titre'); }
    const geciste = ['a13', 'act1_end'].indexOf(id) >= 0;
    if (geciste || id === 'a12') { H.S.via = ayar.via || 'can'; if (H.S.via === 'can' && !(ayar.r && 'can' in ayar.r)) H.S.r.can = 1; }
    if (geciste) {
      if (halil) halil.root.visible = false;
      aksesuar({ battaniye: true, sargi: true });
      kisiYer(KISI.can, ICN.canYer, 'uyukla', { yukseklik: 0.3 }); kisiYer(KISI.nermin, ICN.nerminYer, 'yasla');
      const k = onune(ICN.kapiIc, ICN.soba, 0.4); oyuncuKonum(k.x, k.z, yonNokta(ICN.kapiIc));
    }
    switch (id) {
      case 'a6': a6Basla(); break;
      case 'a5': a5Basla(); break;
      case 'a7': a7Basla(); break;
      case 'a8': {
        const n1 = onune(ICN.giris, ICN.soba, 0.5); kisiYer(KISI.nermin, n1, 'donmus'); kisiBak(KISI.nermin, ICN.soba);
        // ROTUS5 #7: atlama tablosunda Can bekçinin üstüne (0.33 m) düşüyordu; bekçinin yeri önce, Can annesinin yanında
        const k = onune(ICN.kapiIc, ICN.soba, 1.3); oyuncuKonum(k.x, k.z, 0); zorlaDurum(bekci, 'dur');
        const n2 = canAnneYani(k, n1); kisiYer(KISI.can, n2, 'saklan');
        a8Basla(); break;
      }
      case 'a9': { const via = ayar.via || 'can'; G.adim = 'a8'; a8Karar(Math.max(0, ['can', 'nermin', 'sor'].indexOf(via))); break; }
      case 'a10': {
        H.S.via = ayar.via || 'nermin'; if (!(H.S.r.can >= 1)) H.S.f.SANDIK_IPUCU = true;
        kapiAyarla('riza', true);
        oyuncuKonum(ICN.rizaIc.x, ICN.rizaIc.z, yonNokta(ICN.rizaIc)); a10Basla(); break;
      }
      case 'a12': a12Basla(); break;
      case 'a13': kisiYer(KISI.sevket, ICN.kapiDis1, 'kapida'); kapiAyarla('dis', true); a13Basla(); break;
      case 'act1_end': {
        kisiYer(KISI.sevket, ICN.sevketYer, 'isin');
        const i = Math.max(0, ['verdi', 'belirsiz', 'sakla'].indexOf(ayar.son || 'verdi'));
        H.sec('a13', i); H.gir('a13'); perdeSonu(); break;
      }
      default: console.warn('[oyun] bilinmeyen sahne:', id);
    }
  }

  /* ---- tetikleyiciler ---- */
  function tetikAdim() {
    if (G.kilit || PNL.acik || G.mini) return;
    if (G.sahne === 'a1') {
      const ib = N.iskeleBasi;
      if ((Math.hypot(P.x - ib.x, P.z - ib.z) < 2.2 && Math.abs(P.y - ib.y) < 1.5) || (P.z > ib.z + 0.5 && P.y < ib.y + 0.8)) a2Basla();
    } else if (G.adim === 'a12_kapi') {
      if (Math.hypot(P.x - ICN.kapiIc.x, P.z - ICN.kapiIc.z) < 1.4) a12KapiyaGeldi();
    } else if (G.sahne === 'a2') {
      // dünya inişi yürünebilir yaptıysa: düz kayaya yürüyerek inmek de a3'ü başlatır
      if (Math.hypot(P.x - N.duzKaya.x, P.z - N.duzKaya.z) < 2.0 && P.y < N.duzKaya.y + 0.8) a3Basla();
    }
  }

  /* ---- duraklatma ---- */
  function duraklat(on) {
    if (on && (!G.basladi || G.duraklat)) return;
    G.duraklat = !!on;
    $('duraklat').classList.toggle('gizli', !on);
    if (on) { for (const k in tus) tus[k] = false; JOY.id = BAK.id = null; kilitBirak(); }
    serbestSinif(); ipucuGuncelle();
  }
  function devamEt() { duraklat(false); if (!PNL.acik || PNL.devam) kilitIste(); }
  $('devamEtBtn').addEventListener('click', devamEt);
  $('bastanPauseBtn').addEventListener('click', () => { duraklat(false); bastan(); });
  document.addEventListener('visibilitychange', () => { fareSifirla(); if (document.hidden && G.basladi && !sonPanelAcik()) duraklat(true); });

  /* ================= DÖNGÜ ================= */
  let dunyaHata = 0;
  function oyunAdim(dt) {
    T += dt;
    try { dunya.update(dt, T); } catch (e) { if (!dunyaHata++) console.error('[oyun] dunya.update hata:', e); }
    for (let i = zamanlayici.length - 1; i >= 0; i--) { const z0 = zamanlayici[i]; if (z0 && z0.t <= T) { zamanlayici.splice(i, 1); try { z0.fn(); } catch (e) { console.error(e); } } }
    for (let i = tweenler.length - 1; i >= 0; i--) {
      const tw = tweenler[i]; if (!tw) continue; tw.s += dt; const k = Math.min(1, tw.s / tw.sure);
      try { tw.fn(k); } catch (e) { console.error(e); }
      if (k >= 1) { const ix = tweenler.indexOf(tw); if (ix >= 0) tweenler.splice(ix, 1); if (tw.bitince) try { tw.bitince(); } catch (e) { console.error(e); } }
    }
    if (karakterHazir) yuruAdim(dt);
    if (karakterHazir && G.sahne !== 'kapak') {
      if (!YURUYEN.has(bekci)) kontrol(dt);
      if (G.kilit) bekciYerle();
      // ROTUS5 #6: denetim anları — kilit kalkınca (sahne/yürüyüş/kadraj bitti) ve set/kat değişince: yer açık mı
      const setKat = SET + ':' + (kule ? kule.kat : '');
      if ((G.kilitOnce && !G.kilit) || G.setKatOnce !== setKat) G.yerDenetle = true;
      G.kilitOnce = G.kilit; G.setKatOnce = setKat;
      if (G.yerDenetle && !G.kilit && !PNL.acik && !G.mini && !YURUYEN.has(bekci) && !G.tirman && !G.inisMerdiven) { G.yerDenetle = false; yerKurtar('denetim'); }
    }
    halilAdim();
    bakisAdim();
    tetikAdim();
    dalgaAdim();
    if (G.durumSure > 0) G.durumSure -= dt;
    if (G.mini && G.mini.tip === 'halat' && !G.mini.mesgul && G.mini.sabit == null) {
      G.mini.t += dt; G.mini.x = .5 + .5 * Math.sin(G.mini.t * 2.4);
      G.mini.nd.style.left = (G.mini.x * 100) + '%';
    }
    ipAdim(dt);
    istemler = istemBul(); istemCiz();
    const eKapali = !(istemler.some(i => i.tus === 'E') || (G.mini && G.mini.tip === 'halat' && !G.mini.mesgul) || (G.mini && (G.mini.tip === 'sarma' || G.mini.tip === 'perde')) || G.tirman);
    if ($('btnE').disabled !== eKapali) $('btnE').disabled = eKapali;
    try { bekci && bekci.update(dt); } catch (e) { if (!oyunAdim.kh++) console.error(e); }
    try { halil && halil.update(dt); } catch (e) { if (!oyunAdim.kh++) console.error(e); }
    for (const t of ['nermin', 'can', 'sevket']) { const k = KISI[t]; if (k && k.root.visible) try { k.update(dt); } catch (e) { if (!oyunAdim.kh++) console.error(e); } }
    if (ic && SET === 'ic') { try { ic.update(dt, T); } catch (e) { if (!oyunAdim.ih++) console.error('[oyun] ic.update hata:', e); } }
    if (kule && SET === 'kule') { try { kule.update(dt, T); } catch (e) { if (!oyunAdim.kuh++) console.error('[oyun] kule.update hata:', e); } }
    perde2Adim(dt);
    perde3Adim(dt);
    sutAdim(); oturakAdim();
    // 20 sn ilerleme yoksa ipucu
    if (G.adim && ADIM_HEDEF[G.adim] && !G.ipucuVerildi && !G.kilit && !PNL.acik && !G.mini && T - (G.ilerleme || 0) > 20) {
      G.ipucuVerildi = true; const h = adimHedef(G.adim); if (h) hedef(h[0], 'İpucu: ' + h[1]);
    }
    // efektler
    G.sars *= Math.pow(0.08, dt);
    G.serp = Math.max(0, G.serp - dt * 1.4);
    G.su += (G.suHedef - G.su) * Math.min(1, dt * (G.suHedef > G.su ? 1.6 : 2.5));
    sesAdim(dt);
    serbestSinif();
  }
  oyunAdim.kh = 0; oyunAdim.ih = 0; oyunAdim.kuh = 0;
  let sonCiz = -1, sonSu = -1;
  function overlayCiz() {
    if (Math.abs(G.su - sonSu) > 0.002) {
      sonSu = G.su;
      $('su').style.transform = `translateY(${(1 - Math.min(1, G.su)) * 100}%)`;
      $('su').style.opacity = Math.min(1, G.su * 1.4);
      $('su').style.display = G.su > 0.003 ? '' : 'none';
    }
    if (G.serp !== sonCiz) { sonCiz = G.serp; $('serp').style.opacity = G.serp * 0.8; $('serp').style.display = G.serp > 0 ? '' : 'none'; }
  }
  let son = performance.now(), DT_MAX = 0.05;
  function kare(now) {
    requestAnimationFrame(kare);
    let dt = (now - son) / 1000; son = now;
    if (!(dt > 0)) dt = 0; dt = Math.min(dt, DT_MAX);
    if (!G.duraklat) oyunAdim(dt);
    kameraAdim(G.duraklat ? 0 : dt);
    isaretAdim();
    overlayCiz();
    renderer.render(scene, camera);
  }

  /* ================= DEBUG (yalnızca testler için) ================= */
  window.__fener = {
    durum: () => {
      const w = dalgaDurum();
      return {
        sahne: G.sahne, basladi: G.basladi, kilit: G.kilit, duraklat: G.duraklat, panel: PNL.acik, panelSon: sonPanelAcik(),
        mini: G.mini ? G.mini.tip : null, dalgaOyunu: G.dalgaOyunu, istem: istemler.map(i => i.tus + ':' + i.id),
        pos: { x: +P.x.toFixed(3), y: +P.y.toFixed(3), z: +P.z.toFixed(3) }, zemin: zemin(P.x, P.z), hiz: +P.hiz.toFixed(2),
        bekci: bekci && bekci.durum, halil: halil && halil.durum, flags: Object.assign({}, H.S.f), notes: H.S.notes.slice(), rel: Object.assign({}, H.S.r),
        dalga: { k: w.k, u: +w.u.toFixed(3), h: +w.h.toFixed(3) }, ruzgar: dunya.ruzgar, T: +T.toFixed(2), kilitli: kilitli(),
        ip: ip && ip.durum ? { t: ip.durum.t, ok: ip.durum.ok } : null, kamera: { yaw: K.yaw, pitch: K.pitch, mesafe: +K.mesafe.toFixed(2) },
        adim: G.adim || null, icMod: icModu, via: H.S.via, secim: PNL.secim ? PNL.secim.secs.map(x => x.c.t) : null,
        kisiler: Object.fromEntries(['nermin', 'can', 'sevket'].map(t => [t, KISI[t] ? (KISI[t].root.visible ? KISI[t].durum : '-') : null])),
        halilGorunur: !!(halil && halil.root.visible),
        kapilar: ic ? { dis: ic.kapiAcik('dis'), riza: ic.kapiAcik('riza'), arka: ic.kapiAcik('arka') } : null,
        hedef: $('hedef').textContent,
        // 2. Perde
        set: SET, perde2: !!G.perde2, kat: kule ? kule.kat : null, talked: (H.S.talked || []).slice(), out: H.S.out || null, halilMektup: !!H.S.halilMektup,
        kule: Object.assign({}, KD), tirman: G.tirman ? +G.tirman.t.toFixed(3) : null, tirmanIlerleme: G.tirman ? +G.tirman.ilerleme.toFixed(3) : null, tirmanFaz: G.tirman ? G.tirman.faz : null, merdivenGec: G.tirman ? !!G.tirman.gec : null, sarma: G.mini && G.mini.tip === 'sarma' ? +G.mini.u.toFixed(3) : null,
        halilDurum: halil ? (halil.root.visible ? halil.durum : '-') : null, kisiPos: Object.fromEntries(['nermin', 'can', 'sevket'].map(t => [t, KISI[t] ? { x: +KISI[t].root.position.x.toFixed(2), z: +KISI[t].root.position.z.toFixed(2) } : null])),
        halilPos: halil ? { x: +halil.root.position.x.toFixed(2), y: +halil.root.position.y.toFixed(2), z: +halil.root.position.z.toFixed(2) } : null,
        ledger: $('ledgerText').textContent, fade: $('fade').classList.contains('show'), oyunAni: !OA.classList.contains('gizli'),
        // 3. Perde
        perde3: !!G.perde3, line: H.S.line || null, film: !!K.film, sayac: P3.sayac ? Math.max(0, +(P3.sayac.bitis - T).toFixed(1)) : null,
        p3: { gemi: P3.gemi, lamba: P3.lamba, sirt: P3.sirt, kucak: P3.kucak, rehine: P3.rehine, nisan: P3.nisan, takip: P3.takip.map(t => yurAd(t.k)), kaydi: P3.kaydi, yuzucu: !!P3.yuzucu, perdeDizi: P3.perdeDizi.join(''), carpti: P3.carpti, olaylar: P3.olaylar.slice(-60), mini: G.mini && G.mini.tip === 'perde' ? G.mini.dizi : null },
        ekKisiler: Object.fromEntries(EK_KISI.map(t => [t, KISI[t] ? (KISI[t].root.visible ? KISI[t].durum : '-') : null])),
        bekciGorunur: !!(bekci && bekci.root.visible)
      };
    },
    konum: (x, z, yon) => oyuncuKonum(x, z, yon),
    bak: (yaw, pitch) => { K.yaw = yaw; if (pitch != null) K.pitch = pitch; },
    zamanAtla: s => { const n = Math.round(s * 30); for (let i = 0; i < n; i++) oyunAdim(1 / 30); kameraAdim(1 / 30); },
    panelKapat: () => { if (PNL.acik && PNL.devam) { hepsiniGoster(); panelDevam(); } },
    sec: n => secimYap(n),
    etkiles: t => etkiles(t || 'E'),
    halatAt: () => halatAt(),
    halatIbre: x => { if (G.mini && G.mini.tip === 'halat') { G.mini.sabit = x; G.mini.x = x; G.mini.nd.style.left = (x * 100) + '%'; } }, // ibreyi test için dondurur
    dalgaAyarla: t => { if (dalga) dalga.t = t; dalgaOnce = dalgaDurum(); },
    sahne: (id, ayar) => {
      // durum atlatıcı: a1 | a2 | a3 | a4 | e_dalga | a6 | a5 | a7 | a8 | a9 | a10 | a12 | a13 | act1_end
      // ayar: { f: {BAYRAK:true}, r: {can:1}, via: 'can'|'nermin'|'sor', son: 'verdi'|'belirsiz'|'sakla' }
      PNL.acik && (PNL.devam = true, PNL.kapaninca = null, panelKapat());
      G.tirman = null; K.mdP = null; K.bati = null;
      if (['a1', 'a2', 'a3', 'a4', 'e_dalga'].indexOf(id) >= 0) { G.perde2 = false; kuleSifirla(); perde3Sifirla(); }
      else if (P2_SAHNE.indexOf(id) < 0 && P3_SAHNE.indexOf(id) < 0) perde3Sifirla();
      if (icModu && ['a1', 'a2', 'a3', 'a4', 'e_dalga'].indexOf(id) >= 0) { disaCik(); G.halilKonum = null; if (halil) halil.root.visible = true; halilSuya('elSalla'); }
      $('fade').classList.remove('show');
      hepsiniTemizle(); G.mini = null; G.kotu = null; oyunAniGizle(); ipRemove(); G.dalgaOyunu = false; G.kilit = false; G.suHedef = 0;
      if (!G.basladi) { G.basladi = true; $('cover').classList.add('gone'); $('cover').style.display = 'none'; document.body.classList.add('on'); }
      if (id === 'a1') { G.sahne = 'a1'; oyuncuyuYerlestir(); a1Basla(); }
      else if (id === 'a2') { G.sahne = 'a1'; oyuncuKonum(N.iskeleBasi.x, N.iskeleBasi.z + 1, Math.PI * 0); a2Basla(); }
      else if (id === 'a3') { oyuncuKonum(N.inisAlt.x, N.inisAlt.z, 0.6); a3Basla(); }
      else if (id === 'a4') { G.sahne = 'a3'; a4Gecis(); }
      else if (id === 'e_dalga') { oyuncuKonum(N.siyahKayaKenar.x, N.siyahKayaKenar.z, 0.6); G.sahne = 'a3'; kotuSon('uzan'); }
      else if (P2_SAHNE.indexOf(id) >= 0) { perde3Sifirla(); perde2Atla(id, ayar || {}); }
      else if (P3_SAHNE.indexOf(id) >= 0) perde3Atla(id, ayar || {});
      else icSahneAtla(id, ayar || {});
    },
    dtMax: v => { DT_MAX = v; }, // yalnızca yavaş yazılım-GL testleri için
    // kare kare kayıt (titreme ölçümü): n kare, sabit dt, girdi = {tus:{KeyW:true,...}, yaw}
    kareler: (n, dt, girdi) => {
      girdi = girdi || {}; dt = dt || 1 / 60;
      for (const k in tus) tus[k] = false; Object.assign(tus, girdi.tus || {});
      if (girdi.yaw != null) K.yaw = girdi.yaw;
      const kay = [];
      for (let i = 0; i < n; i++) {
        oyunAdim(dt); kameraAdim(dt);
        kay.push({ y: +P.y.toFixed(4), gy: P.gy, x: +P.x.toFixed(4), z: +P.z.toFixed(4), zm: zemin(P.x, P.z), cx: +camera.position.x.toFixed(4), cy: +camera.position.y.toFixed(4), cz: +camera.position.z.toFixed(4),
          km: +K.mesafe.toFixed(3), kn: K.neden, kr: +K.rayMesafe.toFixed(2), kk: K.kayKam == null ? null : +K.kayKam.toFixed(3), kdi: K.denizIzin == null ? null : +K.denizIzin.toFixed(3), kay: P.kayYan || 0, fan: !!P.fanKare, blok: P.blok || 0, hy: K.hY == null ? null : +K.hY.toFixed(4), kyaw: +K.yaw.toFixed(4), hiz: +P.hiz.toFixed(3), d: bekci && bekci.durum, ry: bekci ? +bekci.root.position.y.toFixed(4) : null, yon: +P.yon.toFixed(4) });
      }
      for (const k in tus) tus[k] = false;
      return kay;
    },
    yolKayit: () => YOL_KAYIT,
    yolKayitSil: () => { YOL_KAYIT.length = 0; },
    yolBul: (a, b) => yolBul(a, b, null),
    yolBulGevsek: (a, b) => { yolGevsek = true; try { return yolBul(a, b, null, true); } finally { yolGevsek = false; } },
    yuruyenler: () => [...YURUYEN.values()].map(y => y.ad),
    kameraUst: o => { K.ust = o || null; },
    izCiz: (ad, renk) => {
      const pts = YOL_KAYIT.filter(r => !ad || r.ad === ad).map(r => new THREE.Vector3(r.x, 0.04, r.z));
      if (pts.length < 2) return 0;
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: renk || 0xff2020, depthTest: false, fog: false }));
      m.renderOrder = 999; scene.add(m); return pts.length;
    },
    icNoktalar: ICN,
    ic2Noktalar: () => ic2Noktalar(),
    kuleNoktalar: () => (kule && kule.noktalar) || null,
    merdiven: t => merdivenNokta(t),
    inisMerdiven: yukari => { G.kilit = true; return inisMerdivenle(!!yukari, () => { oyuncuKonum(P.x, P.z, P.yon); G.kilit = false; }); },
    inisMerdivenYolu: () => inisMerdivenYolu(),
    yerKayit: () => YER_KAYIT.slice(), cakismaKayit: () => CAKISMA_KAYIT.slice(), cakismaSil: () => { CAKISMA_KAYIT.length = 0; }, aciklik: (x, z) => aciklik(x, z),
    merdivenGordu: v => { if (v != null) merdivenGordu = !!v; return merdivenGordu; },
    merdivenKam: () => G.tirman ? G.tirman.kam : null,
    merdivenYuru: yukari => merdivenYuru(!!yukari, () => { kuleKat(yukari ? 'lamba' : 'zemin'); G.kilit = false; }),
    fare: () => ({ red: FARE.red, kabul: FARE.kabul, atla: FARE.atla, kilitli: bakisKilitli() }),
    fareSifirla: () => fareSifirla(),
    el: (ad, yan) => { const k = ad === 'halil' ? halil : ad === 'bekci' ? bekci : KISI[ad]; if (!k || !k.el) return null; try { const v = k.el(yan || 'R'); return { x: v.x, y: v.y, z: v.z }; } catch (e) { return null; } },
    kayit: () => ({ p2: durumOku(KAYIT2), p3: durumOku(KAYIT3), p4: durumOku(KAYIT4), sonlar: sonlarOku() }),
    perdeIndir: t => perdeIndir(t || 'K'),
    kaymaKapat: () => { P3.kaydi = 9; },
    batiNokta: ad => batiNokta(ad),
    kuleN: ad => kn(ad),
    gemiCarpti: () => gemiCarpti(),
    // tablo denetimi: görünür herkes zeminde/gerçek oturakta mı, kamera bir başın içinde mi, kamera odada mı
    denetim: () => {
      const r = { kisiler: {}, kameraBas: [], kameraOda: true, set: SET };
      kisiListesi().forEach(k => {
        if (!k.root.visible) return; const ad = yurAd(k), pos = k.root.position, h = zemin(pos.x, pos.z);
        r.kisiler[ad] = { x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2), zemin: h == null ? null : +h.toFixed(2), durum: k.durum, oturak: !!(oturaklar.get(k) && oturaklar.get(k).visible), koltuk: gercekKoltuk(pos.x, pos.z),
          oda: icModu ? (SET === 'kule' ? kuleIcinde(pos.x, pos.z) : odaBul(pos.x, pos.z) >= 0) : null };
        if (k !== bekci) { const b = basNoktasi(k), d = b.distanceTo(camera.position); if (d < 0.35) r.kameraBas.push([ad, +d.toFixed(2)]); }
      });
      // ROTUS5 #7: plan düzleminde 0.35 m'den yakın iki görünür kök (amaçlı çift durumları dışında)
      r.cakisma = cakismalar();
      if (icModu && !K.film) r.kameraOda = SET === 'kule' ? kuleIcinde(camera.position.x, camera.position.z) : odaBul(camera.position.x, camera.position.z) >= 0;
      return r;
    },
    ekPos: ad => { const k = KISI[ad]; return k ? { x: k.root.position.x, y: k.root.position.y, z: k.root.position.z, v: k.root.visible } : null; },
    kisiPos: ad => { const k = ad === 'halil' ? halil : ad === 'bekci' ? bekci : KISI[ad]; return k ? { x: k.root.position.x, y: k.root.position.y, z: k.root.position.z } : null; },
    noktalar: N, zemin, denizY, G, P, K, scene, camera, renderer, kare: () => kare(performance.now())
  };

  /* ================= BAŞLAT ================= */
  ledger(SC.a1);
  notlariCiz();
  yukle();
  requestAnimationFrame(kare);
})();
