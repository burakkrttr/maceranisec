/* Fener 3D — SAHTE dünya (F.Dunya stand-in, yalnızca oyun kabuğunu test etmek için).
   ARAYUZ.md'deki arayüzün aynısını kutularla uygular. Gerçek dünya js/dunya.js'tir. */
(function () {
  'use strict';
  var F = window.F = window.F || {};

  F.Sahte = F.Sahte || {};
  F.Sahte.Dunya = {
    create: function (o) {
      var sahne = o.scene, camera = o.camera;
      var scene = new THREE.Group(); scene.name = 'sahteDunya'; sahne.add(scene); // tüm dış dünya bu kökte
      var d = {};
      var BG = 0x0b1419;
      var arka = new THREE.Color(BG), sis = new THREE.FogExp2(BG, 0.02);
      sahne.background = arka; sahne.fog = sis;
      var aktif = true;
      d.setAktif = function (v) {
        aktif = !!v; scene.visible = aktif;
        if (aktif) { sahne.background = arka; sahne.fog = sis; }
      };

      var hemi = new THREE.HemisphereLight(0x6f8497, 0x0b1216, 0.75);
      scene.add(hemi);
      var moon = new THREE.DirectionalLight(0x9fb6c8, 0.45); moon.position.set(-20, 30, 15); scene.add(moon);
      var lantern = new THREE.PointLight(0xffd27a, 1.6, 40, 2); lantern.position.set(0, 23, -4); scene.add(lantern);

      function mat(c) { return new THREE.MeshLambertMaterial({ color: c }); }
      function box(w, h, dd, c, x, y, z) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), mat(c)); m.position.set(x, y, z); scene.add(m); return m; }
      function cyl(rt, rb, h, c, x, y, z, seg) { var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat(c)); m.position.set(x, y, z); scene.add(m); return m; }

      // Ada platosu (elips, üstü y=6)
      var plato = cyl(1, 1, 12, 0x4a4d45, 0, 0, -2, 28); plato.scale.set(17, 1, 12);
      // Patika rampası (yard → iskele başı)
      var ramp = box(2.4, 0.3, 9.4, 0x5b5a50, 4, 0, 13.3);
      ramp.position.y = (6 + 2.2) / 2 - 0.15; ramp.rotation.x = Math.atan2(3.8, 8.5);
      box(2.4, 4, 8.5, 0x3d3f39, 4, 2, 13.4); // rampanın altı (dolgu)
      // İskele
      box(2.5, 0.25, 18.5, 0x6b5640, 4, 2.075, 26.75);
      for (var pz = 18.5; pz <= 36; pz += 2.5) { cyl(0.12, 0.12, 2.6, 0x3e3226, 2.85, 0.9, pz, 6); cyl(0.12, 0.12, 2.6, 0x3e3226, 5.15, 0.9, pz, 6); }
      // Baba ve sarılı halat
      cyl(0.18, 0.24, 0.6, 0x222222, 5.0, 2.5, 30);
      var coil = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.07, 6, 14), mat(0xc9a56e)); coil.rotation.x = Math.PI / 2; coil.position.set(5.0, 2.32, 30); scene.add(coil);
      // Düz kaya ve siyah kaya
      var duz = cyl(1.8, 2.1, 1.4, 0x55585a, 7.6, -0.1, 30.8, 18); duz.rotation.z = 0.05;
      var siyah = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6, 0), mat(0x15181a)); siyah.position.set(11.2, -0.3, 35); siyah.scale.set(1, 0.95, 1); scene.add(siyah);
      // Fener kulesi (kırmızı/beyaz bantlar)
      for (var i = 0; i < 6; i++) cyl(2.2 - i * 0.12, 2.3 - i * 0.12, 3, i % 2 ? 0xb03a2e : 0xe8e2d4, 0, 6 + 1.5 + i * 3, -4, 18);
      cyl(1.3, 1.3, 2.2, 0x222a30, 0, 25.1, -4, 12);
      var lamba = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); lamba.position.set(0, 25, -4); scene.add(lamba);
      // Dönen ışık huzmesi
      var beamGeo = new THREE.ConeGeometry(4, 60, 16, 1, true); beamGeo.translate(0, -30, 0); beamGeo.rotateX(-Math.PI / 2);
      var beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(0, 25, -4); scene.add(beam);
      // Lojman (kapı +z yüzünde), kürsü
      box(8.4, 3.2, 6, 0x8c8577, 9, 7.6, -1);
      var cati = box(9.2, 0.4, 6.8, 0x5a2e24, 9, 9.4, -1); cati.rotation.x = 0.0;
      box(1.1, 2.1, 0.12, 0x3a2a1c, 9, 7.05, 2.04);
      var pencere = box(1.2, 0.9, 0.1, 0xffc870, 6.4, 7.8, 2.03); pencere.material = new THREE.MeshBasicMaterial({ color: 0xffc870 });
      box(0.5, 1.1, 0.4, 0x4b3826, 11.2, 6.55, 2.6);
      box(0.6, 0.06, 0.45, 0xe8dcc0, 11.2, 7.13, 2.6);

      // Deniz: düz düzlem + kayaların çevresinde dalga saatine göre kabaran yama
      var sea = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0x14303c }));
      sea.rotation.x = -Math.PI / 2; scene.add(sea);
      var SW = 30, swGeo = new THREE.PlaneGeometry(18, 18, SW, SW); swGeo.rotateX(-Math.PI / 2);
      var swell = new THREE.Mesh(swGeo, new THREE.MeshLambertMaterial({ color: 0x24505e, transparent: true, opacity: 0.92 }));
      swell.position.set(9.5, 0.02, 33); scene.add(swell);

      // Yedi dalga saati
      var dalga = {
        WP: 2.6, WP7: 3.9, AMP: [.45, .5, .45, .55, .45, .5, 1.75], t: 0,
        durum: function () {
          var CYCLE = 6 * this.WP + this.WP7, u = ((this.t % CYCLE) + CYCLE) % CYCLE, k = Math.floor(u / this.WP);
          if (k >= 6) { k = 6; u = (u - 6 * this.WP) / this.WP7; } else u = (u - k * this.WP) / this.WP;
          return { k: k, u: u, h: this.AMP[k] * Math.pow(Math.sin(Math.PI * u), 2) };
        },
        sifirla: function () { this.t = 0; }
      };
      d.dalga = dalga;
      d.ruzgar = 6;
      d.olay = function () {};

      var T = 0, dev = null;
      function swellH(x, z, h) {
        var r = Math.hypot(x - 9.5, z - 33), f = r < 3 ? 1 : r > 8.5 ? 0 : 1 - (r - 3) / 5.5;
        return h * f * f * (3 - 2 * f);
      }
      d.denizY = function (x, z) {
        var w = dalga.durum();
        var y = 0.12 * Math.sin(T * 1.1 + x * 0.3 + z * 0.2) * (d.ruzgar / 7) + swellH(x, z, w.h);
        if (dev && dev.s > dev.vur) y += swellH(x, z, 2.2 * Math.max(0, 1 - (dev.s - dev.vur) / 2.5));
        return y;
      };

      // Yürünebilir zemin
      var DX = 0.65, DZ = 0.76; // düz kaya → siyah kaya yönü
      d.zemin = function (x, z) {
        if (Math.hypot(x, z + 4) < 2.6) return null;                 // kule
        if (x > 4.7 && x < 13.3 && z > -4.1 && z < 2.1) return null;  // lojman
        if (Math.hypot(x - 11.2, z - 2.6) < 0.38) return null;       // kürsü
        if (Math.hypot(x - 5.0, z - 30) < 0.3) return null;          // baba
        var ex = x / 17, ez = (z + 2) / 12;
        if (ex * ex + ez * ez <= 0.97) return 6;                     // plato
        if (x > 2.85 && x < 5.15 && z >= 8.5 && z <= 17.6) return 6 - Math.max(0, Math.min(1, (z - 9.2) / (17.5 - 9.2))) * 3.8; // patika
        if (x >= 2.75 && x <= 5.25 && z >= 17.5 && z <= 36) return 2.2; // iskele
        var rx = x - 7.6, rz = z - 30.8, r = Math.hypot(rx, rz);
        if (r <= 1.75) return 0.62 - 0.28 * Math.max(0, (rx * DX + rz * DZ) / 1.75); // düz kaya (siyah kayaya doğru alçalır)
        return null;
      };

      d.noktalar = {
        baslangic: { x: 8, z: 5.2, yon: Math.atan2(4 - 8, 18 - 5.2) },
        defter: { x: 11.2, y: 6, z: 2.6 },
        lojmanKapi: { x: 9, y: 6, z: 2.1 },
        iskeleBasi: { x: 4, y: 2.2, z: 18.5 },
        baba: { x: 5.0, y: 2.2, z: 30 },
        inisUst: { x: 4.9, y: 2.2, z: 30.9 },
        inisAlt: { x: 6.4, y: 0.62, z: 30.8 },
        duzKaya: { x: 7.6, y: 0.6, z: 30.8 },
        siyahKaya: { x: 11.2, y: 1.2, z: 35.0 },
        halil: { x: 9.6, z: 33.3 },
        siyahKayaKenar: { x: 7.6 + DX * 1.55, y: 0.38, z: 30.8 + DZ * 1.55 },
        kuleKapi: { x: 0, y: 6, z: -1.05, yon: Math.PI } // ARAYUZ3: kulenin kapısı (güney yüzü)
      };
      box(1.0, 2.0, 0.12, 0x3a2a1c, 0, 7.0, -1.72); // kule kapısı
      // ARAYUZ3: batıdan yaklaşan geminin ışıkları (yalnız ışık noktaları)
      var gemiG = new THREE.Group(); gemiG.visible = false; scene.add(gemiG);
      [[0, 6, 0, 0xfff2c0], [-1.5, 3, 0, 0xff3020], [1.5, 3, 0, 0x30ff60], [-3, 2, 0, 0xffd080], [-1, 2, 0, 0xffd080], [1, 2, 0, 0xffd080], [3, 2, 0, 0xffd080]].forEach(function (q) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: q[3] })); m.position.set(q[0], q[1], q[2]); gemiG.add(m);
      });
      d.gemi = function (u) { if (u == null) { gemiG.visible = false; return; } u = Math.max(0, Math.min(1, u)); gemiG.visible = true; gemiG.position.set(-160 + u * 130, 0, 10 - u * 8); gemiG.rotation.y = Math.PI / 2; };

      // Yağmur
      var RN = 1400, rpos = new Float32Array(RN * 6), rgeo = new THREE.BufferGeometry();
      rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
      var rain = new THREE.LineSegments(rgeo, new THREE.LineBasicMaterial({ color: 0x9fb6c8, transparent: true, opacity: 0.35 }));
      rain.frustumCulled = false; scene.add(rain);
      var rd = []; for (i = 0; i < RN; i++) rd.push([Math.random() * 30 - 15, Math.random() * 20, Math.random() * 30 - 15]);

      // Serpinti
      var SN = 160, spos = new Float32Array(SN * 3), sgeo = new THREE.BufferGeometry();
      sgeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
      var spray = new THREE.Points(sgeo, new THREE.PointsMaterial({ color: 0xdfe9ee, size: 0.14, transparent: true, opacity: 0.8 }));
      spray.frustumCulled = false; scene.add(spray);
      var sp = []; for (i = 0; i < SN; i++) sp.push({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, l: 0 });
      function burst(cx, cy, cz, n, p) {
        for (var j = 0, c = 0; j < SN && c < n; j++) if (sp[j].l <= 0) {
          var s = sp[j]; s.x = cx + (Math.random() - .5) * 2; s.y = cy; s.z = cz + (Math.random() - .5) * 2;
          s.vx = (Math.random() - .5) * 3 * p - 1.5; s.vy = (3 + Math.random() * 5) * p; s.vz = (Math.random() - .5) * 3 * p - 1.5; s.l = 1 + Math.random() * .6; c++;
        }
      }

      // Dev dalga duvarı
      var wall = new THREE.Mesh(new THREE.BoxGeometry(16, 1, 2.5), new THREE.MeshLambertMaterial({ color: 0x2c5866, transparent: true, opacity: 0.9 }));
      wall.visible = false; scene.add(wall);
      d.devDalga = function () { dev = { s: 0, sure: 3.4, vur: 2.0, vurdu: false }; wall.visible = true; return dev.sure; };

      var simsek = 6, flash = 0, prev = dalga.durum();
      d.simsek = function () { simsek = 0; };
      d.update = function (dt, t) {
        T = t;
        if (!aktif) { // yalnızca şimşek zamanlayıcısı
          simsek -= dt;
          if (simsek <= 0) { simsek = 8 + Math.random() * 10; try { d.olay('simsek'); } catch (e) {} }
          return;
        }
        dalga.t += dt;
        var w = dalga.durum();
        if (w.k === prev.k && prev.u < 0.5 && w.u >= 0.5) {
          burst(11.0, 1.2, 34.4, Math.round(20 * dalga.AMP[w.k]), dalga.AMP[w.k]);
          try { d.olay('dalga', { k: w.k }); } catch (e) {}
        }
        prev = w;
        // Kabaran yama
        var pa = swGeo.attributes.position;
        for (var j = 0; j < pa.count; j++) pa.setY(j, d.denizY(pa.getX(j) + 9.5, pa.getZ(j) + 33) - 0.02);
        pa.needsUpdate = true;
        swGeo.computeVertexNormals();
        sea.position.y = 0.08 * Math.sin(t * 0.8);
        // Huzme
        beam.rotation.y = t * (Math.PI * 2 / 7.5);
        // Şimşek
        simsek -= dt;
        if (simsek <= 0) { simsek = 8 + Math.random() * 10; flash = 1; try { d.olay('simsek'); } catch (e) {} }
        if (flash > 0) flash -= dt * 2.6;
        hemi.intensity = 0.75 + Math.max(0, flash) * (Math.random() < .55 ? 2.2 : .6);
        // Yağmur
        var cp = camera.position, slant = d.ruzgar * 0.35;
        for (j = 0; j < RN; j++) {
          var q = rd[j]; q[1] -= dt * 18; q[0] -= dt * slant;
          if (q[1] < -2) { q[1] += 22; q[0] = Math.random() * 30 - 15; q[2] = Math.random() * 30 - 15; }
          if (q[0] < -15) q[0] += 30;
          var x = cp.x + q[0], y = cp.y - 6 + q[1], z = cp.z + q[2];
          rpos[j * 6] = x; rpos[j * 6 + 1] = y; rpos[j * 6 + 2] = z;
          rpos[j * 6 + 3] = x + slant * 0.04; rpos[j * 6 + 4] = y + 0.7; rpos[j * 6 + 5] = z;
        }
        rgeo.attributes.position.needsUpdate = true;
        // Serpinti
        for (j = 0; j < SN; j++) {
          var s = sp[j];
          if (s.l > 0) { s.l -= dt; s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.l <= 0) s.y = -50; }
          spos[j * 3] = s.x; spos[j * 3 + 1] = s.y; spos[j * 3 + 2] = s.z;
        }
        sgeo.attributes.position.needsUpdate = true;
        // Dev dalga
        if (dev) {
          dev.s += dt;
          var k = Math.min(1, dev.s / dev.vur);
          wall.scale.y = 0.5 + k * 6; wall.position.set(13 - k * 4.5, wall.scale.y / 2 - 0.5, 37 - k * 5);
          wall.rotation.y = -0.7;
          if (!dev.vurdu && dev.s >= dev.vur) { dev.vurdu = true; burst(8, 1, 31.5, 120, 2); try { d.olay('devDalgaVurdu'); } catch (e) {} }
          if (dev.s > dev.vur) { wall.material.opacity = Math.max(0, 0.9 * (1 - (dev.s - dev.vur) / (dev.sure - dev.vur))); wall.position.y -= (dev.s - dev.vur) * 2; }
          if (dev.s >= dev.sure + 2) { dev = null; wall.visible = false; wall.material.opacity = 0.9; }
        }
      };
      /* ---------------- ARAYUZ4 (3. Perde) — kaba sahte: batı koyu, yokuş, kayalar, kayık, gemi durumları, fener ışığı, şafak ---------------- */
      var B4 = { gemi: 'yok', gT: 0, gA: null, gB: null, gS: 1, carpti: false, safak: null, fener: true };
      // yokuş 1: plato kenarı (-16.2,-1) → koy (-27,-1), y 6 → 0.5 · yokuş 2: (-15.6,-5) → kayalar (-21.5,-11.5), y 6 → 2.6
      var Y1 = { ax: -16.2, az: 0.2, bx: -27, bz: 0.2, ya: 6, yb: 0.5, w: 1.2 }, Y2 = { ax: -15.2, az: -0.8, bx: -21.6, bz: -11.5, ya: 6, yb: 2.6, w: 1.1 };
      var KAYA4 = { x: -22.3, z: -12.3, y: 2.6, r: 1.4 };
      function yokus(Y, x, z) {
        var dx = Y.bx - Y.ax, dz = Y.bz - Y.az, L2 = dx * dx + dz * dz, s = ((x - Y.ax) * dx + (z - Y.az) * dz) / L2;
        if (s < 0 || s > 1) return null;
        var px = Y.ax + dx * s - x, pz = Y.az + dz * s - z; if (px * px + pz * pz > Y.w * Y.w) return null;
        return Y.ya + (Y.yb - Y.ya) * s;
      }
      function batiZemin(x, z) {
        var h = yokus(Y1, x, z); if (h != null) return h;
        h = yokus(Y2, x, z); if (h != null) return h;
        if (x >= -31 && x <= -26.6 && z >= -4.5 && z <= 3) return 0.5;   // çakıllı koy
        if (Math.hypot(x - KAYA4.x, z - KAYA4.z) <= KAYA4.r) return KAYA4.y; // batı kayaları
        return null;
      }
      var zeminEski = d.zemin;
      d.zemin = function (x, z) { var h = zeminEski(x, z); return h != null ? h : batiZemin(x, z); };
      function rampa(Y, w, c) {
        var dx = Y.bx - Y.ax, dz = Y.bz - Y.az, L = Math.hypot(dx, dz), m = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.3, Math.hypot(L, Y.ya - Y.yb)), mat(c));
        m.position.set((Y.ax + Y.bx) / 2, (Y.ya + Y.yb) / 2 - 0.16, (Y.az + Y.bz) / 2); m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(dx, dz); m.rotation.x = Math.atan2(Y.ya - Y.yb, L); scene.add(m);
        var alt = new THREE.Mesh(new THREE.BoxGeometry(w * 2 - 0.1, 6, L), mat(0x2c2e2a)); alt.position.set(m.position.x, (Y.ya + Y.yb) / 2 - 3.4, m.position.z); alt.rotation.y = m.rotation.y; scene.add(alt);
      }
      rampa(Y1, Y1.w, 0x55574d); rampa(Y2, Y2.w, 0x4f514a);
      box(4.4, 0.6, 7.5, 0x6a6458, -28.8, 0.2, -0.75);                        // çakıl
      cyl(KAYA4.r, KAYA4.r + 0.5, 3, 0x2e3236, KAYA4.x, KAYA4.y - 1.5, KAYA4.z, 9);
      [[-24.5, -16, 1.6], [-26, -13.5, 1.2], [-20, -15, 1.3]].forEach(function (q) { var r = new THREE.Mesh(new THREE.DodecahedronGeometry(q[2], 0), mat(0x1c2024)); r.position.set(q[0], 0.3, q[1]); scene.add(r); });
      var kayikM = new THREE.Group(); kayikM.position.set(-31.6, 0.05, -0.6); kayikM.rotation.y = -Math.PI / 2; scene.add(kayikM);
      var kg = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 3.2), mat(0x5a3a22)); kg.position.y = 0.2; kayikM.add(kg);
      kayikM.visible = false;
      d.kayik = function (v) { kayikM.visible = !!v; };
      // gemi gövdesi (koyda/kayalarda/enkaz) — ışıklar gemiG'de
      var govde = new THREE.Mesh(new THREE.BoxGeometry(14, 3.5, 4), mat(0x101214)); govde.visible = false; scene.add(govde);
      var feneler = []; for (var fi = 0; fi < 3; fi++) { var fs = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc060 })); fs.visible = false; scene.add(fs); feneler.push(fs); }
      var sandiklar = []; for (fi = 0; fi < 4; fi++) { var sb = box(0.6, 0.45, 0.45, 0x5a4428, -29.5 + fi * 0.7, 0.72, 1.6 - (fi % 2) * 0.8); sb.visible = false; sandiklar.push(sb); }
      var GEMI_P = { acikta: [-120, -12, 1], uzak: [-220, -90, 0.45], koyda: [-38, -0.5, 1], kaya: [-26, -15.5, 1] };
      function gemiKoy(p, olc, egim) {
        gemiG.visible = true; gemiG.position.set(p[0], 0, p[1]); gemiG.scale.setScalar(olc); gemiG.rotation.set(0, Math.PI / 2, egim || 0);
      }
      d.gemiDurum = function (ad) {
        var eski = B4.gemi; B4.gemi = ad; B4.gT = 0; B4.carpti = false;
        B4.gA = [gemiG.position.x, gemiG.position.z, gemiG.scale.x || 1];
        if (!gemiG.visible || eski === 'yok') B4.gA = GEMI_P.acikta.slice();
        gemiG.children.forEach(function (c) { c.visible = true; });
        govde.visible = ad === 'koyda' || ad === 'kayalarda' || ad === 'enkaz';
        feneler.forEach(function (f) { f.visible = ad === 'koyda'; }); sandiklar.forEach(function (b) { b.visible = ad === 'koyda'; });
        if (ad === 'yok') { gemiG.visible = false; govde.visible = false; }
        else if (ad === 'acikta') gemiKoy(GEMI_P.acikta, 1);
        else if (ad === 'enkaz') { gemiG.visible = false; govde.position.set(GEMI_P.kaya[0], 0.6, GEMI_P.kaya[1]); govde.rotation.set(0.35, 0.8, 0.25); }
      };
      d.gemiDurumu = function () { return B4.gemi; };
      d.fenerIsik = function (v) { B4.fener = !!v; beam.visible = B4.fener; lamba.visible = B4.fener; lantern.intensity = B4.fener ? 1.6 : 0; };
      // şafak
      var SAFAK_ARKA = new THREE.Color(0x8d8590), gece = { hemiC: hemi.color.clone(), hemiI: hemi.intensity, seaC: sea.material.color.clone() };
      var sfProp = {
        gumruk: box(1.8, 1.2, 5, 0x6a6e72, 7.5, 0.5, 26), motor: box(1.2, 0.8, 3, 0x3a3f44, 6.2, 0.35, 34),
        gidiyor: box(4, 3.5, 14, 0x15171a, -48, 1.2, -6), enkaz: null, bos: box(0.5, 0.05, 0.5, 0x4a3a28, -28.6, 0.53, 1.1), ufuk: null
      };
      for (var sk in sfProp) if (sfProp[sk]) sfProp[sk].visible = false;
      d.safak = function (ad) {
        B4.safak = ad || null;
        for (var k in sfProp) if (sfProp[k]) sfProp[k].visible = (k === ad);
        if (ad) {
          arka.copy(SAFAK_ARKA); sis.color.copy(SAFAK_ARKA); sis.density = 0.004; sahne.background = arka; sahne.fog = sis; hemi.color.setHex(0xd8c4c8); hemi.intensity = 1.0; sea.material.color.setHex(0x4a5a64);
          rain.visible = false; d.ruzgar = 5; if (ad === 'enkaz') d.gemiDurum('enkaz');
        } else {
          arka.setHex(BG); sis.color.setHex(BG); sis.density = 0.02; sahne.background = arka; sahne.fog = sis; hemi.color.copy(gece.hemiC); hemi.intensity = gece.hemiI; sea.material.color.copy(gece.seaC); rain.visible = true;
        }
      };
      var SK = function (x, y, z, bx, by, bz) { return { x: x, y: y, z: z, bak: { x: bx, y: by, z: bz } }; };
      Object.assign(d.noktalar, {
        batiYokusUst: { x: -15.2, y: 6, z: -0.8, yon: -Math.PI / 2 },
        batiKoy: { x: -28, y: 0.5, z: 0.2, yon: -Math.PI / 2 },
        batiKoyKayik: { x: -31.6, y: 0.05, z: -0.6, yon: -Math.PI / 2 },
        batiKayalar: { x: -22.3, y: 2.6, z: -12.3, yon: Math.atan2(-5.2, -4.7), nesne: { x: -27.5, y: 0, z: -17 } },
        safakKamera: {
          gumruk: SK(-6, 16, 44, 4, 3, 22), motor: SK(-6, 16, 46, 5, 2, 30), gidiyor: SK(-10, 14, 18, -40, 2, -4), enkaz: SK(-8, 14, 6, -25, 1, -15),
          bos: SK(-14, 12, 10, -28, 0.5, 0), ufuk: SK(-160, 4, 30, 0, 12, -4)
        },
        ufukKamera: { x: -160, y: 4, z: 30, bak: { x: 0, y: 12, z: -4 } }
      });
      var eskiUpdate4 = d.update;
      d.update = function (dt, t) {
        eskiUpdate4(dt, t);
        var g = B4.gemi; B4.gT += dt;
        var git = function (B, sure, egim) { var k = Math.min(1, B4.gT / sure), e = k * k * (3 - 2 * k), A = B4.gA || GEMI_P.acikta; gemiKoy([A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e], (A[2] || 1) + ((B[2] || 1) - (A[2] || 1)) * e, (egim || 0) * e); return k; };
        if (g === 'uzaklasiyor') git(GEMI_P.uzak, 8);
        else if (g === 'koyda') { git(GEMI_P.koyda, 10); govde.position.set(gemiG.position.x, 0.9, gemiG.position.z); govde.rotation.set(0, 0, 0);
          feneler.forEach(function (f, i) { f.position.set(-29.5 + Math.sin(t * 0.4 + i * 2) * 1.5, 1.1, -1 + Math.cos(t * 0.3 + i) * 2); }); }
        else if (g === 'kayalarda') {
          var k = git(GEMI_P.kaya, 10, 0.3); govde.position.set(gemiG.position.x, 0.6, gemiG.position.z); govde.rotation.set(0.35 * k, Math.PI / 2, 0.25 * k);
          if (k >= 1 && !B4.carpti) { B4.carpti = true; try { d.olay('gemiCarpti'); } catch (e) {} }
          if (B4.carpti) gemiG.children.forEach(function (c, i) { c.visible = B4.gT < 10 + i * 0.7 && Math.sin(t * 30 + i) > -0.6; });
        }
      };
      return d;
    }
  };

  /* ================= SAHTE İÇ MEKÂN (F.IcMekan stand-in): kutu odalar, (300,0,0) çevresinde ================= */
  F.Sahte.IcMekan = {
    create: function (o) {
      var sahne = o.scene;
      var root = new THREE.Group(); root.name = 'sahteIcMekan'; root.visible = false; sahne.add(root);
      var ic = {};
      var OX = 300;
      function mat(c, em) { return new THREE.MeshLambertMaterial({ color: c, emissive: em || 0x000000, side: THREE.FrontSide }); }
      function box(w, h, d, c, x, y, z, par) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(OX + x, y, z); (par || root).add(m); return m; }
      // tek yüzlü duvar (iç tarafa bakar): düzlemi verilen normale çevir
      function duvar(w, h, x, y, z, ry, c) {
        var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(c || 0x7d7366)); m.position.set(OX + x, y, z); m.rotation.y = ry; root.add(m); return m;
      }
      var H = 2.6;
      // Ana oda: x -3.5..3.5, z -2.75..2.75 (yerel). Ön duvar +z (kapı x=-0.5).
      var zem = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.5), mat(0x5a4330)); zem.rotation.x = -Math.PI / 2; zem.position.set(OX, 0, 0); root.add(zem);
      var tav = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.5), mat(0x3a3028)); tav.rotation.x = Math.PI / 2; tav.position.set(OX, H, 0); root.add(tav);
      duvar(7, H, 0, H / 2, -2.75, 0);              // arka duvar (normal +z)
      duvar(2.4, H, -2.3, H / 2, 2.75, Math.PI);      // ön duvar parçaları (kapı boşluğu x -1..0)
      duvar(3.5, H, 1.75, H / 2, 2.75, Math.PI);
      duvar(1, 0.5, -0.5, H - 0.25, 2.75, Math.PI);
      duvar(5.5, H, 3.5, H / 2, 0, -Math.PI / 2);     // sağ duvar (normal -x)
      duvar(1.95, H, -3.5, H / 2, -1.775, Math.PI / 2); // sol duvar, Rıza kapısı boşluğu z 0.4..1.4
      duvar(1.35, H, -3.5, H / 2, 2.075, Math.PI / 2);
      duvar(1, 0.5, -3.5, H - 0.25, 0.9, Math.PI / 2);
      // Rıza'nın odası: x -7.5..-3.5, z -1..2.75
      var rz = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.75), mat(0x4a3a2a)); rz.rotation.x = -Math.PI / 2; rz.position.set(OX - 5.5, 0.001, 0.875); root.add(rz);
      var rt = new THREE.Mesh(new THREE.PlaneGeometry(4, 3.75), mat(0x30281f)); rt.rotation.x = Math.PI / 2; rt.position.set(OX - 5.5, H, 0.875); root.add(rt);
      duvar(4, H, -5.5, H / 2, -1, 0, 0x6d6458); duvar(4, H, -5.5, H / 2, 2.75, Math.PI, 0x6d6458); duvar(3.75, H, -7.5, H / 2, 0.875, Math.PI / 2, 0x6d6458);
      // Gözden kaçmasın diye Rıza odasının ana oda tarafındaki duvarı (dış yüzü) da kapatmayalım: tek yüzlü yeter.
      // Eşyalar
      var soba = box(0.7, 0.9, 0.7, 0x1c1c1c, -2.6, 0.45, -2.0); var sobaKapak = box(0.3, 0.25, 0.02, 0xff7a2a, -2.6, 0.45, -1.64); sobaKapak.material = new THREE.MeshBasicMaterial({ color: 0xff7a2a });
      box(0.14, 1.2, 0.14, 0x222222, -2.6, 2.0, -2.2); // boru (alt kesiti ARAYUZ4 boruKes)
      box(0.4, 0.45, 0.4, 0x6b4a2a, -1.8, 0.225, -1.2);                // tabure
      box(1.4, 0.75, 0.7, 0x5a3c22, 2.7, 0.375, -2.3);                 // masa
      var telsiz = box(0.5, 0.3, 0.3, 0x2f3a33, 2.6, 0.9, -2.35);
      box(0.9, 0.9, 1.6, 0x6e5a44, 3.0, 0.45, 1.3);                    // mutfak tezgâhı
      box(0.2, 0.18, 0.2, 0xb0b0a8, 3.0, 0.99, 1.0);                   // süt tenceresi
      var pencere = box(0.9, 0.7, 0.04, 0x1a2a38, -2.0, 1.5, 2.73); pencere.material = new THREE.MeshBasicMaterial({ color: 0x1a2a38 });
      box(0.5, 0.45, 0.5, 0x5a3c22, 1.2, 0.225, -1.6);                 // sandalye
      // Kapılar: pivot gruplar
      function kapiYap(px, pz, w, eksenZ, aciAcik, renk) {
        var g = new THREE.Group(); g.position.set(OX + px, 0, pz); root.add(g);
        var m = new THREE.Mesh(new THREE.BoxGeometry(eksenZ ? 0.06 : w, 2.05, eksenZ ? w : 0.06), mat(renk || 0x4a3220));
        m.position.set(eksenZ ? 0 : w / 2, 1.025, eksenZ ? w / 2 : 0); g.add(m);
        return { g: g, acik: false, hedef: 0, aci: 0, aciAcik: aciAcik };
      }
      var kapilar = {
        dis: kapiYap(-1, 2.72, 1, false, 1.6),       // ön kapı, içe açılır
        riza: kapiYap(-3.48, 0.4, 1, true, 1.6),
        arka: kapiYap(0.3, -2.72, 1, false, 1.6)
      };
      // Arka oda: kapının ardında karanlık zemin yaması
      var az = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), mat(0x15110d)); az.rotation.x = -Math.PI / 2; az.position.set(OX + 0.8, 0.002, -3.35); root.add(az);
      // Sundurma: ıslak zemin + karanlık
      var sz = new THREE.Mesh(new THREE.PlaneGeometry(3, 2), mat(0x1d2124)); sz.rotation.x = -Math.PI / 2; sz.position.set(OX - 0.5, 0.002, 3.8); root.add(sz);
      // Rıza odası: harita, dolap, sandık (kapak + tahta + zarf)
      var harita = box(1.2, 0.8, 0.03, 0xc9b98f, -7.47, 1.5, 0.9); harita.rotation.y = Math.PI / 2;
      box(0.9, 1.9, 0.5, 0x3d2a18, -6.5, 0.95, -0.7);                  // dolap
      box(0.9, 0.55, 0.5, 0x5b3a1e, -5.0, 0.275, 2.4);                 // sandık gövdesi
      var kapak = new THREE.Group(); kapak.position.set(OX - 5.0, 0.55, 2.65); root.add(kapak);
      var kapakM = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.52), mat(0x6b4524)); kapakM.position.set(0, 0.04, -0.26); kapak.add(kapakM);
      var tahta = box(0.7, 0.03, 0.18, 0x9a7a52, -5.0, 0.42, 2.4);
      var zarf = box(0.3, 0.02, 0.2, 0xd8cfae, -5.0, 0.405, 2.4); zarf.visible = false;
      box(1.0, 0.5, 2.0, 0x4a4038, -6.8, 0.25, 1.7);                   // yatak
      // ARAYUZ3: arka oda (≈2.1 × 2 m): sedir/karyola, sandık; kapı açıkken yürünebilir
      var arz = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), mat(0x2a2018)); arz.rotation.x = -Math.PI / 2; arz.position.set(OX + 0.85, 0.003, -3.8); root.add(arz);
      duvar(2.1, H, 0.85, H / 2, -4.85, 0, 0x4a4238); duvar(2.1, H, -0.2, H / 2, -3.8, Math.PI / 2, 0x4a4238); duvar(2.1, H, 1.9, H / 2, -3.8, -Math.PI / 2, 0x4a4238);
      var art = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), mat(0x221b14)); art.rotation.x = Math.PI / 2; art.position.set(OX + 0.85, H, -3.8); root.add(art);
      box(0.7, 0.4, 1.8, 0x5a4a3a, 1.45, 0.2, -3.85);                  // karyola
      box(0.5, 0.45, 0.45, 0x4a3420, 0.1, 0.225, -4.5);                 // sandık
      // telsizin arka kapağı ve çıkış lambası
      var telKapak = new THREE.Group(); telKapak.position.set(OX + 2.35, 0.75, -2.5); root.add(telKapak);
      var telKapakM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.02), mat(0x232b26)); telKapakM.position.set(0.25, 0.15, 0); telKapak.add(telKapakM);
      var telLamba = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 8), new THREE.MeshBasicMaterial({ color: 0xffa040 })); telLamba.position.set(OX + 2.6, 0.95, -2.45); root.add(telLamba);
      var telKadran = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), new THREE.MeshBasicMaterial({ color: 0xffd080 })); telKadran.position.set(OX + 2.6, 0.95, -2.19); root.add(telKadran);
      // ikinci tabure (borudan bir kol boyu), sedir (Nermin + Can), cezve ve fincanlar
      box(0.36, 0.45, 0.36, 0x6b4a2a, -1.9, 0.225, -2.25);
      box(1.4, 0.45, 0.35, 0x5a3c22, 1.25, 0.225, 2.5);
      box(0.12, 0.12, 0.12, 0x8a6a30, 3.0, 0.96, 1.6);                   // cezve
      var fincan = [box(0.07, 0.07, 0.07, 0xe8e4d8, 2.8, 0.94, 0.95), box(0.07, 0.07, 0.07, 0xe8e4d8, 2.8, 0.94, 0.75)];
      fincan.forEach(function (f) { f.visible = false; });
      var telLambaVar = true, telKapakAcik = false;
      ic.telsizLamba = function (v) { telLambaVar = !!v; telLamba.visible = telLambaVar; telKadran.material.color.setHex(telLambaVar ? 0xffd080 : 0x202020); };
      ic.telsizKapak = function (a) { telKapakAcik = !!a; };
      ic.kahve = function (v) { fincan.forEach(function (f) { f.visible = !!v; }); };
      // Işıklar (≤3 + yarımküre)
      var hemi = new THREE.HemisphereLight(0x8a7a66, 0x1a1410, 0.5); root.add(hemi);
      var sobaIsik = new THREE.PointLight(0xff8a3a, 1.4, 9, 2); sobaIsik.position.set(OX - 2.4, 0.8, -1.4); root.add(sobaIsik);
      var lamba = new THREE.PointLight(0xffd59a, 1.0, 10, 2); lamba.position.set(OX + 2.4, 1.4, -2.0); root.add(lamba);
      var dolgu = new THREE.PointLight(0x8aa0b8, 0.35, 12, 2); dolgu.position.set(OX - 5.5, 2.0, 0.8); root.add(dolgu);
      var arka = new THREE.Color(0x07090b), sis = new THREE.Fog(0x07090b, 9, 22);
      var atesSeviye = 1, flash = 0;
      ic.setAktif = function (v) { root.visible = !!v; if (v) { sahne.background = arka; sahne.fog = sis; } };
      ic.simsek = function () { flash = 1; };
      ic.ates = function (s) { atesSeviye = Math.max(0, Math.min(1, s)); };
      ic.kapi = function (ad, acik) { var k = kapilar[ad]; if (k) { k.acik = !!acik; k.hedef = acik ? k.aciAcik : 0; } };
      ic.kapiAcik = function (ad) { return !!(kapilar[ad] && kapilar[ad].acik); };
      var sandikAcik = false, tahtaAcik = false;
      ic.sandik = function (a) { sandikAcik = !!a; };
      ic.tahta = function (a) { tahtaAcik = !!a; zarf.visible = tahtaAcik; };
      ic.zemin = function (x, z) {
        var lx = x - OX;
        // ana oda (duvarlardan 0.25 m pay), eşyalar engel
        if (lx > -3.25 && lx < 3.25 && z > -2.5 && z < 2.5) {
          if (Math.abs(lx + 2.6) < 0.6 && Math.abs(z + 2.0) < 0.6) return null; // soba
          if (Math.abs(lx - 2.7) < 0.9 && z < -1.7) return null;                // masa
          if (Math.abs(lx - 3.0) < 0.7 && Math.abs(z - 1.3) < 1.0) return null; // tezgâh
          if (Math.abs(lx + 1.9) < 0.3 && Math.abs(z + 2.25) < 0.3) return null; // ikinci tabure
          if (Math.abs(lx - 1.25) < 0.8 && z > 2.25) return null;              // sedir
          return 0;
        }
        // Rıza'nın kapı eşiği + odası (kapı açıksa)
        // arka oda (kapı açıksa): kapı şeridi + oda, karyola ve sandık engel
        if (kapilar.arka.acik) {
          if (lx > 0.45 && lx < 1.15 && z > -3.0 && z <= -2.4) return 0;
          if (lx > 0.05 && lx < 1.65 && z > -4.6 && z <= -3.0) {
            if (lx > 0.95) return null;                                   // karyola
            if (lx < 0.45 && z < -4.15) return null;                      // sandık
            return 0;
          }
        }
        if (kapilar.riza.acik) {
          if (lx >= -3.75 && lx <= -3.25 && z > 0.5 && z < 1.3) return 0;
          if (lx > -7.25 && lx < -3.75 && z > -0.75 && z < 2.5) {
            if (lx < -6.0 && z < -0.3) return null;   // dolap
            if (lx < -6.2 && z > 0.6) return null;    // yatak
            if (Math.abs(lx + 5.0) < 0.55 && z > 2.05) return null; // sandık
            return 0;
          }
        }
        return null;
      };
      function n(x, z, yon, y) { return { x: OX + x, y: y || 0, z: z, yon: yon || 0 }; }
      ic.noktalar = {
        giris: n(-0.5, 2.0, Math.PI), kapiIc: n(-0.5, 1.9, 0), kapiDis1: n(-0.75, 3.5, Math.PI), kapiDis2: n(-0.1, 3.6, Math.PI),
        pencere: n(-2.0, 2.2, 0), soba: n(-2.6, -2.0, 0), tabure: n(-1.8, -1.2, Math.atan2(-0.8, -0.8)), tabureYani: n(-1.3, -0.6, Math.atan2(-0.5, -0.6)),
        telsiz: n(2.5, -1.55, Math.PI), telsizBak: n(2.6, -2.35, 0, 1.0), mutfak: n(2.2, 1.0, 0), mutfak1: n(2.1, 0.9, Math.PI / 2), mutfak2: n(2.7, 0.2, 0),
        nerminYer: n(1.6, 1.9, Math.PI), canYer: n(-1.9, -0.3, Math.PI * 1.1), sevketYer: n(-1.6, -1.6, -2.4),
        halilAyak: n(-1.2, -1.0, Math.PI * 0.85), arkaKapi: n(0.8, -2.2, Math.PI), rizaKapi: n(-3.0, 0.9, -Math.PI / 2), rizaIc: n(-4.2, 0.9, -Math.PI / 2),
        harita: n(-7.0, 0.9, -Math.PI / 2, 1.5), dolap: n(-6.4, -0.1, Math.PI), sandik: n(-5.0, 1.75, 0, 0.5), boru: n(-2.6, 1.6, -2.1, 1.6),
        // ARAYUZ3 ekleri
        arkaIc: n(0.7, -3.3, Math.PI), arkaYatak: Object.assign(n(1.2, -3.85, -Math.PI / 2), { koltukY: 0.42 }),
        telsizArka: n(3.05, -1.55, Math.atan2(2.6 - 3.05, -2.35 + 1.55)),
        sobaTabure2: Object.assign(n(-1.9, -2.25, Math.atan2(-0.7, 0.15)), { koltukY: 0.45 }),
        nerminOtur: Object.assign(n(1.6, 2.45, Math.PI), { koltukY: 0.45 }), canOtur: Object.assign(n(0.95, 2.45, Math.PI), { koltukY: 0.45 }),
        mutfakKahve1: n(1.95, 1.05, Math.atan2(0.5, -0.85)), mutfakKahve2: n(2.45, 0.2, Math.atan2(-0.5, 0.85)),
        kapiOnu: n(-0.5, 0.9, 0), halilEsik: n(0.8, -2.45, 0)
      };
      ic.update = function (dt, t) {
        if (!root.visible) return;
        for (var a in kapilar) { var k = kapilar[a]; k.aci += (k.hedef - k.aci) * Math.min(1, dt * 5); k.g.rotation.y = k.aci; }
        kapak.rotation.x += ((sandikAcik ? -1.6 : 0) - kapak.rotation.x) * Math.min(1, dt * 4);
        telKapak.rotation.y += ((telKapakAcik ? 1.4 : 0) - telKapak.rotation.y) * Math.min(1, dt * 5);
        tahta.position.y += ((tahtaAcik ? 0.62 : 0.42) - tahta.position.y) * Math.min(1, dt * 4);
        sobaIsik.intensity = (1.0 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.1) * (0.3 + 0.7 * atesSeviye);
        if (flash > 0) flash -= dt * 2.5;
        hemi.intensity = 0.5 + Math.max(0, flash) * 1.2;
      };
      /* ---------------- ARAYUZ4 (3. Perde) — boru, para, zarf, yeni noktalar ---------------- */
      var boruKes = box(0.15, 0.5, 0.15, 0x222222, -2.6, 1.15, -2.2), boruUc = box(0.17, 0.05, 0.17, 0x3a3a3a, -2.6, 0.92, -2.2); boruUc.visible = false;
      ic.boru = function (v) { boruKes.visible = v !== false; boruUc.visible = v === false; };
      var para = box(0.16, 0.05, 0.08, 0x6a8a5a, 2.3, 0.78, -2.15); para.visible = false;
      var zarf4 = box(0.22, 0.02, 0.12, 0xd8cfae, 2.0, 0.76, -2.2); zarf4.visible = false;
      ic.para = function (v) { para.visible = !!v; };
      ic.zarf = function (v) { zarf4.visible = !!v; };
      Object.assign(ic.noktalar, {
        pencere: Object.assign(n(-2.0, 2.15, 0), { nesne: { x: OX - 2.0, y: 1.5, z: 2.73 } }),
        masaYani: n(1.6, -1.35, Math.atan2(1.1, -0.95)),
        sobaKoltuk: Object.assign(n(-1.8, -1.2, Math.atan2(-0.8, -0.8)), { koltukY: 0.45 }),
        rehine: n(-0.3, 0.2, Math.PI),
        halilYer: n(0.35, -0.55, Math.PI / 2),
        bekciDiz: n(1.4, 0.05, Math.atan2(-0.25, -0.6))
      });
      return ic;
    }
  };

  /* ================= SAHTE KULE (F.Kule stand-in, ARAYUZ3): fenerin içi, (600,0,0) çevresinde ================= */
  F.Sahte.Kule = {
    create: function (o) {
      var sahne = o.scene;
      var root = new THREE.Group(); root.name = 'sahteKule'; root.visible = false; sahne.add(root);
      var OX = 600, LY = 18, R0 = 2.3, RS = 1.35, TUR = 2.5, RL = 1.8, A0 = Math.PI; // merdiven batıdan başlar (kapı güneyde serbest)
      var kule = { root: root, kat: 'zemin' };
      function mat(c, em, yan) { return new THREE.MeshLambertMaterial({ color: c, emissive: em || 0, side: yan || THREE.FrontSide }); }
      function mesh(g, m, x, y, z) { var e = new THREE.Mesh(g, m); e.position.set(OX + x, y, z); root.add(e); return e; }
      // zemin kat: yuvarlak taş oda, kapı +z
      var zem = mesh(new THREE.CircleGeometry(R0, 32), mat(0x4a4036)); zem.rotation.x = -Math.PI / 2;
      mesh(new THREE.CylinderGeometry(R0, R0, LY, 28, 1, true), mat(0x8a8072, 0, THREE.BackSide), 0, LY / 2, 0);
      mesh(new THREE.BoxGeometry(1.0, 2.0, 0.1), mat(0x3a2a1c), 0, 1.0, R0 - 0.08);                     // giriş kapısı
      mesh(new THREE.CylinderGeometry(0.3, 0.3, LY, 12), mat(0x5a5248), 0, LY / 2, 0);                  // orta sütun
      // sarmal merdiven
      kule.merdiven = function (t) {
        t = Math.max(0, Math.min(1, t)); var a = A0 + t * TUR * Math.PI * 2;
        return { x: OX + RS * Math.cos(a), y: t * LY, z: RS * Math.sin(a), yon: Math.atan2(-Math.sin(a), Math.cos(a)) };
      };
      kule.merdivenUzunluk = Math.hypot(TUR * Math.PI * 2 * RS, LY);
      var bas = 60, basGeo = new THREE.BoxGeometry(1.3, 0.06, 0.42), basMat = mat(0x3a3a3a);
      for (var i = 0; i < bas; i++) {
        var u = i / bas, a = A0 + u * TUR * Math.PI * 2, b = new THREE.Mesh(basGeo, basMat);
        b.position.set(OX + 1.0 * Math.cos(a), u * LY - 0.05, 1.0 * Math.sin(a)); b.rotation.y = -a; root.add(b);
      }
      // ağırlık + zincir
      var AX = -0.42, AZ = 0.42;
      var agirlikM = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.6, 10), mat(0x2a2a2a), AX, 0.6, AZ);
      var zincir = mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 4), mat(0x777777), AX, 9, AZ);
      mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 8), mat(0x6a5a3a), 1.6, 0.2, -1.2);              // yağ tenekesi
      mesh(new THREE.TorusGeometry(0.25, 0.06, 6, 12), mat(0xb09060), -1.6, 0.06, -1.0).rotation.x = Math.PI / 2; // halat
      // lamba odası
      var lz = mesh(new THREE.RingGeometry(0.3, RL, 32), mat(0x3e3a34)); lz.rotation.x = -Math.PI / 2; lz.position.y = LY;
      var cam = mesh(new THREE.CylinderGeometry(RL, RL, 3, 24, 1, true), new THREE.MeshLambertMaterial({ color: 0x10202a, transparent: true, opacity: 0.35, side: THREE.BackSide }), 0, LY + 1.5, 0);
      for (i = 0; i < 8; i++) { var ma = i / 8 * Math.PI * 2; mesh(new THREE.BoxGeometry(0.05, 3, 0.05), mat(0x1a1a1a), RL * Math.cos(ma), LY + 1.5, RL * Math.sin(ma)); }
      mesh(new THREE.ConeGeometry(RL + 0.2, 1.2, 24, 1, true), mat(0x1a1a1a, 0, THREE.BackSide), 0, LY + 3.6, 0);
      var mercek = new THREE.Group(); mercek.position.set(OX, LY + 0.9, 0); root.add(mercek);
      var mm = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 16), new THREE.MeshLambertMaterial({ color: 0xd8b860, emissive: 0x806020 })); mercek.add(mm);
      for (i = 0; i < 4; i++) { var s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.45, 0.06), mat(0x6a4a10)); s.position.set(0.6 * Math.cos(i * Math.PI / 2), 0, 0.6 * Math.sin(i * Math.PI / 2)); mercek.add(s); }
      var lambaC = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c0 })); lambaC.position.set(OX, LY + 0.9, 0); root.add(lambaC);
      var huzme = new THREE.Group(); huzme.position.set(OX, LY + 0.9, 0); root.add(huzme);
      var hg = new THREE.ConeGeometry(3, 60, 12, 1, true); hg.translate(0, -30, 0); hg.rotateX(-Math.PI / 2);
      var hm = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      var h1 = new THREE.Mesh(hg, hm); h1.position.z = -0.6; huzme.add(h1); var h2 = new THREE.Mesh(hg, hm); h2.rotation.y = Math.PI; h2.position.z = 0.6; huzme.add(h2);
      // saat mekanizması + kol
      function pt(a, r, y) { return { x: OX + r * Math.cos(a), y: y == null ? LY : y, z: r * Math.sin(a) }; }
      var A_CARK = 1.3, A_OKU = -1.3, A_KASA = 2.3, A_PERDE = Math.PI + 0.75, A_BATI = Math.PI - 0.6, A_UST = 0;
      var ck = pt(A_CARK, 0.78, LY + 0.5); mesh(new THREE.BoxGeometry(0.35, 0.5, 0.35), mat(0x5a4a2a), ck.x - OX, ck.y, ck.z);
      // pirinç kasa (mercek kaidesi) — aralık
      var ks = pt(A_KASA, 0.7, LY + 0.25); mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), mat(0xb08a3a, 0x201406), ks.x - OX, ks.y, ks.z);
      // perde: batı yayında, ray + kumaş
      var perdeG = new THREE.Group(); perdeG.position.set(OX, LY + 1.75, 0); root.add(perdeG);
      var pg = new THREE.CylinderGeometry(0.72, 0.72, 1.5, 12, 1, true, Math.PI / 2 - 0.7, 1.4); pg.translate(0, -0.75, 0);
      var perdeM = new THREE.Mesh(pg, mat(0x1a1410, 0, THREE.DoubleSide)); perdeG.add(perdeM);
      var pr = pt(A_PERDE, 0.95, LY + 1.4); mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4), mat(0xa08060), pr.x - OX, pr.y, pr.z);
      // dışarısı: deniz, gözcü kayığı ışığı, gemi
      var deniz = mesh(new THREE.PlaneGeometry(800, 800), mat(0x061016)); deniz.rotation.x = -Math.PI / 2; deniz.position.y = -6;
      var gozDoku = (function () { var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d'); var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
      var BATI_N = { x: OX - 140, y: -5, z: -30 };
      var gozcuS = new THREE.Sprite(new THREE.SpriteMaterial({ map: gozDoku, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      gozcuS.position.set(BATI_N.x, BATI_N.y, BATI_N.z); gozcuS.scale.set(5, 5, 5); gozcuS.visible = false; root.add(gozcuS);
      var gemiG = new THREE.Group(); gemiG.visible = false; root.add(gemiG);
      [[0, 6, 0, 0xfff2c0], [0, 3, -1.5, 0xff3020], [0, 3, 1.5, 0x30ff60], [0, 2, -3, 0xffd080], [0, 2, -1, 0xffd080], [0, 2, 1, 0xffd080], [0, 2, 3, 0xffd080]].forEach(function (q) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: q[3], fog: false })); m.position.set(q[0], q[1], q[2]); gemiG.add(m);
      });
      // ışıklar: yarımküre + lamba + zemin kat feneri (≤3)
      var hemi = new THREE.HemisphereLight(0x6a7a88, 0x1a1410, 0.45); root.add(hemi);
      var lambaI = new THREE.PointLight(0xffd59a, 1.5, 7, 1.5); lambaI.position.set(OX, LY + 0.9, 0); root.add(lambaI);
      var fenerI = new THREE.PointLight(0xffb060, 1.1, 8, 1.5); fenerI.position.set(OX + 1.2, 1.9, 1.0); root.add(fenerI);
      var arka = new THREE.Color(0x04070a), sis = new THREE.FogExp2(0x04070a, 0.012);
      // durum
      var D = { agirlik: 0, agirlikH: 0, hiz: 1, perde: 0, perdeH: 0, desen: null, gT: 0, gemi: null, flash: 0, aci: 0 };
      kule.durum = D;
      kule.setAktif = function (v) { root.visible = !!v; if (v) { sahne.background = arka; sahne.fog = sis; } };
      kule.aktifMi = function () { return root.visible; };
      kule.setKat = function (k) { kule.kat = k === 'lamba' ? 'lamba' : 'zemin'; };
      kule.zemin = function (x, z) {
        var lx = x - OX, r = Math.hypot(lx, z);
        if (kule.kat === 'lamba') return (r > 0.9 && r < 1.55) ? LY : null;
        if (r < 0.85 || r > 2.05) return null;
        var a = Math.atan2(z, lx); a = ((a - A0) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2); if (a > 0.05 && a < 1.8 && r > 0.75 && r < 1.85) return null; // alçak basamaklar
        return 0;
      };
      kule.agirlik = function (u) { D.agirlikH = Math.max(0, Math.min(1, u)); };
      kule.mercekHiz = function (v) { D.hiz = Math.max(0, v); };
      kule.perde = function (u) { D.perdeH = Math.max(0, Math.min(1, u)); };
      kule.gozcu = function (desen) { D.desen = desen || null; D.gT = 0; if (!desen) gozcuS.visible = false; };
      kule.gozcuSon = function () { D.desen = null; gozcuS.visible = false; };
      kule.gemi = function (u) { D.gemi = u == null ? null : Math.max(0, Math.min(1, u)); gemiG.visible = D.gemi != null; };
      kule.simsek = function () { D.flash = 1; };
      function desenAcik(desen, t) {
        var parca = []; for (var j = 0; j < desen.length; j++) { parca.push([true, desen[j] === 'U' ? 1.2 : 0.4]); parca.push([false, 0.5]); }
        parca[parca.length - 1][1] = 3; var top = 0; parca.forEach(function (p) { top += p[1]; });
        var u = t % top; for (j = 0; j < parca.length; j++) { if (u < parca[j][1]) return parca[j][0]; u -= parca[j][1]; } return false;
      }
      kule.update = function (dt, t) {
        if (!root.visible) return;
        D.agirlik += (D.agirlikH - D.agirlik) * Math.min(1, dt * 3);
        agirlikM.position.y = 0.6 + D.agirlik * 15.5;
        zincir.scale.y = Math.max(0.1, LY - agirlikM.position.y); zincir.position.y = agirlikM.position.y + zincir.scale.y / 2;
        D.aci += dt * D.hiz * (Math.PI * 2 / 7.5); mercek.rotation.y = D.aci; huzme.rotation.y = D.aci;
        D.perde += (D.perdeH - D.perde) * Math.min(1, dt * 7); perdeM.scale.y = 0.08 + D.perde * 0.92;
        lambaI.intensity = 1.5 * (1 - 0.45 * D.perde);
        if (D.desen) { D.gT += dt; gozcuS.visible = desenAcik(D.desen, D.gT); }
        if (D.gemi != null) gemiG.position.set(OX - 160 + D.gemi * 120, -5, -20 + D.gemi * 15);
        if (D.flash > 0) D.flash -= dt * 2.5; hemi.intensity = 0.45 + Math.max(0, D.flash) * 1.4;
      };
      function n(a, r, y, yon, ek) { var p = pt(a, r, y); if (yon != null) p.yon = yon; if (ek) for (var k in ek) p[k] = ek[k]; return p; }
      var yuzA = function (a) { return Math.atan2(-Math.cos(a), -Math.sin(a)); }; // merkeze bak
      var m0 = kule.merdiven(0), m1 = kule.merdiven(1);
      kule.noktalar = {
        giris: { x: OX, y: 0, z: 1.6, yon: Math.PI }, kapi: { x: OX, y: 0, z: 1.85, yon: 0 },
        merdivenAlt: { x: OX + RS * Math.cos(A0 - 0.45), y: 0, z: RS * Math.sin(A0 - 0.45), yon: m0.yon },
        agirlikAlt: { x: OX + AX, y: 1.0, z: AZ },
        merdivenUst: { x: m1.x, y: LY, z: m1.z, yon: 0 },
        cark: n(A_CARK, 1.2, LY, yuzA(A_CARK), { nesne: ck }),
        mercek: n(0, 0, LY + 0.9, null, { nesne: { x: OX, y: LY + 0.9, z: 0 } }),
        okuma: n(A_OKU, 1.2, LY, yuzA(A_OKU)),
        kasa: n(A_KASA, 1.2, LY, yuzA(A_KASA), { nesne: ks }),
        perde: n(A_PERDE, 1.25, LY, yuzA(A_PERDE), { nesne: pr }),
        bati: n(A_BATI, 1.3, LY, Math.atan2(BATI_N.x - pt(A_BATI, 1.3).x, BATI_N.z - pt(A_BATI, 1.3).z), { nesne: BATI_N }),
        yuzlesme1: n(Math.PI / 2, 1.2, LY, yuzA(Math.PI / 2)), yuzlesme2: n(-Math.PI / 2, 1.2, LY, yuzA(-Math.PI / 2)),
        yuzlesme3: n(0, 1.2, LY, yuzA(0)), yuzlesme4: n(Math.PI * 0.75, 1.2, LY, yuzA(Math.PI * 0.75))
      };
      /* ---------------- ARAYUZ4 (3. Perde) — kaba sahte: lamba aç/kapa, vana, korkuluk, dolap, gemi durumları, şafak ---------------- */
      var K4 = { lamba: 1, lambaH: 1, gemi: 'yok', gT: 0, gA: null, safak: false, dolap: 0, dolapH: 0 };
      kule.lambaAcik = true;
      kule.lamba = function (v) { kule.lambaAcik = !!v; K4.lambaH = v ? 1 : 0; };
      var vanaN = pt(Math.PI + 0.12, 0.62, LY + 0.65);
      var vanaM = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 12), mat(0xb08a3a, 0x201406)); vanaM.position.set(vanaN.x, vanaN.y, vanaN.z); vanaM.rotation.y = Math.PI / 2; root.add(vanaM);
      // korkuluk: lamba odasının doğusunda iç demir korkuluk
      var korN = pt(0.7, 1.68, LY + 1.0); mesh(new THREE.TorusGeometry(1.68, 0.02, 4, 40, 1.2), mat(0x222222), 0, LY + 1.0, 0).rotation.set(Math.PI / 2, 0, 0.1);
      // dolap: sarmalın tepesinde, lamba odasının döşemesinin altında dar bir kapı (t = 0.94)
      var dm = kule.merdiven(0.94), dA = Math.atan2(dm.z, dm.x - OX), dKapi = { x: OX + Math.cos(dA) * 2.22, y: dm.y + 0.55, z: Math.sin(dA) * 2.22 };
      var dolapG = new THREE.Group(); dolapG.position.set(dKapi.x, dm.y - 0.05, dKapi.z); dolapG.rotation.y = -dA + Math.PI / 2; root.add(dolapG);
      var dolapK = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.05), mat(0x3a2a1c)); dolapK.position.set(0.31, 0.58, 0); dolapG.add(dolapK);
      kule.dolap = function (acik) { K4.dolapH = acik ? 1 : 0; };
      kule.dolapAcik = function () { return K4.dolapH > 0.5; };
      var GP = { acikta: [OX - 160, -5, -30, 1], uzak: [OX - 300, -5, -140, 0.4], koyda: [OX - 45, -7, -6, 1.3], kaya: [OX - 40, -6, -26, 1.2] };
      kule.gemiDurum = function (ad) {
        var eski = K4.gemi; K4.gemi = ad; K4.gT = 0;
        K4.gA = gemiG.visible && eski !== 'yok' ? [gemiG.position.x, gemiG.position.y, gemiG.position.z, gemiG.scale.x] : GP.acikta.slice();
        D.gemi = null; gemiG.children.forEach(function (c) { c.visible = true; });
        gemiG.visible = ad !== 'yok';
        if (ad === 'acikta') { gemiG.position.set(GP.acikta[0], GP.acikta[1], GP.acikta[2]); gemiG.scale.setScalar(1); gemiG.rotation.set(0, 0, 0); }
      };
      kule.gemiDurumu = function () { return K4.gemi; };
      var safakArka = new THREE.Color(0x8d8590);
      kule.safak = function (v) { K4.safak = !!v; if (root.visible) sahne.background = v ? safakArka : arka; hemi.intensity = v ? 1.0 : 0.45; };
      var eskiSetAktif = kule.setAktif;
      kule.setAktif = function (v) { eskiSetAktif(v); if (v && K4.safak) sahne.background = safakArka; };
      var eskiKuleUpdate = kule.update;
      kule.update = function (dt, t) {
        eskiKuleUpdate(dt, t);
        if (!root.visible) return;
        K4.lamba += (K4.lambaH - K4.lamba) * Math.min(1, dt * 3);
        var l = K4.lamba < 0.03 ? 0 : K4.lamba;
        lambaC.scale.setScalar(Math.max(0.01, l)); lambaC.visible = l > 0.02; huzme.visible = l > 0.3;
        lambaI.intensity = 1.5 * l * (1 - 0.45 * D.perde) + (l < 0.5 ? 0.12 : 0);
        hemi.intensity = (K4.safak ? 1.0 : 0.45) + Math.max(0, D.flash) * 1.4 + (l < 0.5 ? 0.15 : 0);
        K4.dolap += (K4.dolapH - K4.dolap) * Math.min(1, dt * 5); dolapK.parent.children[0].rotation.y = 0; dolapG.children[0].position.x = 0.31; dolapG.rotation.y = -dA + Math.PI / 2 - K4.dolap * 1.5;
        var g = K4.gemi; K4.gT += dt;
        if (g === 'uzaklasiyor' || g === 'koyda' || g === 'kayalarda') {
          var B = g === 'uzaklasiyor' ? GP.uzak : g === 'koyda' ? GP.koyda : GP.kaya, sure = g === 'uzaklasiyor' ? 8 : 10;
          var k = Math.min(1, K4.gT / sure), e = k * k * (3 - 2 * k), A = K4.gA;
          gemiG.position.set(A[0] + (B[0] - A[0]) * e, A[1] + (B[1] - A[1]) * e, A[2] + (B[2] - A[2]) * e); gemiG.scale.setScalar(A[3] + (B[3] - A[3]) * e);
          gemiG.rotation.set(0, g === 'uzaklasiyor' ? -0.9 * e : 0, g === 'kayalarda' ? 0.35 * e : 0);
          if (g === 'kayalarda' && k >= 1) gemiG.children.forEach(function (c, i) { c.visible = K4.gT < 10.5 + i * 0.8 && Math.sin(t * 25 + i) > -0.7; });
        }
      };
      Object.assign(kule.noktalar, {
        vana: n(Math.PI + 0.12, 1.2, LY, yuzA(Math.PI + 0.12), { nesne: vanaN }),
        korkuluk: n(0.7, 1.45, LY, yuzA(0.7) + Math.PI, { nesne: korN }),
        sevketCam: n(Math.PI - 0.55, 1.4, LY, Math.atan2(BATI_N.x - pt(Math.PI - 0.55, 1.4).x, BATI_N.z - pt(Math.PI - 0.55, 1.4).z)),
        bekciC2: n(Math.PI + 0.45, 1.2, LY, yuzA(Math.PI + 0.45)),
        dolap: { x: dm.x, y: dm.y, z: dm.z, yon: Math.atan2(dKapi.x - dm.x, dKapi.z - dm.z), nesne: dKapi }
      });
      return kule;
    }
  };
  if (!F.Dunya) F.Dunya = F.Sahte.Dunya;
  if (!F.Kule) F.Kule = F.Sahte.Kule;
  if (!F.IcMekan) F.IcMekan = F.Sahte.IcMekan;
})();
