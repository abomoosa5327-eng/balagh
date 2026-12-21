/* لوحة تحكم منصة بلاغ — الدخول بكلمة سر، والحفظ بيروح لريبو جيت هاب والبناء بيشتغل لوحده */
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

async function gh(env, path, init = {}) {
  const repo = env.GITHUB_REPO;
  const token = env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error('GITHUB_REPO / GITHUB_TOKEN مش متظبطين في كلاود فلير');
  const url = 'https://api.github.com/repos/' + repo + '/contents/' + path;
  const headers = {
    authorization: 'Bearer ' + token,
    accept: 'application/vnd.github+json',
    'user-agent': 'balagh-admin',
    'content-type': 'application/json'
  };
  const r = await fetch(url, Object.assign({}, init, { headers: Object.assign(headers, init.headers || {}) }));
  return r;
}

async function commit(env, branch, path, content, message) {
  const cur = await gh(env, path + '?ref=' + encodeURIComponent(branch));
  let sha = null;
  if (cur.status === 200) { const j = await cur.json(); sha = j.sha; }
  else if (cur.status !== 404) throw new Error('GitHub read failed: ' + cur.status + ' ' + (await cur.text()).slice(0, 200));
  const body = { message, branch, content: b64(new TextEncoder().encode(content)) };
  if (sha) body.sha = sha;
  const put = await gh(env, path, { method: 'PUT', body: JSON.stringify(body) });
  if (!put.ok) throw new Error('GitHub write failed: ' + put.status + ' ' + (await put.text()).slice(0, 300));
  const j = await put.json();
  return j.commit && j.commit.sha;
}

async function remove(env, branch, path, message) {
  const cur = await gh(env, path + '?ref=' + encodeURIComponent(branch));
  if (cur.status === 404) return null;
  const j = await cur.json();
  const del = await gh(env, path, { method: 'DELETE', body: JSON.stringify({ message, branch, sha: j.sha }) });
  if (!del.ok) throw new Error('GitHub delete failed: ' + del.status + ' ' + (await del.text()).slice(0, 300));
  return true;
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const path = (params.path || []).join('/');
  const branch = env.CF_PAGES_BRANCH || 'main';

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

    if (path === 'session') return json({ ok: true, branch, repo: env.GITHUB_REPO || null });

    if (path === 'save' && request.method === 'POST') {
      const body = await request.json();
      const slug = String(body.slug || '');
      if (!/^[a-z0-9][a-z0-9-]{0,48}$/.test(slug)) return json({ error: 'slug غير صالح' }, 400);
      if (!body.data || typeof body.data !== 'object') return json({ error: 'بيانات غير صالحة' }, 400);
      body.data.slug = slug;
      const text = JSON.stringify(body.data, null, 2) + '\n';
      const sha = await commit(env, branch, `content/sections/${slug}.json`, text,
        `admin: ${body.deleted ? 'delete' : 'update'} section ${slug}`);
      return json({ ok: true, sha, branch });
    }

    if (path === 'delete' && request.method === 'POST') {
      const body = await request.json();
      const slug = String(body.slug || '');
      if (!/^[a-z0-9][a-z0-9-]{0,48}$/.test(slug)) return json({ error: 'slug غير صالح' }, 400);
      await remove(env, branch, `content/sections/${slug}.json`, `admin: delete section ${slug}`);
      return json({ ok: true, branch });
    }

    return json({ error: 'not found' }, 404);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 500);
  }
}
