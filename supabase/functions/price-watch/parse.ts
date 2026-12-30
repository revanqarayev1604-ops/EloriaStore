// Reads the public Birmarket pages: which products a shop sells, and what each seller asks for one product.
export type Offer = { seller: string; name: string; price: number };

export function productLinks(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href="(\/product\/\d+-[^"?#]*)/g)) out.add(m[1]);
  return [...out];
}

export function readOffers(html: string): { title: string; offers: Offer[] } | null {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  // the page keeps its data as one flat list where numbers point to other entries
  const d = JSON.parse(m[1]);
  const at = (i: unknown) => typeof i === 'number' && i >= 0 && i < d.length ? d[i] : undefined;
  const holder = d.find((x: unknown) => x && typeof x === 'object' && !Array.isArray(x) && 'productOffers' in (x as object));
  if (!holder) return null;
  let list = at(holder.productOffers);
  while (Array.isArray(list) && typeof list[0] === 'string') list = at(list[1]);
  if (!Array.isArray(list)) return null;
  const offers: Offer[] = [];
  for (const i of list) {
    const o = at(i); if (!o) continue;
    const s = at(o.seller) || {}; let nm = at(s.marketing_name);
    if (nm && typeof nm === 'object') nm = at((nm as any).name) ?? at((nm as any).az) ?? '';
    const price = Number(at(o.retail_price));
    if (price > 0) offers.push({ seller: String(at(s.ext_id) ?? ''), name: String(nm ?? ''), price });
  }
  const t = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/);
  const title = (t ? t[1].replace(/<[^>]+>/g, '') : '').replace(/&#x2F;/g, '/').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  return { title, offers };
}
