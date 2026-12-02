/* Fener 3D — hikâye verisi (F.Hikaye)
   SC nesnesi kitabın kaynağından (maceranisec/kitaplar/fener/index.html, `S`, a1 … act1_end; 2. Perde: afterTalk, outcomeText, ACT2;
   3. Perde: decideDon, donOpener, halilFree, ACT3) OLDUĞU GİBİ
   kopyalanmıştır; yazarın cümlelerine, koşullarına ve efektlerine dokunmayın. Yardımcılar kitaptaki imzayla:
   flag(s,k), has(s,k), note(s,metin), rel(s,kim,n,tost), toast(metin).
   Oyun mantığı js/oyun.js içinde. */
(function () {
  'use strict';
  var F = window.F = window.F || {};

  var S = { f: {}, r: {}, notes: [], via: null, talked: [], out: null, outShown: null, halilMektup: false, line: null };
  var dinleyici = { not: null, iliski: null, toast: null };
  function has(s, k) { return !!s.f[k]; }
  function flag(s, k) { s.f[k] = true; }
  function note(s, t) { if (s.notes.indexOf(t) < 0) { s.notes.push(t); if (dinleyici.not) dinleyici.not(t); } }
  function rel(s, who, n, msg) { s.r[who] = (s.r[who] || 0) + n; if (dinleyici.iliski) dinleyici.iliski(who, n, msg); }
  function toast(t) { if (dinleyici.toast) dinleyici.toast(t); }
  function sifirla() { S.f = {}; S.r = {}; S.notes = []; S.via = null; S.talked = []; S.out = null; S.outShown = null; S.halilMektup = false; S.line = null; }

  /* ---- kitaptan birebir (a1 … act1_end) ---- */
  var SC = {
  a1: {
    time: "20:00", wind: 6, baro: 748, img: "acilis", imgLabel: "Fırtınada Akça Ada ve fener",
    title: "Üçüncü gece",
    text: () => [
      "Akça Ada'daki üçüncü gecen. Lambayı yarım saat önce yaktın. Mercek ağır ağır dönüyor, ışığı yirmi deniz mili öteye fırlatıyor. Saat sekizi gösterirken telsiz cızırdıyor:",
      { q: "Akça Ada Feneri, burası Ayvalık Liman. Mehtap motoru gece yarısı adanın önünden geçecek. Fırtına uyarısı var. Işığınız sabaha kadar kesintisiz yanacak." },
      "Bu işi sana verirlerken kimse fazla konuşmadı. Bildiğin şu kadar: iki ay önce, yine böyle bir fırtına gecesi, eski bekçi Rıza Usta denize düştü. Cesedi hiç bulunmadı. Ayvalık kahvelerinde herkes aynı şeyi fısıldıyor: Rıza Usta otuz yıl bu kayalarda yaşadı. Rıza düşmezdi.",
      "Rıza'nın odası hâlâ kilitli. Kapısının üstünde, kendi eliyle çaktığı bir not var:",
      { q: "Alt kaya ölümdür. Yedinci dalgayı say." },
      "Telsizi kapatıp pencereye döndüğünde, iskelenin dibindeki kayalarda bir şey görüyorsun. Bir el. Biri dalgaların arasında sana el sallıyor."
    ],
    choices: [
      { t: "Hemen iskeleye koş", to: "a2" },
      { t: "Kuralı uygula: önce kayıt defterine yaz, sonra in", to: "a2", fx: (s) => {
        flag(s, "SANDIK_IPUCU"); flag(s, "GEC");
        note(s, "Rıza'nın resmi defterinden son haftaya ait üç sayfa yırtılmış. Kenarda: «Asıl kayıt sandıkta.»");
      } }
    ]
  },
  a2: {
    time: "20:10", wind: 7, baro: 746,
    title: "İskele",
    text: (s) => {
      const p = [];
      if (has(s, "GEC")) p.push("Defter kuralı Rıza'dan kalma: denizde ne görürsen önce yaz. Saati yazarken bir şey dikkatini çekiyor. Rıza'nın son haftasına ait üç sayfa yırtılmış. Son sağlam sayfanın kenarında küçücük harflerle bir not var: «Asıl kayıt sandıkta.» Defteri kapatıp merdivenlerden koşarak iniyorsun. O yarım dakika şimdi çok uzun geliyor.");
      p.push("Fırtınada iskele, ince bir tahta şeritten ibaret. Kayaların arasındaki adam bir eliyle yosunlu bir taşa tutunmuş. Her dalga onu biraz daha aşağı çekiyor." + (has(s, "GEC") ? " Sesi artık zayıf geliyor." : ""));
      p.push("İki yol görüyorsun. İskele babasında Rıza'dan kalma kalın bir halat sarılı. Atarsan adam tutunabilir, ama kolu yaralıysa tutamayabilir. Ya da sudan yarı çıkmış düz kayaya inip onu elinden çekebilirsin. Ondan da aşağıda, dalgaların kırıldığı yerde, adama çok daha yakın siyah bir kaya daha var.");
      return p;
    },
    choices: [
      { t: "Halatı ona at", to: "a4" },
      { t: "Düz kayaya in, elinden tut", to: "a3" }
    ]
  },
  a3: {
    time: "20:15", wind: 7, baro: 746,
    title: "Yedi dalga",
    text: () => [
      "Düz kayaya iniyorsun. Taş kaygan, köpük dizlerine kadar çıkıyor. Adam iki metre ötende, en alttaki siyah kayanın dibinde. Yüzünü şimdi görüyorsun: kırk yaşlarında, sakallı, gözleri kocaman açılmış.",
      "Dalgalar düzenli bir ritimle geliyor. Bir, iki, üç... Altısı birbirine benziyor. Sonra arkadan daha derin, daha yavaş bir uğultu yükseliyor. Kapıdaki not aklına geliyor."
    ],
    choices: [
      { t: "Yedinci dalgayı bekle, geri çekilirken uzan", to: "a4", fx: (s) => { flag(s, "KAYA"); rel(s, "halil", 1, "Halil, onun için canını tehlikeye attığını gördü."); } },
      { t: "Beklemeden siyah kayaya atla", to: "e_dalga", dark: true }
    ]
  },
  e_dalga: {
    time: "20:16", wind: 7, baro: 746,
    end: { id: "dalga", kind: "Erken son" },
    title: "Yedinci Dalga",
    text: () => [
      "Siyah kayaya atlıyorsun. Ayağının altı yosun. Tam adama uzanırken arkandaki uğultu bir duvara dönüşüyor. Rıza'nın notunu hatırlıyorsun. Çok geç."
    ],
    sabah: "Ayvalık'tan gelen motor, fenerin merceğinin durmuş olduğunu görüyor. Gece yarısı kurma ağırlığını yukarı çekecek kimse kalmamıştı. Mehtap karanlık bir adanın önünden geçti, rotasını kaybetti ve sabaha karşı sığlığa oturdu. Kimse ölmedi, ama yükünü gümrük memurları boşalttı.",
    akibet: [
      ["Sen", "Cesedin üç gün sonra Kancaburun'da bulundu. Kayıtlara \"görev sırasında kaza\" diye geçti."],
      ["Kayalardaki adam", "Sabaha kadar kayalara tutundu. Motor geldiğinde ortada yoktu. Onu bir daha gören olmadı."],
      ["Kayıktaki anne ve oğlu", "O gece adaya sığınmak için yola çıkmışlardı. Batı koyuna hiç yanaşmadılar; fenerin karanlığını görüp geri döndüler."],
      ["Rıza Usta", "Kapıdaki notu yerinde duruyor. Senden sonra gelen bekçi onu ciddiye aldı."]
    ],
    yil: "Akça Ada Feneri otomatik lambaya çevrildi. Adada artık bekçi yok. Rıza Usta'nın ölümü de kimsenin sormadığı bir soru olarak kaldı."
  },
  a4: {
    time: "20:20", wind: 7, baro: 745, img: "halil", imgLabel: "Halil (portre)",
    title: "Halil",
    text: (s) => [
      has(s, "KAYA")
        ? "Yedinci dalga kayaları dövüp geri çekilirken adamın bileğini yakalıyorsun. Bir an ikiniz birden kayıyorsunuz, sonra düz kaya ayağının altına geliyor. İskeleye birlikte tırmanıyorsunuz."
        : "Halat ilk atışta adamın omzuna düşüyor. Sağlam koluyla bileğine dolayıp tutunuyor, sen de var gücünle çekiyorsun. İskeleye vardığında sol kolunu hiç kullanmadığını görüyorsun.",
      "Sol ön kolunda derin bir yarık var. Kan yağmura karışıp tahtaya akıyor. Nefesi düzelince \"Halil,\" diyor. \"Balıkçıyım. Teknem Kancaburun'da kayaya bindi. Yalnızdım.\"",
      "Onu fenerin dibindeki lojmana taşıyıp sobanın yanına oturtuyorsun. Yarası kötü, ama gözleri yarasında değil. Köşedeki telsize bakıyor. Sonra sana. Sonra yine telsize.",
      "Bir batığı limana bildirmek bekçinin görevi. Bunu ikiniz de biliyorsunuz."
    ],
    choices: [
      { t: "Önce yarasını sar", to: "a5" },
      { t: "Görevini yap: kazayı telsizle limana bildir", to: "a6" }
    ]
  },
  a6: {
    time: "20:25", wind: 7, baro: 745,
    title: "Mikrofon",
    text: () => [
      "Mikrofonu eline aldığın anda Halil sağlam eliyle bileğini yakalıyor. Tutuşu, yaralı bir adama göre fazla güçlü.",
      "\"Beni burada duyarlarsa bu gece biri ölür,\" diyor alçak sesle. \"Belki ben. Belki sen. O telsizi limandan başka kulaklar da dinliyor, bekçi.\"",
      "Elinin titrediğini hissediyorsun. Korkudan mı, kan kaybından mı, bilmiyorsun. Gece yarısı Mehtap geçecek ve liman şu an bu frekansı dinliyor."
    ],
    choices: [
      { t: "Yine de bildir. Kural kuraldır.", to: "a5", fx: (s) => {
        flag(s, "BILDIRDI"); rel(s, "halil", -2, "Halil bunu unutmayacak.");
        note(s, "Telsiz anonsuna liman değil, tanımadığın biri cevap verdi: «Sağ kurtulan yanınızda kalsın. Bekleyin.»");
      } },
      { t: "Mikrofonu bırak", to: "a5", fx: (s) => { flag(s, "BIRAKTI"); rel(s, "halil", 1, "Halil, onun için kuralı çiğnediğini gördü."); } }
    ]
  },
  a5: {
    time: "20:35", wind: 7, baro: 744,
    title: "Sargı",
    enter: (s) => { flag(s, "ELLER"); note(s, "Halil'in avuçlarında ağ nasırı yok. Onun yerine taze halat yanıkları var."); },
    text: (s) => {
      const p = [];
      if (has(s, "BILDIRDI")) p.push("\"Ayvalık Liman, burası Akça Ada Feneri. Kancaburun'da batık, bir sağ kurtulan.\" Cızırtı. Sonra liman memurunun değil, hiç tanımadığın bir adamın sesi geliyor: «Anlaşıldı fener. Sağ kurtulan yanınızda kalsın. Bekleyin.» Bağlantı kesiliyor. Halil'in yüzü kül rengi. \"O liman değildi,\" diyor ve başka bir şey söylemiyor.");
      if (has(s, "BIRAKTI")) p.push("Mikrofonu yerine koyuyorsun. Halil'in eli bileğinden çekiliyor. \"Sağ ol,\" diyor. \"Bunu unutmayacağım.\"");
      p.push("Kaynar suyla yarayı temizleyip sarıyorsun. Halil dişlerini sıkıyor, ses çıkarmıyor.");
      p.push("Sargıyı bağlarken avuçları gözüne çarpıyor. Balıkçı ellerinde olması gereken ağ nasırları yok. Onun yerine iki avucunu boydan boya geçen taze, kırmızı halat yanıkları var. Bu adam bu gece bir şeyi var gücüyle tutmuş. Ya da bırakmamaya çalışmış.");
      p.push("Halil ellerine baktığını fark ediyor ve yumruklarını sıkıyor.");
      return p;
    },
    choices: [
      { t: "\"Bunlar balıkçı eli değil.\"", to: "a7", fx: (s) => { flag(s, "SORDU"); note(s, "Halil, bazen kimin olduğunu sormadan yük taşıdığını söyledi."); } },
      { t: "Bir şey söyleme, sargıyı bitir", to: "a7", fx: (s) => rel(s, "halil", 1, "Halil, soru sormadığını fark etti.") }
    ]
  },
  a7: {
    time: "21:00", wind: 8, baro: 742, img: "kapi", imgLabel: "Nermin ve Can kapıda",
    title: "Üç kısa vuruş",
    text: (s) => [
      has(s, "SORDU")
        ? "Halil'in cevabı uzun bir sessizlikten sonra geliyor: \"Balık her zaman bol olmuyor. Bazen yük taşırım. Kimin yükü olduğunu da sormam.\" Bunun bir itiraf değil, bir uyarı olduğunu anlıyorsun: daha fazla sorma."
        : "Halil sargısına bakıp bir şey demiyor. Ama sobanın ışığında omuzlarının biraz gevşediğini görüyorsun.",
      "Saat dokuz olurken rüzgar sekiz bofora çıkıyor, pencere çerçeveleri inliyor. Sonra kapı çalınıyor. Üç kısa vuruş. Halil'in sandalyesi gıcırdıyor. Ayağa kalkmış.",
      "Kapıyı açınca karşında sırılsıklam bir kadın ve elini sımsıkı tuttuğu, sekiz yaşlarında bir oğlan buluyorsun. Kadının sırtında küçük, deri bir çanta var. \"Adım Nermin. Bu da oğlum Can. Batı koyuna bir kayık bağladık. Lütfen, sadece bu gece.\"",
      "Batı koyu, haritalarda olmayan, kayaların arkasına saklı bir girinti. Senin bile ancak dün fark ettiğin bir yer. Bu kadın onu karanlıkta, fırtınada bulmuş."
    ],
    choices: [
      { t: "İçeri al", to: "a8" },
      { t: "Kapıda sor: \"Batı koyunu nereden biliyorsunuz?\"", to: "a8", fx: (s) => {
        flag(s, "KOY_SORDU"); rel(s, "nermin", -1, "Nermin, kapıda bekletildiğini unutmayacak.");
        note(s, "Nermin, haritada olmayan batı koyunu biliyordu. Kocası «bu sularda çalışıyormuş».");
      } }
    ]
  },
  a8: {
    time: "21:10", wind: 8, baro: 741,
    title: "Bir bakış",
    text: (s) => {
      const p = [];
      if (has(s, "KOY_SORDU")) p.push("\"Kocam bu sularda çalışır,\" diyor Nermin, bir an duraksadıktan sonra. \"Koyları ezbere bilir. Ben de onu dinledim, yıllarca. Bir çocuk soğukta bekliyor, bekçi bey.\" İçeri girerken sana bir daha bakmıyor.");
      p.push("Nermin eşikten geçer geçmez donup kalıyor. Halil sobanın yanında ayakta. İkisi bir an göz göze geliyor. Nermin'in oğlunun omzundaki eli kaskatı kesiliyor. Sonra ikisi de bakışlarını kaçırıyor, sanki birbirlerini hiç görmemişler gibi.");
      p.push("Can annesinin eteğine yapışmış titriyor, dudakları mor. Kuru giysi lazım, battaniye lazım. Bunların hepsi Rıza'nın kilitli odasında. Ama önce bu odadaki sessizliği kimin bozacağına sen karar vereceksin.");
      return p;
    },
    choices: [
      { t: "Can'la ilgilen: sıcak süt yap, yanına otur", to: "a9", fx: (s) => {
        s.via = "can"; rel(s, "can", 1, "Can sana ısınmaya başladı.");
        note(s, "Can: «Babamın gemisi ışığa bakarak gelir. Annem bu gece görmesin istiyor.»");
      } },
      { t: "Nermin'i mutfağa çek, baş başa konuş", to: "a9", fx: (s) => {
        s.via = "nermin"; rel(s, "nermin", 1, "Nermin sana güvenmeye başladı.");
        note(s, "Nermin kocasından kaçıyor. Deri çantayı bir an bile bırakmıyor.");
      } },
      { t: "Doğrudan sor: \"Siz birbirinizi tanıyor musunuz?\"", to: "a9", fx: (s) => {
        s.via = "sor"; flag(s, "TANISIYOR"); rel(s, "halil", -1); rel(s, "nermin", -1, "Halil ve Nermin artık senden çekiniyor.");
        note(s, "Halil ile Nermin birbirini tanıyor ve bunu saklıyor.");
      } }
    ]
  },
  a9: {
    time: "21:30", wind: 9, baro: 739, img: "oda", imgLabel: "Rıza Usta'nın odası",
    title: "Rıza'nın odası",
    enter: (s) => note(s, "Rıza'nın Ege haritasında kurşun kalemle çarpılar var. Biri Akça Ada'nın batı koyunda."),
    text: (s) => {
      const p = [];
      if (s.via === "can") p.push("Sütü ısıtıp Can'ın avuçlarına veriyorsun. Bir süre konuşmuyor, sonra fenere çıkan döner merdiveni gösteriyor. \"Işık hep dönüyor mu?\" \"Bütün gece.\" \"Babamın gemisi de ışığa bakarak gelir,\" diyor. \"Annem bu gece görmesin istiyor.\" Nermin mutfaktan seslenince hemen susuyor.");
      if (s.via === "nermin") p.push("Mutfakta Nermin sesini alçaltıyor. \"Kocamdan kaçıyorum. Bana el kaldıran adam, oğluma da el kaldırmaya başladı. Kimse burada olduğumuzu bilmesin.\" Deri çantayı göğsüne bastırıyor. İçinde ne olduğunu sorunca \"Hayatımız,\" diyor. Bundan fazlasını söylemiyor.");
      if (s.via === "sor") p.push("\"Hayır,\" diyor Halil, çok hızlı. \"Hiç görmedim,\" diyor Nermin, aynı anda. İkisinin aynı anda aynı yalanı söylemesi, gerçeği söylemelerinden daha açık. Ama bu sorunun bir bedeli var: ikisi de artık senden çekiniyor.");
      p.push("Battaniye için Rıza'nın odasını açıyorsun. Kilit paslı ama dönüyor. İçerisi sigara ve gaz yağı kokuyor. Duvarda Ege'nin bir haritası asılı, üzerinde kurşun kalemle çizilmiş küçük çarpılar var. Biri tam Akça Ada'nın batı ucunda, Nermin'in kayığını bağladığı koyda.");
      p.push("Dolapta kalın kazaklar ve iki battaniye duruyor. Köşede kapağı oymalı, ağır bir ceviz sandık var.");
      if ((s.r.can || 0) >= 1) p.push("Can arkandan odaya süzülüp sandığa elini vuruyor. \"Bunun altı boş,\" diyor. \"Bizim evde de böyle bir sandık var. Babam içine para saklar.\"");
      else if (has(s, "SANDIK_IPUCU")) p.push("Defterin kenarındaki not aklına geliyor: «Asıl kayıt sandıkta.»");
      return p;
    },
    choices: [
      { t: "Sandığın dibini yokla", to: "a10", if: (s) => has(s, "SANDIK_IPUCU") || (s.r.can || 0) >= 1 },
      { t: "Battaniyeleri al, diğerlerinin yanına dön", to: "a12" }
    ]
  },
  a10: {
    time: "21:40", wind: 9, baro: 738, img: "mektup", imgLabel: "Rıza'nın mektubu (yakın plan)",
    title: "Muşamba",
    enter: (s) => { flag(s, "MEKTUP"); toast("Rıza'nın mektubu artık sende."); },
    text: () => [
      "Sandıktaki eski giysileri kaldırıyorsun. Tabanın bir tahtası ötekilerden daha yeni. Çakınla kanırtınca altından muşambaya sarılı bir zarf çıkıyor. Üzerinde, kapıdaki notla aynı el yazısı var:",
      { q: "Benden sonra gelen bekçiye." },
      "Zarf kalın, içinde birkaç sayfa var. Dışarıda rüzgar bir an diniyor, sonra daha sert esiyor."
    ],
    choices: [
      { t: "Burada, hemen oku", to: "a12", fx: (s) => {
        flag(s, "MEKTUP_YARIM");
        note(s, "Rıza'nın mektubu: «Bu adada geceleri ışık konuşur... Kimseye güvenme. Kaçakçıya da, kaçağa da. Hele üniformalı olana hiç...» Gerisini okuyamadın.");
      } },
      { t: "Cebine koy, herkes uyuyunca okursun", to: "a12" }
    ]
  },
  a12: {
    time: "21:50", wind: 9, baro: 737, img: "sevket", imgLabel: "Çavuş Şevket (portre)",
    title: "Üniformalı",
    text: (s) => {
      const p = [];
      if (has(s, "MEKTUP_YARIM")) {
        p.push("Lambanın ışığında ilk sayfayı açıyorsun:");
        p.push({ q: "Bu satırları okuyorsan ben ya kaçtım ya da artık yokum. Bu adada geceleri ışık konuşur, oğlum. Hangi ışığın neye işaret olduğunu aşağıya yazdım. Kimseye güvenme. Kaçakçıya da, kaçağa da. Hele üniformalı olana hiç..." });
        p.push("Tam o sırada dış kapı yumruklanıyor. Ağır, emreden vuruşlar. Mektubu katlayıp cebine sokuyorsun.");
      } else {
        p.push("Battaniyeleri dağıtıyorsun. Can sobanın yanında uyukluyor, Nermin çantasıyla duvara yaslanmış, Halil pencereden karanlık denizi seyrediyor. Kimse konuşmuyor." + (has(s, "MEKTUP") ? " Cebindeki zarf göğsüne bastırıyor." : "") + " Saat ona on var. Sonra dış kapı yumruklanıyor. Ağır, emreden vuruşlar.");
      }
      p.push("Halil tek kelime etmeden arka odaya geçiyor.");
      p.push("Kapıda yağmurluğundan sular süzülen iri bir adam duruyor. Omzunda jandarma işareti, belinde tabanca. \"Çavuş Şevket, Ayvalık Jandarma. Motorum fırtınaya yakalandı, koya bağladım.\"" + (has(s, "BILDIRDI") ? " Bir an duraksıyor. \"Telsiz anonsunuzu duydum. Bir sağ kurtulandan bahsettiniz.\"" : ""));
      p.push("Bakışları omzunun üstünden içeriyi tarıyor. \"Bir firariyi arıyorum. Halil adında, bir adam öldürdü. Bu adaya çıkmış olabilir.\"");
      return p;
    },
    choices: [
      { t: "Kapıyı aç, içeri buyur et", to: "a13" },
      { t: "Kapıyı açmadan önce onu baştan aşağı süz", to: "a13", fx: (s) => {
        flag(s, "BOT_KURU"); rel(s, "sevket", 1, "Şevket, onu süzdüğünü fark etti.");
        note(s, "Şevket'in yağmurluğu sırılsıklam ama çizmeleri kuru ve tertemiz. Fırtınada denizden gelen birinin çizmeleri böyle olmaz.");
      } }
    ]
  },
  a13: {
    time: "21:55", wind: 9, baro: 736,
    title: "Başka kim var",
    enter: (s) => note(s, "Nermin, Şevket'i görünce bembeyaz kesildi. Şevket, Nermin'in çantasına bir saniye fazla baktı."),
    text: (s) => [
      has(s, "BOT_KURU")
        ? "Yağmurluğu sırılsıklam. Ama çizmeleri kuru. Ne çamur var ne tuz lekesi, sanki az önce sıcak bir odadan çıkmış. Fırtınada denizden gelen bir adamın çizmeleri böyle olmaz. Şevket bakışının nereye indiğini görüyor ve gülümsüyor. \"Soğuk, bekçi.\" İçeri giriyor."
        : "Şevket içeri girip yağmurluğunu sobanın yanındaki çiviye asıyor. Çiviyi aramadan buluyor. Sanki bu evi daha önce görmüş gibi.",
      "Nermin onu görünce bembeyaz kesiliyor. Can annesinin arkasına saklanıyor. Şevket ikisini görmezden geliyor, ama Nermin'in çantasına bir saniye fazla bakıyor.",
      "Sonra arka odanın kapısına, sonra sana dönüyor. \"Bu evde başka kim var, bekçi?\"",
      "Cevabın, gecenin geri kalanında kimin yanında duracağını belirleyecek."
    ],
    choices: [
      { t: "Gerçeği söyle: \"Arka odada yaralı bir adam var. Adı Halil.\"", to: "act1_end", fx: (s) => { s.via = "verdi"; flag(s, "HALIL_VERILDI"); rel(s, "sevket", -1); rel(s, "halil", -2, "Halil bunu unutmayacak."); } },
      { t: "Belirsiz kal: \"Fırtınadan kaçan birkaç kişi. Herkes yorgun.\"", to: "act1_end", fx: (s) => { s.via = "belirsiz"; } },
      { t: "Halil'i sakla: \"Bu kadın ve oğlu. Başka kimse yok.\"", to: "act1_end", fx: (s) => { s.via = "sakla"; flag(s, "YALAN"); rel(s, "sevket", has(s, "BILDIRDI") ? 2 : 1); rel(s, "halil", 2, "Halil, onu korumak için yalan söylediğini duydu."); } }
    ]
  },
  act1_end: {
    time: "22:00", wind: 9, baro: 735,
    actEnd: true, next: { t: "2. Perde'ye geç", to: "b1" },
    title: "Fırtına geldi",
    text: (s) => {
      const p = [];
      if (s.via === "verdi") p.push("Şevket tabancasını çekip arka odaya yürüyor. Bir boğuşma sesi, sonra kelepçenin şıkırtısı geliyor. Halil'i sağlam kolundan sobanın borusuna kelepçeliyor. Halil sana bakmıyor bile. Sadece Nermin'e tek bir şey söylüyor: \"Ona inanma.\" Nermin hiçbir şey söylemiyor ama dudakları titriyor.");
      if (s.via === "belirsiz") p.push("Şevket cevabını tartıyor, sonra arka odanın kapısını kendisi açıyor. Halil karanlıkta ayakta bekliyor. \"Seni tanıyorum,\" diyor Şevket. \"Ben de seni, çavuş,\" diyor Halil. \"Herkesten iyi.\" Şevket, elini tabancasından çekmeden sobanın yanına oturuyor. \"Sabaha kadar beklerim.\"");
      if (s.via === "sakla") p.push((has(s, "BILDIRDI") ? "\"Telsizde bir sağ kurtulan dedin, bekçi. Şimdi ise kimse yok.\" Sesi yumuşak. Bu yumuşaklık seni korkutuyor. " : "Şevket uzun uzun yüzüne bakıyor. ") + "Sonra sobanın yanına oturup ellerini ısıtıyor, ama gözleri arka odanın kapısından ayrılmıyor. Can bir şey söylemek için ağzını açıyor, Nermin elini sıkınca susuyor. Hepinizin bildiği bir sır, aynı odada nefes alıyor.");
      p.push("Saat on. Fırtına artık adanın üstünde. Gece yarısı Mehtap geçecek ve senin ışığına bakarak yolunu bulacak.");
      p.push("Lojmanda üç yabancı var ve üçü de o gemiyi bekliyor. Biri ondan kaçıyor. Biri ondan saklanıyor. Biri de onu karşılamaya gelmiş. Hangisinin hangisi olduğunu henüz bilmiyorsun.");
      return p;
    }
  }
  };

  /* ---- kitaptan birebir: 2. Perde (afterTalk, outcomeText, ACT2: b1 … act2_end) ---- */
/* ================= 2. PERDE: SIRLAR ================= */
function afterTalk(s) { return s.talked.length >= 2 ? "act2_end" : "b8"; }

function outcomeText(s) {
  const o = s.out; s.outShown = o;
  const T = {
    h_r: "Halil uzun süre susuyor. Sonra tek kelime söylüyor: \"Şevket.\" Sesi çatlıyor. \"Rıza, Gümrük'e gideceğini söylemişti. Şevket onu iskelede bekledi. Ben teknedeydim, her şeyi gördüm. Kürekle vurdu, sonra suya itti. Ziya'ya da düştü dediler. Ben sustum. İki ay sustum.\" \"Bunu sabah bir mahkemede de söyler misin?\" diye soruyorsun. \"Sabahı görürsek,\" diyor.",
    h_n: "\"Sana söylersem sabahı göremezsin,\" diyor Halil. \"Bana güvenmiyorsun, bekçi. Ben de sana güvenemem. Bu gece kimin tarafında olduğunu bilmeden olmaz.\" Başını çevirip pencereye bakıyor. Konuşma bitti.",
    n_ver: "Nermin çantayı açıyor, deri kaplı kalın bir defteri çıkarıp sana uzatıyor. \"Ziya'nın hesap defteri. Kime ne verdiğini yazar.\" Sayfaları çeviriyorsun: liman memurları, gümrükçüler, bir belediye meclis üyesi. Her ayın sonunda aynı satır: «Ş. · Akça Ada · 500.» Defteri iç cebine koyuyorsun. Artık şebekenin bütün isimleri sende.",
    n_red: "Nermin çantayı göğsüne bastırıyor. \"Bu çanta benim tek pazarlık kozum, bekçi. Seni tanımıyorum bile.\" Gözlerinde öfke değil, yorgunluk var. Ondan fazlasını alamayacağını anlıyorsun.",
    n_mur: "\"Gemide dokuz kişi var,\" diyor Nermin, sesi titreyerek. \"Yarısı Ziya'nın adamı. Ötekiler... aşçı Remzi'nin on altı yaşında bir oğlu var, o da gemide.\" Bir süre susuyor. \"Ben de bir anneyim, bekçi. Biliyorum. Ama oğlumu o gemiye geri bindirmeyeceğim.\"",
    s_dus: "\"Düşünürüm,\" diyorsun. Şevket sigarasını sobaya atıp sırtını sana dönüyor. \"Düşün, bekçi. Gece yarısına kadar vaktin var.\" Sesi rahat. Seni zararsız bulmuş.",
    s_cizme: "Şevket'in yüzündeki gülümseme bir an kayboluyor, sonra geri geliyor. \"Öğleden beri adadayım,\" diyor. \"Rıza'nın eski balıkçı kulübesinde bekledim fırtınanın geçmesini.\" Sonra eğilip sesini alçaltıyor: \"Gözü keskin bir bekçi iyidir. Ama fazla keskin olanı bu adada uzun yaşamaz. Rıza da öyleydi.\"",
    s_riza: "\"Herkes tanırdı,\" diyor Şevket. \"İnatçı ihtiyardı. Denize düşeceği belliydi zaten.\" Sigarasından derin bir nefes çekiyor. Az önce Rıza'yı Halil'in öldürdüğünü söyleyen adam, şimdi düştüğünü söylüyor. Bunu fark ettiğini belli etmiyorsun."
  };
  let t = T[o] || "";
  if (s.halilMektup && o === "h_r") t = "Halil mektubu iki kez okuyor. Rıza'nın el yazısını tanıyınca kâğıdı tutan eli titriyor. " + t;
  if (s.halilMektup && o === "h_n") t = "Halil mektubu okuyor, sonra özenle katlayıp sana geri veriyor. \"Bunu kimseye gösterme,\" diyor. " + t;
  return t;
}

const ACT2 = {
  b1: {
    act: 2, time: "22:05", wind: 10, baro: 733, img: (s) => s.via === "verdi" ? "lojman" : null, imgLabel: "Lojmanda gece yarısına doğru",
    title: "Kurma ağırlığı",
    text: (s) => {
      const p = [];
      if (s.via === "verdi") p.push("Halil sobanın borusuna kelepçeli, başı önünde. Şevket kelepçenin anahtarını yeleğinin cebine koyup düğmeliyor ve Halil'le arasında bir kol mesafesi bırakarak sobanın yanına oturuyor.");
      if (s.via === "belirsiz") p.push("Şevket ve Halil odanın iki ucunda oturuyor. İkisi de uyumuyor. Birinin eli tabancasına, ötekininki ocağın yanındaki maşaya yakın.");
      if (s.via === "sakla") p.push("Arka odanın kapısı aralık. Şevket onu kapatmak için iki kez kalkıyor, ikisinde de sen ondan önce davranıyorsun. Bu oyunun ne kadar süreceğini bilmiyorsun.");
      p.push("Can annesinin dizinde uyumuş. Nermin uyumuyor. Çantası kucağında, gözleri kapıda.");
      p.push("Merceği döndüren saat mekanizmasının ağırlığı her iki saatte bir kulenin tepesine çekilmeli. Çekilmezse mercek durur, ışık sabit kalır ve denizdeki hiçbir gemi bu adayı tanıyamaz. Kuleye çıkma vakti. Yukarıda, birkaç dakikalığına, yalnız kalacaksın.");
      return p;
    },
    choices: [
      { t: "Kuleye çık. Orada, yalnızken Rıza'nın mektubunu oku", to: "b2", if: (s) => has(s, "MEKTUP") },
      { t: "Kuleye çık, ağırlığı çek", to: "b3" }
    ]
  },
  b2: {
    act: 2, time: "22:15", wind: 10, baro: 733, img: "mercek", imgLabel: "Lamba odasında Rıza'nın mektubu",
    title: "Işık konuşur",
    enter: (s) => {
      flag(s, "KOD"); flag(s, "KANAL6"); flag(s, "UYARILDI");
      note(s, "Sinyal kodu: Denizden uzun-kısa-uzun = «Sahil temiz mi?» Perdeyi üç kez kısa indirmek = «Temiz, yanaş.» İki kez uzun indirmek = «Jandarma var, dön.»");
      note(s, "Rıza: «Telsizi yanından ayırma. 6. kanaldan Gümrük Muhafaza'yı çağır, Yüzbaşı Nazmi'ye güven.»");
    },
    text: (s) => {
      const p = [ "Ağırlığı zincirinden tepeye kadar çekip kilitliyorsun. Mercek yeniden ağır ağır dönmeye başlıyor. Lambanın sıcaklığında zarfı açıyorsun." + (has(s, "MEKTUP_YARIM") ? " Daha önce okuduğun ilk sayfayı geçiyorsun." : "") ];
      p.push({ q: "Bu adaya her ay Mehtap uğrar. Denizden bir fenerle sorarlar: uzun, kısa, uzun. «Sahil temiz mi?» demektir. Fener cevap verir. Lambanın önündeki kalın perdeyi üç kez kısa indirirsen «Temiz, yanaş.» İki kez uzun indirirsen «Jandarma var, dön.» Bunu bana öğretmeye kalktılar oğlum, para da teklif ettiler. Ben her şeyi yazdım ve Gümrük'e gidecektim." });
      p.push({ q: "Telsizi yanından ayırma. Limanı değil, 6. kanaldan Gümrük Muhafaza'yı çağır. Orada güvenebileceğin tek kişi Yüzbaşı Nazmi'dir. Bu mektubu okuyorsan beni susturdular demektir. Kim yaptıysa, üniformasının altında yine aynı adamdır." });
      p.push("Mektubu katlarken adanın batısında, karanlıkta bir ışık görüyorsun. Uzun. Kısa. Uzun. Gemi değil bu. Gemiden önce gelen bir gözcü kayığı. Biri adaya soruyor: sahil temiz mi?");
      p.push("Cevap vermiyorsun. Daha erken. Ama mektubu nerede tutacağına şimdi karar vermelisin. Şevket'in aşağıda sana nasıl baktığını hatırlıyorsun. Bu gece kimin üstünü arayacağı belli olmaz.");
      return p;
    },
    choices: [
      { t: "Mektubu merceğin pirinç kasasının arkasına sakla", to: "b4", fx: (s) => { flag(s, "MEKTUP_SAKLI"); toast("Mektup kulede, güvende."); } },
      { t: "Mektubu üstünde taşı, lazım olabilir", to: "b4" }
    ]
  },
  b3: {
    act: 2, time: "22:15", wind: 10, baro: 733,
    title: "Uzun, kısa, uzun",
    enter: (s) => note(s, "Adanın batısında, denizde bir ışık: uzun, kısa, uzun. Biri adaya bir şey soruyor."),
    text: () => [
      "Ağırlığı zincirinden tepeye kadar çekip kilitliyorsun. Mercek yeniden ağır ağır dönmeye başlıyor.",
      "Pencereden aşağı bakarken adanın batısında, karanlıkta bir ışık görüyorsun. Uzun. Kısa. Uzun. Biraz bekleyip yeniden: uzun, kısa, uzun. Gemi değil bu, çok küçük. Bir kayık. Biri bu adaya bir şey soruyor.",
      "Lambanın önünde, ışığı kesmek için kullanılan kalın bir perde asılı. Elinin altında."
    ],
    choices: [
      { t: "Bir şey dene: perdeyi bir kez indirip kaldır", to: "b4", fx: (s) => { flag(s, "GARIP_CEVAP"); rel(s, "sevket", 1, "Aşağıda biri kulenin ışığının titrediğini gördü."); } },
      { t: "Hiçbir şeye dokunma, aşağı in", to: "b4" }
    ]
  },
  b4: {
    act: 2, time: "22:30", wind: 10, baro: 732,
    title: "Gece yarısına bir buçuk saat",
    text: (s) => {
      const p = [];
      if (has(s, "GARIP_CEVAP") && !has(s, "B4_SEEN")) p.push("Perdeyi indirip kaldırıyorsun. Denizdeki ışık bir an duraklıyor, sonra sönüyor ve bir daha yanmıyor. Aşağı indiğinde Şevket sana bakıyor: \"Işık titredi, bekçi. Bir sorun mu var?\" \"Rüzgar,\" diyorsun.");
      if (has(s, "KOD") && !has(s, "B4_SEEN")) p.push(has(s, "MEKTUP_SAKLI")
        ? "Mektubu merceğin pirinç kasasıyla duvar arasındaki aralığa sıkıştırıyorsun. Kuleye çıkmayan kimse bulamaz. Ama artık sen de yanında taşımıyorsun."
        : "Mektubu katlayıp gömleğinin içine, göğsüne yerleştiriyorsun. Merdivenden inerken kâğıdın hışırtısı her adımda kulağına geliyor. Şevket'in yanından geçerken bile.");
      if (has(s, "KORUNDU") && !has(s, "KORUNDU_SHOWN")) { p.push("Telsizin arka kapağını açıp çıkış lambasını söküyorsun. Küçük, sıcak bir cam tüp. Cebine koyuyorsun. Artık kimse bu telsizle konuşamaz. Sen bile, lamba yerine takılana kadar."); flag(s, "KORUNDU_SHOWN"); }
      flag(s, "B4_SEEN");
      p.push("Gece yarısına bir buçuk saat var. Herkesle konuşmaya vaktin yok. Her konuşma zaman alıyor, ve biriyle baş başa kalmak için ötekileri birbirleriyle yalnız bırakman gerekiyor.");
      p.push("İki konuşmaya vaktin var. Kiminle başlayacaksın?");
      return p;
    },
    choices: [
      { t: "Telsizin lambasını sök ve cebine koy", to: "b4", if: (s) => has(s, "UYARILDI") && !has(s, "KORUNDU"), fx: (s) => flag(s, "KORUNDU") },
      { t: "Halil'le konuş", to: "b5" },
      { t: "Nermin'le konuş", to: "b6" },
      { t: "Şevket'le konuş", to: "b7" }
    ]
  },
  b8: {
    act: 2, time: "23:15", wind: 10, baro: 731,
    title: "Bir konuşmaya daha vakit var",
    text: (s) => {
      const p = [ outcomeText(s) ];
      if (has(s, "KORUNDU") && !has(s, "KORUNDU_SHOWN")) { p.push("Konuşmadan dönerken telsizin arka kapağını açıp çıkış lambasını söküyorsun. Küçük, sıcak bir cam tüp. Cebine koyuyorsun. Artık kimse bu telsizle konuşamaz. Sen bile, lamba yerine takılana kadar."); flag(s, "KORUNDU_SHOWN"); }
      p.push("Saat on biri çeyrek geçiyor. Rüzgar dinmek bilmiyor. Bir konuşmaya daha vaktin var.");
      return p;
    },
    choices: [
      { t: "Telsizin lambasını sök ve cebine koy", to: "b8", if: (s) => has(s, "UYARILDI") && !has(s, "KORUNDU"), fx: (s) => flag(s, "KORUNDU") },
      { t: "Halil'le konuş", to: "b5", if: (s) => !s.talked.includes("halil") },
      { t: "Nermin'le konuş", to: "b6", if: (s) => !s.talked.includes("nermin") },
      { t: "Şevket'le konuş", to: "b7", if: (s) => !s.talked.includes("sevket") }
    ]
  },
  b5: {
    act: 2, time: (s) => s.talked.length > 1 ? "23:20" : "22:35", wind: 10, baro: 732,
    title: "Halil",
    enter: (s) => { s.talked.push("halil"); flag(s, "UYARILDI"); note(s, "Halil: «Ziya Bey'in tekne kaptanıyım. Rıza Usta düşmedi. Şevket'i telsizden uzak tut.»"); },
    text: (s) => {
      const p = [];
      if (s.via === "verdi") p.push("Şevket odun almak için dışarı çıktığında Halil'in yanına çömeliyorsun. Birkaç dakikan var.");
      else if (s.via === "sakla") p.push("Arka odaya, yemek götürme bahanesiyle giriyorsun. Halil karanlıkta, yatağın kenarında oturuyor.");
      else p.push("Halil'i, ağırlık zincirini yağlamana yardım etsin diye merdiven boşluğuna çağırıyorsun. Şevket arkanızdan bakıyor ama kalkmıyor.");
      p.push("Halil bu kez yalan söylemiyor. \"Ziya Bey'in, Mehtap'ın sahibinin tekne kaptanıyım. Sekiz yıldır. Mehtap'ı bu kayaların arasından ben geçirirdim. İki gün önce bıraktım. Teknemi de kendim batırdım, ölü sansınlar diye.\"");
      p.push("\"Neden bıraktın?\" \"Çünkü iki ay önce, burada, bu iskelede bir şey gördüm.\" Susuyor. \"Rıza Usta düşmedi.\"");
      p.push("Sonra sesini daha da alçaltıyor. \"Şevket'i telsizden uzak tut. Bu gece Ziya'ya haber verecek olan o.\"");
      return p;
    },
    choices: [
      { t: "Rıza'nın mektubunu ona göster", to: afterTalk, if: (s) => has(s, "MEKTUP") && !has(s, "MEKTUP_SAKLI"), fx: (s) => { s.halilMektup = true; rel(s, "halil", 2, "Halil, ona güvendiğini gördü."); s.out = (s.r.halil >= 2) ? "h_r" : "h_n"; if (s.out === "h_r") { flag(s, "RIZA_GERCEK"); note(s, "Halil gördü: Rıza'yı Şevket öldürdü. Kürekle vurup suya itti."); } } },
      { t: "\"Rıza'yı kim öldürdü, Halil?\"", to: afterTalk, fx: (s) => { s.out = (s.r.halil >= 2) ? "h_r" : "h_n"; if (s.out === "h_r") { flag(s, "RIZA_GERCEK"); note(s, "Halil gördü: Rıza'yı Şevket öldürdü. Kürekle vurup suya itti."); } } }
    ]
  },
  b6: {
    act: 2, time: (s) => s.talked.length > 1 ? "23:20" : "22:35", wind: 10, baro: 732,
    title: "Nermin",
    enter: (s) => { s.talked.push("nermin"); note(s, "Nermin, Kaptan Ziya'nın karısı. Mehtap, Ziya'nın gemisi. Nermin gece yarısı ışığın söndürülmesini istiyor."); },
    text: () => [
      "Nermin'i kahve bahanesiyle mutfağa çağırıyorsun. Can'ı bir battaniyeye sarıp sobanın yanına bırakıyor, ama mutfak kapısını aralık tutuyor ki oğlunu görebilsin.",
      "\"Kocamın adı Ziya,\" diyor sonunda. \"Kaptan Ziya. Mehtap onun gemisi. Gece yarısı bu adanın önünden geçecek olan o gemi, benim için geliyor.\"",
      "Çantayı gösteriyor. \"İçinde Ziya'nın hesap defteri var, bir de biraz para. Benim ve Can'ın yeni hayatı. Ziya beni bu gece burada bulursa oğlumu alır, beni de bir daha kimse görmez.\"",
      "Gözlerini sana dikiyor. \"Gece yarısı ışığı söndür. Işık yoksa Mehtap bu kayaların arasından geçemez, geri döner. Bir gece kazanırsam Midilli'ye geçerim. Sadece bir gece.\""
    ],
    choices: [
      { t: "\"Defteri bana ver. Benim yanımda daha güvende.\"", to: afterTalk, fx: (s) => {
        if ((s.r.nermin || 0) >= 1 || (s.r.can || 0) >= 1) { s.out = "n_ver"; flag(s, "DEFTER"); toast("Ziya'nın defteri artık sende."); note(s, "Ziya'nın defterinde her ay aynı satır: «Ş. · Akça Ada · 500.»"); }
        else { s.out = "n_red"; rel(s, "nermin", -1, "Nermin çantasını sana vermedi."); }
      } },
      { t: "\"Işığı söndürürsem gemidekiler ölebilir.\"", to: afterTalk, fx: (s) => { s.out = "n_mur"; flag(s, "MURETTEBAT"); note(s, "Mehtap'ta dokuz kişi var. Aşçı Remzi'nin on altı yaşındaki oğlu da gemide."); } }
    ]
  },
  b7: {
    act: 2, time: (s) => s.talked.length > 1 ? "23:20" : "22:35", wind: 10, baro: 732,
    title: "Şevket",
    enter: (s) => { s.talked.push("sevket"); note(s, "Şevket'in teklifi: Nermin'in çantasını ona getirirsen «Ziya Bey seni unutmaz»."); },
    text: () => [
      "Sobanın başına, Şevket'in yanına oturuyorsun. Tabakasından sana bir sigara uzatıyor. Almasan da gülümsüyor.",
      "\"Halil'i iki aydır arıyorum,\" diyor. \"Rıza Usta'yı o öldürdü. Kaçakçıydı, Rıza onu yakalamıştı.\" Başıyla mutfağı gösteriyor. \"O kadına gelince: kocası Ziya Bey namuslu bir armatördür. Kadın evden parasını çalıp kaçmış, çocuğu da yanına almış. Kanun önünde bu kaçırmadır.\"",
      "Sesini alçaltıyor. \"Sabah motorla hepsini Ayvalık'a götüreceğim. Sen ışığını yak, gerisine karışma. Ama o çantayı bana getirirsen Ziya Bey seni unutmaz. Bekçi maaşıyla bu adada kaç kış geçirirsin, hiç düşündün mü?\""
    ],
    choices: [
      { t: "Kabul et: çantayı ona getireceksin", to: "e_teslim", dark: true },
      { t: "\"Fırtınada denizden geldin. Çizmelerin neden kuru?\"", to: afterTalk, if: (s) => has(s, "BOT_KURU"), fx: (s) => { s.out = "s_cizme"; rel(s, "sevket", 2, "Şevket artık seni bir tehdit olarak görüyor."); note(s, "Şevket öğleden beri adadaymış, Rıza'nın eski balıkçı kulübesinde beklemiş."); } },
      { t: "\"Rıza Usta'yı iyi tanır mıydın?\"", to: afterTalk, if: (s) => !has(s, "BOT_KURU"), fx: (s) => { s.out = "s_riza"; note(s, "Şevket önce Rıza'yı Halil'in öldürdüğünü söyledi, sonra «Denize düşeceği belliydi» dedi."); } },
      { t: "\"Düşünürüm.\"", to: afterTalk, fx: (s) => { s.out = "s_dus"; rel(s, "sevket", -1); } }
    ]
  },
  e_teslim: {
    act: 2, time: "23:40", wind: 10, baro: 731,
    end: { id: "teslim", kind: "Erken son" },
    title: "Teslim",
    text: () => [
      "\"Anlaştık,\" diyorsun. Şevket sigarasını sobaya atıp elini omzuna koyuyor.",
      "Nermin mutfakta, başını duvara yaslayıp uyuklarken çantayı omzundan kaydırıp alıyorsun. Hafif geliyor. Şevket'e veriyorsun. İçine bakmıyor bile.",
      "Gece yarısı Mehtap batı koyuna yanaşıyor. Kumsala iri bir adam iniyor. Kim olduğunu, Nermin'in çığlığından anlıyorsun."
    ],
    sabah: "Mehtap şafakta koydan ayrılıyor. Güvertede, korkuluğa yapışmış bir kadın ve küçük bir oğlan var. Fener, sen kurmaya devam ettikçe dönmeye devam ediyor.",
    akibet: (s) => [
      ["Sen", "Ay sonunda Ayvalık'taki adresine kalın bir zarf geldi. İçinde para ve tek bir satır vardı: «Fener hep yansın.»"],
      ["Halil", "Şevket onu motoruna bindirdi. Ayvalık'a hiç varmadılar. Kayıtlara \"firari, kaçarken denize atladı\" diye geçti."],
      ["Nermin", "Ziya onu İzmir'deki köşke kapattı. Onu bir daha sokakta gören olmadı."],
      ["Can", "On yıl sonra babasının gemisinde ikinci kaptan oldu."],
      ["Rıza Usta", has(s, "MEKTUP_SAKLI") ? "Mektubu merceğin arkasında kaldı. Onu bir daha hiç açmadın." : has(s, "MEKTUP") ? "Mektubu cebinde kaldı. Onu bir daha hiç açmadın." : "Sandığın dibindeki mektubu kimse bulmadı."]
    ],
    yil: "Şevket başçavuş oldu. Her ay fenere uğruyor, senin kahveni içiyor ve gitmeden önce masaya bir zarf bırakıyor."
  },
  act2_end: {
    act: 2, time: "00:00", wind: 11, baro: 729, img: (s) => s.talked.includes("nermin") ? null : "cizim", imgLabel: "Can'ın çizimi",
    actEnd: true, next: { t: "3. Perde'ye geç", to: "c1" },
    title: "Gece yarısı",
    enter: (s) => {
      if (!s.talked.includes("sevket") && !has(s, "KORUNDU")) { flag(s, "TELSIZ_BOZUK"); note(s, "Telsizin lambalarından biri sökülmüş. Biri telsizi susturdu."); }
    },
    text: (s) => {
      const p = [ outcomeText(s) ];
      if (!s.talked.includes("halil")) p.push(s.via === "verdi"
        ? "Halil'le hiç baş başa kalamadın. Yanından geçerken kelepçesini şıngırdatıp fısıldıyor: \"Şevket'i telsize yaklaştırma.\" Çok mu geç, bilmiyorsun."
        : "Halil'le hiç konuşamadın. Yanından geçerken yalnızca fısıldıyor: \"Şevket'i telsize yaklaştırma.\" Çok mu geç, bilmiyorsun.");
      if (!s.talked.includes("nermin")) p.push("Nermin'le konuşmaya vaktin kalmadı. Can yanına gelip avucuna buruşmuş bir kağıt bırakıyor: bir gemi resmi, üstünde kocaman bir çarpı. \"Annem bunu çizdi,\" diyor. \"Sonra ağladı.\"");
      if (!s.talked.includes("sevket")) p.push("Şevket'le hiç konuşmadın. Bütün bu süre boyunca sobanın değil, telsizin yanında oturdu. Şimdi kalkıp ellerini pantolonuna siliyor. \"Eski telsizmiş bu, bekçi.\"");
      p.push("Saat on iki. Rüzgar on bir bofor. Fırtına zirvesinde.");
      if (has(s, "TELSIZ_BOZUK")) {
        p.push("Telsizi açıyorsun. Ses yok, cızırtı bile yok. Arka kapağı çekince görüyorsun: lambalardan biri yerinde değil. Biri telsizi susturmuş. Artık ne limanı ne Gümrük'ü çağırabilirsin.");
        p.push("Ama pencereden görüyorsun: karanlıkta, kayaların ötesinde, bir geminin ışıkları yaklaşıyor.");
      } else {
        if (has(s, "KORUNDU")) p.push("Cebindeki lambayı yerine takıyorsun. Telsiz ısınıp cızırdamaya başlıyor.");
        p.push("Telsizden kalın, sakin bir ses geliyor: «Akça Ada Feneri, burası Mehtap. Koya yanaşıyoruz. Işığınız yanık kalsın.» Nermin'in yüzündeki ifade, bunun kimin sesi olduğunu söylüyor.");
      }
      p.push("Nermin önüne geçiyor. \"Söndür o ışığı. Lütfen. Oğlum için.\" Şevket ayağa kalkıyor, eli tabancasında. \"Işık yanık kalacak, bekçi. Bu senin görevin.\"");
      p.push(s.via === "verdi" ? "Kelepçesini sarsan Halil bağırıyor: \"İkisini de dinleme!\"" : "Halil kapı eşiğinde, sesi alçak ama net: \"İkisini de dinleme.\"");
      if (has(s, "KOD")) p.push((has(s, "MEKTUP_SAKLI") ? "Yukarıda, merceğin arkasında bıraktığın mektubu düşünüyorsun." : "Cebindeki mektubu düşünüyorsun.") + " Söndürmek ya da yakmak dışında bir yol daha var: perde.");
      p.push("Kuleye çıkan merdivenin dibindesin. Yukarıda lamba dönüyor.");
      return p;
    }
  }
};
Object.assign(SC, ACT2); // kitapta: Object.assign(S, ACT2) — burada sahne nesnesinin adı SC

  /* ---- kitaptan birebir: 3. Perde (decideDon, donOpener, halilFree, ACT3: c1 … e_kacis) ---- */
/* ================= 3. PERDE: FIRTINANIN ZİRVESİ ================= */
function decideDon(s) {
  if (!has(s, "GUMRUK")) return "e_suclu";
  if (has(s, "DEFTER") && (has(s, "RIZA_GERCEK") || has(s, "MEKTUP"))) return "e_safak";
  return "e_bedel";
}
function donOpener(s) {
  if (s.line === "riza") {
    const parts = ["Rıza'yı sen öldürdün."];
    if (has(s, "RIZA_GERCEK")) parts.push("Halil gördü. Kürekle vurdun, sonra suya ittin.");
    if (has(s, "DEFTER")) parts.push("Ziya'nın defterinde adın var. Her ay beş yüz.");
    if (has(s, "MEKTUP")) parts.push("Rıza da yazmış, üniformalı adamı.");
    return "\"" + parts.join(" ") + "\"";
  }
  if (s.line === "mektup") {
    const parts = ["Rıza'yı sen öldürdün."];
    if (has(s, "RIZA_GERCEK")) parts.push("Halil gördü.");
    if (has(s, "DEFTER")) parts.push("Ziya'nın defterinde de adın var.");
    return "Merceğin pirinç kasasının arkasına uzanıp katlanmış kâğıdı çıkarıyorsun. Şevket'in gözleri kâğıda kilitleniyor. Bütün gece aradığı şey, bir adım ötesindeymiş. Lambanın ışığında okuyorsun: «Kim yaptıysa, üniformasının altında yine aynı adamdır.» Sonra başını kaldırıyorsun. \"" + parts.join(" ") + "\"";
  }
  if (s.line === "gumruk") return "\"Gümrük yolda, çavuş,\" diyorsun. \"Yüzbaşı Nazmi'yle konuştum. Bitti.\"";
  return "Hiçbir şey söylemiyorsun. Gözlerini ondan ayırmıyorsun. Mercek dönüyor, ışık ikinizin yüzünden geçip gidiyor.";
}
function halilFree(s) { return s.via !== "verdi"; }

const ACT3 = {
  c1: {
    act: 3, time: "00:05", wind: 11, baro: 728,
    title: "Şevket kulede",
    text: (s) => {
      const p = [ "Şevket seni beklemiyor. \"Ben yukarıdayım, bekçi,\" diyor ve döner merdivene yöneliyor. \"O ışığa ben bakarım. Sen aşağıda kal, misafirlerine göz kulak ol.\" Ayak sesleri basamaklarda yükselip kayboluyor." ];
      if (!halilFree(s)) p.push("Halil hâlâ sobanın borusuna kelepçeli. Anahtar Şevket'in yelek cebinde. Şevket'le birlikte yukarıda.");
      p.push("Lojmanda bir an sadece siz kalıyorsunuz: sen, Nermin, Can ve Halil. Kimse konuşmuyor. Herkes sana bakıyor.");
      if (!has(s, "TELSIZ_BOZUK") && has(s, "KANAL6")) p.push("Telsiz köşede, ısınmış, çalışıyor. Rıza'nın mektubundaki kanal aklında: 6.");
      else if (has(s, "TELSIZ_BOZUK")) p.push("Telsiz köşede, sessiz. Artık sadece bir kutu.");
      p.push("Nermin fısıldıyor: \"Kayık hâlâ koyda. Şimdi gidersek, o yukarıdayken...\"");
      p.push("Yukarıdan, lamba odasından Şevket'in sesi geliyor: \"Bekçi! Çık buraya. Gözcü kayığı yine soruyor.\"");
      return p;
    },
    choices: [
      { t: "Telsizi 6. kanala çevir, Gümrük Muhafaza'yı çağır", to: "c1g", if: (s) => has(s, "KANAL6") && !has(s, "TELSIZ_BOZUK") },
      { t: "Nermin ve Can'ı al, batı koyundaki kayığa koş", to: "e_kacis", dark: true },
      { t: "Şevket'in peşinden kuleye çık", to: "c2" }
    ]
  },
  c1g: {
    act: 3, time: "00:10", wind: 11, baro: 728, img: "telsiz", imgLabel: "Altıncı kanal",
    title: "Altıncı kanal",
    enter: (s) => { flag(s, "GUMRUK"); rel(s, "sevket", 1); note(s, "Yüzbaşı Nazmi: «Bir saat uzaktayız. Gemiyi adadan uzak tut. Kimse kahramanlık yapmasın.»"); },
    text: () => [
      "Kanalı 6'ya çeviriyorsun. Yukarıda Şevket'in ayak sesleri duyuluyor. Sesini alçaltıyorsun: \"Gümrük Muhafaza, burası Akça Ada Feneri. Yüzbaşı Nazmi'yi arıyorum.\"",
      "Cızırtı. Sonra yorgun, sert bir ses geliyor: \"Nazmi. Dinliyorum.\"",
      "Kısaca anlatıyorsun: Mehtap, Ziya, Rıza Usta. Uzun bir sessizlik oluyor. \"Rıza Usta'dan iki aydır haber bekliyorduk,\" diyor Nazmi. \"Motorla bir saat uzaktayız, bu havada belki daha fazla. Gemiyi adadan uzak tut. Kimse kahramanlık yapmasın.\"",
      "Bağlantı kesilirken yukarıdan Şevket sesleniyor: \"Bekçi! Kiminle konuşuyorsun?\""
    ],
    choices: [
      { t: "Kuleye çık", to: "c2" },
      { t: "Nermin ve Can'ı al, batı koyundaki kayığa koş", to: "e_kacis", dark: true }
    ]
  },
  c2: {
    act: 3, time: "00:15", wind: 11, baro: 727, img: "lamba", imgLabel: "Lamba odası",
    title: "Lamba odası",
    text: (s) => {
      const p = [ "Lamba odası, fırtınanın içinde asılı bir cam kafes gibi. Mercek ağır ağır dönüyor. Her dönüşte ışık köpüklü denizin üstünden geçip gidiyor." ];
      p.push(has(s, "GUMRUK")
        ? "Şevket camın önünde. \"Telsizde kiminle konuştun, bekçi?\" Cevap vermiyorsun. O da üstelemiyor. Ama tabancasını artık gevşek tutmuyor."
        : "Şevket camın önünde, tabancası elinde ama gevşek. Bir avcı gibi değil, bir bekçi gibi duruyor. Senin yerinde.");
      p.push("Denizde, adanın batısında, gözcü kayığının ışığı yanıp sönüyor: uzun, kısa, uzun. Onun ardında, karanlığın içinde daha büyük, daha yavaş ışıklar var: Mehtap.");
      p.push("Şevket perdeyi gösteriyor. \"Cevap ver. Üç kısa. Sahil temiz.\" Gülümsüyor. \"Rıza da bilirdi bunu. İnat etti.\"");
      if (!has(s, "KOD")) p.push("Şevket'in hangi işaretten bahsettiğini tam bilmiyorsun. Ama bu gece «temiz» kelimesinin ne anlama geldiğini çok iyi biliyorsun.");
      p.push("Bir elinin altında perdenin ipi var. Öbür elinin yanında lambanın yakıt vanası.");
      return p;
    },
    choices: [
      { t: "Dediğini yap: perdeyi üç kez kısa indir", to: "c_liman" },
      { t: "Vanayı kapat, lambayı söndür", to: "c_karanlik", dark: true },
      { t: "Perdeyi iki kez uzun indir: «Jandarma var, dön.»", to: "c_don", if: (s) => has(s, "KOD") }
    ]
  },
  c_don: {
    act: 3, time: "00:20", wind: 11, baro: 727,
    title: "İki uzun",
    text: (s) => [
      "Perdeyi indiriyorsun. Uzun. Kaldırıyorsun. Bir daha: uzun.",
      "Şevket'in yüzündeki gülümseme donup kalıyor. O da kodu biliyor. Denizde gözcü kayığının ışığı bir an duraklıyor, sonra sönüyor. Arkasında Mehtap'ın büyük ışıkları ağır ağır dönüyor, kayalardan uzaklaşıyor, açık denize çekiliyor.",
      "Şevket'in tabancası artık sana dönük. \"Ne yaptığını biliyor musun, bekçi?\" Sesi alçak. \"Rıza da tam burada durmuştu. Tam bu perdenin önünde.\"",
      ...(has(s, "MEKTUP_SAKLI") ? ["Göz ucuyla merceğin pirinç kasasına bakıyorsun. Rıza'nın mektubu bir adım ötende, Şevket'in burnunun dibinde duruyor. Haberi yok."] : [])
    ],
    choices: [
      { t: "Mektubu merceğin arkasından çıkar ve ona oku", to: decideDon, if: (s) => has(s, "MEKTUP_SAKLI"), fx: (s) => { s.line = "mektup"; } },
      { t: "Gerçeği yüzüne vur: \"Rıza'yı sen öldürdün.\"", to: decideDon, if: (s) => (has(s, "RIZA_GERCEK") || has(s, "DEFTER") || has(s, "MEKTUP")) && !has(s, "MEKTUP_SAKLI"), fx: (s) => { s.line = "riza"; } },
      { t: "\"Gümrük yolda, çavuş. Bitti.\"", to: decideDon, if: (s) => has(s, "GUMRUK"), fx: (s) => { s.line = "gumruk"; } },
      { t: "Hiçbir şey söyleme. Gözlerini ondan ayırma.", to: decideDon, fx: (s) => { s.line = "sessiz"; } }
    ]
  },
  c_liman: {
    act: 3, time: "00:55", wind: 10, baro: 728,
    title: "Temiz, yanaş",
    text: (s) => {
      const p = [
        "Perdeyi üç kez kısa indiriyorsun. Şevket başını sallıyor. \"Akıllı bekçi.\" Denizde gözcü kayığı cevap veriyor. Arkasında Mehtap'ın ışıkları koya doğru dönüyor.",
        "Saat bire doğru Mehtap batı koyuna yanaşıyor. Kumsalda fenerler, sandıklar, bağrışmalar. Sonra yokuşu tırmanan üç adam görünüyor. Önde yürüyen iri, sakin bir adam. Nermin'in pencereden bakıp geri çekilişinden, onun kim olduğunu anlıyorsun: Ziya."
      ];
      if (has(s, "GUMRUK")) p.push("Gümrük'ün motoru hâlâ ortalıkta yok.");
      p.push("Lojmana girmeden önce Nermin ile Can için bir karar vermek üzere belki iki dakikan var.");
      return p;
    },
    choices: [
      { t: "Onları kulenin, mercek odasının altındaki dolaba sakla", to: (s) => (s.r.sevket || 0) >= 2 ? "e_teslim2" : "e_liman", fx: (s) => { s.line = "sakla"; } },
      { t: "Onları Ziya'ya teslim et", to: "e_teslim2", dark: true, fx: (s) => { s.line = "ver"; } }
    ]
  },
  c_karanlik: {
    act: 3, time: "00:30", wind: 11, baro: 727,
    title: "Karanlık",
    text: (s) => {
      const p = [
        "Vanayı kapatıyorsun. Alev titriyor, küçülüyor, sönüyor. Mercek dönmeye devam ediyor ama artık taşıdığı bir ışık yok.",
        "Şevket üstüne atılıyor, cam kafesin içinde boğuşuyorsunuz. Seni korkuluğa itip vanayı yeniden açıyor, kibrit çakıyor. Ama gömlek soğumuş, alev tutmuyor. \"Ne yaptın sen!\"",
        "Denizde Mehtap'ın ışıkları kör bir hayvan gibi kayalara doğru yürüyor."
      ];
      if (has(s, "MURETTEBAT")) p.push("Aşçı Remzi'yi düşünüyorsun. Ve on altı yaşındaki oğlunu.");
      p.push("Saat yarımda kayalardan bir ses geliyor. Metalin taşa sürtünmesi. Sonra çığlıklar.");
      return p;
    },
    choices: [
      { t: "Halatı al, kayalara in", to: "e_karanlik", fx: (s) => flag(s, "KURTARMA") },
      { t: "Kulede kal. Olan oldu.", to: "e_karanlik" }
    ]
  },

  /* ----------- SONLAR ----------- */
  e_safak: {
    act: 3, time: "05:50", wind: 5, baro: 741, img: "safak", imgLabel: "Şafak",
    end: { id: "safak", kind: "En iyi son" },
    title: "Şafak Işığı",
    text: (s) => [
      donOpener(s),
      s.line === "sessiz" ? "Şevket'in gözleri, cebinden taşan deri defterin köşesine kayıyor. Sonra aşağıdan Halil'in sesi yükseliyor: \"Gördüm seni, Şevket! İskelede! Mahkemede de söyleyeceğim!\"" : "Aşağıdan Halil'in sesi yükseliyor: \"Gördüm seni, Şevket! İskelede! Mahkemede de söyleyeceğim!\"",
      "Şevket'in tabancası bir an titriyor. Bir cinayetin üstüne ikincisini koymanın hesabını yapıyor, görüyorsun. Sonra tabancayı indiriyor ve merdivenlere koşuyor. Aşağıda kapı çarpıyor. Fırtınanın içinde koya doğru koşan bir karaltı."
    ],
    sabah: "Şafakta Gümrük Muhafaza'nın gri motoru koya giriyor. Yüzbaşı Nazmi'nin adamları Mehtap'ı Ayvalık açıklarında durdurmuş. Ambarda kırk sandık kaçak sigara ve Kaptan Ziya var. Şevket'in motoru fırtınada adadan uzaklaşamamış. Onu kayalıkta, sırılsıklam ve tek başına buluyorlar.",
    akibet: (s) => [
      ["Sen", (s.line === "mektup" ? "Rıza'nın mektubunu Yüzbaşı Nazmi'ye kendi elinle verdin. " : has(s, "MEKTUP_SAKLI") ? "Sabah kuleye çıkıp Rıza'nın mektubunu merceğin arkasından aldın ve Yüzbaşı Nazmi'ye kendi elinle verdin. " : "") + "Feneri bırakmadın. Rıza'nın kayıt defterine kendi elinle bir satır ekledin: «Rıza Usta, görevi başında öldürüldü.»"],
      ["Halil", "Mahkemede tanıklık etti. Kaçakçılıktan iki yıl yattı. Çıktığında ilk işi adaya gelip Rıza Usta'ya bir mezar taşı dikmek oldu."],
      ["Nermin ve Can", "Defter bütün şebekeyi çökertti. Nermin ile Can İzmir'de, Karşıyaka'da küçük bir evde yeni bir hayata başladı."],
      ["Şevket", "Rıza Usta'yı öldürmekten ağır hapis cezası aldı."],
      ["Ziya", "Defterdeki her isimle birlikte yargılandı."],
      ["Rıza Usta", "Cesedi hiç bulunmadı. Ama adı temize çıktı."]
    ],
    yil: "Her yıl ekimin o gecesi Can'dan bir kartpostal geliyor. Üstünde hep aynı resim var: bir fener, yanında çocuk eliyle yazılmış tek bir kelime. «Teşekkürler.»"
  },
  e_bedel: {
    act: 3, time: "05:50", wind: 5, baro: 741,
    end: { id: "bedel", kind: "Son" },
    title: "Bedel",
    text: (s) => [
      donOpener(s),
      "\"Kanıtın yok, bekçi,\" diyor Şevket. \"Sabah benim sözüm geçer.\" Merdivenleri koşarak iniyor. Aşağıdan Nermin'in çığlığı geliyor.",
      "Peşinden iniyorsun. Şevket bir kolunu Can'ın boğazına dolamış, tabancası çocuğun şakağında, kapıya doğru geri geri gidiyor. " + (halilFree(s) ? "Halil üstüne atılıyor." : "Halil sobanın borusunu yerinden söküp, kelepçesiyle birlikte üstüne atılıyor.") + " Silah sesi. Can annesine koşuyor. Halil yere yığılıyor. Şevket fırtınanın içinde kayboluyor.",
      "Halil'in başını dizine alıyorsun. \"Rıza'yı Şevket öldürdü,\" diyor, Nermin'in de duyacağı kadar yüksek sesle. \"Ben gördüm. Yaz bunu, bekçi. Deftere yaz.\" Sonra susuyor."
    ],
    sabah: "Şafakta Gümrük Muhafaza'nın motoru koya giriyor. Mehtap'ı açıkta durdurmuşlar. Şevket'in motoru fırtınada adadan çıkamamış. Onu kayalıkta buluyorlar. Tabancası hâlâ elinde, şarjörü boş.",
    akibet: (s) => [
      ["Halil", "Onu adanın tepesine gömdün. Mezar taşına yalnızca adını yazdın: Halil."],
      ["Şevket", "Halil'in son sözleri, senin ve Nermin'in tanıklığıyla iki cinayetten yargılandı."],
      ["Nermin ve Can", "Kurtuldular. Ama Can o geceden sonra yıllarca karanlıkta uyuyamadı."],
      ["Ziya", has(s, "DEFTER") ? "Defterle birlikte bütün şebeke çöktü. Ziya uzun yıllar hapiste kaldı." : "Defter olmadan ancak kaçakçılıktan yargılanabildi. Üç yıl sonra serbestti."],
      ["Sen", "Fenerde kaldın. Kayıt defterine, Halil'in istediği gibi, o geceyi satır satır yazdın."]
    ],
    yil: "Ayvalık kahvelerinde artık başka bir şey fısıldanıyor: Akça Ada'da bir kaçakçı, bir çocuğu kurtarmak için öldü."
  },
  e_suclu: {
    act: 3, time: "05:50", wind: 5, baro: 741,
    end: { id: "suclu", kind: "Son" },
    title: "Suçlu",
    text: (s) => {
      const p = [ donOpener(s) ];
      p.push("Şevket gülüyor. Kısa, yorgun bir gülüş. \"Gemiyi geri çevirdin. Peki şimdi ne olacak? Kimse gelmiyor, bekçi." + (has(s, "TELSIZ_BOZUK") ? " Telsizin bile sustu." : "") + " Sabah olduğunda kimin sözü geçer, sence? Bir bekçinin mi, bir jandarma çavuşunun mu?\"");
      p.push("Kelepçenin soğukluğunu bileğinde hissediyorsun. Seni lamba odasının demir korkuluğuna bağlıyor.");
      if (has(s, "MEKTUP") && !has(s, "MEKTUP_SAKLI")) p.push("Ceplerini arıyor. Rıza'nın mektubunu buluyor, okumadan lambanın alevine tutuyor." + (has(s, "DEFTER") ? " Sonra defteri de." : ""));
      else if (has(s, "DEFTER")) p.push("Ceplerini arıyor. Ziya'nın defterini buluyor, sayfalarını tek tek koparıp lambanın alevine tutuyor.");
      return p;
    },
    sabah: "Şafakta Şevket'in motoru seni ve Halil'i Ayvalık'a götürüyor. Şevket'in tutanağında şöyle yazıyor: «Fener bekçisi, kaçakçılarla iş birliği yaparak gemilere yanlış işaret vermiş ve firari Halil'i saklamıştır.»",
    akibet: (s) => [
      ["Sen", "Kaçakçılığa yardım ve görevi kötüye kullanmaktan yargılandın. Avukatın, bir jandarma çavuşunun tutanağı karşısında hiçbir şey yapamadı." + (has(s, "MEKTUP_SAKLI") ? " Ama mektup hâlâ kulede, merceğin pirinç kasasının arkasında. Bir gün biri onu bulacak." : "")],
      ["Halil", "Ayvalık'a hiç varmadı. Tutanağa \"firari, kaçarken denize düştü\" diye geçti."],
      ["Nermin ve Can", "Mehtap geri döndüğü için o gece kurtuldular. Bir hafta sonra Midilli'ye geçtiler."],
      ["Şevket", "Tutanağı için takdirname aldı."],
      ["Rıza Usta", "Ölümü, kayıtlarda yine bir kaza."]
    ],
    yil: "Cezaevi penceresinden deniz görünmüyor. Ama her gece saat on ikide gözlerini kapatınca, bir ışığın döndüğünü görüyorsun."
  },
  e_liman: {
    act: 3, time: "05:50", wind: 5, baro: 741,
    end: { id: "liman", kind: "Son" },
    title: "Sessiz Liman",
    text: () => [
      "Nermin ile Can'ı mercek odasının altındaki dar dolaba sokuyorsun. Can'ın elini sıkıp kapağı kapatıyorsun.",
      "Ziya lojmanı adım adım arıyor. Şevket de ona eşlik ediyor, ama kuleye çıkan merdivene bir kez bile bakmıyor. Ziya sonunda sobanın başına oturup senin kahveni içiyor. \"Karım buraya gelirse,\" diyor, \"bana haber verirsin, değil mi bekçi?\" Başını sallıyorsun.",
      "Giderken Şevket, Halil'i kolundan tutup yokuştan aşağı götürüyor."
    ],
    sabah: (s) => "Mehtap şafaktan önce yükünü boşaltıp gidiyor. Kumsalda sadece sandık izleri kalıyor." + (has(s, "GUMRUK") ? " Gümrük'ün motoru güneş doğduktan sonra koya giriyor. Yüzbaşı Nazmi boş kumsala, sonra sana uzun uzun bakıyor. Hiçbir şey sormuyor." : ""),
    akibet: (s) => [
      ["Nermin ve Can", "Fırtına dinince kayıklarıyla Midilli'ye geçtiler. Onları bu sularda bir daha gören olmadı."],
      ["Halil", "Şevket onu motoruna bindirdi. İki gün sonra kayıtlara \"firari, kaçarken denize düştü\" diye geçti."],
      ["Şevket", "Ay sonunda fenere uğrayıp masana kalın bir zarf bıraktı. Geri çevirmedin."],
      ["Sen", "Fenerde kaldın. Mehtap her ay uğramaya devam etti. Sen de her seferinde perdeyi üç kez indirdin."],
      ["Rıza Usta", has(s, "MEKTUP_SAKLI") ? "Bir gece kuleye çıkıp mektubunu merceğin arkasından aldın ve sobada yaktın." : has(s, "MEKTUP") ? "Mektubunu bir gece sobada yaktın." : "Mektubu, sandığın dibinde kaldı."]
    ],
    yil: "Nermin ile Can'ı kurtardın. Ama Akça Ada Feneri artık Ziya'nın feneri."
  },
  e_teslim2: {
    act: 3, time: "05:50", wind: 5, baro: 741,
    end: { id: "teslim", kind: "Son" },
    title: "Teslim",
    text: (s) => s.line === "ver" ? [
      "Kapıyı Ziya'ya sen açıyorsun. Mutfağı gösteriyorsun. Nermin sana bakmıyor bile. Can'ı kucağına alıp kendisi çıkıyor.",
      "Ziya cebinden bir tomar para çıkarıp masaya bırakıyor. \"Akıllı bekçi,\" diyor. Şevket'in az önce kulede söylediği sözün aynısı."
    ] : [
      "Nermin ile Can'ı mercek odasının altındaki dar dolaba sokuyorsun.",
      "Ziya lojmanı adım adım arıyor. Bir süre sonra Şevket, sana bakmadan, başıyla kuleyi gösteriyor. Merdivenleri çıkan ayak seslerini, sonra dolabın kapağını, sonra Can'ın ağlamasını duyuyorsun.",
      "Ziya inerken yanında durup omzuna dokunuyor. \"Bir dahaki sefere,\" diyor, \"daha iyi bir yer bul.\""
    ],
    sabah: "Mehtap şafakta koydan ayrılıyor. Güvertede, korkuluğa yapışmış bir kadın ve küçük bir oğlan var.",
    akibet: (s) => [
      ["Nermin", "Ziya onu İzmir'deki köşke kapattı. Onu bir daha sokakta gören olmadı."],
      ["Can", "On yıl sonra babasının gemisinde ikinci kaptan oldu."],
      ["Halil", "Şevket onu motoruna bindirdi. Ayvalık'a hiç varmadılar."],
      ["Sen", s.line === "ver" ? "Ziya'nın parasıyla Ayvalık'ta bir ev aldın. Hiç içinde uyuyamadın." : "Fenerde kaldın. Şevket her ay uğruyor, ikiniz de o geceden hiç bahsetmiyorsunuz."],
      ["Rıza Usta", "Ölümü, kayıtlarda bir kaza olarak kaldı."]
    ],
    yil: "Mehtap her ay uğramaya devam ediyor. Işık her seferinde yanık."
  },
  e_karanlik: {
    act: 3, time: "05:50", wind: 5, baro: 741,
    end: { id: "karanlik", kind: "Son" },
    title: "Karanlık Deniz",
    text: (s) => has(s, "KURTARMA") ? [
      "Halatı omzuna atıp merdivenlerden iniyorsun. " + (halilFree(s) && (s.r.halil || 0) >= 1 ? "Halil peşinden geliyor, yaralı koluna rağmen." : "Arkandan kimse gelmiyor."),
      "Kayalarda, köpüğün içinde bir el görüyorsun. Halatı atıyorsun. Tutunuyor. Var gücünle çekiyorsun. Elinin ucunda on altı yaşlarında, titreyen bir çocuk var."
    ] : [
      "Kulede kalıyorsun. Şevket yanından geçip merdivenlerden iniyor, sana bakmadan.",
      "Kayalardan gelen sesler bir süre devam ediyor. Sonra sadece fırtına kalıyor."
    ],
    sabah: (s) => "Fırtına dinince Mehtap'ın enkazı Akça Ada'nın batı kayalıklarında yatıyor. Gemideki dokuz kişiden " + (has(s, "KURTARMA") ? "dördü" : "beşi") + " ölmüş. Kaptan Ziya da.",
    akibet: (s) => {
      const a = [
        ["Nermin ve Can", "Özgür kaldılar. Nermin, Ziya'nın cenazesine gitmedi. Bir hafta sonra Midilli'ye geçtiler."],
        ["Sen", "Soruşturma \"fener bekçisinin ihmali\" dedi. Görevden alındın, yargılandın. Şevket olayı fırtınaya bağlayan bir rapor yazdı ve seni kurtardı. Neden kurtardığını biliyorsun: artık sen de susacaksın."],
        ["Halil", (s.r.halil || 0) >= 1 ? "Sabah, kayıkla adadan ayrıldı. Gitmeden önce elini sıktı ama tek kelime etmedi." : "Şafakta kayığı alıp gitti. Ne olduğunu hiç öğrenemedin."]
      ];
      if (has(s, "KURTARMA")) a.push(["Remzi'nin oğlu", "Halatına tutundu ve yaşadı. Babası yaşamadı."]);
      else if (has(s, "MURETTEBAT")) a.push(["Aşçı Remzi", "On altı yaşındaki oğluyla birlikte ölenlerin arasındaydı."]);
      return a;
    },
    yil: "Nermin'den bir daha haber almadın. Ama her fırtınalı gece kayalardan gelen o sesi yeniden duyuyorsun."
  },
  e_kacis: {
    act: 3, time: "05:50", wind: 6, baro: 740,
    end: { id: "kacis", kind: "Son" },
    title: "Kaçış",
    text: (s) => {
      const p = [ "Nermin'in elini tutuyorsun. Can'ı sırtına alıyorsun." ];
      if (!halilFree(s)) p.push("Halil kelepçesini şıngırdatıyor. Anahtar yukarıda, Şevket'te. \"Gidin,\" diyor. \"Gidin, bekçi.\"");
      else if ((s.r.halil || 0) >= 1) p.push("Halil kapıyı açıp önden çıkıyor. \"Koyu ben bilirim. Kayığı ben çekerim.\"");
      else p.push("Halil başını iki yana sallıyor. \"Benim hesabım burada.\" Sobanın başında kalıyor.");
      p.push("Yokuşu kayarak, düşerek iniyorsunuz. Kayık koyda, dalgaların arasında sallanıyor. Arkanızda fener, sen yanık bıraktığın için dönmeye devam ediyor. Ve senin ışığına bakarak Mehtap koya giriyor.");
      return p;
    },
    sabah: (s) => "Şafakta Midilli'nin kayalık kıyısına çıkıyorsunuz. Arkanızda, ufukta, Akça Ada Feneri hâlâ dönüyor." + (has(s, "GUMRUK") ? " O sabah Gümrük Muhafaza koya girip Mehtap'ı yük boşaltırken yakaladı. Şevket de oradaydı." : ""),
    akibet: (s) => [
      ["Nermin ve Can", "Midilli'den Atina'ya, oradan Marsilya'ya geçtiler. Ziya onları hiç bulamadı."],
      ["Sen", "Firari bekçi olarak arandın. On yıl boyunca Türkiye'ye dönemedin."],
      ["Halil", !halilFree(s) ? "Şevket sabah onu motoruna bindirdi. Ayvalık'a hiç varmadılar." : ((s.r.halil || 0) >= 1 ? "Sizinle geldi. Midilli'de bir balıkçı teknesinde iş buldu. Bu kez gerçekten balık tutuyor." : "Adada kaldı. Ona ne olduğunu hiç öğrenemedin.")],
      ["Rıza Usta", has(s, "MEKTUP") && !has(s, "MEKTUP_SAKLI") ? "Mektubu cebindeydi. Gerçek, seninle birlikte ülkeden çıktı." : "Gerçek, adada kaldı."]
    ],
    yil: (s) => has(s, "MEKTUP") && !has(s, "MEKTUP_SAKLI") ? "Rıza'nın mektubunu hâlâ saklıyorsun. Bir gün dönüp onu Yüzbaşı Nazmi'ye vereceksin. Belki." : "Bazı geceler Midilli'nin tepelerinden doğuya bakıyorsun. Her on saniyede bir, ufukta bir ışık dönüyor."
  }
};
Object.assign(SC, ACT3); // kitapta: Object.assign(S, ACT3) — burada sahne nesnesinin adı SC

  // Oyun anlarının ve kapanışın metinleri (eski sürümden birebir)
  var METIN = {
    kapak: [
      "Ekim 1962. Akça Ada Feneri'nin yeni bekçisisin. Eski bekçi Rıza Usta iki ay önce bir fırtına gecesi kayboldu ve Ayvalık'ta herkes onun düşmediğini fısıldıyor.",
      "Bu gece yine fırtına var. Gece yarısı bir gemi geçecek ve kapına üç yabancı gelecek. Her birinin bir sırrı var. Işığı yakmak da söndürmek de senin elinde."
    ],
    kural: "Denizde ne görürsen, önce yaz.",
    halatYonerge: "Halatı salla. İbre yeşile geldiğinde bırak.",
    halatTamam: "Halat omzuna düştü!",
    halatSuda: "Halat suya düştü. Topla, bir daha at.",
    dalgaYonerge: "Dalgaları say. Altısı birbirine benzer. Yedinci dalga kayayı dövüp geri çekilirken uzan.",
    dalgaUgultu: "Derin bir uğultu yükseliyor…",
    dalgaCekiliyor: "Dalga geri çekiliyor!",
    dalgaN: function (n) { return "Dalga " + n; },
    demoSon: "Demo burada bitiyor. Sırada lojmanın içi: Halil'in telsiz kararı, kapıyı çalan Nermin ile Can, Rıza'nın kilitli odası ve Çavuş Şevket.",
    // Kayıt defteri sayfası: a2'deki GEC paragrafının cümleleri
    defterSayfa: [
      "Defter kuralı Rıza'dan kalma: denizde ne görürsen önce yaz.",
      "Saati yazarken bir şey dikkatini çekiyor. Rıza'nın son haftasına ait üç sayfa yırtılmış. Son sağlam sayfanın kenarında küçücük harflerle bir not var:",
      { q: "Asıl kayıt sandıkta." }
    ]
  };

  F.Hikaye = {
    S: S, SC: SC, METIN: METIN, sifirla: sifirla, dinleyici: dinleyici,
    has: function (k) { return has(S, k); }, flag: function (k) { flag(S, k); },
    // sahneye giriş efekti (kitaptaki enter) ve seçim efekti
    gir: function (id) { var sc = SC[id]; if (sc && sc.enter) sc.enter(S); },
    sec: function (id, i) { var c = SC[id].choices[i]; if (c && c.fx) c.fx(S); return c; },
    metin: function (id) { return SC[id].text(S); },
    // 2. Perde: saat bir işlev olabilir (b5–b7: s.talked'e göre); seçimin hedefi bir işlev olabilir (afterTalk)
    zaman: function (id) { var tm = SC[id].time; return typeof tm === 'function' ? tm(S) : tm; },
    hedefi: function (c) { return c && (typeof c.to === 'function' ? c.to(S) : c.to); },
    secenekler: function (id) { return (SC[id].choices || []).map(function (c, i) { return { c: c, i: i }; }).filter(function (x) { return !x.c.if || x.c.if(S); }); },
    // 3. Perde: sonların sabah/akıbet/yıl alanları değer ya da işlev olabilir; kitabın yardımcıları
    deger: function (id, alan) { var v = SC[id] && SC[id][alan]; return typeof v === 'function' ? v(S) : v; },
    donOpener: function () { return donOpener(S); }, halilFree: function () { return halilFree(S); }, decideDon: function () { return decideDon(S); }
  };
})();
