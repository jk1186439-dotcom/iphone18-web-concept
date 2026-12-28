import { isValidISODate } from './datetime';
import { addDaysISO } from './health';

// 钱包（本地模拟，不产生真实支付）：余额单一真源 card.balance（分，整数），txns 仅流水展示不派生余额
export type CardKind = 'transit' | 'member' | 'coupon' | 'ticket';
export interface WalletCard { id: string; kind: CardKind; title: string; code: string; balance: number; expiry: string }
export interface WalletTxn { id: string; cardId: string; label: string; amount: number; at: number }
export interface WalletState { cards: WalletCard[]; defaultId: string; txns: WalletTxn[] }
export const CARD_KINDS: CardKind[] = ['transit', 'member', 'coupon', 'ticket'];
export const KIND_META: Record<CardKind, { label: string; icon: string }> = {
  transit: { label: '交通卡', icon: '🚇' }, member: { label: '会员卡', icon: '💳' },
  coupon: { label: '优惠券', icon: '🎟️' }, ticket: { label: '票证', icon: '🎫' },
};
export const CARDS_MAX = 20, TXNS_MAX = 50, BALANCE_MAX = 100_000_000; // 分（100 万元）防溢出
export const fmtMoney = (cents: number) => `${cents < 0 ? '-' : ''}¥${(Math.abs(cents) / 100).toFixed(2)}`; // 负号在 ¥ 前
export const moneyLabel = (cents: number) => `${cents < 0 ? '负 ' : ''}${(Math.abs(cents) / 100).toFixed(2)} 元`; // 读屏中文单位

export function defaultWallet(today: string): WalletState { // 种子到期相对今天，防写死过期
  return { defaultId: 'w-transit', txns: [], cards: [
    { id: 'w-transit', kind: 'transit', title: '城市交通卡', code: '4821', balance: 3650, expiry: '' },
    { id: 'w-coffee', kind: 'coupon', title: '咖啡第二杯半价券', code: '0937', balance: 1500, expiry: addDaysISO(today, 5) },
    { id: 'w-ticket', kind: 'ticket', title: '湖畔音乐会门票', code: '7712', balance: 0, expiry: addDaysISO(today, 12) },
  ] };
}
const normBalance = (v: unknown) => Number.isFinite(v) ? Math.min(BALANCE_MAX, Math.max(0, Math.round(v as number))) : 0;
const normCode = (v: unknown): string | null => { // 只存尾号：提取数字取末 4 位，不足 4 位整卡过滤（残缺卡无意义）
  if (typeof v !== 'string') return null;
  const digits = v.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : null;
};
// 校验：脏条目逐条过滤不整表回种子（仅整表非对象回种子）；id 去重保首；expiry 过去允许（要显示过期）；
// txns cardId 允许孤儿（删卡不级联删流水）；defaultId 指向不存在回落第一张；自愈靠 persist 写回
export function normalizeWallet(raw: unknown, today: string): WalletState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultWallet(today);
  const r = raw as Record<string, unknown>;
  const cards: WalletCard[] = Array.isArray(r.cards) ? r.cards
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object'
      && typeof c.id === 'string' && !!c.id && !c.id.includes('\0')
      && CARD_KINDS.includes(c.kind as CardKind)
      && typeof c.title === 'string' && !!c.title.trim() && normCode(c.code) !== null)
    .filter((c, i, a) => a.findIndex(x => x.id === c.id) === i).slice(0, CARDS_MAX)
    .map(c => ({ id: c.id as string, kind: c.kind as CardKind, title: (c.title as string).trim().slice(0, 30),
      code: normCode(c.code)!, balance: normBalance(c.balance),
      expiry: isValidISODate(c.expiry) ? c.expiry : '' })) : defaultWallet(today).cards;
  const txns: WalletTxn[] = Array.isArray(r.txns) ? r.txns
    .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object'
      && typeof t.id === 'string' && !!t.id && typeof t.cardId === 'string' && !!t.cardId
      && Number.isFinite(t.amount) && Math.round(t.amount as number) !== 0)
    .filter((t, i, a) => a.findIndex(x => x.id === t.id) === i)
    .map(t => ({ id: t.id as string, cardId: t.cardId as string,
      label: typeof t.label === 'string' ? t.label.slice(0, 30) : '',
      amount: Math.max(-BALANCE_MAX, Math.min(BALANCE_MAX, Math.round(t.amount as number))),
      at: Number.isFinite(t.at) && (t.at as number) >= 0 ? t.at as number : 0 }))
    .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1)).slice(0, TXNS_MAX) : []; // 全局上限，丢最旧
  const defaultId = typeof r.defaultId === 'string' && cards.some(c => c.id === r.defaultId)
    ? r.defaultId : (cards[0]?.id ?? '');
  return { cards, defaultId, txns };
}
export type ExpiryStatus = 'none' | 'expired' | 'today' | 'soon' | 'ok';
export function expiryStatus(expiry: string, today: string): { status: ExpiryStatus; days: number; label: string } {
  if (!expiry || !isValidISODate(expiry)) return { status: 'none', days: 0, label: '无到期日' };
  const ms = Date.parse(expiry + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z'); // 日期差用 UTC 正午，防时区/DST 偏移
  const days = Math.round(ms / 86400000);
  if (days < 0) return { status: 'expired', days, label: `已过期（${expiry}）` }; // today>expiry 才过期
  if (days === 0) return { status: 'today', days, label: '今天到期（最后一天）' };
  if (days <= 7) return { status: 'soon', days, label: `${days} 天后到期（${expiry}）` };
  return { status: 'ok', days, label: `有效期至 ${expiry}` };
}
export const sortedCards = (w: WalletState): WalletCard[] => // 默认卡置顶，其余保原序（稳定）
  [...w.cards].sort((a, b) => (a.id === w.defaultId ? -1 : 0) - (b.id === w.defaultId ? -1 : 0));
