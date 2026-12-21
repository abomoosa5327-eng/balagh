import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';

const ROOT = path.dirname(url.fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
const CONTENT = path.join(ROOT, 'content', 'sections');
const DIST = path.join(ROOT, 'dist');

const SITE = {
  name: 'بلاغ',
  latin: 'BALAGH',
  full: 'منصة بلاغ — رسالة الإسلام بلغات العالم',
  tagline: {
    ar: 'نصوص دعوية جاهزة، بلغات متعددة، لمساعدة الدعاة على التعريف بالإسلام والتواصل مع غير المسلمين',
    en: 'Ready-made dawah texts in many languages, to help du‘at introduce Islam and reach non-Muslims',
    es: 'Textos de da‘wa listos, en varios idiomas, para ayudar a los predicadores a presentar el islam y llegar a los no musulmanes'
  },
  base: process.env.SITE_URL || ''
};

const ORIGIN = process.env.SITE_ORIGIN || 'https://balagh.pages.dev';

let LANGS = ['ar', 'en', 'es'];
const LANG_LABEL = {
  ar: 'العربية', en: 'English', es: 'Español', pt: 'Português', fr: 'Français', ur: 'اردو',
  id: 'Bahasa Indonesia', tr: 'Türkçe', hi: 'हिन्दी', ru: 'Русский', sw: 'Kiswahili',
  fa: 'فارسی', bn: 'বাংলা', zh: '中文', de: 'Deutsch', it: 'Italiano', nl: 'Nederlands',
  sv: 'Svenska', cs: 'Čeština', sq: 'Shqip', hu: 'Magyar', uk: 'Українська', bs: 'Bosanski',
  ps: 'پښتو', ka: 'ქართული', am: 'አማርኛ', as: 'অসমীয়া', th: 'ไทย', vi: 'Tiếng Việt',
  tl: 'Tagalog', si: 'සිංහල', ug: 'ئۇيغۇرچە', bm: 'Bamanankan', ak: 'Akan', ku: 'Kurdî',
  gu: 'ગુજરાતી', ha: 'Hausa', ln: 'Lingála', lg: 'Luganda', rw: 'Kinyarwanda', ky: 'Кыргызча',
  tg: 'Тоҷикӣ', az: 'Azərbaycanca', ro: 'Română', bg: 'Български', af: 'Afrikaans',
  mn: 'Монгол', my: 'မြန်မာ', ne: 'नेपाली', uz: 'Oʻzbekcha', yo: 'Yorùbá', sn: 'chiShona',
  wo: 'Wolof', om: 'Oromoo', ff: 'Fulfulde', ig: 'Igbo', kn: 'ಕನ್ನಡ', ta: 'தமிழ்', te: 'తెలుగు',
  hr: 'Hrvatski', el: 'Ελληνικά', lt: 'Lietuvių', fi: 'Suomi', da: 'Dansk', mg: 'Malagasy',
  mk: 'Македонски', lo: 'ລາວ', ml: 'മലയാളം', mos: 'Mooré', pl: 'Polski', prs: 'دری', sr: 'Српски', mn2: 'x'
};
delete LANG_LABEL.mn2;
Object.assign(LANG_LABEL, { km: 'ខ្មែរ', kn: 'ಕನ್ನಡ', ja: '日本語', ko: '한국어', sk: 'Slovenčina', no: 'Norsk', sl: "Slovenščina", bas: "Ɓàsàa", kmr: 'کورمانجی' });
const LANG_NAME = (l) => LANG_LABEL[l] || l;
const RTL = ['ar', 'ur', 'fa', 'ps', 'ug', 'he', 'kmr', 'prs'];
const LANG_DIR = new Proxy({}, { get: (t, k) => (RTL.indexOf(String(k)) >= 0 ? 'rtl' : 'ltr') });
function contentLangs(x) {
  const set = new Set(Object.keys(x.locales || {}));
  (x.topics || []).forEach((t) => Object.keys(t.locales || {}).forEach((l) => set.add(l)));
  return [...set];
}
/* لغة عنصر: نصها إن وُجد، وإلا العربي */
function topicLoc(t, l) {
  const L = t.locales || {};
  const cur = L[l];
  if (cur && String(cur.title || '').trim() !== '') return cur;
  const ar = L[(t.defaultLang || 'ar')] || L.ar;
  if (ar) return ar;
  const anyFull = Object.values(L).filter((x) => x && String(x.title || '').trim() !== '')[0];
  return cur || anyFull || { title: '', parts: [] };
}
/* شكل القسم كأنه لغة واحدة: عنوان + وصف + عناصر بلغة واحدة (للبناء فقط) */
function secLoc(s, l) {
  const base = s.locales[l] || s.locales[s.defaultLang || 'ar'] || Object.values(s.locales || {})[0] || {};
  return {
    title: base.title,
    description: base.description,
    source: base.source,
    topics: (s.topics || []).map((t) => {
      const tl = topicLoc(t, l);
      return { slug: t.slug, title: tl.title || '', summary: tl.summary || '', source: tl.source, parts: tl.parts || [] };
    })
  };
}

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/* الترجمة: مفتاح كل نص هو نسخته الإنجليزية، والقيم في i18n.json */
const TR = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n.json'), 'utf8'));
const norm = (x) => String(x).replace(/\s+/g, ' ').trim();
const I18N = {};   /* lang -> { key: text } */
for (const [k, per] of Object.entries(TR)) {
  const key = norm(k);
  for (const [l, v] of Object.entries(per)) { (I18N[l] = I18N[l] || {})[key] = v; }
}
function tr(l, en, ar, es) {
  const hit = I18N[l] && I18N[l][norm(en)];
  if (hit) return hit;
  if (l === 'ar' && ar) return ar;
  if (l === 'es' && es) return es;
  return en;
}
/* نص بكل لغات الموقع: العربي ظاهر افتراضيًا، والباقي مخفي لحد ما JS يبدّله */
function T(ar, en, es, tag = 'span') {
  return LANGS.map((l, i) =>
    `<${tag} class="loc" data-lang="${l}" dir="${LANG_DIR[l]}"${i ? ' hidden' : ''}>${tr(l, en, ar, es)}</${tag}>`).join('');
}
/* نفس الترجمة كخصائص data-ph-XX / data-tt-XX */
function ATTR(prefix, ar, en, es) {
  return LANGS.map((l) => ` data-${prefix}-${l}="${esc(tr(l, en, ar, es))}"`).join('');
}

/* عنوان محتوى بكل لغات الكتاب: span لكل لغة موجودة، والعربي ظاهر افتراضيًا */
function TL(book, fn, extraCls = '') {
  const have = contentLangs(book);
  const fb = have.indexOf('en') >= 0 ? 'en' : have[0];
  return LANGS.map((l, i) => {
    const src = have.indexOf(l) >= 0 ? l : fb;
    /* لو الترجمة فاضية في اللغة دي، بنرجع للغة الأساسية بدل ما نطلع سطر فاضي */
    const own = have.indexOf(l) >= 0 ? fn(l) : null;
    const useOwn = own != null && String(own).trim() !== '';
    const v = useOwn ? own : fn(src);
    const dir = LANG_DIR[useOwn ? l : src];
    return `<span class="loc${extraCls ? ' ' + extraCls : ''}" data-lang="${l}" dir="${dir}"${i ? ' hidden' : ''}>${esc(v == null ? '' : v)}</span>`;
  }).join('');
}


/* مراجع الآيات: بنلفّها في <bdi dir="ltr"> عشان الأقواس والمدى ما يتقلبوش في نص RTL */
const REF_RE = /(\[[^\[\]]{0,80}\p{Nd}[^\[\]]{0,80}\]|\([^()]{0,80}\p{Nd}[^()]{0,80}\))/gu;
const REF_LIKE = /\p{Nd}\s*[:\-–—,،]/u;
const VERSE_RE = /(\uFD3F[\s\S]{1,1200}?\uFD3E)/g;
function wrapVerses(html) {
  return html.replace(VERSE_RE, (m) => `<span class="quran">${m}</span>`);
}
const AR_LETTER = /[\u0621-\u064A\u0660-\u0669\u06F0-\u06F9\u0671]/;
function wrapRefs(html) {
  return html.replace(REF_RE, (m) => {
    if (!REF_LIKE.test(m)) return m;
    m = m.replace(/ /g, '\u00a0');   // مسافات غير قابلة للكسر + تمنع تقليب الأرقام
    // مرجع فيه كلمة عربية: نعزله بس من غير ما نغيّر اتجاهه (يقرأ صح في RTL)
    return AR_LETTER.test(m) ? `<bdi class="ref">${m}</bdi>` : `<bdi class="ref" dir="ltr">${m}</bdi>`;
  });
}

function blocksOf(part) {
  return part.blocks || (part.paragraphs || []).map((p) => ({ type: 'text', text: p }));
}
function partText(part) {
  return blocksOf(part).map((b) => b.text).join('\n\n');
}
/* النصوص الفعلية للعنصر: بنسيب الأجزاء اللي لسه مفيهاش نص في اللغة دي */
function partsOf(t) {
  return (t.parts || []).filter((p) => String(partText(p) || '').trim() !== '');
}
function loc(book, lang) {
  return book.locales[lang] || book.locales[book.defaultLang || 'ar'] || Object.values(book.locales)[0];
}
function bookTitle(book, lang) { return loc(book, lang).title; }

const ICON = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
<rect x="1.5" y="1.5" width="45" height="45" rx="14" fill="#0B3A6C"/>
<rect x="6" y="6" width="36" height="36" rx="10" fill="none" stroke="#C49A52" stroke-opacity=".55"/>
<path d="M24 16.5c-2.3-1.7-5.1-2.5-9.2-2.5v17.6c4.1 0 6.9.8 9.2 2.5z" fill="#C49A52"/>
<path d="M24 16.5c2.3-1.7 5.1-2.5 9.2-2.5v17.6c-4.1 0-6.9.8-9.2 2.5z" fill="#F0D9A8"/>
</svg>`;

function head({ titles, description, canonical, alt = null, bodyClass = '', attrs = '' }) {
  const altLinks = alt
    ? Object.entries(alt).map(([l, href]) => `<link rel="alternate" hreflang="${l}" href="${esc(href)}">`).join('\n')
    : '';
  return `<!doctype html>
<html lang="ar" dir="rtl" data-lang="ar"${LANGS.map((l) => ` data-title-${l}="${esc(titles[l] || titles.en || titles.ar)}"`).join('')}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(titles.ar)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0B3A6C" id="metaTheme">
<style>html.booting body{visibility:hidden!important}</style>
<script>document.documentElement.classList.add('booting');setTimeout(function(){document.documentElement.classList.remove('booting')},2600);</script>
<link rel="stylesheet" href="/styles.css">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Lalezar-400-ar.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Lalezar-400-latin.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Tajawal-400-ar.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Tajawal-400-latin.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Tajawal-700-ar.woff2">
<link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/Tajawal-700-latin.woff2">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/icon.svg">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:title" content="${esc(titles.ar)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:locale" content="ar_AR">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
${altLinks}
</head>
<body class="${bodyClass}"${attrs}>`;
}

function header(active = '') {
  const opts = LANGS.map((l) => `<option value="${l}">${LANG_NAME(l)}</option>`).join('');
  return `<header class="top"><div class="wrap">
  <a class="brand" href="/" aria-label="${SITE.name}">
    ${ICON}
    <span><b>${SITE.name}</b><small>${SITE.latin}</small></span>
  </a>
  <nav><a href="/"${active === 'home' ? ' aria-current="page"' : ''}>${T('الأقسام', 'Sections', 'Secciones')}</a></nav>
  <label class="langsel"><select id="langSel" aria-label="Language">${opts}</select></label>
  <button class="gearbtn" id="btnSearch" type="button" aria-label="search">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4.2-4.2"/></svg>
  </button>
  <button class="gearbtn" id="btnSettings" type="button" aria-label="settings">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
  </button>
</div></header>`;
}

function footer() { return ''; }

function cover(book, cls = '') {
  const first = loc(book, 'ar');
  const inner = first.cover
    ? `<img src="${esc(first.cover)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`
    : `<div class="cover-in">
      <h4>${TL(book, (l) => bookTitle(book, l))}</h4>
      <span class="cover-rule"></span>
    </div>`;
  return `<div class="cover ${cls}">${inner}</div>`;
}

/* خيارات بطاقة الدعوة */
const CARD_THEMES = [
  ['paper', 'ورقي', '#FBF3DF'], ['white', 'أبيض', '#FFFFFF'], ['cream', 'كريمي', '#FDF4DE'],
  ['sand', 'رملي', '#EFDAB0'], ['gold', 'ذهبي', '#EDCE84'], ['mint', 'نعناعي', '#DDEEE2'],
  ['rose', 'وردي', '#F8DFD7'], ['sky', 'سماوي', '#DCE8F5'], ['navy', 'كحلي', '#0B3A6C'],
  ['green', 'أخضر', '#0C412C'], ['ink', 'حبري', '#17161E'], ['plum', 'برقوقي', '#2A1539']
];
const CARD_FONTS = [
  ['Lalezar', 'لاله زار'], ['Tajawal', 'تجوال'], ['Amiri', 'أميري'], ['Aref Ruqaa', 'عارف رقعة'],
  ['Reem Kufi', 'ريم كوفي'], ['El Messiri', 'المسيري'], ['Cairo', 'القاهرة'], ['Almarai', 'المراعي'],
  ['Noto Naskh Arabic', 'نسخ'], ['Rakkas', 'رقّاص'], ['Katibeh', 'كاتبة'], ['Marhey', 'مرح'],
  ['Harmattan', 'هرمتان'], ['Baloo Bhaijaan 2', 'بالو'], ['Scheherazade New', 'شهرزاد'],
  ['Lateef', 'لطيف'], ['Markazi Text', 'مركزي'], ['Alexandria', 'إسكندرية'], ['IBM Plex Sans Arabic', 'IBM بلكس'],
  ['Noto Kufi Arabic', 'كوفي'], ['Readex Pro', 'ريدكس'], ['Kufam', 'كوفام'], ['Changa', 'تشانغا'],
  ['Mada', 'مدى'], ['Gulzar', 'گلزار'], ['Noto Nastaliq Urdu', 'نستعليق أوردو']
];
const CARD_FONTS_LATIN = [
  ['Playfair Display', 'Playfair Display'], ['Cormorant Garamond', 'Cormorant Garamond'], ['Cinzel', 'Cinzel'],
  ['EB Garamond', 'EB Garamond'], ['Lora', 'Lora'], ['Merriweather', 'Merriweather'],
  ['Source Serif 4', 'Source Serif'], ['Libre Baskerville', 'Libre Baskerville'], ['Crimson Pro', 'Crimson Pro'],
  ['Spectral', 'Spectral'], ['Inter', 'Inter'], ['Manrope', 'Manrope'], ['Nunito Sans', 'Nunito Sans'],
  ['Montserrat', 'Montserrat'], ['Poppins', 'Poppins'],
  ['Bodoni Moda', 'Bodoni Moda'], ['DM Serif Display', 'DM Serif'], ['Fraunces', 'Fraunces'],
  ['Libre Caslon Text', 'Caslon'], ['Cardo', 'Cardo'], ['Alegreya', 'Alegreya'],
  ['Josefin Sans', 'Josefin Sans'], ['Outfit', 'Outfit'], ['Sora', 'Sora'], ['Barlow', 'Barlow']
];
const CARD_FRAMES = [
  ['corners', 'زوايا', 'Corners', 'Esquinas'], ['double', 'إطار مزدوج', 'Double frame', 'Marco doble'],
  ['arabesque', 'أرابيسك', 'Arabesque', 'Arabesco'], ['stars', 'نجوم', 'Stars', 'Estrellas'],
  ['bars', 'أشرطة', 'Bars', 'Barras'], ['arcs', 'أقواس', 'Arcs', 'Arcos'],
  ['khatam', 'خاتم', 'Khatam', 'Khatam'], ['dots', 'نقاط', 'Dots', 'Puntos'],
  ['none', 'بدون', 'None', 'Ninguno']
];
const CARD_DIVIDERS = [
  ['diamond', 'معيّن', 'Diamond', 'Rombo'], ['line', 'خط', 'Line', 'Línea'],
  ['dots', 'نقاط', 'Dots', 'Puntos'], ['star', 'نجمة', 'Star', 'Estrella'],
  ['ornament', 'زخرفة', 'Ornament', 'Ornamento'], ['wave', 'موجة', 'Wave', 'Onda'],
  ['none', 'بدون', 'None', 'Ninguno']
];
const DIRS = [['right', 'يمين', 'Right', 'Derecha'], ['center', 'وسط', 'Center', 'Centro'], ['left', 'شمال', 'Left', 'Izquierda']];

function cardOptions() {
  /* أزرار مصمم الكارت بتتولّد في المتصفح من القائمة المضغوطة دي بدل ما تتكرر في كل صفحة */
  const THEME_EN = { paper: 'Paper', white: 'White', cream: 'Cream', sand: 'Sand', gold: 'Gold', mint: 'Mint',
    rose: 'Rose', sky: 'Sky', navy: 'Navy', green: 'Green', ink: 'Ink', plum: 'Plum' };
  const cardData = {
    themes: CARD_THEMES.map(([id, ar, color]) => [id, color, THEME_EN[id]]),
    fonts: CARD_FONTS.map(([id, label]) => [id, label]),
    latin: CARD_FONTS_LATIN.map(([id, label]) => [id, label]),
    frames: CARD_FRAMES.map(([id, ar, en, es]) => [id, ar, en, es]),
    dividers: CARD_DIVIDERS.map(([id, ar, en, es]) => [id, ar, en, es]),
    dirs: DIRS.map(([id, ar, en, es]) => [id, ar, en, es])
  };
  return `<script id="cardData" type="application/json">${JSON.stringify(cardData)}</script>
      <div class="opt-group"><span class="opt-label">${T('اتجاه النص', 'Text direction', 'Dirección del texto')}</span><div class="pills" data-pills="dirs"></div></div>
      <div class="opt-group"><span class="opt-label">${T('الخلفية', 'Background', 'Fondo')}</span><div class="swatches" data-pills="themes"></div></div>
      <div class="opt-group"><span class="opt-label">${T('خط العنوان', 'Title font', 'Fuente del título')}</span><div class="pills" data-pills="title-font"></div></div>
      <div class="opt-group"><span class="opt-label">${T('خط النص', 'Body text', 'Fuente del texto')}</span><div class="pills" data-pills="body-font"></div></div>
      <div class="opt-group"><span class="opt-label">${T('الزخرفة', 'Ornament', 'Ornamento')}</span><div class="pills" data-pills="frames"></div></div>
      <div class="opt-group"><span class="opt-label">${T('الفاصل', 'Divider', 'Separador')}</span><div class="pills" data-pills="dividers"></div></div>`;
}

function settingsSheet() {
  const sigRows = LANGS.map((l) => `<div class="sigrow"><span class="siglang">${LANG_LABEL[l]}</span>
      <input class="siginput" data-sig-input="${l}" type="text" maxlength="40" autocomplete="off" placeholder="${esc(tr(l, 'Signature', 'التوقيع', 'Firma'))}">
      <button class="pill" type="button" data-sig-add="${l}">+</button></div>
    <div class="pills siglist" data-sig-list="${l}"></div>`).join('');
  return `<div class="sheet" id="settingsSheet" role="dialog" aria-modal="true">
  <div class="sheet-box">
    <div class="sheet-top"><b>${T('الإعدادات', 'Settings', 'Ajustes')}</b>
      <button type="button" data-close-settings aria-label="close">×</button></div>
    <div class="sheet-edit">
      <div class="opt-group"><span class="opt-label">${T('المظهر', 'Appearance', 'Apariencia')}</span>
        <div class="pills">
          <button class="pill" type="button" data-set-theme="light" aria-pressed="true">${T('فاتح', 'Light', 'Claro')}</button>
          <button class="pill" type="button" data-set-theme="dark" aria-pressed="false">${T('مظلم', 'Dark', 'Oscuro')}</button>
        </div></div>
      <div class="opt-group"><span class="opt-label">${T('تثبيت التطبيق', 'Install the app', 'Instalar la app')}</span>
        <p class="hint">${T('ثبّت الموقع على الشاشة الرئيسية. كل نصوص الكتب بكل اللغات بتتحفظ على جهازك من أول زيارة، والموقع بيفتح ويشتغل من غير إنترنت.',
          'Install it on your home screen. Every book in every language is saved on your device from the first visit, and the site opens and works offline.',
          'Instálalo en tu pantalla de inicio. Todos los libros en todos los idiomas se guardan en tu dispositivo desde la primera visita, y el sitio funciona sin conexión.')}</p>
        <div class="pills"><button class="btn btn-navy" id="btnInstall" type="button" hidden>${T('تثبيت على الشاشة الرئيسية', 'Install on home screen', 'Instalar en la pantalla de inicio')}</button></div>
        <span class="hint" id="offlineState"></span></div>
      <div class="opt-group"><span class="opt-label">${T('الحجم الافتراضي لنص البطاقة', 'Default card text size', 'Tamaño por defecto del texto')}</span>
        <input type="range" id="sDefault" min="60" max="140" step="5" value="100"></div>
      <div class="opt-group"><span class="opt-label">${T('توقيعات افتراضية لكل لغة', 'Default signatures per language', 'Firmas por defecto por idioma')}</span>
        <p class="hint">${T('أي تصميم في اللغة دي بيتحط فيه أول توقيع تلقائيًا، وتقدر تختار غيره من محرر البطاقة.',
          'Every card in that language starts with the first signature, and you can pick another one in the card editor.',
          'Cada tarjeta en ese idioma empieza con la primera firma, y puedes elegir otra en el editor.')}</p>
        ${sigRows}</div>
    </div>
    <div class="sheet-actions"><button class="btn btn-soft" id="btnCloseSettings" type="button">${T('تم', 'Done', 'Listo')}</button></div>
  </div>
</div>`;
}

function sectionUrl(s) { return `/${s.slug}/`; }
function topicUrl(s, t) { return `/${s.slug}/${t.slug}/`; }
function topicTextOf(t) {
  return partsOf(t).map((p) => ((p.title ? p.title + '\n\n' : '') + partText(p))).join('\n\n');
}
function topicList(s) {
  const ar = secLoc(s, 'ar');
  return (ar.topics || []).map((t) => `<li>${esc(t.title)}</li>`).join('');
}


function langPicker() {
  const names = { ar: 'العربية', en: 'English', es: 'Español', ur: 'اردو', pt: 'Português', fr: 'Français',
    id: 'Bahasa Indonesia', tr: 'Türkçe', hi: 'हिन्दी', ru: 'Русский', sw: 'Kiswahili', de: 'Deutsch',
    bn: 'বাংলা', fa: 'فارسی', zh: '中文', ja: '日本語', ml: 'മലയാളം', ta: 'தமிழ்', so: 'Soomaali',
    am: 'አማርኛ', ha: 'Hausa', yo: 'Yorùbá', ps: 'پښتو', ku: 'Kurdî', az: 'Azərbaycanca', uz: 'Oʻzbekcha',
    kk: 'Қазақша', bs: 'Bosanski', sq: 'Shqip', nl: 'Nederlands', it: 'Italiano', th: 'ไทย', vi: 'Tiếng Việt',
    fil: 'Filipino', ms: 'Bahasa Melayu', ne: 'नेपाली', si: 'සිංහල', ka: 'ქართული', hy: 'Հայերեն', tg: 'Тоҷикӣ' };
  const btns = LANGS.map((l) => `<button type="button" class="pickbtn" data-pick-lang="${l}" dir="${LANG_DIR[l]}">${names[l] || LANG_NAME(l)}</button>`).join('');
  return `<div class="sheet" id="langPick" role="dialog" aria-modal="true">
  <div class="pickbox">
    <div class="picktitle" id="pickTitle">اختر اللغة التي تفضلها</div>
    <div class="picklangs">${btns}</div>
  </div>
</div>`;
}

function searchSheet() {
  return `<div class="sheet" id="searchSheet" role="dialog" aria-modal="true" aria-label="search">
  <div class="sheet-box">
    <div class="sheet-top"><b>${T('بحث', 'Search', 'Buscar')}</b>
      <button type="button" data-close-search aria-label="close">×</button></div>
    <div class="search-bar">
      <input id="qInput" type="search" autocomplete="off" enterkeyhint="search" dir="auto"
${ATTR('ph', 'اكتب كلمة: الله، الإيمان، عيسى...', 'Type a word: god, faith, jesus...', 'Escribe una palabra: dios, fe, jesús...')}>
      <button class="qclear" id="qClear" type="button" aria-label="clear" hidden>×</button>
    </div>
    <div class="search-meta" id="qMeta"></div>
    <div class="search-results" id="qRes"></div>
  </div>
</div>`;
}


/* عدد العناصر بصيغة عربية صحيحة، وعدد اللغات المتاحة في القسم */
function arCount(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}
function countLabel(n) {
  return T(
    arCount(n, 'جزء واحد', 'جزئين', 'أجزاء', 'جزءًا'),
    n === 1 ? '1 part' : `${n} parts`,
    n === 1 ? '1 parte' : `${n} partes`
  );
}
function langCountLabel(n) {
  return T(
    arCount(n, 'لغة واحدة', 'لغتان', 'لغات', 'لغة'),
    n === 1 ? '1 language' : `${n} languages`,
    n === 1 ? '1 idioma' : `${n} idiomas`
  );
}
/* عدد اللغات المتاحة فعليًا لكل كتاب — من بيانات الكتاب نفسها */
function langChip(x) {
  const n = contentLangs(x).length;
  const GL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 2.6 15.4 0 18-2.6-2.6-2.6-15.4 0-18z"/></svg>`;
  return `<span class="chip chip-lang" title="${n}">${GL}${langCountLabel(n)}</span>`;
}

/* ---------------- الصفحة الرئيسية ---------------- */
/* ---------------- الصفحة الرئيسية ---------------- */
function homePage(sections) {
  const cards = sections.map((s) => {
    const ar = secLoc(s, 'ar');
    const n = (ar.topics || []).length;
    const soon = !!s.comingSoon;
    const lists = contentLangs(s).map((l, i) => `<ol class="toc loc${n > 5 ? ' is-collapsed' : ''}" data-lang="${l}" dir="${LANG_DIR[l]}"${i ? ' hidden' : ''}>${((secLoc(s, l).topics) || [])
      .map((t) => `<li>${esc(t.title)}</li>`).join('')}</ol>`).join('');
    const inner = `${cover(s)}
      <div class="book-info">
        <h3>${TL(s, (l) => secLoc(s, l).title)}</h3>
        <div class="meta">${soon ? `<span class="chip chip-soon">${T('قريبًا', 'Soon', 'Pronto')}</span>` : `<span class="chip">${countLabel(n)}</span>`}${langChip(s)}</div>
      </div>
      ${n ? `<div class="toc-wrap"><span class="toc-title">${T('عناصر القسم', 'Section items', 'Elementos de la sección')}</span>${lists}${n > 5
        ? `<button class="toc-more" type="button" data-toc-more${ATTR('more', 'عرض المزيد', 'Show more', 'Ver más')}${ATTR('less', 'إخفاء', 'Hide', 'Ocultar')}>${T('عرض المزيد', 'Show more', 'Ver más')}</button>` : ''}</div>` : ''}`;
    return soon
      ? `<div class="book-card is-soon" data-has="${contentLangs(s).join(' ')}">${inner}</div>`
      : `<a class="book-card" href="${sectionUrl(s)}" data-has="${contentLangs(s).join(' ')}">${inner}</a>`;
  }).join('\n');

  const body = `${header('home')}
<main>
  <section class="hero"><div class="wrap">
    <span class="eyebrow">${T('رسالة الإسلام بلغات العالم', 'The message of Islam in the languages of the world', 'El mensaje del islam en los idiomas del mundo')}</span>
    <h1 class="banner">${SITE.name}</h1>
    <p class="lead">${T(SITE.tagline.ar, SITE.tagline.en, SITE.tagline.es)}</p>
  </div></section>
  <section><div class="wrap">
    <h2 class="sec-title">${T('الأقسام', 'Sections', 'Secciones')}</h2>
    <div class="books">${cards}</div>
  </div></section>
  <section class="howto"><div class="wrap">
    <h2 class="sec-title">${T('كيف تستخدم المنصة', 'How to use it', 'Cómo se usa')}</h2>
    <ol class="steps">
      <li><b>1</b><span>${T('اختر القسم المناسب للموضوع الذي تتكلم فيه.', 'Pick the section that fits your topic.', 'Elige la sección que corresponde a tu tema.')}</span></li>
      <li><b>2</b><span>${T('افتح العنصر واقرأ النص، وبدّل لغة العرض كما تريد.', 'Open the item, read the text and switch the display language.', 'Abre el elemento, lee el texto y cambia el idioma de lectura.')}</span></li>
      <li><b>3</b><span>${T('انسخ النص أو النص مع العنوان، أو صمّم منه بطاقة دعوية.', 'Copy the text or the text with its title, or turn it into a dawah card.', 'Copia el texto o el texto con su título, o crea una tarjeta de da‘wa.')}</span></li>
    </ol>
  </div></section>
</main>
${footer()}
${settingsSheet()}
${searchSheet()}
${langPicker()}
<script src="/i18n.js"></script>
<script src="/app.js" defer></script>
</body></html>`;

  return head({
    titles: {
      ar: `${SITE.full}`,
      en: `${SITE.name} — ${SITE.tagline.en}`,
      es: `${SITE.name} — ${SITE.tagline.es}`
    },
    description: SITE.tagline.ar,
    canonical: SITE.base + '/',
    alt: Object.assign(
      Object.fromEntries(LANGS.map((l) => [l, ORIGIN + '/?lang=' + l])),
      { 'x-default': ORIGIN + '/' }
    )
  }) + body;
}


/* عرض القراءة: نص واحد في صفحة مستقلة داخل نفس الصفحة + رجوع للقائمة */
function readerBlock() {
  return `<div id="reader" hidden>
    <button class="reader-back" type="button" id="readerBack">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>
      <span>${T('رجوع للقائمة', 'Back to the list', 'Volver a la lista')}</span>
    </button>
    <h2 id="readerTitle" class="reader-title"></h2>
    <div id="readerBody" class="reader-body"></div>
    <div class="reader-acts">
      <button class="btn btn-go" id="readerCopyText" type="button">${T('نسخ النص', 'Copy text', 'Copiar texto')}</button>
      <button class="btn btn-gold" id="readerCopyTitle" type="button">${T('نسخ + العنوان', 'Copy + title', 'Copiar + título')}</button>
    </div>
  </div>`;
}

/* ---------------- صفحة القسم ---------------- */
function sectionPage(s) {
  const ar = secLoc(s, 'ar');
  const topics = ar.topics || [];
  const data = {};
  contentLangs(s).forEach((l) => { data[l] = (secLoc(s, l).topics || []).map(topicTextOf); });
  for (const [l, arr] of Object.entries(data)) write(path.join(s.slug, 'topics', l + '.json'), JSON.stringify(arr));

  /* صفحة القسم: قائمة العناصر المرقّمة، كلها مقفولة، والصف بيفتح صفحة العنصر */
  const partsData = {}, titlesData = {};
  contentLangs(s).forEach((l) => {
    const list = secLoc(s, l).topics || [];
    partsData[l] = list.map(topicTextOf);
    titlesData[l] = list.map((t) => t.title || '');
  });
  const totalItems = topics.length;

  const rows = topics.map((t, i) => `<li class="seg-item">
      <div class="seg-row">
        <a class="seg-toggle" href="${topicUrl(s, t)}" aria-expanded="false">
          <span class="pnum">${i + 1}</span>
          <span class="seg-title">${TL(s, (l) => ((secLoc(s, l).topics || [])[i] || {}).title || '')}</span>
          <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>
        </a>
        <button class="copy-mini" type="button" data-copy-part="${i + 1}">${T('نسخ', 'Copy', 'Copiar')}</button>
      </div>
    </li>`).join('\n');

  const empty = `<p class="empty">${T('لا توجد عناصر في هذا القسم بعد.', 'This section has no items yet.', 'Esta sección todavía no tiene elementos.')}</p>`;

  const body = `${header()}
<main><div class="wrap">
  <nav class="crumbs"><a href="/">${T('الأقسام', 'Sections', 'Secciones')}</a><span>/</span><span>${TL(s, (l) => secLoc(s, l).title)}</span></nav>
  <div class="sec-slim">
    <h1>${TL(s, (l) => secLoc(s, l).title)}</h1>
    <p class="sec-desc-lg">${TL(s, (l) => secLoc(s, l).description || '')}</p>
    <div class="meta"><span class="chip">${countLabel(totalItems)}</span>${langChip(s)}</div>
  </div>

  <div class="copylang-bar">
    <label class="copylang" for="copyLangSel2"><span>${T('لغة النسخ', 'Copy language', 'Idioma de copia')}</span>
      <select id="copyLangSel2">${contentLangs(s).map((l) => `<option value="${l}">${LANG_LABEL[l] || l}</option>`).join('')}</select>
    </label>
  </div>
  <div id="partBody">${totalItems ? `<ol class="seg-list">${rows}</ol>` : empty}</div>
</div></main>
${footer()}
${settingsSheet()}
${searchSheet()}
${langPicker()}
<script type="application/json" id="partsBase">{"base":"/${s.slug}/topics/"}</script>
<script type="application/json" id="partsData">${JSON.stringify(partsData)}</script>
<script type="application/json" id="partTitles">${JSON.stringify(titlesData)}</script>
<script src="/i18n.js"></script>
<script src="/app.js" defer></script>
</body></html>`;

  return head({
    titles: Object.fromEntries(contentLangs(s).map((l) => [l, `${secLoc(s, l).title} — ${SITE.name}`])),
    description: ar.description || ar.title,
    canonical: SITE.base + sectionUrl(s),
    alt: Object.assign(
      Object.fromEntries(contentLangs(s).map((l) => [l, ORIGIN + sectionUrl(s) + '?lang=' + l])),
      { 'x-default': ORIGIN + sectionUrl(s) }
    )
  }) + body;
}

/* ---------------- صفحة الجزء ---------------- */
/* ---------------- صفحة العنصر ---------------- */
function topicPage(s, index) {
  const ar = secLoc(s, 'ar');
  const topics = ar.topics || [];
  const partsData = {}, titlesData = {};
  contentLangs(s).forEach((l) => {
    const t = (secLoc(s, l).topics || [])[index] || { parts: [] };
    partsData[l] = partsOf(t).map(partText);
    titlesData[l] = partsOf(t).map((p) => p.title || '');
  });

  const bodies = contentLangs(s).map((l) => {
    const t = (secLoc(s, l).topics || [])[index] || { parts: [] };
    const partsArr = partsOf(t);
    if (partsArr.length === 1) {
      /* نص واحد: يتعرض للقراءة على طول، من غير صف يتفتح */
      const p0 = partsArr[0];
      return `<div class="body ploc" data-lang="${l}" lang="${l}" dir="${LANG_DIR[l]}"${l === 'ar' ? '' : ' hidden'}>
      <div class="single-text">
${blocksOf(p0).map((bb) => bb.type === 'heading' ? `        <h3>${esc(bb.text)}</h3>` : `        <p>${wrapVerses(wrapRefs(esc(bb.text)))}</p>`).join('\n')}
      </div>
    </div>`;
    }
    const items = partsOf(t).map((p, pi) => `<li class="seg-item">
      <div class="seg-row">
        <button class="seg-toggle" type="button" data-reader="${pi + 1}" aria-expanded="false">
          <span class="pnum">${pi + 1}</span>
          <span class="seg-title">${esc(p.title || '')}</span>
          <svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>
        </button>
        <button class="copy-mini" type="button" data-copy-part="${pi + 1}">${T('نسخ', 'Copy', 'Copiar')}</button>
      </div>
      <div class="seg-body" hidden>
${blocksOf(p).map((b) => b.type === 'heading' ? `        <h3>${esc(b.text)}</h3>` : `        <p>${wrapVerses(wrapRefs(esc(b.text)))}</p>`).join('\n')}
        <div class="seg-acts">
          <button class="copy-mini" type="button" data-copy-part="${pi + 1}">${T('نسخ النص', 'Copy text', 'Copiar texto')}</button>
          <button class="copy-mini" type="button" data-copy-part-title="${pi + 1}">${T('نسخ + العنوان', 'Copy + title', 'Copiar + título')}</button>
        </div>
      </div>
    </li>`).join('\n');
    return `<div class="body ploc" data-lang="${l}" lang="${l}" dir="${LANG_DIR[l]}"${l === 'ar' ? '' : ' hidden'}>
      <ol class="seg-list">${items}</ol>
    </div>`;
  }).join('\n');

  const pagerItem = (l, i, kind) => {
    const list = secLoc(s, l).topics || [];
    if (i < 0 || i >= list.length) return `<span class="pager-empty loc" data-lang="${l}"${l === 'ar' ? '' : ' hidden'} aria-hidden="true"></span>`;
    const title = list[i].title;
    return `<a class="loc" data-lang="${l}"${l === 'ar' ? '' : ' hidden'} href="${topicUrl(s, list[i])}">${kind === 'prev' ? `‹ ${esc(title)}` : `${esc(title)} ›`}</a>`;
  };
  const prevCells = contentLangs(s).map((l) => pagerItem(l, index - 1, 'prev')).join('');
  const nextCells = contentLangs(s).map((l) => pagerItem(l, index + 1, 'next')).join('');
  const hasSiblings = topics.length > 1;
  const pagerHtml = `<nav class="pager"><a class="pager-back" href="${sectionUrl(s)}">${T('رجوع إلى القسم', 'Back to the section', 'Volver a la sección')}</a>${hasSiblings ? prevCells + nextCells : ''}</nav>`;

  const body = `${header()}
<main><div class="wrap">
  <a class="backsearch" id="backSearch" href="/" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4.2-4.2"/></svg>${T('رجوع للبحث', 'Back to search', 'Volver a la búsqueda')}</a>
  <nav class="crumbs"><a href="/">${T('الأقسام', 'Sections', 'Secciones')}</a><span>/</span><a href="${sectionUrl(s)}">${TL(s, (l) => secLoc(s, l).title)}</a><span>/</span><span>${T('عنصر', 'Item', 'Elemento')} ${index + 1}</span></nav>

  <article class="reader">
    <div class="part-head">
      <span class="pnum">${index + 1}</span>
      <h1>${TL(s, (l) => ((secLoc(s, l).topics || [])[index] || {}).title || '', 'ploc')}</h1>
    </div>
    <div class="partlang">
      <label for="partLangSel">${T('لغة العرض', 'Display language', 'Idioma de visualización')}
        <select id="partLangSel">${contentLangs(s).map((l) => `<option value="${l}">${LANG_LABEL[l] || l}</option>`).join('')}</select>
      </label>
      <label for="copyLangSel2">${T('لغة النسخ', 'Copy language', 'Idioma de copia')}
        <select id="copyLangSel2">${contentLangs(s).map((l) => `<option value="${l}">${LANG_LABEL[l] || l}</option>`).join('')}</select>
      </label>
    </div>
    <div id="partBody">
${bodies}
    </div>
    ${readerBlock()}

<div class="actions">
      <button class="btn btn-go" data-act="copy" type="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>
        <span>${T('نسخ النص', 'Copy text', 'Copiar texto')}</span>
      </button>
      <button class="btn btn-gold" data-act="copy-title" type="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/><path d="M12 4h6"/></svg>
        <span>${T('نسخ النص + العنوان', 'Copy text + title', 'Copiar texto + título')}</span>
      </button>
      <button class="btn btn-gold" data-act="share" type="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>
        <span>${T('مشاركة', 'Share', 'Compartir')}</span>
      </button>
      <button class="btn btn-navy" data-act="design" type="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15l4-4 4 4 3-3 7 7"/><circle cx="8.5" cy="8.5" r="1.2"/></svg>
        <span>${T('تصميم دعوي', 'Card', 'Tarjeta')}</span>
      </button>
    </div>

  </article>

  ${pagerHtml}
</div></main>
${footer()}
${settingsSheet()}
${searchSheet()}
${langPicker()}

<div class="sheet" id="designSheet" role="dialog" aria-modal="true" aria-label="card">
  <div class="sheet-box">
    <div class="sheet-top">
      <b>${T('تصميم دعوي', 'Card design', 'Diseño de tarjeta')}</b>
      <div class="topacts">
        <button class="iconbtn" id="btnDownload" type="button" ${ATTR('tt', 'تحميل الصورة', 'Download image', 'Descargar imagen')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 19h16"/></svg>
        </button>
        <button class="iconbtn" id="btnShareImg" type="button" ${ATTR('tt', 'مشاركة البطاقة', 'Share card', 'Compartir tarjeta')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>
        </button>
        <button class="iconbtn" id="btnReset" type="button" ${ATTR('tt', 'استعادة الافتراضي', 'Reset', 'Restablecer')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>
        </button>
      </div>
      <button type="button" data-close aria-label="close">×</button>
    </div>
    <div class="sheet-body" id="cardPreview"><canvas id="cardCanvas" width="1080" height="1350"></canvas></div>
    <div class="sheet-edit" id="cardEdit">
      <label class="field"><span>${T('التوقيع (اسمك أو اسم الصفحة)', 'Signature (your name or page)', 'Firma (tu nombre o página)')}</span>
        <input id="fSign" type="text" maxlength="40" autocomplete="off"
          ${ATTR('ph', 'اتركه فاضي لو مش عايزه', 'Leave it empty if you do not want it', 'Déjalo vacío si no lo quieres')}></label>
      <label class="field"><span>${T('العنوان', 'Title', 'Título')}</span>
        <input id="fTitle" type="text" maxlength="90" autocomplete="off"></label>
      <label class="field"><span>${T('النص', 'Text', 'Texto')}</span>
        <textarea id="fText" rows="7"></textarea></label>
      <div class="pills sigpick" id="sigPick"></div>
      <label class="field"><span>${T('سطر إضافي (اختياري)', 'Extra line (optional)', 'Línea adicional (opcional)')}</span>
        <input id="fSource" type="text" maxlength="70" autocomplete="off"
          ${ATTR('ph', 'اختياري', 'optional', 'opcional')}></label>
      <div class="opt-group"><span class="opt-label">${T('حجم العنوان', 'Title size', 'Tamaño del título')} <b class="val" id="vTitle">100%</b></span>
        <input type="range" id="sTitle" min="60" max="140" step="5" value="100"></div>
      <div class="opt-group"><span class="opt-label">${T('حجم النص', 'Text size', 'Tamaño del texto')} <b class="val" id="vBody">100%</b></span>
        <input type="range" id="sBody" min="60" max="140" step="5" value="100"></div>
      ${cardOptions()}
    </div>
  </div>
</div>
<script type="application/json" id="partsData">${JSON.stringify(partsData)}</script>
<script type="application/json" id="partTitles">${JSON.stringify(titlesData)}</script>
<script src="/i18n.js"></script>
<script src="/app.js" defer></script>
</body></html>`;

  return head({
    titles: Object.fromEntries(contentLangs(s).map((l) =>
      [l, `${((secLoc(s, l).topics || [])[index] || {}).title} — ${secLoc(s, l).title} — ${SITE.name}`])),
    description: (partsData.ar || []).join(' ').slice(0, 180),
    canonical: SITE.base + topicUrl(s, topics[index]),
    alt: Object.assign(
      Object.fromEntries(contentLangs(s).map((l) => [l, ORIGIN + topicUrl(s, topics[index]) + '?lang=' + l])),
      { 'x-default': ORIGIN + topicUrl(s, topics[index]) }
    ),
    bodyClass: 'part',
    attrs: ` data-slug="${esc(s.slug)}" data-part="${index + 1}"`
  }) + body;
}

/* ---------------- صفحة 404 ---------------- */
function notFoundPage(sections) {
  const list = sections.map((s) => `<li><a href="${sectionUrl(s)}">${TL(s, (l) => loc(s, l).title)}</a></li>`).join('');
  const body = `<main class="wrap" style="padding:56px 0 40px;text-align:center">
  <p style="font:800 clamp(64px,18vw,140px)/1 'Lalezar',sans-serif;color:#0B3A6C;margin:0">404</p>
  <p style="margin:14px 0 26px"><a class="btn btn-navy" href="/">${T('الأقسام', 'Sections', 'Secciones')}</a></p>
  <ul style="list-style:none;padding:0;margin:34px auto 0;max-width:420px;text-align:start">${list}</ul>
</main>`;
  return head({
    titles: { ar: `404 — ${SITE.name}`, en: `404 — ${SITE.name}`, es: `404 — ${SITE.name}` },
    description: '404',
    bodyClass: 'page-404'
  }) + header() + body + footer() + settingsSheet() + searchSheet() +
  `<script src="/i18n.js"></script>
<script src="/app.js" defer></script>
</body></html>`;
}

const files = fs.readdirSync(CONTENT).filter((f) => f.endsWith('.json'));
const sections = files.map((f) => JSON.parse(fs.readFileSync(path.join(CONTENT, f), 'utf8')))
  .sort((a, b) => (a.order || 0) - (b.order || 0));

/* الرموز العربية (ﷺ / ﷻ) مش موجودة في الخطوط اللاتينية — بتتحول لنص مفهوم في اللغات اللاتينية */
const PBUH = {
  en: '(peace be upon him)', es: '(que la paz sea con él)', pt: '(que a paz esteja com ele)',
  sw: '(amani iwe juu yake)', fr: '(que la paix soit sur lui)', tr: '(sallallahu aleyhi ve sellem)',
  de: '(Friede sei mit ihm)', nl: '(vrede zij met hem)', cs: '(mír s ním)',
  bs: '(sallallahu alejhi ve sellem)', hr: '(sallallahu alejhi ve sellem)',
  el: '(η ειρήνη επ\' αυτόν)', id: '(shallallahu alaihi wa sallam)',
  uz: '(sallallohu alayhi vasallam)', ha: '(sallallahu alaihi wa sallam)',
  vi: '(cầu bình an cho người)', gu: '(સલ્લલ્લાહુ અલયહિ વસલ્લમ)',
  th: '(ศ็อลลัลลอฮุอะลัยฮิวะซัลลัม)'
};
const PBUH_FALLBACK = '(صلى الله عليه وسلم)';
const SWT = {
  en: '(may He be glorified)', es: '(glorificado sea)', pt: '(glorificado seja)',
  sw: '(alíyetukuka Yeye)', tr: '(yücedir O)', de: '(erhaben ist Er)',
  nl: '(verheven is Hij)', cs: '(oslavený budiž)', bs: '(subhanehu ve teala)',
  hr: '(subhanehu ve teala)', el: '(δοξασμένος είναι)', id: '(subhanahu wa ta\'ala)',
  uz: '(subhonahu va taolo)', ha: '(subhanahu wa ta\'ala)', vi: '(vinh quang thay Người)'
};
const SWT_FALLBACK = '(سبحانه وتعالى)';
function fixSymbols(str, lang) {
  let out = String(str);
  out = out.replace(/[\uFDFA\u0FDA\u0FDF]a?/g, PBUH[lang] || PBUH_FALLBACK);
  out = out.replace(/[\uFDFB\u0FDB]/g, SWT[lang] || SWT_FALLBACK);
  return out;
}
for (const s of sections) {
  const fixFor = (lang) => (str) => (lang === 'ar'
    ? String(str == null ? '' : str).replace(/\u0FDA/g, '\uFDFA')
    : fixSymbols(str == null ? '' : str, lang));
  for (const [lang, L] of Object.entries(s.locales || {})) {
    const fix = fixFor(lang);
    L.title = fix(L.title);
    if (L.description) L.description = fix(L.description);
  }
  (s.topics || []).forEach((t) => {
    for (const [lang, L] of Object.entries(t.locales || {})) {
      const fix = fixFor(lang);
      L.title = fix(L.title);
      if (L.summary) L.summary = fix(L.summary);
      (L.parts || []).forEach((p) => {
        p.title = fix(p.title || '');
        if (p.blocks) p.blocks.forEach((bb) => { bb.text = fix(bb.text); });
        if (p.paragraphs) p.paragraphs = p.paragraphs.map(fix);
      });
    }
  });
}

/* لغات واجهة الموقع = العربي والإنجليزي والإسباني + كل لغات المحتوى */
/* لغات الموقع من content/languages.json: الترتيب والأسماء والاتجاه */
let SITE_LANGS = [];
try {
  SITE_LANGS = (JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'languages.json'), 'utf8')).languages || [])
    .filter((l) => l && /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i.test(String(l.code || '')));
} catch (e) { SITE_LANGS = []; }
SITE_LANGS.forEach((l) => {
  if (l.name) LANG_LABEL[l.code] = l.name;
  if (String(l.dir || '').toLowerCase() === 'rtl' && RTL.indexOf(l.code) < 0) RTL.push(l.code);
});
LANGS = ['ar', 'en', ...SITE_LANGS.map((l) => l.code), ...new Set(sections.flatMap((s) => contentLangs(s)))]
  .filter((l, i, a) => a.indexOf(l) === i);

/* ---------------- البناء ---------------- */
function rmrf(p) { fs.rmSync(p, { recursive: true, force: true }); }
function mkdirp(p) { fs.mkdirSync(p, { recursive: true }); }
function write(rel, content) {
  const p = path.join(DIST, rel);
  mkdirp(path.dirname(p));
  fs.writeFileSync(p, content);
}

rmrf(DIST);
mkdirp(DIST);

write('styles.css', fs.readFileSync(path.join(SRC, 'fonts.css')) + '\n' + fs.readFileSync(path.join(SRC, 'styles.css')));
write('app.js', fs.readFileSync(path.join(SRC, 'app.js')));
write('i18n.js', 'window.I18N = ' + JSON.stringify(I18N) + ';\n');
for (const f of fs.readdirSync(path.join(SRC, 'fonts'))) {
  write(path.join('fonts', f), fs.readFileSync(path.join(SRC, 'fonts', f)));
}
write('assets/icon.svg', ICON.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));

write('manifest.webmanifest', JSON.stringify({
  name: 'بلاغ — BALAGH',
  short_name: 'بلاغ',
  description: SITE.tagline.ar,
  start_url: '/',
  scope: '/',
  display: 'standalone',
  dir: 'rtl',
  lang: 'ar',
  background_color: '#FBF3DF',
  theme_color: '#0B3A6C',
  icons: [
    { src: '/assets/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    { src: '/assets/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }
  ]
}, null, 2));

write('_headers', `/fonts/*
  Cache-Control: public,max-age=31536000,immutable
/assets/*
  Cache-Control: public,max-age=604800
/content/*
  Cache-Control: public,max-age=60
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
`);

write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${ORIGIN}/sitemap.xml\n`);

/* بيانات المحتوى متاحة للوحة التحكم وللبحث من المتصفح */
write(path.join('content', 'index.json'), JSON.stringify(sections.map((s) => s.slug)));
write(path.join('content', 'languages.json'), JSON.stringify({ languages: SITE_LANGS }, null, 2));
for (const s of sections) {
  write(path.join('content', 'sections', s.slug + '.json'), JSON.stringify(s, null, 2));
}
/* دوال كلاود فلير (لوحة التحكم) تتنسخ جوّه مخرجات البناء */
const FUNCS = path.join(ROOT, 'functions');
if (fs.existsSync(FUNCS)) {
  for (const f of fs.readdirSync(FUNCS, { recursive: true })) {
    const p = path.join(FUNCS, f);
    if (fs.statSync(p).isFile()) write(path.join('functions', f), fs.readFileSync(p));
  }
}
/* لوحة التحكم */
const ADMIN = path.join(ROOT, 'admin');
if (fs.existsSync(ADMIN)) {
  for (const f of fs.readdirSync(ADMIN, { recursive: true })) {
    const p = path.join(ADMIN, f);
    if (fs.statSync(p).isFile()) write(path.join('admin', f), fs.readFileSync(p));
  }
}

write('404.html', notFoundPage(sections));
write('index.html', homePage(sections));

const searchIndex = [];
let pageCount = 1;
for (const s of sections) {
  write(path.join(s.slug, 'index.html'), sectionPage(s));
  pageCount += 1;
  const ar = secLoc(s, 'ar');
  (ar.topics || []).forEach((t, i) => {
    write(path.join(s.slug, t.slug, 'index.html'), topicPage(s, i));
    pageCount += 1;
  });
  for (const lang of contentLangs(s)) {
    const L = secLoc(s, lang);
    (L.topics || []).forEach((t, i) => {
      searchIndex.push({
        l: lang, b: s.slug, n: i + 1, u: topicUrl(s, t),
        bt: L.title, t: t.title, x: (t.parts || []).map(partText).join('\n\n')
      });
    });
  }
}
write('search-index.json', JSON.stringify(searchIndex));

/* خريطة الموقع */
const urls = [`${ORIGIN}/`];
for (const s of sections) {
  urls.push(ORIGIN + sectionUrl(s));
  (secLoc(s, 'ar').topics || []).forEach((t) => urls.push(ORIGIN + topicUrl(s, t)));
}
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}
</urlset>
`);

const precache = ['/', '/styles.css', '/i18n.js', '/app.js', '/manifest.webmanifest', '/assets/icon.svg', '/search-index.json'];
const UI_FONTS = /^(Lalezar|Tajawal|SalahSymbol)/;
for (const f of fs.readdirSync(path.join(SRC, 'fonts'))) if (UI_FONTS.test(f)) precache.push('/fonts/' + f);
for (const s of sections) {
  precache.push(sectionUrl(s));
  (secLoc(s, 'ar').topics || []).forEach((t) => precache.push(topicUrl(s, t)));
}
/* إصدار الكاش من بصمة فعلية لمحتوى الموقع: أي نشر بيغيّر الملفات بيعمل كاش جديد
   والقديم بيتشال، فالمستخدم الراجع ما يعلقش على CSS/JS قديم */
const buildStamp = crypto.createHash('sha1').update(
  ['styles.css', 'app.js', 'i18n.js', 'manifest.webmanifest', 'assets/icon.svg', 'search-index.json', 'index.html']
    .map((f) => { try { return fs.readFileSync(path.join(DIST, f)); } catch (e) { return Buffer.from(f); } })
    .reduce((acc, buf) => Buffer.concat([acc, buf]), Buffer.alloc(0))
).digest('hex').slice(0, 10);
write('sw.js', `const CACHE = 'balagh-${buildStamp}';
const PRECACHE = ${JSON.stringify(precache)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  /* لوحة التحكم والـAPI عمرها ما تتخزن في الكاش */
  if (url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/admin') === 0) return;
  /* التنقّل: الشبكة الأول وبعدين الكاش — ومفيش تخزين لردود التحويل */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && !res.redirected && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match(req.url.replace(/\\/$/, '') + '/') || caches.match('/')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok && !res.redirected && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match('/')))
  );
});`);


/* حارس: أي لينك داخلي لازم يكون بسلاش في الآخر — البناء بيفشل لو ظهر لينك ناقص */
function assertInternalLinks() {
  const bad = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { walk(p); continue; }
      if (!f.name.endsWith('.html')) continue;
      const html = fs.readFileSync(p, 'utf8');
      const re = /href="(\/[^"#?]*)"/g;
      let m;
      while ((m = re.exec(html))) {
        const href = m[1];
        const last = href.split('/').filter(Boolean).pop() || '';
        if (last.includes('.')) continue;
        if (!href.endsWith('/')) bad.push(path.relative(DIST, p) + ' -> ' + href);
      }
    }
  };
  walk(DIST);
  if (bad.length) {
    console.error('روابط داخلية من غير سلاش:\n' + bad.slice(0, 20).join('\n'));
    process.exit(1);
  }
}
assertInternalLinks();

console.log(`built ${sections.length} section(s), ${pageCount} pages -> ${DIST}`);
