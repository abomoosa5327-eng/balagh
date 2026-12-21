/* Routing Middleware: يضبط lang/dir في HTML حسب ?lang= قبل ما الصفحة توصل للمتصفح.
   مهم: بنبني هيدرز جديدة بدل نسخ هيدرز الأصل، لأن content-encoding/content-length
   الأصليين بيفضلوا من الرد المضغوط بينما الجسم بقى نص عادي — وده بيخلّي المتصفح يستنى
   بايتات مش موجودة والصفحة تعلّق. */
export const config = { matcher: '/((?!assets|fonts|_vercel).*)' };

const RTL = ['ar', 'ur', 'fa', 'ps', 'ug', 'he', 'kmr', 'prs'];

export default async function middleware(request) {
  const url = new URL(request.url);
  const lang = url.searchParams.get('lang');
  if (!lang || !/^[a-z]{2,3}$/.test(lang)) return;
  if (request.headers.get('x-lang-mw')) return;

  const res = await fetch(url.toString(), { headers: { 'x-lang-mw': '1' } });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html')) return;

  let html = await res.text();
  const dir = RTL.indexOf(lang) >= 0 ? 'rtl' : 'ltr';
  html = html.replace(/<html([^>]*)>/, (m, attrs) => {
    const clean = attrs
      .replace(/\slang="[^"]*"/, '')
      .replace(/\sdir="[^"]*"/, '')
      .replace(/\sdata-lang="[^"]*"/, '');
    return `<html${clean} lang="${lang}" dir="${dir}" data-lang="${lang}">`;
  });

  const headers = new Headers();
  headers.set('content-type', ct);
  const cache = res.headers.get('cache-control');
  if (cache) headers.set('cache-control', cache);
  const vary = res.headers.get('vary');
  if (vary) headers.set('vary', vary);
  headers.set('x-lang-mw', 'applied');
  return new Response(html, { status: 200, headers });
}
