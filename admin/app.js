(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  function esc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  var S = {
    langs: [], sections: [], sel: { view: 'section', si: 0, ti: 0 }, lang: 'ar',
    pending: false, live: null, saving: 0, branch: ''
  };
  var timers = {};

  function api(path, opts) {
    return fetch('/api/admin/' + path, Object.assign({ credentials: 'same-origin', headers: { 'content-type': 'application/json' } }, opts || {}))
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || ('HTTP ' + r.status)); e.status = r.status; throw e; }
          return j;
        });
      });
  }

  var toastT = null;
  function toast(msg, err) {
    var el = $('#toast');
    el.textContent = msg;
    el.className = 'on' + (err ? ' err' : '');
    clearTimeout(toastT);
    toastT = setTimeout(function () { el.className = ''; }, err ? 5200 : 2200);
  }

  function modal(html, onOpen) {
    $('#modalBox').innerHTML = html;
    $('#modal').hidden = false;
    if (onOpen) onOpen();
  }
  function closeModal() { $('#modal').hidden = true; $('#modalBox').innerHTML = ''; }

  /* ---------- الدخول ---------- */
  function showLogin(msg) {
    $('#login').hidden = false;
    $('#main').hidden = true;
    $('#bottom').hidden = true;
    $('#btnLogout').hidden = true;
    if (msg) $('#loginMsg').textContent = msg;
  }
  function login() {
    var pass = $('#pass').value;
    $('#loginMsg').textContent = '';
    api('login', { method: 'POST', body: JSON.stringify({ password: pass }) })
      .then(function () { $('#pass').value = ''; return loadState(); })
      .catch(function (e) { $('#loginMsg').textContent = e.message; });
  }

  function loadState() {
    return api('state').then(function (j) {
      S.sections = j.sections || [];
      S.langs = (j.languages && j.languages.length) ? j.languages : [{ code: 'ar', name: 'العربية', dir: 'rtl' }];
      if (!S.langs.some(function (l) { return l.code === S.lang; })) S.lang = S.langs[0].code;
      S.pending = !!j.pending;
      S.live = j.live;
      S.branch = j.branch;
      $('#login').hidden = true;
      $('#main').hidden = false;
      $('#bottom').hidden = false;
      $('#btnLogout').hidden = false;
      if (S.sel.si >= S.sections.length) S.sel.si = Math.max(0, S.sections.length - 1);
      render();
      paintState();
    });
  }

  function paintState() {
    var el = $('#stateTxt');
    if (!el) return;
    if (S.saving > 0) { el.className = 'state warn'; el.textContent = 'بيتحفظ…'; return; }
    if (S.pending) { el.className = 'state warn'; el.textContent = 'فيه تعديلات محفوظة في المسودة ومش منشورة'; }
    else { el.className = 'state'; el.textContent = 'كل حاجة منشورة على الموقع'; }
  }

  /* ---------- الحفظ ---------- */
  /* كل الكتابات بتمشي ورا بعضها: جيت هاب بيرفض كتابتين متزامنتين على نفس الملف */
  var Q = Promise.resolve();
  function enqueue(fn) {
    var p = Q.then(fn, fn);
    Q = p.then(function () {}, function () {});
    return p;
  }
  function postSave(payload) {
    var send = function () { return api('save', { method: 'POST', body: JSON.stringify(payload) }); };
    return send().catch(function (e) {
      if (/409|sha|expected/i.test(e.message)) {
        return new Promise(function (r) { setTimeout(r, 500); }).then(send);
      }
      throw e;
    });
  }
  function saveSection(si) {
    var s = S.sections[si];
    if (!s) return;
    s.slug = s.slug || ('section-' + Date.now());
    S.saving++;
    paintState();
    enqueue(function () { return postSave({ kind: 'section', slug: s.slug, data: JSON.parse(JSON.stringify(s)) }); })
      .then(function (j) { S.saving--; S.pending = true; paintState(); if (j.sha) S.draftHead = j.sha; })
      .catch(function (e) { S.saving--; paintState(); toast('مش اتحفظ: ' + e.message, true); });
  }
  function saveSoon(si, ms) {
    clearTimeout(timers['s' + si]);
    timers['s' + si] = setTimeout(function () { saveSection(si); }, ms || 700);
  }
  function saveLangs() {
    S.saving++;
    paintState();
    return enqueue(function () { return postSave({ kind: 'languages', data: { languages: S.langs } }); })
      .then(function () { S.saving--; S.pending = true; paintState(); })
      .catch(function (e) { S.saving--; paintState(); toast('اللغات مش اتحفظت: ' + e.message, true); });
  }
  function saveAll() {
    var ps = S.sections.map(function (_, i) { return new Promise(function (res) { saveSection(i); setTimeout(res, 30); }); });
    return Promise.all(ps);
  }

  /* ---------- أدوات البيانات ---------- */
  function secLoc(s, l) {
    var L = s.locales || (s.locales = {});
    if (!L[l]) L[l] = { title: '', description: '' };
    if (L[l].title == null) L[l].title = '';
    if (L[l].description == null) L[l].description = '';
    return L[l];
  }
  function topicLoc(t, l) {
    var L = t.locales || (t.locales = {});
    if (!L[l]) L[l] = { title: '', summary: '', parts: [] };
    if (!Array.isArray(L[l].parts)) L[l].parts = [];
    return L[l];
  }
  function pickTitle(L) {
    var cur = (L[S.lang] || {}).title || '';
    if (String(cur).trim()) return cur;
    var ar = (L.ar || {}).title || '';
    if (String(ar).trim()) return ar;
    var keys = Object.keys(L || {});
    for (var i = 0; i < keys.length; i++) {
      var v = (L[keys[i]] || {}).title || '';
      if (String(v).trim()) return v;
    }
    return '';
  }
  function secName(s) { return String(pickTitle(s.locales || {})).trim() || s.slug; }
  function topicName(t) { return String(pickTitle(t.locales || {})).trim() || t.slug; }
  function maxTexts(t) {
    var n = 0;
    Object.keys(t.locales || {}).forEach(function (l) { n = Math.max(n, (t.locales[l].parts || []).length); });
    return n;
  }
  function partText(p) {
    var blocks = (p && p.blocks) || [];
    return blocks.map(function (b) { return b.text || ''; }).join('\n\n');
  }
  function setPartText(p, text) {
    p.blocks = [{ type: 'text', text: text }];
  }
  function slugify(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }
  function langName(code) { var l = S.langs.filter(function (x) { return x.code === code; })[0]; return l ? (l.name || code) : code; }

  /* ---------- الرسم ---------- */
  function render() {
    renderSide();
    if (S.sel.view === 'langs') renderLangs();
    else if (S.sel.view === 'item') renderItem();
    else renderSection();
  }

  function renderSide() {
    var ul = $('#secList');
    ul.innerHTML = S.sections.map(function (s, i) {
      var on = S.sel.view !== 'langs' && S.sel.si === i;
      var n = (s.topics || []).length;
      return '<li class="' + (on ? 'on' : '') + '">' +
        '<span class="t" data-open-sec="' + i + '">' + esc(secName(s)) + '<small>' + n + ' عنصر</small></span>' +
        '<button class="icon" data-move-sec="' + i + '" data-dir="-1" type="button" title="لأعلى">↑</button>' +
        '<button class="icon" data-move-sec="' + i + '" data-dir="1" type="button" title="لأسفل">↓</button>' +
        '</li>';
    }).join('') || '<li><span class="t">مفيش أقسام</span></li>';
  }

  function langTabs() {
    return '<div class="tabs">' + S.langs.map(function (l) {
      return '<button type="button" data-lang="' + esc(l.code) + '" class="' + (l.code === S.lang ? 'on' : '') + '">' + esc(l.name || l.code) + '</button>';
    }).join('') + '<button type="button" data-open-langs="1">+ لغة</button></div>';
  }

  function renderSection() {
    var s = S.sections[S.sel.si];
    var p = $('#panel');
    if (!s) { p.innerHTML = '<div class="card">اعمل قسم جديد من الشمال.</div>'; return; }
    var L = secLoc(s, S.lang);
    var topics = (s.topics || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    p.innerHTML =
      '<div class="card">' +
        '<div class="itemhead"><b class="t">القسم</b>' +
          '<button class="small danger" data-del-sec="' + S.sel.si + '" type="button">حذف القسم</button></div>' +
        langTabs() +
        '<label>اسم القسم (' + esc(langName(S.lang)) + ')</label>' +
        '<input id="secTitle" value="' + esc(L.title) + '" placeholder="مثال: التعريف بالإسلام">' +
        '<label>وصف القسم</label>' +
        '<textarea id="secDesc" style="min-height:80px" placeholder="سطر أو سطرين تحت اسم القسم">' + esc(L.description) + '</textarea>' +
        '<p class="hint">الاسم والوصف بيتكتبوا لكل لغة لوحدها. غيّر اللغة من فوق.</p>' +
      '</div>' +
      '<div class="card">' +
        '<div class="itemhead"><b class="t">عناصر القسم (' + topics.length + ')</b>' +
          '<button class="small primary" data-add-topic="' + S.sel.si + '" type="button">+ عنصر</button></div>' +
        (topics.length ? '<ul class="list">' + topics.map(function (t) {
          var i = (s.topics || []).indexOf(t);
          return '<li><span class="t" data-open-topic="' + i + '">' + esc(topicName(t)) + '<small>' + maxTexts(t) + ' نص</small></span>' +
            '<button class="icon" data-move-topic="' + i + '" data-dir="-1" type="button">↑</button>' +
            '<button class="icon" data-move-topic="' + i + '" data-dir="1" type="button">↓</button></li>';
        }).join('') + '</ul>' : '<p class="hint">مفيش عناصر لسه — اضغط «+ عنصر».</p>') +
      '</div>';
  }

  function renderItem() {
    var s = S.sections[S.sel.si];
    var t = s && (s.topics || [])[S.sel.ti];
    var p = $('#panel');
    if (!t) { S.sel.view = 'section'; render(); return; }
    var L = topicLoc(t, S.lang);
    var n = maxTexts(t);
    var cards = '';
    for (var i = 0; i < n; i++) {
      var part = L.parts[i] || { title: '', blocks: [] };
      cards += '<div class="item">' +
        '<div class="itemhead"><b class="t">' + (i === 0 ? 'النص الأساسي' : 'نص فرعي ' + i) + '</b>' +
          '<button class="icon" data-move-text="' + i + '" data-dir="-1" type="button">↑</button>' +
          '<button class="icon" data-move-text="' + i + '" data-dir="1" type="button">↓</button>' +
          '<button class="small danger" data-del-text="' + i + '" type="button">حذف</button></div>' +
        '<label>العنوان (' + esc(langName(S.lang)) + ')</label>' +
        '<input data-text-title="' + i + '" value="' + esc(part.title || '') + '">' +
        '<label>النص</label>' +
        '<textarea data-text-body="' + i + '">' + esc(partText(part)) + '</textarea>' +
        '</div>';
    }
    p.innerHTML =
      '<div class="card">' +
        '<div class="itemhead">' +
          '<button class="small" data-back-sec="1" type="button">→ رجوع للقسم</button>' +
          '<b class="t"></b>' +
          '<button class="small danger" data-del-topic="' + S.sel.ti + '" type="button">حذف العنصر</button></div>' +
        langTabs() +
        '<label>عنوان العنصر (' + esc(langName(S.lang)) + ')</label>' +
        '<input id="topicTitle" value="' + esc(L.title || '') + '">' +
        '<label>ملخص قصير (اختياري)</label>' +
        '<input id="topicSummary" value="' + esc(L.summary || '') + '">' +
        '<p class="hint">العنوان والملخص لكل لغة لوحدها.</p>' +
      '</div>' +
      '<div class="card">' +
        '<div class="itemhead"><b class="t">نصوص العنصر (' + n + ')</b>' +
          '<button class="small primary" data-add-text="1" type="button">+ نص فرعي</button></div>' +
        '<p class="hint">أول نص هو اللي بيظهر لوحده في صفحة العنصر. النصوص الفرعية بتتضاف تحته لو حبيت.</p>' +
        cards +
      '</div>';
  }

  function renderLangs() {
    var p = $('#panel');
    p.innerHTML =
      '<div class="card">' +
        '<div class="itemhead"><b class="t">اللغات</b>' +
          '<button class="small primary" data-open-langs="1" type="button">+ إضافة لغة</button></div>' +
        '<p class="hint">كل لغة هنا بتظهر في «لغة العرض» و«لغة النسخ» مع بعض، وعدد اللغات في كل قسم بيتحدّث لوحده.</p>' +
        '<ul class="list">' + S.langs.map(function (l, i) {
          return '<li><span class="t" data-edit-lang="' + i + '">' + esc(l.name || l.code) +
            '<small>' + esc(l.code) + ' · ' + (l.dir === 'rtl' ? 'من اليمين' : 'من الشمال') + '</small></span>' +
            '<button class="icon" data-move-lang="' + i + '" data-dir="-1" type="button">↑</button>' +
            '<button class="icon" data-move-lang="' + i + '" data-dir="1" type="button">↓</button>' +
            (l.code === 'ar' ? '' : '<button class="small danger" data-del-lang="' + i + '" type="button">حذف</button>') +
            '</li>';
        }).join('') + '</ul>' +
      '</div>';
  }

  /* ---------- أوامر ---------- */
  function move(arr, i, dir) {
    var j = i + dir;
    if (j < 0 || j >= arr.length) return false;
    var x = arr[i]; arr[i] = arr[j]; arr[j] = x;
    return true;
  }
  function reorder(arr, key) {
    arr.forEach(function (o, i) { o[key] = i + 1; });
  }

  function addTopic(si, title) {
    var s = S.sections[si];
    s.topics = s.topics || [];
    var t = { slug: 'item-' + (s.topics.length + 1) + '-' + Date.now().toString(36).slice(-4), order: s.topics.length + 1, locales: {} };
    S.langs.forEach(function (l) {
      t.locales[l.code] = { title: l.code === S.lang ? (title || '') : '', summary: '', parts: [{ title: l.code === S.lang ? (title || '') : '', blocks: [{ type: 'text', text: '' }] }] };
    });
    s.topics.push(t);
    saveSection(si);
    S.sel = { view: 'item', si: si, ti: s.topics.length - 1 };
    render();
    toast('اتضاف عنصر جديد');
  }

  function addText(si, ti) {
    var t = S.sections[si].topics[ti];
    S.langs.forEach(function (l) {
      var P = topicLoc(t, l.code).parts;
      P.push({ title: '', blocks: [{ type: 'text', text: '' }] });
    });
    saveSection(si);
    render();
    toast('اتضاف نص فرعي');
  }

  function addSection(title) {
    var slug = slugify(title) || ('section-' + Date.now().toString(36));
    if (S.sections.some(function (s) { return s.slug === slug; })) slug = slug + '-' + Date.now().toString(36).slice(-3);
    var s = { slug: slug, order: S.sections.length + 1, defaultLang: 'ar', icon: 'book', locales: {}, topics: [] };
    S.langs.forEach(function (l) { s.locales[l.code] = { title: l.code === S.lang ? (title || '') : '', description: '' }; });
    S.sections.push(s);
    saveSection(S.sections.length - 1);
    S.sel = { view: 'section', si: S.sections.length - 1 };
    render();
    toast('اتضاف قسم جديد');
  }

  function addLang(code, name, dir) {
    code = String(code || '').trim();
    if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i.test(code)) { toast('كود اللغة غير صالح', true); return; }
    if (S.langs.some(function (l) { return l.code === code; })) { toast('اللغة دي موجودة بالفعل', true); return; }
    S.langs.push({ code: code, name: name || code, dir: dir === 'rtl' ? 'rtl' : 'ltr' });
    saveLangs();
    S.sections.forEach(function (s, i) {
      secLoc(s, code);
      (s.topics || []).forEach(function (t) { topicLoc(t, code); });
      saveSection(i);
    });
    render();
    toast('اتضافت ' + (name || code) + ' — لغة عرض ولغة نسخ. ترجم فيها من تبويب اللغة.');
  }

  function delLang(i) {
    var l = S.langs[i];
    if (!l || l.code === 'ar') return;
    if (!confirm('تحذف لغة «' + (l.name || l.code) + '» من الموقع كله؟')) return;
    S.langs.splice(i, 1);
    saveLangs();
    S.sections.forEach(function (s, si) {
      if (s.locales) delete s.locales[l.code];
      (s.topics || []).forEach(function (t) { if (t.locales) delete t.locales[l.code]; });
      saveSection(si);
    });
    if (S.lang === l.code) S.lang = 'ar';
    render();
    toast('اتشالت اللغة');
  }

  function publish() {
    var btn = $('#btnPublish');
    btn.disabled = true;
    btn.textContent = 'بيتنشر…';
    api('publish', { method: 'POST', body: '{}' })
      .then(function (j) {
        S.pending = false;
        paintState();
        toast(j.already ? 'مفيش تعديلات جديدة تنشر' : 'اتنشر — الموقع بيتحدّث في خلال دقيقة');
      })
      .catch(function (e) { toast('النشر فشل: ' + e.message, true); })
      .then(function () { btn.disabled = false; btn.textContent = 'نشر على الموقع'; });
  }

  var COMMON = [
    ['ar', 'العربية', 'rtl'], ['en', 'English', 'ltr'], ['es', 'Español', 'ltr'], ['fr', 'Français', 'ltr'],
    ['pt', 'Português', 'ltr'], ['de', 'Deutsch', 'ltr'], ['it', 'Italiano', 'ltr'], ['ru', 'Русский', 'ltr'],
    ['tr', 'Türkçe', 'ltr'], ['ur', 'اردو', 'rtl'], ['fa', 'فارسی', 'rtl'], ['id', 'Bahasa Indonesia', 'ltr'],
    ['hi', 'हिन्दी', 'ltr'], ['bn', 'বাংলা', 'ltr'], ['sw', 'Kiswahili', 'ltr'], ['ha', 'Hausa', 'ltr'],
    ['yo', 'Yorùbá', 'ltr'], ['am', 'አማርኛ', 'ltr'], ['zh', '中文', 'ltr'], ['ja', '日本語', 'ltr'],
    ['ko', '한국어', 'ltr'], ['tl', 'Tagalog', 'ltr'], ['vi', 'Tiếng Việt', 'ltr'], ['th', 'ไทย', 'ltr'],
    ['ml', 'മലയാളം', 'ltr'], ['ta', 'தமிழ்', 'ltr'], ['te', 'తెలుగు', 'ltr'], ['gu', 'ગુજરાતી', 'ltr'],
    ['kn', 'ಕನ್ನಡ', 'ltr'], ['sq', 'Shqip', 'ltr'], ['bs', 'Bosanski', 'ltr'], ['hr', 'Hrvatski', 'ltr'],
    ['sr', 'Српски', 'ltr'], ['nl', 'Nederlands', 'ltr'], ['sv', 'Svenska', 'ltr'], ['no', 'Norsk', 'ltr'],
    ['da', 'Dansk', 'ltr'], ['fi', 'Suomi', 'ltr'], ['pl', 'Polski', 'ltr'], ['ro', 'Română', 'ltr'],
    ['el', 'Ελληνικά', 'ltr'], ['he', 'עברית', 'rtl'], ['ps', 'پښتو', 'rtl'], ['ku', 'Kurdî', 'ltr'],
    ['uz', 'Oʻzbekcha', 'ltr'], ['az', 'Azərbaycanca', 'ltr'], ['kk', 'Қазақша', 'ltr'], ['mn', 'Монгол', 'ltr']
  ];

  function langModal() {
    var opts = COMMON.filter(function (c) { return !S.langs.some(function (l) { return l.code === c[0]; }); })
      .map(function (c) { return '<option value="' + c[0] + '|' + esc(c[1]) + '|' + c[2] + '">' + esc(c[1]) + '</option>'; }).join('');
    modal('<b style="font-size:18px">إضافة لغة</b>' +
      '<p class="hint">اللغة اللي تضيفها بتبقى لغة عرض ولغة نسخ مع بعض، وبتبان في كل الأقسام فاضي تترجم فيها.</p>' +
      '<label>لغة جاهزة</label>' +
      '<select id="mPick"><option value="">— اختار لغة —</option>' + opts + '</select>' +
      '<label>أو كود لغة جديد</label>' +
      '<div class="row2"><input id="mCode" placeholder="مثال: fr أو pt-BR"><input id="mName" placeholder="اسم اللغة كما يظهر"></div>' +
      '<label>اتجاه الكتابة</label>' +
      '<select id="mDir"><option value="ltr">من الشمال (لاتيني وأغلب اللغات)</option><option value="rtl">من اليمين (عربي، اردو، فارسي…)</option></select>' +
      '<div class="row2"><button class="small" id="mCancel" type="button">إلغاء</button><button class="primary" id="mOk" type="button">إضافة</button></div>',
      function () {
        $('#mPick').onchange = function () {
          if (!this.value) return;
          var p = this.value.split('|');
          $('#mCode').value = p[0]; $('#mName').value = p[1]; $('#mDir').value = p[2];
        };
        $('#mCancel').onclick = closeModal;
        $('#mOk').onclick = function () {
          var code = $('#mCode').value, name = $('#mName').value, dir = $('#mDir').value;
          if (!code) { toast('اكتب كود اللغة', true); return; }
          closeModal();
          addLang(code, name || code, dir);
        };
      });
  }

  function editLangModal(i) {
    var l = S.langs[i];
    if (!l) return;
    modal('<b style="font-size:18px">تعديل اللغة</b>' +
      '<label>الاسم كما يظهر</label><input id="eName" value="' + esc(l.name || '') + '">' +
      '<label>الكود</label><input id="eCode" value="' + esc(l.code) + '" ' + (l.code === 'ar' ? 'disabled' : '') + '>' +
      '<label>الاتجاه</label><select id="eDir"><option value="ltr"' + (l.dir !== 'rtl' ? ' selected' : '') + '>من الشمال</option><option value="rtl"' + (l.dir === 'rtl' ? ' selected' : '') + '>من اليمين</option></select>' +
      '<div class="row2"><button class="small" id="eCancel" type="button">إلغاء</button><button class="primary" id="eOk" type="button">حفظ</button></div>',
      function () {
        $('#eCancel').onclick = closeModal;
        $('#eOk').onclick = function () {
          l.name = $('#eName').value || l.code;
          if (l.code !== 'ar') l.code = $('#eCode').value || l.code;
          l.dir = $('#eDir').value;
          closeModal();
          saveLangs();
          render();
          toast('اتحفظت اللغة');
        };
      });
  }

  function newSectionModal() {
    modal('<b style="font-size:18px">قسم جديد</b>' +
      '<label>اسم القسم (' + esc(langName(S.lang)) + ')</label><input id="nTitle" placeholder="مثال: التعريف بالنبي ﷺ">' +
      '<div class="row2"><button class="small" id="nCancel" type="button">إلغاء</button><button class="primary" id="nOk" type="button">إضافة</button></div>',
      function () {
        $('#nCancel').onclick = closeModal;
        $('#nOk').onclick = function () { var v = $('#nTitle').value.trim(); if (!v) { toast('اكتب اسم القسم', true); return; } closeModal(); addSection(v); };
      });
  }

  function newTopicModal(si) {
    modal('<b style="font-size:18px">عنصر جديد</b>' +
      '<label>عنوان العنصر (' + esc(langName(S.lang)) + ')</label><input id="tTitle" placeholder="مثال: ما معنى كلمة الإسلام؟">' +
      '<div class="row2"><button class="small" id="tCancel" type="button">إلغاء</button><button class="primary" id="tOk" type="button">إضافة</button></div>',
      function () {
        $('#tCancel').onclick = closeModal;
        $('#tOk').onclick = function () { var v = $('#tTitle').value.trim(); if (!v) { toast('اكتب عنوان العنصر', true); return; } closeModal(); addTopic(si, v); };
      });
  }

  /* ---------- الأحداث ---------- */
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-open-sec],[data-open-topic],[data-open-langs],[data-edit-lang],[data-move-sec],[data-move-topic],[data-move-text],[data-move-lang],[data-del-sec],[data-del-topic],[data-del-text],[data-del-lang],[data-add-topic],[data-add-text],[data-back-sec],[data-lang]');
    if (!el) return;
    var s = S.sections[S.sel.si];
    if (el.hasAttribute('data-lang')) { S.lang = el.getAttribute('data-lang'); render(); return; }
    if (el.hasAttribute('data-open-sec')) { S.sel = { view: 'section', si: +el.getAttribute('data-open-sec') }; render(); return; }
    if (el.hasAttribute('data-open-topic')) { S.sel = { view: 'item', si: S.sel.si, ti: +el.getAttribute('data-open-topic') }; render(); return; }
    if (el.hasAttribute('data-open-langs')) { langModal(); return; }
    if (el.hasAttribute('data-edit-lang')) { editLangModal(+el.getAttribute('data-edit-lang')); return; }
    if (el.hasAttribute('data-back-sec')) { S.sel = { view: 'section', si: S.sel.si }; render(); return; }

    if (el.hasAttribute('data-move-sec')) {
      var i = +el.getAttribute('data-move-sec'), d = +el.getAttribute('data-dir');
      if (move(S.sections, i, d)) { reorder(S.sections, 'order'); saveSection(i); saveSection(i + d); S.sel = { view: 'section', si: i + d }; render(); }
      return;
    }
    if (el.hasAttribute('data-move-topic')) {
      var ti = +el.getAttribute('data-move-topic'), td = +el.getAttribute('data-dir');
      if (move(s.topics, ti, td)) { reorder(s.topics, 'order'); saveSection(S.sel.si); render(); }
      return;
    }
    if (el.hasAttribute('data-move-text')) {
      var xi = +el.getAttribute('data-move-text'), xd = +el.getAttribute('data-dir');
      var t = s.topics[S.sel.ti];
      var ok = true;
      Object.keys(t.locales || {}).forEach(function (l) {
        var P = t.locales[l].parts || (t.locales[l].parts = []);
        while (P.length <= Math.max(xi, xi + xd)) P.push({ title: '', blocks: [{ type: 'text', text: '' }] });
        if (!move(P, xi, xd)) ok = false;
      });
      if (ok) { saveSection(S.sel.si); render(); }
      return;
    }
    if (el.hasAttribute('data-move-lang')) {
      var li = +el.getAttribute('data-move-lang'), ld = +el.getAttribute('data-dir');
      if (move(S.langs, li, ld)) { saveLangs(); render(); }
      return;
    }
    if (el.hasAttribute('data-del-lang')) { delLang(+el.getAttribute('data-del-lang')); return; }
    if (el.hasAttribute('data-add-topic')) { newTopicModal(+el.getAttribute('data-add-topic')); return; }
    if (el.hasAttribute('data-add-text')) { addText(S.sel.si, S.sel.ti); return; }
    if (el.hasAttribute('data-del-text')) {
      var di = +el.getAttribute('data-del-text');
      if (!confirm('تحذف النص ده من كل اللغات؟')) return;
      var tt = s.topics[S.sel.ti];
      Object.keys(tt.locales || {}).forEach(function (l) { (tt.locales[l].parts || []).splice(di, 1); });
      saveSection(S.sel.si); render(); return;
    }
    if (el.hasAttribute('data-del-topic')) {
      if (!confirm('تحذف العنصر ده بكل نصوصه؟')) return;
      s.topics.splice(+el.getAttribute('data-del-topic'), 1);
      reorder(s.topics, 'order');
      saveSection(S.sel.si);
      S.sel = { view: 'section', si: S.sel.si };
      render(); return;
    }
    if (el.hasAttribute('data-del-sec')) {
      if (!confirm('تحذف القسم ده بكل عناصره؟')) return;
      var slug = s.slug;
      api('delete', { method: 'POST', body: JSON.stringify({ slug: slug }) })
        .then(function () { return loadState(); })
        .then(function () { toast('اتحذف القسم'); })
        .catch(function (er) { toast('الحذف فشل: ' + er.message, true); });
      return;
    }
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    var s = S.sections[S.sel.si];
    if (!s) return;
    var si = S.sel.si;
    if (el.id === 'secTitle') { secLoc(s, S.lang).title = el.value; saveSoon(si); renderSide(); return; }
    if (el.id === 'secDesc') { secLoc(s, S.lang).description = el.value; saveSoon(si); return; }
    var t = s.topics && s.topics[S.sel.ti];
    if (!t) return;
    if (el.id === 'topicTitle') { topicLoc(t, S.lang).title = el.value; saveSoon(si); return; }
    if (el.id === 'topicSummary') { topicLoc(t, S.lang).summary = el.value; saveSoon(si); return; }
    var ti = el.getAttribute('data-text-title');
    var tb = el.getAttribute('data-text-body');
    if (ti != null || tb != null) {
      var idx = +(ti != null ? ti : tb);
      var P = topicLoc(t, S.lang).parts;
      while (P.length <= idx) P.push({ title: '', blocks: [{ type: 'text', text: '' }] });
      if (ti != null) P[idx].title = el.value;
      else setPartText(P[idx], el.value);
      saveSoon(si);
    }
  });

  function init() {
    $('#btnLogin').onclick = login;
    $('#pass').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
    $('#btnLogout').onclick = function () { api('logout', { method: 'POST', body: '{}' }).then(function () { location.reload(); }); };
    $('#btnSite').onclick = function () { window.open('/', '_blank'); };
    $('#btnPublish').onclick = publish;
    $('#btnNewSection').onclick = newSectionModal;
    $('#btnLangs').onclick = function () { S.sel.view = 'langs'; render(); };
    $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal') closeModal(); });

    api('session')
      .then(function () { return loadState(); })
      .catch(function () { showLogin(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
