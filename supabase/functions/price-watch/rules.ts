import type { Offer } from './parse.ts';
export type Row = { bm_id: string; title: string; url: string; my_price: number; low_price: number | null; low_seller: string | null; checked_at: string };
const azn = (n: number) => n.toFixed(2).replace('.', ',') + ' ₼';

export function toRow(path: string, title: string, offers: Offer[], me: string): Row | null {
  const mine = offers.find((o) => o.seller === me);
  if (!mine) return null; // blocked, sold out or not ours
  const low = offers.filter((o) => o.seller !== me).sort((a, b) => a.price - b.price)[0];
  return { bm_id: path.match(/\d+/)![0], title, url: path, my_price: mine.price, low_price: low?.price ?? null, low_seller: low?.name ?? null, checked_at: new Date().toISOString() };
}

// a notice when the cheapest rival went down, or a new rival came in under our price
export function notice(old: { low_price: number | null } | undefined, r: Row) {
  if (!old || r.low_price == null) return null;
  const was = old.low_price == null ? null : Number(old.low_price);
  if (was == null ? r.low_price >= r.my_price : r.low_price > was - 0.005) return null;
  const diff = Math.round((r.my_price - r.low_price) * 100) / 100;
  const pos = diff > 0 ? `Səndən ${azn(diff)} ucuzdur.` : diff === 0 ? 'Qiymətiniz eynidir.' : 'Yenə ən ucuz sənsən.';
  return {
    title: 'Qiymət düşdü: ' + r.title,
    body: `${r.low_seller || 'Rəqib'}: ${was == null ? 'yeni satıcı, ' : azn(was) + ' → '}${azn(r.low_price)}. Səninki ${azn(r.my_price)}. ${pos}`,
    url: 'https://birmarket.az' + r.url, tag: 'bm-' + r.bm_id,
  };
}
