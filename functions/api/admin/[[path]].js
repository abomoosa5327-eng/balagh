/* لوحة تحكم بلاغ — الدخول بكلمة سر، والحفظ في فرع مسودة على جيت هاب، والنشر بدمج المسودة في فرع النشر */
const COOKIE = 'balagh_admin';
const MAX_AGE = 60 * 60 * 24 * 30;

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, extra)
  });
}

function b64(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 0x8000) s += String.fromCharCode.apply(null, arr.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(str) {
  const bin = atob(String(str || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function sign(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return b64(sig).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
}

function cookieValue(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

async function makeToken(env) {
  const exp = String(Date.now() + MAX_AGE * 1000);
  return exp + '.' + (await sign(env.ADMIN_PASSWORD || 'balagh', 'admin:' + exp));
}

async function authed(request, env) {
  const tok = cookieValue(request, COOKIE);
  const [exp, sig] = tok.split('.');
  if (!exp || !sig) return false;
  if (Number(exp) < Date.now()) return false;
  const want = await sign(env.ADMIN_PASSWORD || 'balagh', 'admin:' + exp);
  if (want.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

const draftBranch = (env) => env.DRAFT_BRANCH || 'drafts';
const publishBranch = (env) => env.PUBLISH_BRANCH || 'main';

async function gh(env, p, init = {}) {
  const repo = env.GITHUB_REPO;
  const token = env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('إعدادات جيت هاب ناقصة على كلاود فلير (GITHUB_REPO / GITHUB_TOKEN)');
  const headers = {
    authorization: 'Bearer ' + token,
    accept: 'application/vnd.github+json',
    'user-agent': 'balagh-admin',
    'content-type': 'application/json'
  };
  return fetch('https://api.github.com/repos/' + repo + p, Object.assign({}, init, { headers: Object.assign(headers, init.headers || {}) }));
}

async function headSha(env, branch) {
  const r = await gh(env, '/git/ref/heads/' + encodeURIComponent(branch));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('GitHub ref ' + branch + ': ' + r.status);
  const j = await r.json();
  return (j.object && j.object.sha) || null;
}

async function ensureDraft(env) {
  const d = draftBranch(env);
  const have = await headSha(env, d);
  if (have) return d;
  const base = await headSha(env, publishBranch(env));
  if (!base) throw new Error('فرع النشر مش موجود في جيت هاب');
  const r = await gh(env, '/git/refs', { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/' + d, sha: base }) });
  if (!r.ok && r.status !== 422) throw new Error('إنشاء فرع المسودة: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return d;
}

async function readFile(env, branch, path) {
  const r = await gh(env, '/contents/' + path + '?ref=' + encodeURIComponent(branch));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('قراءة ' + path + ': ' + r.status);
  const j = await r.json();
  return { sha: j.sha, text: fromB64(j.content || '') };
}

async function listDir(env, branch, dir) {
  const r = await gh(env, '/contents/' + dir + '?ref=' + encodeURIComponent(branch));
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('قراءة مجلد ' + dir + ': ' + r.status);
  const j = await r.json();
  return Array.isArray(j) ? j.filter((f) => f.type === 'file') : [];
}

async function putFile(env, branch, path, text, message) {
  let last = '';
  for (let attempt = 0; attempt < 5; attempt++) {
    const cur = await gh(env, '/contents/' + path + '?ref=' + encodeURIComponent(branch));
    let sha = null;
    if (cur.status === 200) { const j = await cur.json(); sha = j.sha; }
    else if (cur.status !== 404) throw new Error('GitHub read ' + path + ': ' + cur.status);
    const body = { message, branch, content: b64(new TextEncoder().encode(text)) };
    if (sha) body.sha = sha;
    const put = await gh(env, '/contents/' + path, { method: 'PUT', body: JSON.stringify(body) });
    if (put.ok) {
      const j = await put.json();
      return (j.commit && j.commit.sha) || null;
    }
    last = put.status + ' ' + (await put.text()).slice(0, 200);
    /* تعارض (حد تاني كتب في نفس اللحظة): نقرأ النسخة الجديدة ونعيد المحاولة */
    if (put.status === 409 || put.status === 422) {
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      continue;
    }
    throw new Error('GitHub write ' + path + ': ' + last);
  }
  throw new Error('GitHub write ' + path + ': ' + last);
}

async function delFile(env, branch, path, message) {
  const cur = await gh(env, '/contents/' + path + '?ref=' + encodeURIComponent(branch));
  if (cur.status === 404) return null;
  const j = await cur.json();
  const del = await gh(env, '/contents/' + path, { method: 'DELETE', body: JSON.stringify({ message, branch, sha: j.sha }) });
  if (!del.ok) throw new Error('GitHub delete ' + path + ': ' + del.status + ' ' + (await del.text()).slice(0, 300));
  return true;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,48}$/;

async function readContent(env, branch) {
  const files = (await listDir(env, branch, 'content/sections')).filter((f) => f.name.endsWith('.json'));
  const sections = [];
  for (const f of files) {
    const got = await readFile(env, branch, f.path);
    if (!got) continue;
    try { sections.push(JSON.parse(got.text)); } catch (e) { /* ملف بايظ */ }
  }
  sections.sort((a, b) => (a.order || 0) - (b.order || 0));
  const lf = await readFile(env, branch, 'content/languages.json');
  let languages = [];
  if (lf) { try { languages = (JSON.parse(lf.text).languages || []); } catch (e) { languages = []; } }
  return { sections, languages };
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const path = (params.path || []).join('/');

  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });

  try {
    if (path === 'login') {
      if (request.method !== 'POST') return json({ error: 'method' }, 405);
      const body = await request.json().catch(() => ({}));
      const pass = String(body.password || '');
      if (!env.ADMIN_PASSWORD) return json({ error: 'كلمة السر مش متظبطة على كلاود فلير (ADMIN_PASSWORD)' }, 500);
      if (pass !== env.ADMIN_PASSWORD) return json({ error: 'كلمة السر غلط' }, 401);
      const token = await makeToken(env);
      return json({ ok: true }, 200, {
        'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${MAX_AGE}`
      });
    }

    if (path === 'logout') {
      return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
    }

    if (!(await authed(request, env))) return json({ error: 'unauthorized' }, 401);

    if (path === 'session') {
      return json({
        ok: true,
        repo: env.GITHUB_REPO || null,
        draftBranch: draftBranch(env),
        publishBranch: publishBranch(env),
        live: env.CF_PAGES_COMMIT_SHA || null,
        deployUrl: env.CF_PAGES_URL || null
      });
    }

    /* كل المحتوى من فرع المسودة */
    if (path === 'state') {
      const d = await headSha(env, draftBranch(env));
      const m = await headSha(env, publishBranch(env));
      const branch = d ? draftBranch(env) : publishBranch(env);
      const content = await readContent(env, branch);
      return json({
        ok: true,
        branch,
        draftBranch: draftBranch(env),
        publishBranch: publishBranch(env),
        draftHead: d,
        mainHead: m,
        pending: !!(d && m && d !== m),
        live: env.CF_PAGES_COMMIT_SHA || null,
        languages: content.languages,
        sections: content.sections
      });
    }

    if (path === 'status') {
      const d = await headSha(env, draftBranch(env));
      const m = await headSha(env, publishBranch(env));
      return json({ ok: true, draftHead: d, mainHead: m, pending: !!(d && m && d !== m), live: env.CF_PAGES_COMMIT_SHA || null });
    }

    if (path === 'save' && request.method === 'POST') {
      const body = await request.json();
      const kind = String(body.kind || 'section');
      const branch = await ensureDraft(env);
      if (kind === 'languages') {
        const data = body.data && typeof body.data === 'object' ? body.data : null;
        if (!data || !Array.isArray(data.languages)) return json({ error: 'بيانات اللغات غير صالحة' }, 400);
        const LANG_RE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i;
        const clean = {
          languages: data.languages
            .filter((l) => l && LANG_RE.test(String(l.code || '')))
            .map((l) => ({ code: String(l.code), name: String(l.name || l.code), dir: l.dir === 'rtl' ? 'rtl' : 'ltr' }))
        };
        const sha = await putFile(env, branch, 'content/languages.json', JSON.stringify(clean, null, 2) + '\n', 'admin: languages');
        return json({ ok: true, sha, branch });
      }
      const slug = String(body.slug || '');
      if (!SLUG_RE.test(slug)) return json({ error: 'معرّف القسم غير صالح' }, 400);
      if (!body.data || typeof body.data !== 'object') return json({ error: 'بيانات غير صالحة' }, 400);
      body.data.slug = slug;
      const text = JSON.stringify(body.data, null, 2) + '\n';
      const sha = await putFile(env, branch, `content/sections/${slug}.json`, text, `admin: حفظ ${slug}`);
      return json({ ok: true, sha, branch });
    }

    if (path === 'delete' && request.method === 'POST') {
      const body = await request.json();
      const slug = String(body.slug || '');
      if (!SLUG_RE.test(slug)) return json({ error: 'معرّف القسم غير صالح' }, 400);
      const branch = await ensureDraft(env);
      await delFile(env, branch, `content/sections/${slug}.json`, `admin: حذف ${slug}`);
      return json({ ok: true, branch });
    }

    if (path === 'publish' && request.method === 'POST') {
      const d = await headSha(env, draftBranch(env));
      if (!d) return json({ error: 'مفيش حاجة محفوظة في المسودة تنشر' }, 400);
      const m = await headSha(env, publishBranch(env));
      if (d === m) return json({ ok: true, sha: m, already: true });
      const r = await gh(env, '/merges', {
        method: 'POST',
        body: JSON.stringify({ base: publishBranch(env), head: draftBranch(env), commit_message: 'admin: نشر التعديلات من لوحة التحكم' })
      });
      if (r.status === 204) {
        try {
          await gh(env, '/git/refs/heads/' + encodeURIComponent(draftBranch(env)), {
            method: 'PATCH', body: JSON.stringify({ sha: m, force: true })
          });
        } catch (e) {}
        return json({ ok: true, sha: m, already: true });
      }
      if (r.status === 409) return json({ error: 'فيه تعارض في الدمج — محتاج مراجعة' }, 409);
      if (!r.ok) return json({ error: 'النشر فشل: ' + r.status + ' ' + (await r.text()).slice(0, 300) }, 502);
      const j = await r.json();
      /* بعد الدمج بنخلّي فرع المسودة عند نفس نقطة النشر: مفيش تعارض تاني ومفيش «تعديلات معلّقة» وهمية */
      try {
        await gh(env, '/git/refs/heads/' + encodeURIComponent(draftBranch(env)), {
          method: 'PATCH',
          body: JSON.stringify({ sha: j.sha, force: true })
        });
      } catch (e) { /* مش مشكلة لو فشل — المحتوى اتنشر */ }
      return json({ ok: true, sha: j.sha, merged: true });
    }

    return json({ error: 'not found' }, 404);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500);
  }
}
