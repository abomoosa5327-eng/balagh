/* البلاغ — التفاعل: نسخ، مشاركة، تصميم دعوي */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
  }

  var RTL_EARLY = ['ar', 'ur', 'fa', 'ps', 'ug', 'he', 'kmr', 'prs'];
  function langDir(l) { return RTL_EARLY.indexOf(l) >= 0 ? 'rtl' : 'ltr'; }
  /* اللغات بتتقرأ من قائمة اللغة في الهيدر (بتتبني من لغات الكتب) */
  var LANGS = (function () {
    var sel = document.getElementById('langSel');
    if (sel && sel.options && sel.options.length) return Array.prototype.map.call(sel.options, function (o) { return o.value; });
    return ['ar', 'en', 'es'];
  })();
  var LANG_DIR = {};
  LANGS.forEach(function (l) { LANG_DIR[l] = langDir(l); });
  var COPY_KEY = 'albalagh.copylang';
  function loadCopyLang() {
    var v = null;
    try { v = localStorage.getItem(COPY_KEY); } catch (e) {}
    return (v && /^[a-z]{2,3}$/.test(v)) ? v : null;
  }
  function saveCopyLang(l) {
    try { localStorage.setItem(COPY_KEY, l); } catch (e) {}
  }
  /* لغة النسخ الحالية: من القائمة الظاهرة، وإلا من التخزين */
  function copyLangNow() {
    var s = document.getElementById('copyLangSel2') || document.getElementById('copyLangSel');
    if (s && s.value) return s.value;
    return loadCopyLang() || 'ar';
  }
  var I18N = (typeof window !== 'undefined' && window.I18N) || {};
  /* نصوص الواجهة كلها من i18n.js: مفتاح النص الإنجليزي أو مفتاح @ */
  function t(key, vars) {
    var l = currentLang();
    var v = (I18N[l] && I18N[l][key]) || (I18N.en && I18N.en[key]) || (I18N.ar && I18N.ar[key]) || '';
    if (vars) for (var k in vars) v = v.split('%' + k).join(vars[k]);
    return v;
  }
  function msg(k) { return t('@' + k); }
  function currentLang() {
    var l = document.documentElement.getAttribute('data-lang');
    return LANGS.indexOf(l) >= 0 ? l : 'ar';
  }

  var CJK_FONT = { ko: 'Noto Sans KR', ja: 'Noto Sans JP', zh: 'Noto Sans SC' };
  function ensureScriptFont(l) {
    var fam = CJK_FONT[l];
    if (!fam) return;
    var id = 'font-' + l;
    if (!document.getElementById(id)) {
      var link = document.createElement('link');
      link.id = id; link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=' + fam.replace(/ /g, '+') + ':wght@400;700&display=swap';
      document.head.appendChild(link);
    }
    document.documentElement.setAttribute('data-cjk', l);
  }
  function setLang(l) {
    if (LANGS.indexOf(l) < 0) l = 'ar';
    var root = document.documentElement;
    root.setAttribute('data-lang', l);
    root.setAttribute('lang', l);
    root.setAttribute('dir', LANG_DIR[l]);
    ensureScriptFont(l);
    $$('.loc').forEach(function (el) {
      if (el.classList.contains('ploc')) return;
      el.hidden = el.getAttribute('data-lang') !== l;
    });
    $$('.book-card[data-has]').forEach(function (c) {
      c.hidden = (' ' + c.getAttribute('data-has') + ' ').indexOf(' ' + l + ' ') < 0;
    });
    var cls = $('#copyLangSel');
    if (cls) cls.value = loadCopyLang() || l;
    var t = root.getAttribute('data-title-' + l);
    if (t) document.title = t;
    var sel = $('#langSel');
    if (sel) sel.value = l;
    $$('[data-ph-' + l + ']').forEach(function (el) { el.placeholder = el.getAttribute('data-ph-' + l); });
    $$('[data-lbl-' + l + ']').forEach(function (el) {
      var v = el.getAttribute('data-lbl-' + l);
      el.title = v;
      el.setAttribute('aria-label', v);
    });
    $$('[data-tt-' + l + ']').forEach(function (el) {
      var v = el.getAttribute('data-tt-' + l);
      el.title = v;
      if (el.tagName === 'LABEL') { var sc = el.querySelector('select'); if (sc) sc.setAttribute('aria-label', v); }
    });
    try { localStorage.setItem('albalagh.lang', l); } catch (e) {}
    /* أسماء خيارات مصمم الكارت تتبع لغة الواجهة */
    if (typeof buildCardPills === 'function') buildCardPills();
  }

  var partLang = 'ar';
  function setPartLang(l) {
    var sel = document.getElementById('partLangSel');
    var avail = sel ? Array.prototype.map.call(sel.options, function (o) { return o.value; }) : LANGS;
    if (avail.indexOf(l) < 0) l = 'ar';
    partLang = l;
    $$('.ploc').forEach(function (el) { el.hidden = el.getAttribute('data-lang') !== l; });
    var sel = $('#partLangSel');
    if (sel) sel.value = l;
  }

  /* نص العنصر: من البيانات النضيفة (partsData) — مش من الـDOM عشان أزرار النسخ ما تدخلش في النص */
  function partsDataFor(lang) {
    var el = document.getElementById('partsData');
    if (!el) return null;
    var d = null;
    try { d = JSON.parse(el.textContent); } catch (e) { d = null; }
    if (!d) return null;
    return d[lang] || d.ar || null;
  }
  function partText(lang) {
    var l = lang || partLang || 'ar';
    var arr = partsDataFor(l);
    if (arr && arr.length) return arr.join('\n\n');
    var body = $('#partBody .body:not([hidden])') || $('#partBody');
    if (!body) return '';
    var out = [];
    Array.prototype.forEach.call(body.querySelectorAll('p, h2, h3'), function (el) {
      var t = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (t) out.push(t);
    });
    return out.join('\n\n');
  }

  function partTitle() {
    var el = $('.part-head h1 .ploc:not([hidden])') || $('.part-head h1');
    return el ? (el.textContent || '').trim() : '';
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error('copy failed'));
    });
  }

  /* =========================================================
     بطاقة الدعوة: خلفيات + زخارف + فواصل + خطوط
     ========================================================= */
  var CW = 1080, CH = 1350;

  /* أوزان الخطوط: عنوان / نص */
  var FONT_META = {
    'Lalezar': { t: 400, b: 400 },
    'Tajawal': { t: 700, b: 500 },
    'Amiri': { t: 700, b: 400 },
    'Aref Ruqaa': { t: 700, b: 400 },
    'Reem Kufi': { t: 700, b: 400 },
    'El Messiri': { t: 700, b: 400 },
    'Cairo': { t: 700, b: 400 },
    'Almarai': { t: 700, b: 400 },
    'Noto Naskh Arabic': { t: 700, b: 400 },
    'Rakkas': { t: 400, b: 400 },
    'Katibeh': { t: 400, b: 400 },
    'Marhey': { t: 700, b: 400 },
    'Harmattan': { t: 700, b: 400 },
    'Baloo Bhaijaan 2': { t: 700, b: 400 },
    'Scheherazade New': { t: 400, b: 400 },
    'Playfair Display': { t: 700, b: 400 },
    'Cormorant Garamond': { t: 700, b: 400 },
    'Cinzel': { t: 700, b: 400 },
    'EB Garamond': { t: 700, b: 400 },
    'Lora': { t: 700, b: 400 },
    'Merriweather': { t: 700, b: 400 },
    'Source Serif 4': { t: 700, b: 400 },
    'Libre Baskerville': { t: 700, b: 400 },
    'Crimson Pro': { t: 700, b: 400 },
    'Spectral': { t: 700, b: 400 },
    'Inter': { t: 700, b: 400 },
    'Manrope': { t: 700, b: 400 },
    'Nunito Sans': { t: 700, b: 400 },
    'Montserrat': { t: 700, b: 400 },
    'Poppins': { t: 700, b: 400 },
    'Lateef': { t: 700, b: 400 },
    'Markazi Text': { t: 700, b: 400 },
    'Alexandria': { t: 700, b: 400 },
    'IBM Plex Sans Arabic': { t: 700, b: 400 },
    'Noto Kufi Arabic': { t: 700, b: 400 },
    'Readex Pro': { t: 700, b: 400 },
    'Kufam': { t: 700, b: 400 },
    'Changa': { t: 700, b: 400 },
    'Mada': { t: 700, b: 400 },
    'Gulzar': { t: 400, b: 400 },
    'Noto Nastaliq Urdu': { t: 700, b: 400 },
    'Bodoni Moda': { t: 700, b: 400 },
    'DM Serif Display': { t: 400, b: 400 },
    'Fraunces': { t: 700, b: 400 },
    'Libre Caslon Text': { t: 700, b: 400 },
    'Cardo': { t: 700, b: 400 },
    'Alegreya': { t: 700, b: 400 },
    'Josefin Sans': { t: 700, b: 400 },
    'Outfit': { t: 700, b: 400 },
    'Sora': { t: 700, b: 400 },
    'Barlow': { t: 700, b: 400 }
  };
  var RTL_LANGS = ['ar', 'ur', 'fa', 'ps', 'ug'];
  var LATIN_FONTS = ['Playfair Display', 'Cormorant Garamond', 'Cinzel', 'EB Garamond', 'Lora', 'Merriweather',
    'Source Serif 4', 'Libre Baskerville', 'Crimson Pro', 'Spectral', 'Inter', 'Manrope', 'Nunito Sans', 'Montserrat', 'Poppins',
    'Bodoni Moda', 'DM Serif Display', 'Fraunces', 'Libre Caslon Text', 'Cardo', 'Alegreya', 'Josefin Sans', 'Outfit', 'Sora', 'Barlow'];
  function isLatinFont(f) { return LATIN_FONTS.indexOf(f) >= 0; }
  function scriptOf(lang) { return lang === 'ar' ? 'ar' : 'latin'; }
  function defaultFonts(lang) {
    if (lang === 'ur') return { titleFont: 'Noto Nastaliq Urdu', bodyFont: 'Noto Nastaliq Urdu' };
    if (RTL_LANGS.indexOf(lang) >= 0) return { titleFont: 'Amiri', bodyFont: 'Noto Naskh Arabic' };
    return lang === 'ar'
      ? { titleFont: 'Lalezar', bodyFont: 'Tajawal' }
      : { titleFont: 'Playfair Display', bodyFont: 'Lora' };
  }
  function meta(f) { return FONT_META[f] || FONT_META['Tajawal']; }
  function bodyStack(f) { return '"' + f + '", SalahSymbol, Tajawal, sans-serif'; }
  function headStack(f) { return '"' + f + '", SalahSymbolHead, Lalezar, sans-serif'; }

  /* ---------- الخلفيات ---------- */
  var THEMES = {
    paper: { g: ['#FDF7E8', '#FBF3DF', '#F5EAD0'], glow: ['rgba(255,255,255,.55)', 'rgba(196,154,82,.10)'], pattern: 'dots', pcolor: 'rgba(11,58,108,.055)',
      band: ['#155492', '#0A3461'], bandLine: 'rgba(196,154,82,.7)', title: '#FFF6DC', body: '#221E33', sign: '#A87F3B', source: '#6A6478',
      frame: 'rgba(196,154,82,.62)', rule: '#C49A52', dark: false },
    white: { g: ['#FFFFFF', '#FDFDFB', '#F7F6F2'], glow: ['rgba(255,255,255,.8)', 'rgba(11,58,108,.05)'], pattern: '', pcolor: '',
      band: ['#155492', '#0A3461'], bandLine: 'rgba(196,154,82,.7)', title: '#FFF6DC', body: '#1F1D2B', sign: '#A87F3B', source: '#6A6478',
      frame: 'rgba(11,58,108,.22)', rule: '#C49A52', dark: false },
    cream: { g: ['#FFFBEF', '#FDF4DE', '#F8EBCB'], glow: ['rgba(255,255,255,.5)', 'rgba(196,154,82,.12)'], pattern: 'grain', pcolor: 'rgba(168,127,59,.05)',
      band: ['#8A6A2E', '#5E4718'], bandLine: 'rgba(255,246,220,.55)', title: '#FFF8E4', body: '#2A2338', sign: '#8A6A2E', source: '#6A6478',
      frame: 'rgba(138,106,46,.5)', rule: '#A87F3B', dark: false },
    sand: { g: ['#F7E8C9', '#EFDAB0', '#E3C892'], glow: ['rgba(255,255,255,.4)', 'rgba(120,80,20,.10)'], pattern: 'waves', pcolor: 'rgba(120,80,20,.06)',
      band: ['#7A4A22', '#4E2E12'], bandLine: 'rgba(255,235,200,.5)', title: '#FFEFD6', body: '#2B2016', sign: '#6E4519', source: '#6B5A45',
      frame: 'rgba(122,74,34,.45)', rule: '#8A5A2A', dark: false },
    gold: { g: ['#F9E7B8', '#EDCE84', '#DDB45F'], glow: ['rgba(255,255,255,.45)', 'rgba(110,70,10,.14)'], pattern: 'rays', pcolor: 'rgba(255,255,255,.14)',
      band: ['#0B3A6C', '#082B50'], bandLine: 'rgba(255,246,220,.6)', title: '#FFF6DC', body: '#2A2116', sign: '#5E4718', source: '#5B4A2C',
      frame: 'rgba(94,71,24,.45)', rule: '#8A6A2E', dark: false },
    mint: { g: ['#EEF7F0', '#DDEEE2', '#C9E3D1'], glow: ['rgba(255,255,255,.5)', 'rgba(15,122,74,.08)'], pattern: 'dots', pcolor: 'rgba(15,122,74,.06)',
      band: ['#0F7A4A', '#0A5A36'], bandLine: 'rgba(255,246,220,.55)', title: '#F2FFF6', body: '#16281E', sign: '#0A5A36', source: '#4A6A57',
      frame: 'rgba(15,122,74,.35)', rule: '#0F7A4A', dark: false },
    rose: { g: ['#FDEFEA', '#F8DFD7', '#EFC9BE'], glow: ['rgba(255,255,255,.5)', 'rgba(180,90,80,.08)'], pattern: 'grain', pcolor: 'rgba(180,90,80,.05)',
      band: ['#8E3B4E', '#63222F'], bandLine: 'rgba(255,246,220,.5)', title: '#FFF1EC', body: '#2B1B20', sign: '#8E3B4E', source: '#6E555A',
      frame: 'rgba(142,59,78,.35)', rule: '#8E3B4E', dark: false },
    sky: { g: ['#EDF4FC', '#DCE8F5', '#C7DBEE'], glow: ['rgba(255,255,255,.55)', 'rgba(11,58,108,.07)'], pattern: 'grid', pcolor: 'rgba(11,58,108,.045)',
      band: ['#0B3A6C', '#082B50'], bandLine: 'rgba(196,154,82,.65)', title: '#F2F8FF', body: '#172436', sign: '#0B3A6C', source: '#4E6076',
      frame: 'rgba(11,58,108,.28)', rule: '#0B3A6C', dark: false },
    navy: { g: ['#12457C', '#0B3A6C', '#072A4C'], glow: ['rgba(255,255,255,.06)', 'rgba(0,0,0,.18)'], pattern: 'dots', pcolor: 'rgba(255,246,220,.05)',
      band: ['rgba(255,246,220,.10)', 'rgba(255,246,220,.04)'], bandLine: 'rgba(196,154,82,.65)', title: '#FFF6DC', body: '#F1E8D2', sign: '#E9C87F', source: '#C3B79C',
      frame: 'rgba(196,154,82,.55)', rule: '#C49A52', dark: true },
    green: { g: ['#11543A', '#0C412C', '#072A1C'], glow: ['rgba(255,255,255,.05)', 'rgba(0,0,0,.2)'], pattern: 'waves', pcolor: 'rgba(255,246,220,.05)',
      band: ['rgba(255,246,220,.10)', 'rgba(255,246,220,.03)'], bandLine: 'rgba(196,154,82,.6)', title: '#F4FFEF', body: '#EAF3E2', sign: '#E9C87F', source: '#BFCDB9',
      frame: 'rgba(196,154,82,.5)', rule: '#C49A52', dark: true },
    ink: { g: ['#22212B', '#17161E', '#0D0C12'], glow: ['rgba(255,255,255,.05)', 'rgba(0,0,0,.3)'], pattern: 'rays', pcolor: 'rgba(255,246,220,.035)',
      band: ['rgba(196,154,82,.18)', 'rgba(196,154,82,.06)'], bandLine: 'rgba(196,154,82,.6)', title: '#FFF6DC', body: '#EDE6DA', sign: '#E9C87F', source: '#B8B0A2',
      frame: 'rgba(196,154,82,.5)', rule: '#C49A52', dark: true },
    plum: { g: ['#3C2050', '#2A1539', '#180B22'], glow: ['rgba(255,255,255,.05)', 'rgba(0,0,0,.25)'], pattern: 'grain', pcolor: 'rgba(255,246,220,.04)',
      band: ['rgba(255,246,220,.10)', 'rgba(255,246,220,.03)'], bandLine: 'rgba(196,154,82,.6)', title: '#FFF3E4', body: '#F0E6EE', sign: '#E9C87F', source: '#C0AFC0',
      frame: 'rgba(196,154,82,.5)', rule: '#C49A52', dark: true }
  };

  var seed = 20261212;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }

  var PATTERNS = {
    dots: function (ctx, c) {
      ctx.fillStyle = c;
      for (var y = 21; y < CH; y += 42) {
        for (var x = 21; x < CW; x += 42) {
          ctx.beginPath(); ctx.arc(x, y, 2.1, 0, 6.2832); ctx.fill();
        }
      }
    },
    grid: function (ctx, c) {
      ctx.strokeStyle = c; ctx.lineWidth = 2;
      for (var x = 0; x <= CW; x += 68) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CH); ctx.stroke(); }
      for (var y = 0; y <= CH; y += 68) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CW, y); ctx.stroke(); }
    },
    rays: function (ctx, c) {
      ctx.save();
      ctx.translate(CW / 2, -120);
      ctx.fillStyle = c;
      for (var i = 0; i < 20; i++) {
        ctx.rotate(Math.PI / 10);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-70, 1900); ctx.lineTo(70, 1900); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    },
    waves: function (ctx, c) {
      ctx.strokeStyle = c; ctx.lineWidth = 3;
      for (var y = 30; y < CH; y += 56) {
        ctx.beginPath();
        for (var x = 0; x <= CW; x += 12) {
          var yy = y + Math.sin((x + y) / 90) * 9;
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
    },
    grain: function (ctx, c) {
      ctx.fillStyle = c;
      for (var i = 0; i < 2600; i++) {
        ctx.fillRect(Math.floor(rnd() * CW), Math.floor(rnd() * CH), 2, 2);
      }
    }
  };

  /* ---------- الزخارف والإطارات ---------- */
  function cornerArm(ctx, x, y, dx, dy, len, lw, color) {
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + dy * len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * len, y);
    ctx.stroke();
  }
  function star(ctx, cx, cy, r, color, points) {
    points = points || 8;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var ang = (Math.PI / points) * i - Math.PI / 2;
      var rr = i % 2 ? r * 0.44 : r;
      var px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }

  var FRAMES = {
    /* _under: يُرسم قبل الترويسة */
    none: function () {},
    corners: function (ctx, t) {
      var d = 96, len = 58;
      [[d, d, 1, 1], [CW - d, d, -1, 1], [d, CH - d, 1, -1], [CW - d, CH - d, -1, -1]].forEach(function (c) {
        cornerArm(ctx, c[0], c[1], c[2], c[3], len, 3, t.frame);
        ctx.beginPath();
        ctx.arc(c[0] + c[2] * 17, c[1] + c[3] * 17, 3.2, 0, 6.2832);
        ctx.fillStyle = t.frame; ctx.fill();
      });
    },
    double: function (ctx, t) {
      ctx.strokeStyle = t.frame; ctx.lineWidth = 3;
      roundRect(ctx, 30, 30, CW - 60, CH - 60, 36); ctx.stroke();
      ctx.strokeStyle = t.rule; ctx.lineWidth = 6;
      roundRect(ctx, 56, 56, CW - 112, CH - 112, 22); ctx.stroke();
    },
    arabesque: function (ctx, t) {
      var d = 108, r = 76;
      [[d, d, 1, 1], [CW - d, d, -1, 1], [d, CH - d, 1, -1], [CW - d, CH - d, -1, -1]].forEach(function (c) {
        ctx.strokeStyle = t.frame; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(c[0], c[1], r, c[2] > 0 ? (c[3] > 0 ? 0 : -Math.PI / 2) : (c[3] > 0 ? Math.PI / 2 : Math.PI), c[2] > 0 ? (c[3] > 0 ? Math.PI / 2 : 0) : (c[3] > 0 ? Math.PI : Math.PI * 1.5));
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(c[0] + c[2] * 22, c[1] + c[3] * 22, 12, 0, 6.2832);
        ctx.stroke();
        star(ctx, c[0] + c[2] * 22, c[1] + c[3] * 22, 5.5, t.rule, 4);
      });
    },
    stars: function (ctx, t) {
      var d = 92;
      [[d, d], [CW - d, d], [d, CH - d], [CW - d, CH - d], [CW / 2, d - 10], [CW / 2, CH - d + 10]].forEach(function (c) {
        star(ctx, c[0], c[1], 17, t.rule, 8);
      });
    },
    bars: function (ctx, t) {
      ctx.fillStyle = t.rule;
      ctx.fillRect(0, 0, CW, 16);
      ctx.fillRect(0, CH - 16, CW, 16);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(0, 26, CW, 4);
      ctx.fillRect(0, CH - 30, CW, 4);
      ctx.globalAlpha = 1;
    },
    arcs: function (ctx, t) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = t.rule;
      ctx.beginPath(); ctx.arc(0, 0, 420, 0, Math.PI / 2); ctx.fill();
      ctx.beginPath(); ctx.arc(CW, CH, 420, Math.PI, Math.PI * 1.5); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = t.frame; ctx.lineWidth = 3;
      roundRect(ctx, 40, 40, CW - 80, CH - 80, 26); ctx.stroke();
    },
    khatam: function (ctx, t) {
      ctx.strokeStyle = t.frame; ctx.lineWidth = 2.5;
      var step = 62;
      for (var x = step; x < CW; x += step) {
        [40, CH - 40].forEach(function (y) {
          ctx.beginPath();
          ctx.moveTo(x, y - 13); ctx.lineTo(x + 13, y); ctx.lineTo(x, y + 13); ctx.lineTo(x - 13, y);
          ctx.closePath(); ctx.stroke();
        });
      }
      for (var y2 = step; y2 < CH; y2 += step) {
        [40, CW - 40].forEach(function (x2) {
          ctx.beginPath();
          ctx.moveTo(x2, y2 - 13); ctx.lineTo(x2 + 13, y2); ctx.lineTo(x2, y2 + 13); ctx.lineTo(x2 - 13, y2);
          ctx.closePath(); ctx.stroke();
        });
      }
      ctx.strokeStyle = t.frame; ctx.lineWidth = 3;
      roundRect(ctx, 52, 52, CW - 104, CH - 104, 20); ctx.stroke();
    },
    dots: function (ctx, t) {
      ctx.fillStyle = t.frame;
      var step2 = 34;
      for (var x = 40; x <= CW - 40; x += step2) {
        [40, CH - 40].forEach(function (y) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.2832); ctx.fill(); });
      }
      for (var y = 40; y <= CH - 40; y += step2) {
        [40, CW - 40].forEach(function (x2) { ctx.beginPath(); ctx.arc(x2, y, 4, 0, 6.2832); ctx.fill(); });
      }
    }
  };

  FRAMES.arcs.under = true;

  /* ---------- الفواصل ---------- */
  var DIVIDERS = {
    none: function () {},
    diamond: function (ctx, t, y, cx) {
      ctx.strokeStyle = t.rule; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 168, y); ctx.lineTo(cx - 26, y);
      ctx.moveTo(cx + 26, y); ctx.lineTo(cx + 168, y);
      ctx.stroke();
      ctx.save(); ctx.translate(cx, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = t.rule; ctx.fillRect(-9, -9, 18, 18); ctx.restore();
    },
    line: function (ctx, t, y, cx) {
      ctx.fillStyle = t.rule;
      ctx.fillRect(cx - 210, y - 2, 420, 4);
    },
    dots: function (ctx, t, y, cx) {
      ctx.fillStyle = t.rule;
      [-46, 0, 46].forEach(function (dx, i) {
        ctx.beginPath(); ctx.arc(cx + dx, y, i === 1 ? 7 : 4.5, 0, 6.2832); ctx.fill();
      });
    },
    star: function (ctx, t, y, cx) {
      ctx.strokeStyle = t.rule; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 170, y); ctx.lineTo(cx - 40, y);
      ctx.moveTo(cx + 40, y); ctx.lineTo(cx + 170, y); ctx.stroke();
      star(ctx, cx, y, 20, t.rule, 8);
    },
    ornament: function (ctx, t, y, cx) {
      ctx.strokeStyle = t.rule; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 200, y); ctx.lineTo(cx - 60, y);
      ctx.moveTo(cx + 60, y); ctx.lineTo(cx + 200, y); ctx.stroke();
      [-40, 40].forEach(function (dx) {
        ctx.beginPath();
        ctx.arc(cx + dx, y, 14, Math.PI * 0.15, Math.PI * 1.85);
        ctx.stroke();
      });
      star(ctx, cx, y, 11, t.rule, 8);
    },
    wave: function (ctx, t, y, cx) {
      ctx.strokeStyle = t.rule; ctx.lineWidth = 3;
      ctx.beginPath();
      for (var x = cx - 190; x <= cx + 190; x += 6) {
        var yy = y + Math.sin((x - cx) / 26) * 7;
        if (x === cx - 190) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    var words = String(text || '').split(/\s+/).filter(Boolean);
    var lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width <= maxW || !line) {
        line = test;
      } else {
        lines.push(line);
        line = words[i];
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /* بيصغّر الخط لحد ما النص كله يدخل المساحة — من غير أي قص ولا رفض */
  function fitOne(ctx, text, opt, lhRatio) {
    var lo = opt.min, hi = opt.max, best = null, bestLines = null;
    function fontFor(size) { ctx.font = opt.weight + ' ' + size + 'px ' + opt.stack; }
    while (lo <= hi) {
      var mid = Math.round((lo + hi) / 2);
      fontFor(mid);
      var lines = wrapLines(ctx, text, opt.maxW);
      var okLines = opt.maxLines ? lines.length <= opt.maxLines : true;
      if (lines.length * mid * lhRatio <= opt.maxH && okLines) {
        best = mid; bestLines = lines; lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best === null) {
      /* مش داخل حتى بأصغر حجم: نقصّ السطور على المساحة المتاحة ونعلّم بالقطع
         عشان النص ما يتعداش حدود البطاقة ولا يتراكب مع الفوتر */
      fontFor(opt.min);
      var lines2 = wrapLines(ctx, text, opt.maxW);
      var maxL = Math.max(1, Math.floor(opt.maxH / (opt.min * lhRatio)));
      if (lines2.length > maxL) {
        lines2 = lines2.slice(0, maxL);
        var li = lines2.length - 1;
        var s = lines2[li];
        while (s.length > 1 && ctx.measureText(s + '…').width > opt.maxW) s = s.slice(0, -1);
        lines2[li] = s.replace(/[\s،,.:;؛]+$/, '') + '…';
      }
      return { size: opt.min, lines: lines2, lh: opt.min * lhRatio, fits: false, clipped: true };
    }
    return { size: best, lines: bestLines, lh: best * lhRatio, fits: true };
  }

  function fit(ctx, text, opt) {
    var lhList = opt.lhList || [opt.lh];
    var last = null;
    for (var i = 0; i < lhList.length; i++) {
      last = fitOne(ctx, text, opt, lhList[i]);
      if (last.fits) return last;
    }
    return last;
  }

  /* اتجاه النص: يمين / وسط / شمال */
  function alignFor(dir, text, box) {
    var arabic = /[\u0600-\u06FF]/.test(String(text || ''));
    if (dir === 'left') return { direction: 'ltr', align: 'left', x: box.left };
    if (dir === 'right') return { direction: 'rtl', align: 'right', x: box.right };
    return { direction: arabic ? 'rtl' : 'ltr', align: 'center', x: (box.left + box.right) / 2 };
  }

  function paintBg(ctx, t) {
    if (t.g) {
      var g = ctx.createLinearGradient(0, 0, CW, CH);
      g.addColorStop(0, t.g[0]);
      g.addColorStop(0.55, t.g[1]);
      g.addColorStop(1, t.g[2] || t.g[1]);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = t.c;
    }
    ctx.fillRect(0, 0, CW, CH);
    if (t.pattern && PATTERNS[t.pattern]) {
      seed = 20261212;
      PATTERNS[t.pattern](ctx, t.pcolor);
    }
    if (t.glow) {
      var vg = ctx.createRadialGradient(CW / 2, CH * 0.52, 140, CW / 2, CH * 0.5, 900);
      vg.addColorStop(0, t.glow[0]);
      vg.addColorStop(1, t.glow[1]);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, CW, CH);
    }
  }

  function drawCard(canvas, cfg) {
    canvas.width = CW; canvas.height = CH;
    var ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';

    var t = THEMES[cfg.theme] || THEMES.paper;
    var titleFont = FONT_META[cfg.titleFont] ? cfg.titleFont : 'Lalezar';
    var bodyFont = FONT_META[cfg.bodyFont] ? cfg.bodyFont : 'Tajawal';
    var tStack = headStack(titleFont), bStack = bodyStack(bodyFont);
    var tWeight = meta(titleFont).t, bWeight = meta(bodyFont).b;
    var dir = cfg.dir || 'right';

    var title = String(cfg.title || '').trim();
    var body = String(cfg.text || '').trim();
    var source = String(cfg.source || '').trim();
    var sign = String(cfg.sign || '').trim();

    var bandBox = { left: 66 + 78, right: CW - 66 - 78 };
    var bodyBox = { left: 120, right: CW - 120 };
    var footBox = { left: 150, right: CW - 150 };

    var frameFn = FRAMES[cfg.frame] || FRAMES.corners;
    paintBg(ctx, t);
    if (frameFn.under) frameFn(ctx, t);

    /* الترويسة والعنوان */
    var bandX = 66, bandY = 66, bandW = CW - 132, bandH = 300;
    var hasBand = !!title;
    if (hasBand) {
      var g = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
      g.addColorStop(0, t.band[0]);
      g.addColorStop(1, t.band[1]);
      ctx.fillStyle = g;
      roundRect(ctx, bandX, bandY, bandW, bandH, 22); ctx.fill();
      ctx.strokeStyle = t.bandLine;
      ctx.lineWidth = 2;
      roundRect(ctx, bandX + 14, bandY + 14, bandW - 28, bandH - 28, 15); ctx.stroke();

      var aT = alignFor(dir, title, bandBox);
      var tSc = (cfg.titleScale || 100) / 100;
      var tFit = fit(ctx, title, {
        maxW: bandBox.right - bandBox.left, maxH: bandH - 110,
        min: Math.max(8, Math.round(12 * tSc)), max: Math.round(54 * tSc),
        lh: 1.3, lhList: [1.3, 1.2, 1.12], weight: tWeight, stack: tStack, maxLines: 4
      });
      ctx.direction = aT.direction;
      ctx.textAlign = aT.align;
      ctx.fillStyle = t.title;
      ctx.font = tWeight + ' ' + tFit.size + 'px ' + tStack;
      var blockH = tFit.lines.length * tFit.lh;
      var y0 = bandY + (bandH - blockH) / 2;
      tFit.lines.forEach(function (l, i) {
        ctx.fillText(l, aT.x, y0 + tFit.size * 0.92 + i * tFit.lh);
      });
    }
    if (!frameFn.under) frameFn(ctx, t);

    /* الفاصل */
    var dy = hasBand ? bandY + bandH + 54 : 214;
    (DIVIDERS[cfg.divider] || DIVIDERS.diamond)(ctx, t, dy, CW / 2);

    /* أسفل البطاقة: المصدر ثم التوقيع */
    var foot = [];
    if (source) foot.push({ text: source, font: '700 26px ' + bStack, color: t.source });
    if (sign) foot.push({ text: sign, font: '400 36px ' + tStack, color: t.sign });

    var baseBottom = 1252;
    var footPos = [];
    for (var i = foot.length - 1; i >= 0; i--) footPos[i] = baseBottom - (foot.length - 1 - i) * 58;
    var footTop = foot.length ? footPos[0] - 46 : 1264;
    if (foot.length) {
      ctx.fillStyle = t.rule;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(CW / 2 - 60, footTop, 120, 2);
      ctx.globalAlpha = 1;
      foot.forEach(function (f, idx) {
        var af = alignFor(dir, f.text, footBox);
        ctx.direction = af.direction;
        ctx.textAlign = af.align;
        ctx.fillStyle = f.color;
        ctx.font = f.font;
        ctx.fillText(f.text, af.x, footPos[idx]);
      });
    }

    /* النص: مساحة أمان حواليه، والخط يصغر لحد ما يدخل كله */
    var bodyTop = dy + 72;
    var bodyBottom = Math.min(footTop - 46, CH - 165);
    if (body) {
      var aB = alignFor(dir, body, bodyBox);
      var bSc = (cfg.bodyScale || 100) / 100;
      var bFit = fit(ctx, body, {
        maxW: bodyBox.right - bodyBox.left, maxH: Math.max(140, bodyBottom - bodyTop),
        min: Math.max(16, Math.round(22 * bSc)), max: Math.round(58 * bSc),
        lh: 1.82, lhList: [1.82, 1.62, 1.45, 1.32],
        weight: bWeight, stack: bStack
      });
      ctx.direction = aB.direction;
      ctx.textAlign = aB.align;
      ctx.fillStyle = t.body;
      ctx.font = bWeight + ' ' + bFit.size + 'px ' + bStack;
      var totalH = bFit.lines.length * bFit.lh;
      var startY = bodyTop + (bodyBottom - bodyTop - totalH) / 2 + bFit.size * 0.9;
      bFit.lines.forEach(function (l, i2) {
        ctx.fillText(l, aB.x, startY + i2 * bFit.lh);
      });
    }
  }

  /* ---------- حالة البطاقة ---------- */
  var canvas, sheet, preview, editPanel, fields;
  var state = null, key = '';
  var mem = {};

  function defaults() {
    return {
      sign: '',
      title: partTitle(),
      /* كارت الدعوة بيبدأ بأول نص بس (مقروء)، والباقي المتصفح يقدر يضيفه من لوحة التصميم */
      text: ((partsDataFor(partLang) || [])[0] || partText()),
      source: '',
      theme: 'paper',
      titleFont: defaultFonts(partLang).titleFont,
      bodyFont: defaultFonts(partLang).bodyFont,
      frame: 'corners',
      divider: 'diamond',
      dir: partLang === 'ar' ? 'right' : 'left',
      titleScale: 100,
      bodyScale: settings.bodyScale || 100
    };
  }

  var PREF_KEYS = ['sign', 'source', 'theme', 'titleFont', 'bodyFont', 'frame', 'divider', 'titleScale', 'bodyScale'];

  /* ---------- إعدادات الموقع ---------- */
  var SET_KEY = 'albalagh.settings';
  var settings = loadSettings();
  function loadSettings() {
    var d = { theme: 'light', sigs: { ar: [], en: [], es: [] }, bodyScale: 100 };
    try {
      var o = JSON.parse(localStorage.getItem(SET_KEY) || '{}') || {};
      if (!o.sigs) o.sigs = { ar: [], en: [], es: [] };
      ['ar', 'en', 'es'].forEach(function (l) { if (!Array.isArray(o.sigs[l])) o.sigs[l] = []; });
      return Object.assign(d, o);
    } catch (e) { return d; }
  }
  function saveSettings() {
    try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) {}
  }
  function applyTheme(t) {
    settings.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    var m = document.getElementById('metaTheme');
    if (m) m.setAttribute('content', t === 'dark' ? '#0F1216' : '#0B3A6C');
    $$('[data-set-theme]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-theme') === t));
    });
    saveSettings();
  }

  function loadPref() {
    try { return JSON.parse(localStorage.getItem('albalagh.card') || '{}') || {}; } catch (e) { return {}; }
  }
  function savePref(o) {
    try { localStorage.setItem('albalagh.card', JSON.stringify(o)); } catch (e) {}
  }

  function ensureFonts(cfg) {
    var tf = meta(cfg.titleFont), bf = meta(cfg.bodyFont);
    var jobs = [
      document.fonts.load(tf.t + ' 40px "' + cfg.titleFont + '"', 'نص Aa ﷺ'),
      document.fonts.load(bf.b + ' 40px "' + cfg.bodyFont + '"', 'نص Aa ﷺ'),
      document.fonts.load('400 40px SalahSymbol', 'ﷺ'),
      document.fonts.load('400 40px SalahSymbolHead', 'ﷺ')
    ];
    return Promise.all(jobs).catch(function () {}).then(function () { return document.fonts.ready; });
  }

  function redraw() {
    if (!state || !canvas) return;
    drawCard(canvas, state);
  }

  function syncFields() {
    fields.sign.value = state.sign;
    fields.title.value = state.title;
    fields.text.value = state.text;
    fields.source.value = state.source;
    syncChips();
  }

  function syncChips() {
    $$('[data-theme]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-theme') === state.theme)); });
    $$('[data-frame]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-frame') === state.frame)); });
    $$('[data-divider]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-divider') === state.divider)); });
    $$('[data-title-font]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-title-font') === state.titleFont)); });
    $$('[data-body-font]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-body-font') === state.bodyFont)); });
    $$('[data-dir]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-dir') === state.dir)); });
    var sc = scriptOf(partLang);
    $$('[data-script]').forEach(function (b) { b.hidden = b.getAttribute('data-script') !== sc; });
  }

  function persist() {
    var o = loadPref();
    PREF_KEYS.forEach(function (k) { o[k] = state[k]; });
    o.dirs = o.dirs || {};
    o.dirs[partLang] = state.dir;
    o.fonts = o.fonts || {};
    o.fonts[partLang] = { titleFont: state.titleFont, bodyFont: state.bodyFont };
    savePref(o);
    mem[key] = {
      sign: state.sign, title: state.title, text: state.text, source: state.source,
      theme: state.theme, titleFont: state.titleFont, bodyFont: state.bodyFont,
      frame: state.frame, divider: state.divider, dir: state.dir
    };
  }

  function setEditing() {
    if (editPanel) editPanel.hidden = false;
    if (preview) preview.hidden = false;
    fitCanvas();
    setTimeout(fitCanvas, 60);
  }

  function openSheet() {
    if (!canvas) return;
    var d = defaults();
    key = (document.body.getAttribute('data-slug') || '') + ':' + (document.body.getAttribute('data-part') || '1') + ':' + partLang;
    var pref = loadPref();
    if (mem[key]) {
      state = Object.assign({}, mem[key]);
    } else {
      state = Object.assign({}, d);
      PREF_KEYS.forEach(function (k) { if (pref[k] !== undefined) state[k] = pref[k]; });
      state.title = d.title;
      state.text = d.text;
      var dirs = pref.dirs || {};
      state.dir = dirs[partLang] || d.dir;
      var sigs = settings.sigs[partLang] || [];
      if (sigs.length) state.sign = sigs[0];
      if (pref.bodyScale) state.bodyScale = pref.bodyScale;
      if (pref.titleScale) state.titleScale = pref.titleScale;
      var wantLatin = scriptOf(partLang) === 'latin';
      if (isLatinFont(state.titleFont) !== wantLatin) state.titleFont = d.titleFont;
      if (isLatinFont(state.bodyFont) !== wantLatin) state.bodyFont = d.bodyFont;
      var fs = (pref.fonts || {})[partLang];
      if (fs && fs.titleFont && fs.bodyFont &&
          isLatinFont(fs.titleFont) === wantLatin && isLatinFont(fs.bodyFont) === wantLatin) {
        state.titleFont = fs.titleFont;
        state.bodyFont = fs.bodyFont;
      }
    }

    syncFields();
    syncChips();
    if (window.__syncSliders) window.__syncSliders();
    setEditing();
    ensureFonts(state).then(function () {
      redraw();
      sheet.classList.add('on');
      document.body.style.overflow = 'hidden';
      fitCanvas();
      setTimeout(fitCanvas, 80);
    });
  }

  function closeSheet() {
    sheet.classList.remove('on');
    document.body.style.overflow = '';
  }

  function fitCanvas() {
    if (!canvas || !preview || preview.hidden) return;
    var availW = Math.min(Math.max(120, preview.clientWidth - 28), 420);
    var scale = availW / CW;
    canvas.style.width = Math.round(CW * scale) + 'px';
    canvas.style.height = Math.round(CH * scale) + 'px';
  }

  function fileName() {
    var slug = document.body.getAttribute('data-slug') || 'albalagh';
    var n = document.body.getAttribute('data-part') || '1';
    return 'albalagh-' + slug + '-' + n + '.png';
  }

  function toBlob() {
    return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/png'); });
  }

  function download() {
    redraw();
    toBlob().then(function (blob) {
      if (!blob) { toast(msg('imgFail')); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = fileName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast(msg('dl'));
    });
  }

  function shareImage() {
    redraw();
    var title = (state && state.title) || partTitle() || document.title;
    toBlob().then(function (blob) {
      if (!blob) { toast(msg('imgFail')); return; }
      var file = new File([blob], fileName(), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: title, text: title }).catch(function () {});
      } else {
        download();
      }
    });
  }

  function sharePage() {
    var title = partTitle() || document.title;
    var text = partText(copyLangNow());
    if (navigator.share) {
      navigator.share({ title: title, text: text }).catch(function () {});
    } else {
      copyText(text).then(function () { toast(msg('copied')); })
        .catch(function () { toast(msg('copyFail')); });
    }
  }

  /* أزرار مصمم الكارت: بتتولّد من cardData المضغوطة بدل ما تكون مكررة في HTML كل صفحة */
  function buildCardPills() {
    var el = document.getElementById('cardData');
    if (!el) return;
    var d;
    try { d = JSON.parse(el.textContent); } catch (e) { return; }
    function label(key, fallback) {
      var v = (I18N[currentLang()] && I18N[currentLang()][key]) || (I18N.en && I18N.en[key]);
      return v || fallback || key;
    }
    /* اسم الخيار حسب لغة الواجهة: [id, ar, en, es] — عربي افتراضي */
    function optName(it) {
      var l = currentLang();
      if (l === 'ar') return it[1] || it[2] || it[0];
      if (l === 'es') return it[3] || it[2] || it[1] || it[0];
      return it[2] || it[1] || it[0];
    }
    function pills(sel, attr, list, def, script) {
      var box = document.querySelector('[data-pills="' + sel + '"]');
      if (!box || !list) return;
      box.innerHTML = list.map(function (it) {
        var id = it[0];
        var name = optName(it);
        return '<button type="button" class="pill"' + (script ? ' data-script="' + script + '"' : '') +
          ' ' + attr + '="' + id + '" aria-pressed="' + (id === def) + '">' + name + '</button>';
      }).join('');
    }
    var fonts = (d.fonts || []).map(function (f) { return [f[0], f[1]]; });
    var latin = (d.latin || []).map(function (f) { return [f[0], f[1]]; });
    var tf = document.querySelector('[data-pills="title-font"]');
    var bf = document.querySelector('[data-pills="body-font"]');
    if (tf) {
      tf.innerHTML = fonts.map(function (f) {
        return '<button type="button" class="pill" data-script="ar" data-title-font="' + f[0] + '" aria-pressed="' + (f[0] === 'Lalezar') + '">' + f[1] + '</button>';
      }).join('') + latin.map(function (f) {
        return '<button type="button" class="pill" data-script="latin" data-title-font="' + f[0] + '" aria-pressed="' + (f[0] === 'Playfair Display') + '">' + f[1] + '</button>';
      }).join('');
    }
    if (bf) {
      bf.innerHTML = fonts.map(function (f) {
        return '<button type="button" class="pill" data-script="ar" data-body-font="' + f[0] + '" aria-pressed="' + (f[0] === 'Tajawal') + '">' + f[1] + '</button>';
      }).join('') + latin.map(function (f) {
        return '<button type="button" class="pill" data-script="latin" data-body-font="' + f[0] + '" aria-pressed="' + (f[0] === 'Lora') + '">' + f[1] + '</button>';
      }).join('');
    }
    pills('frames', 'data-frame', d.frames, 'corners');
    pills('dividers', 'data-divider', d.dividers, 'diamond');
    pills('dirs', 'data-dir', d.dirs, 'right');
    var sw = document.querySelector('[data-pills="themes"]');
    if (sw && d.themes) {
      sw.innerHTML = d.themes.map(function (t) {
        var name = label(t[2], t[2]);
        return '<button type="button" class="sw" data-theme="' + t[0] + '" aria-pressed="' + (t[0] === 'paper') +
          '" title="' + name + '" aria-label="' + name + '"><i style="background:' + t[1] + '"></i></button>';
      }).join('');
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    buildCardPills();
    var savedLang = null;
    try { savedLang = localStorage.getItem('albalagh.lang'); } catch (e) {}
    var urlLang = null;
    try { urlLang = new URLSearchParams(location.search).get('lang'); } catch (e) {}
    var sessionText = null;
    try { sessionText = sessionStorage.getItem('albalagh.displaylang'); } catch (e) {}
    /* اللغة الافتراضية أول زيارة: لغة الجهاز، وبعدها دولة الـIP (كلاود فلير بيديها) */
    function deviceLang() {
      var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
      for (var i = 0; i < list.length; i++) {
        var c = String(list[i] || '').slice(0, 2).toLowerCase();
        if (LANGS.indexOf(c) >= 0) return c;
      }
      return null;
    }
    var pickLang = null;
    if (!savedLang && !urlLang) pickLang = deviceLang() || 'en';
    setLang(urlLang || savedLang || pickLang || 'ar');
    if (!savedLang && !urlLang) {
      fetch('/api/geo', { cache: 'no-store' }).then(function (r) { return r.json(); })
        .then(function (g) {
          if (!g || LANGS.indexOf(g.lang) < 0 || g.lang === currentLang()) return;
          var saved = null;
          try { saved = localStorage.getItem('albalagh.lang'); } catch (e) {}
          if (saved) return;
          setLang(g.lang);
          var pk = $('#langPick');
          if (pk) $$('[data-pick-lang]', pk).forEach(function (b) {
            b.setAttribute('aria-pressed', String(b.getAttribute('data-pick-lang') === g.lang));
          });
        }).catch(function () {});
    }
    if (document.querySelector('#partBody')) setPartLang(urlLang || sessionText || 'ar');
    var partLangSel = $('#partLangSel');
    if (partLangSel) {
      partLangSel.addEventListener('change', function () {
        setPartLang(this.value);
        try { sessionStorage.setItem('albalagh.displaylang', this.value); } catch (e) {}
        mem = {};
      });
    }
    var langSel = $('#langSel');
    if (langSel) {
      langSel.addEventListener('change', function () {
        setLang(this.value);
        try { localStorage.setItem('albalagh.lang', this.value); } catch (e) {}
        if (sheet && sheet.classList.contains('on')) closeSheet();
      });
    }

    var pdEl = document.getElementById('partsData');
    var partsData = null;
    if (pdEl) { try { partsData = JSON.parse(pdEl.textContent); } catch (e) { partsData = null; } }
    /* نص الأجزاء بيتحمّل عند الطلب لكل لغة (بدل ما كان محشور في الصفحة) */
    var pbEl = document.getElementById('partsBase');
    var partsBase = null;
    if (pbEl) { try { partsBase = JSON.parse(pbEl.textContent).base; } catch (e) { partsBase = null; } }
    var partsCache = {};
    function getPartText(lang, idx, cb) {
      if (partsData) { cb((partsData[lang] || partsData.ar || [])[idx] || ''); return; }
      if (!partsBase) { cb(''); return; }
      var key = lang;
      if (partsCache[key]) { cb(partsCache[key][idx] || ''); return; }
      fetch(partsBase + encodeURIComponent(lang) + '.json').then(function (r) { return r.json(); })
        .then(function (arr) { partsCache[key] = arr; cb(arr[idx] || ''); })
        .catch(function () {
          if (lang === 'ar') { cb(''); return; }
          fetch(partsBase + 'ar.json').then(function (r) { return r.json(); })
            .then(function (arr) { partsCache[key] = arr; cb(arr[idx] || ''); })
            .catch(function () { cb(''); });
        });
    }
    $$('[data-copy-part]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var idx = parseInt(btn.getAttribute('data-copy-part'), 10) - 1;
        var cls = $('#copyLangSel2') || $('#copyLangSel');
        var l = cls ? cls.value : (loadCopyLang() || 'ar');
        var inline = partsDataFor(l);
        if (inline && inline[idx]) {
          copyText(inline[idx]).then(function () { toast(msg('copiedPart')); })
            .catch(function () { toast(msg('copyFail')); });
          return;
        }
        getPartText(l, idx, function (text) {
          if (!text) { toast(msg('copyFail')); return; }
          copyText(text).then(function () { toast(msg('copiedPart')); })
            .catch(function () { toast(msg('copyFail')); });
        });
      });
    });

    var ptEl = document.getElementById('partTitles');
    var partTitles = null;
    if (ptEl) { try { partTitles = JSON.parse(ptEl.textContent); } catch (e) { partTitles = null; } }
    $$('[data-copy-part-title]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var idx = parseInt(btn.getAttribute('data-copy-part-title'), 10) - 1;
        var cls = $('#copyLangSel2') || $('#copyLangSel');
        var l = cls ? cls.value : (loadCopyLang() || 'ar');
        var title = ((partTitles && (partTitles[l] || partTitles.ar)) || [])[idx] || '';
        var inline2 = partsDataFor(l);
        if (inline2 && inline2[idx]) {
          copyText((title ? title + '\n\n' : '') + inline2[idx])
            .then(function () { toast(msg('copiedPart')); })
            .catch(function () { toast(msg('copyFail')); });
          return;
        }
        getPartText(l, idx, function (text) {
          if (!text) { toast(msg('copyFail')); return; }
          copyText((title ? title + '\n\n' : '') + text)
            .then(function () { toast(msg('copiedPart')); })
            .catch(function () { toast(msg('copyFail')); });
        });
      });
    });

    /* صفوف العنصر: كلها مقفولة، والضغط على الصف يفتح نصه في عرض قراءة */
    var readerIndex = 0;
    function openReader(rowBtn) {
      var item = rowBtn.closest('.seg-item');
      var reader = document.getElementById('reader');
      if (!item || !reader) return;
      var idx = parseInt(rowBtn.getAttribute('data-reader'), 10) - 1;
      readerIndex = idx;
      var titleEl = item.querySelector('.seg-title');
      var bodyEl = item.querySelector('.seg-body');
      var rTitle = document.getElementById('readerTitle');
      var rBody = document.getElementById('readerBody');
      if (rTitle) rTitle.textContent = titleEl ? titleEl.textContent.trim() : '';
      if (rBody) rBody.innerHTML = bodyEl ? bodyEl.innerHTML : '';
      /* شيل أزرار النسخ اللي جوه النص المنقول: عرض القراءة له أزراره */
      if (rBody) $$('.seg-acts, .copy-mini', rBody).forEach(function (n) { n.remove(); });
      var list = document.getElementById('partBody');
      var bar = document.querySelector('.copylang-bar');
      var langbar = document.querySelector('.partlang');
      if (list) list.hidden = true;
      if (bar) bar.hidden = true;
      if (langbar) langbar.hidden = true;
      reader.hidden = false;
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
      try { history.pushState({ balaghReader: idx + 1 }, '', '#t' + (idx + 1)); } catch (e) {}
    }
    function closeReader(fromHistory) {
      var reader = document.getElementById('reader');
      if (!reader || reader.hidden) return;
      reader.hidden = true;
      var list = document.getElementById('partBody');
      var bar = document.querySelector('.copylang-bar');
      var langbar = document.querySelector('.partlang');
      if (list) list.hidden = false;
      if (bar) bar.hidden = false;
      if (langbar) langbar.hidden = false;
      if (!fromHistory) {
        try {
          if (location.hash) history.pushState({}, '', location.pathname + location.search);
        } catch (e) {}
      }
    }
    $$('.seg-toggle').forEach(function (btn) {
      /* صف في صفحة القسم = رابط لصفحة النص، ما نمنعش التنقل */
      if (btn.tagName === 'A') return;
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        openReader(btn);
      });
    });
    /* لو لغة العرض اتغيرت والعرض مفتوح: نعيد تعبئته بنفس النص من اللغة الجديدة */
    function refreshReader() {
      var reader = document.getElementById('reader');
      if (!reader || reader.hidden) return;
      var vis = document.querySelector('#partBody .body:not([hidden])');
      if (!vis) return;
      var items = vis.querySelectorAll('.seg-item');
      var item = items[readerIndex];
      if (!item) return;
      var rTitle = document.getElementById('readerTitle');
      var rBody = document.getElementById('readerBody');
      var t = item.querySelector('.seg-title');
      var b = item.querySelector('.seg-body');
      if (rTitle) rTitle.textContent = t ? t.textContent.trim() : '';
      if (rBody) {
        rBody.innerHTML = b ? b.innerHTML : '';
        $$('.seg-acts, .copy-mini', rBody).forEach(function (n) { n.remove(); });
      }
    }
    var backBtn = document.getElementById('readerBack');
    if (backBtn) backBtn.addEventListener('click', function () { closeReader(false); });
    window.addEventListener('popstate', function () { closeReader(true); });

    function readerCopy(withTitle) {
      var l = copyLangNow();
      var arr = partsDataFor(l);
      var titles = null;
      var ptEl2 = document.getElementById('partTitles');
      if (ptEl2) { try { titles = JSON.parse(ptEl2.textContent); } catch (e) { titles = null; } }
      var text = (arr && arr[readerIndex]) || '';
      var title = ((titles && (titles[l] || titles.ar)) || [])[readerIndex] || '';
      if (!text) { toast(msg('copyFail')); return; }
      copyText(withTitle && title ? title + '\n\n' + text : text)
        .then(function () { toast(msg('copiedPart')); })
        .catch(function () { toast(msg('copyFail')); });
    }
    var rct = document.getElementById('readerCopyText');
    if (rct) rct.addEventListener('click', function () { readerCopy(false); });
    var rctt = document.getElementById('readerCopyTitle');
    if (rctt) rctt.addEventListener('click', function () { readerCopy(true); });

    /* «عرض المزيد» لقائمة عناصر القسم */
    $$('[data-toc-more]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var wrap = btn.closest('.toc-wrap');
        if (!wrap) return;
        var open = btn.getAttribute('data-open') === '1';
        $$('.toc', wrap).forEach(function (ol) { ol.classList.toggle('is-collapsed', open); });
        btn.setAttribute('data-open', open ? '0' : '1');
        var key = open ? 'more' : 'less';
        var label = btn.getAttribute('data-' + key + '-' + currentLang()) || btn.getAttribute('data-more-ar') || '';
        btn.textContent = label;
      });
    });

    /* الشيب الصغير جنب كل عنصر في القائمة بيوضّح لغة النسخ الحالية */
    function syncCopyChips() {
      var sel = $('#copyLangSel2') || $('#copyLangSel');
      var code = sel && sel.value ? String(sel.value).toUpperCase() : 'AR';
      $$('[data-copy-chip]').forEach(function (c) { c.textContent = code; });
    }
    ['copyLangSel', 'copyLangSel2'].forEach(function (id) {
      var s = document.getElementById(id);
      if (s) s.addEventListener('change', function () { syncCopyChips(); });
    });
    setTimeout(syncCopyChips, 0);

    function copyLangValue() {
      var s = $('#copyLangSel2');
      return s && s.value ? s.value : (loadCopyLang() || partLang || 'ar');
    }
    var cls2 = $('#copyLangSel2');
    if (cls2) {
      var opts2 = Array.prototype.map.call(cls2.options, function (o) { return o.value; });
      var want = loadCopyLang();
      if (!want || opts2.indexOf(want) < 0) want = opts2.indexOf(currentLang()) >= 0 ? currentLang() : opts2[0];
      cls2.value = want;
      cls2.addEventListener('change', function () { saveCopyLang(this.value); });
    }
    var clsInit = $('#copyLangSel');
    if (clsInit) {
      clsInit.value = loadCopyLang() || currentLang();
      clsInit.addEventListener('change', function () { saveCopyLang(this.value); });
    }

    canvas = $('#cardCanvas');
    sheet = $('#designSheet');
    if (sheet) {
      preview = $('#cardPreview');
      editPanel = $('#cardEdit');
      fields = { sign: $('#fSign'), title: $('#fTitle'), text: $('#fText'), source: $('#fSource') };
      var sTitle = $('#sTitle'), sBody = $('#sBody'), vTitle = $('#vTitle'), vBody = $('#vBody');
      function syncSliders() {
        if (!state) return;
        sTitle.value = state.titleScale; sBody.value = state.bodyScale;
        vTitle.textContent = state.titleScale + '%';
        vBody.textContent = state.bodyScale + '%';
      }
      sTitle.addEventListener('input', function () {
        if (!state) return;
        state.titleScale = +this.value; vTitle.textContent = this.value + '%';
        persist(); redraw();
      });
      sBody.addEventListener('input', function () {
        if (!state) return;
        state.bodyScale = +this.value; vBody.textContent = this.value + '%';
        persist(); redraw();
      });
      window.__syncSliders = function () { syncSliders(); renderSigPick(); };
      function renderSigPick() {
        var box = $('#sigPick');
        if (!box) return;
        var sigs = (settings.sigs[partLang] || []).slice(0, 6);
        box.innerHTML = '';
        sigs.forEach(function (sg) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'pill';
          b.textContent = sg;
          b.addEventListener('click', function () {
            if (!state) return;
            state.sign = sg;
            fields.sign.value = sg;
            persist(); redraw();
          });
          box.appendChild(b);
        });
      }

      $('[data-act="design"]', document).addEventListener('click', openSheet);
      $('[data-close]', sheet).addEventListener('click', closeSheet);
      $('#btnDownload', sheet).addEventListener('click', download);
      $('#btnShareImg', sheet).addEventListener('click', shareImage);
      $('#btnReset', sheet).addEventListener('click', function () {
        state = defaults();
        mem[key] = null;
        savePref({});
        syncFields();
        redraw();
        toast(msg('reset'));
      });

      ['sign', 'title', 'text', 'source'].forEach(function (k) {
        fields[k].addEventListener('input', function () {
          if (!state) return;
          state[k] = this.value;
          persist();
          redraw();
        });
      });

      function pick(attr, prop) {
        $$('[' + attr + ']').forEach(function (b) {
          b.addEventListener('click', function () {
            if (!state) return;
            state[prop] = b.getAttribute(attr);
            persist();
            syncChips();
            if (prop === 'titleFont' || prop === 'bodyFont') {
              ensureFonts(state).then(redraw);
            } else {
              redraw();
            }
          });
        });
      }
      pick('data-theme', 'theme');
      pick('data-frame', 'frame');
      pick('data-divider', 'divider');
      pick('data-title-font', 'titleFont');
      pick('data-body-font', 'bodyFont');
      pick('data-dir', 'dir');

      sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
      window.addEventListener('resize', fitCanvas);
      window.addEventListener('orientationchange', function () { setTimeout(fitCanvas, 120); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
    }

    /* ---------- الإعدادات ---------- */
    applyTheme(settings.theme || 'light');
    var setSheet = $('#settingsSheet');
    function openSettings() {
      if (!setSheet) return;
      renderSigLists();
      var sd = $('#sDefault');
      if (sd) sd.value = settings.bodyScale || 100;
      setSheet.classList.add('on');
      document.body.style.overflow = 'hidden';
    }
    function closeSettings() {
      if (!setSheet) return;
      setSheet.classList.remove('on');
      document.body.style.overflow = '';
    }
    function renderSigLists() {
      ['ar', 'en', 'es'].forEach(function (l) {
        var box = $('[data-sig-list="' + l + '"]');
        if (!box) return;
        box.innerHTML = '';
        (settings.sigs[l] || []).forEach(function (sg, i) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'pill';
          b.innerHTML = '';
          b.appendChild(document.createTextNode(sg + ' ×'));
          b.title = 'remove';
          b.addEventListener('click', function () {
            settings.sigs[l].splice(i, 1);
            saveSettings();
            renderSigLists();
          });
          box.appendChild(b);
        });
      });
    }
    var btnSettings = $('#btnSettings');
    if (btnSettings) btnSettings.addEventListener('click', openSettings);
    if (setSheet) {
      $$('[data-close-settings]', setSheet).forEach(function (b) { b.addEventListener('click', closeSettings); });
      var bcs = $('#btnCloseSettings', setSheet);
      if (bcs) bcs.addEventListener('click', closeSettings);
      setSheet.addEventListener('click', function (e) { if (e.target === setSheet) closeSettings(); });
      $$('[data-set-theme]', setSheet).forEach(function (b) {
        b.addEventListener('click', function () { applyTheme(b.getAttribute('data-set-theme')); });
      });
      $$('[data-sig-add]', setSheet).forEach(function (b) {
        b.addEventListener('click', function () {
          var l = b.getAttribute('data-sig-add');
          var inp = $('[data-sig-input="' + l + '"]', setSheet);
          var v = (inp.value || '').trim();
          if (!v) return;
          settings.sigs[l].push(v);
          saveSettings();
          inp.value = '';
          renderSigLists();
        });
      });
      var sd2 = $('#sDefault', setSheet);
      if (sd2) sd2.addEventListener('input', function () { settings.bodyScale = +this.value; saveSettings(); });
    }

    /* ---------- البحث ---------- */
    var LANG_LABEL_JS = { ar: 'عربي', en: 'English', es: 'Español' };
    var searchSheetEl = $('#searchSheet');
    var searchState = null;
    try { searchState = JSON.parse(sessionStorage.getItem('albalagh.search') || 'null'); } catch (e) { searchState = null; }

    if (searchSheetEl) {
      var qInput = $('#qInput'), qRes = $('#qRes'), qMeta = $('#qMeta'), qClear = $('#qClear');
      var INDEX = null, indexPromise = null, lastQ = '', qTimer = null, CUR = [], BYKEY = {};

      var DIAC = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;
      function normText(str) {
        var out = '', map = [];
        for (var i = 0; i < str.length; i++) {
          var c = str.charAt(i).toLowerCase();
          if (DIAC.test(c)) continue;
          if (c === 'أ' || c === 'إ' || c === 'آ' || c === 'ٱ') c = 'ا';
          else if (c === 'ى') c = 'ي';
          else if (c === 'ة') c = 'ه';
          else if (c === 'ؤ') c = 'و';
          else if (c === 'ئ') c = 'ي';
          out += c; map.push(i);
        }
        return { n: out, map: map };
      }
      function escHtml(str) {
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }
      function looseRe(qn) {
        var body = qn.split('').map(function (c) {
          var alt;
          if (c === 'ا') alt = '[اأإآٱ]';
          else if (c === 'ي') alt = '[يى]';
          else if (c === 'ه') alt = '[هة]';
          else if (c === 'و') alt = '[وؤ]';
          else alt = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          return alt + '[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\u0640]*';
        }).join('');
        return new RegExp(body, 'gi');
      }
      function hl(text, re) {
        return escHtml(text).replace(re, function (m) { return '<mark>' + m + '</mark>'; });
      }
      function loadIndex() {
        if (indexPromise) return indexPromise;
        indexPromise = fetch('/search-index.json').then(function (r) { return r.json(); }).then(function (arr) {
          arr.forEach(function (e) {
            var t = normText(e.t), x = normText(e.x), b = normText(e.bt);
            e._t = t.n; e._x = x.n; e._b = b.n; e._mx = x.map; e._raw = e.x;
          });
          INDEX = arr;
          arr.forEach(function (e) { BYKEY[e.b + '|' + e.n + '|' + e.l] = e; });
          return arr;
        }).catch(function () { INDEX = []; return INDEX; });
        return indexPromise;
      }
      function snippetFor(e, qn) {
        var pos = e._x.indexOf(qn);
        if (pos < 0) return null;
        var rawStart = e._mx[pos];
        var rawEnd = e._mx[Math.min(pos + qn.length - 1, e._mx.length - 1)] + 1;
        var a = Math.max(0, rawStart - 90), b = Math.min(e._raw.length, rawEnd + 150);
        while (a > 0 && /\S/.test(e._raw.charAt(a - 1))) a--;
        while (b < e._raw.length && /\S/.test(e._raw.charAt(b))) b++;
        var html = escHtml(e._raw.slice(a, b)).replace(looseRe(qn), function (m) { return '<mark>' + m + '</mark>'; });
        return (a > 0 ? '… ' : '') + html + (b < e._raw.length ? ' …' : '');
      }
      function resultsLabel(n) { return t('@results', { n: n }); }
      function emptyLabel() { return t('@empty'); }
      function hintLabel() { return t('@hint'); }
      function langsFor(e) {
        return LANGS.filter(function (l) { return !!BYKEY[e.b + '|' + e.n + '|' + l]; });
      }
      function copyOne(e, lang, withTitle) {
        var t = BYKEY[e.b + '|' + e.n + '|' + lang] || e;
        var body = t.x || e.x;
        copyText(withTitle ? ((t.t || e.t) + '\n\n' + body) : body)
          .then(function () { toast(msg('copiedPart')); })
          .catch(function () { toast(msg('copyFail')); });
      }
      function rowTools(e, onDisplay) {
        var box = document.createElement('div');
        box.className = 'qrow-tools';
        var availL = langsFor(e);
        if (availL.length > 1) {
          var dwrap = document.createElement('label');
          dwrap.className = 'qcoplang qshowlang';
          dwrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
          var dsel = document.createElement('select');
          dsel.setAttribute('aria-label', 'display language');
          availL.forEach(function (l) {
            var op = document.createElement('option');
            op.value = l; op.textContent = LANG_LABEL_JS[l] || l;
            dsel.appendChild(op);
          });
          dsel.value = e.l;
          dsel.addEventListener('change', function () { onDisplay(dsel.value); });
          dwrap.appendChild(dsel);
          box.appendChild(dwrap);
        }
        var icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
        var copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'qbtn qcopy';
        copy.innerHTML = icon + '<span>' + COPY_LABEL(false) + '</span>';
        var copyT = document.createElement('button');
        copyT.type = 'button';
        copyT.className = 'qbtn qcopy qcopy-t';
        copyT.innerHTML = icon + '<span>' + COPY_LABEL(true) + '</span>';
        var wrap = document.createElement('label');
        wrap.className = 'qcoplang';
        wrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 2.5 15.4 0 18M12 3c-2.5 2.6-2.5 15.4 0 18"/></svg>';
        var sel = document.createElement('select');
        sel.setAttribute('aria-label', 'copy language');
        var avail = langsFor(e);
        if (!avail.length) avail = [e.l];
        avail.forEach(function (l) {
          var op = document.createElement('option');
          op.value = l; op.textContent = LANG_LABEL_JS[l];
          sel.appendChild(op);
        });
        var savedCopy = loadCopyLang();
        sel.value = (savedCopy && avail.indexOf(savedCopy) >= 0) ? savedCopy : e.l;
        wrap.appendChild(sel);
        sel.addEventListener('change', function () {
          saveCopyLang(sel.value);
          $$('#qRes .qcoplang select').forEach(function (other) {
            if (other === sel) return;
            var row = other.closest('.qrow');
            var k = row ? row.getAttribute('data-k') : null;
            var entry = CUR[+k];
            var av = entry ? langsFor(entry) : [];
            if (av.indexOf(sel.value) >= 0) other.value = sel.value;
          });
        });
        copy.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); copyOne(e, sel.value, false); });
        copyT.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); copyOne(e, sel.value, true); });
        box.appendChild(copy);
        box.appendChild(copyT);
        box.appendChild(wrap);
        return box;
      }
      function COPY_LABEL(withTitle) {
        return t(withTitle ? 'Copy text + title' : 'Copy text');
      }

      function render(q) {
        if (q !== lastQ) return;
        var qn = normText(q).n.trim();
        qRes.innerHTML = '';
        qClear.hidden = !q;
        if (!qn) { qMeta.textContent = hintLabel(); return; }
        var arr = INDEX || [], out = [];
        CUR = [];
        for (var i = 0; i < arr.length; i++) {
          var e = arr[i];
          var inTitle = e._t.indexOf(qn) >= 0 || e._b.indexOf(qn) >= 0;
          var sn = snippetFor(e, qn);
          if (!sn && !inTitle) continue;
          if (!sn) sn = escHtml(e._raw.slice(0, 200)) + ' …';
          var same = e.l === currentLang() ? 0 : 2;
          out.push({ e: e, sn: sn, sc: same + (inTitle ? 0 : 1) });
        }
        out.sort(function (x, y) { return x.sc - y.sc; });
        qMeta.textContent = out.length ? resultsLabel(out.length) : emptyLabel();
        var re = looseRe(qn);
        CUR = out.map(function (o) { return o.e; });
        out.slice(0, 60).forEach(function (o, k) {
          var row = document.createElement('div');
          row.className = 'qrow';
          row.setAttribute('data-k', String(k));
          var hit = document.createElement('button');
          hit.type = 'button';
          hit.className = 'qhit';
          var shown = o.e;
          function paint(entry, snip) {
            shown = entry;
            var dir = LANG_DIR[entry.l] || 'ltr';
            var s = snip;
            if (s === undefined) {
              var qn2 = normText(lastQ).n.trim();
              s = snippetFor(entry, qn2);
              if (!s) s = escHtml(entry._raw.slice(0, 200)) + ' …';
            }
            hit.innerHTML =
              '<span class="qbook" dir="' + dir + '">' + hl(entry.bt, re) + ' · ' + (LANG_LABEL_JS[entry.l] || entry.l) + '</span>' +
              '<span class="qpart" dir="' + dir + '">' + hl(entry.t, re) + '</span>' +
              '<span class="qsnippet" dir="' + dir + '">' + s + '</span>';
          }
          paint(o.e, o.sn);
          hit.addEventListener('click', function () { goResult(shown, k); });
          row.appendChild(hit);
          row.appendChild(rowTools(o.e, function (lang) {
            var entry = BYKEY[o.e.b + '|' + o.e.n + '|' + lang];
            if (entry) paint(entry);
          }));
          qRes.appendChild(row);
        });
      }
      function goResult(e, k) {
        try { sessionStorage.setItem('albalagh.search', JSON.stringify({ q: lastQ, i: k })); } catch (err) {}
        location.href = e.u + '?lang=' + e.l + '&from=search';
      }
      function runSearch(q) {
        lastQ = q;
        if (INDEX) render(q);
        else loadIndex().then(function () { render(q); });
      }
      function openSearch() {
        searchSheetEl.classList.add('on');
        document.body.style.overflow = 'hidden';
        loadIndex();
        setTimeout(function () { try { qInput.focus(); } catch (err) {} }, 90);
      }
      function closeSearch() {
        searchSheetEl.classList.remove('on');
        document.body.style.overflow = '';
      }
      var btnSearch = $('#btnSearch');
      if (btnSearch) btnSearch.addEventListener('click', openSearch);
      $$('[data-close-search]', searchSheetEl).forEach(function (b) { b.addEventListener('click', closeSearch); });
      searchSheetEl.addEventListener('click', function (e) { if (e.target === searchSheetEl) closeSearch(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSearch(); });
      if (qClear) qClear.addEventListener('click', function () { qInput.value = ''; qInput.focus(); runSearch(''); });
      qInput.addEventListener('input', function () {
        var v = this.value;
        qClear.hidden = !v;
        clearTimeout(qTimer);
        qTimer = setTimeout(function () { runSearch(v); }, 60);
      });
      qInput.addEventListener('search', function () { runSearch(this.value); });
      setTimeout(loadIndex, 900);

      var backSearch = $('#backSearch');
      if (backSearch && searchState && searchState.q) {
        backSearch.href = '/?q=' + encodeURIComponent(searchState.q);
        backSearch.hidden = false;
      }
      var urlQ = null;
      try { urlQ = new URLSearchParams(location.search).get('q'); } catch (err) { urlQ = null; }
      if (urlQ) {
        openSearch();
        qInput.value = urlQ;
        runSearch(urlQ);
        if (searchState && searchState.q === urlQ) {
          setTimeout(function () {
            var row = qRes.querySelector('[data-k="' + searchState.i + '"]');
            if (row) {
              row.classList.add('hit');
              row.scrollIntoView({ block: 'center' });
            }
          }, 220);
        }
      }
    }

    /* ---------- اختيار اللغة أول زيارة ---------- */
    var pick = $('#langPick');
    if (pick) {
      var pickTitle = $('#pickTitle');
      var PICK_TITLE = {};
      function openPick() {
        if (pickTitle) pickTitle.textContent = t('@pickTitle');
        pick.classList.add('on');
        document.body.style.overflow = 'hidden';
        $$('[data-pick-lang]', pick).forEach(function (b) {
          b.setAttribute('aria-pressed', String(b.getAttribute('data-pick-lang') === currentLang()));
        });
      }
      $$('[data-pick-lang]', pick).forEach(function (b) {
        b.addEventListener('click', function () {
          var l = b.getAttribute('data-pick-lang');
          setLang(l);
          try { localStorage.setItem('albalagh.lang', l); } catch (e) {}
          pick.classList.remove('on');
          document.body.style.overflow = '';
        });
      });
      if (pickLang) openPick();
    }

    /* ---------- PWA ---------- */
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
      navigator.serviceWorker.ready.then(function () {
        var st = $('#offlineState');
        if (st) st.textContent = msg('offline');
      }).catch(function () {});
    }
    var installBtn = $('#btnInstall');
    if (installBtn && !window.__installPrompt) installBtn.hidden = true;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      window.__installPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });
    if (installBtn) {
      installBtn.addEventListener('click', function () {
        var p = window.__installPrompt;
        if (!p) return;
        p.prompt();
        window.__installPrompt = null;
        installBtn.hidden = true;
      });
    }

    function partBodyFor(lang) {
      var box = $('#partBody');
      if (!box) return '';
      var el = box.querySelector('.ploc[data-lang="' + lang + '"]');
      if (!el) return partText();
      var clone = el.cloneNode(true);
      Array.prototype.forEach.call(clone.querySelectorAll('.seg-acts, .copy-mini, button'), function (n) {
        if (n.parentNode) n.parentNode.removeChild(n);
      });
      return clone.innerText.trim();
    }
    function partTitleFor(lang) {
      var h = document.querySelector('.part-head h1 .ploc[data-lang="' + lang + '"]');
      return h ? h.innerText.trim() : partTitle();
    }
    function copyLangNow() {
      var s = $('#copyLangSel2');
      return s ? s.value : (loadCopyLang() || 'ar');
    }
    var copyBtn = $('[data-act="copy"]');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyText(partBodyFor(copyLangNow())).then(function () { toast(msg('copiedPart')); })
          .catch(function () { toast(msg('copyFail')); });
      });
    }
    var copyTitleBtn = $('[data-act="copy-title"]');
    if (copyTitleBtn) {
      copyTitleBtn.addEventListener('click', function () {
        var l = copyLangNow();
        copyText(partTitleFor(l) + '\n\n' + partBodyFor(l))
          .then(function () { toast(msg('copiedPart')); })
          .catch(function () { toast(msg('copyFail')); });
      });
    }
    var shareBtn = $('[data-act="share"]');
    if (shareBtn) shareBtn.addEventListener('click', sharePage);
  });
})();

(function () {
  var root = document.documentElement;
  function fitLangChip() {
    var s = document.getElementById('langSel');
    if (!s || !s.options.length) return;
    var cs = getComputedStyle(s);
    var txt = s.options[s.selectedIndex].text;
    var avail = s.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0) - 20;
    var ctx = document.createElement('canvas').getContext('2d');
    var size = 13;
    for (; size > 9.5; size -= 0.5) {
      ctx.font = (cs.fontWeight || '800') + ' ' + size + 'px ' + cs.fontFamily;
      if (ctx.measureText(txt).width <= avail) break;
    }
    s.style.fontSize = size + 'px';
  }
  /* بوابة أول عرض: نستنى الـCSS يتحمّل، بعدها الخطوط (بسقف زمني)، نضبط المقاسات وإحنا مخفيين، وبعدها كشف واحد */
  function cssApplied() {
    try { return getComputedStyle(root).getPropertyValue('--css-ready').trim() === '1'; } catch (e) { return true; }
  }
  function whenReady() {
    var t0 = Date.now();
    return new Promise(function (resolve) {
      (function poll() {
        if (!cssApplied() && Date.now() - t0 < 2200) return setTimeout(poll, 25);
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          var p = (document.fonts && document.fonts.ready) ? document.fonts.ready.catch(function () {}) : Promise.resolve();
          p.then(resolve);
        }); });
      })();
    });
  }
  var revealed = false;
  function reveal() {
    if (revealed) return;
    revealed = true;
    fitLangChip();
    root.classList.remove('booting');
  }
  whenReady().then(reveal);
  setTimeout(reveal, 2400);          /* أمان: لو أي حاجة فشلت، الصفحة تبان */
  var sel = document.getElementById('langSel');
  if (sel) sel.addEventListener('change', function () { setTimeout(fitLangChip, 0); });
  window.addEventListener('resize', fitLangChip);
})();
