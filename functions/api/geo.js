/* لغة البداية حسب دولة الزائر (كلاود فلير بتحدد الدولة من الـIP) */
const AR = ['SA', 'EG', 'AE', 'DZ', 'MA', 'TN', 'LY', 'SD', 'JO', 'LB', 'SY', 'IQ', 'KW', 'QA', 'BH', 'OM', 'YE', 'PS', 'MR', 'SO', 'DJ', 'KM'];
const ES = ['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY', 'SV', 'NI', 'CR', 'PA', 'UY', 'PR', 'GQ'];

export async function onRequest({ request }) {
  const country = (request.cf && request.cf.country) || request.headers.get('cf-ipcountry') || '';
  let lang = 'en';
  if (AR.indexOf(country) >= 0) lang = 'ar';
  else if (ES.indexOf(country) >= 0) lang = 'es';
  return new Response(JSON.stringify({ country, lang }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
}
