import { Fragment, type ReactNode } from 'react';
import { usePrefs } from './prefs';

export const brl = (c: number) => 'R$ ' + (c / 100).toFixed(2).replace('.', ',');
export const short = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const chipNum = (c: number) => { const v = c / 100; return Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',').replace(/0$/, ''); };
const CHIP_COLORS: [number, string][] = [[10000, '#e8731c'], [5000, '#7b3fbf'], [2500, '#1b1b1b'], [1000, '#1f9d55'], [500, '#d0342c'], [200, '#e0b52a'], [100, '#2f6fd6'], [50, '#dcdcdc']];
export const chipColor = (c: number) => (CHIP_COLORS.find(([v]) => c >= v) || [0, '#dcdcdc'])[1];

/** Valor em reais ou em ficha de cassino, conforme a preferência do aparelho. */
export function Money({ c, sign }: { c: number; sign?: boolean }) {
  const { money } = usePrefs();
  const s = sign ? (c > 0 ? '+' : c < 0 ? '−' : '') : '';
  const v = Math.abs(c);
  if (money === 'fichas') return <span className="money chipmode">{s}<i className="chip" style={{ ['--c' as any]: chipColor(v) }} />{chipNum(v)}</span>;
  return <span className="money">{s}{brl(v)}</span>;
}

/** Texto do histórico: valores guardados como §centavos§ viram <Money>. */
export function Rich({ text }: { text: string }) {
  const parts = String(text).split(/§(\d+)§/);
  return <>{parts.map((p, i) => (i % 2 ? <Money key={i} c={+p} /> : <Fragment key={i}>{p}</Fragment>))}</>;
}

export const initials = (t: string) => String(t).trim().split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';
export const hue = (t: string) => { let h = 7; for (const c of String(t).toLowerCase()) h = (h * 131 + c.charCodeAt(0)) % 9973; return Math.round((h * 137.508) % 360); };
export const parseMoney = (s: string) => { const n = parseFloat(String(s).replace(',', '.')); return isFinite(n) && n > 0 ? Math.max(50, Math.round((n * 100) / 50) * 50) : null; };
export const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 1 ? 'agora' : `há ${m} min`; };
export type Node = ReactNode;
