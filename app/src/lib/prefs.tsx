// Preferências deste aparelho (tema, formato dos valores, apelido) e dados locais por mesa.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

const P = 'fmb_';
export const store = {
  get(k: string) { try { return localStorage.getItem(P + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(P + k, v); } catch { /* modo privado */ } },
};

export const tableKeys = (room: string) => ({
  me: () => store.get('me:' + room),
  setMe: (id: string) => store.set('me:' + room, id),
  token: () => store.get('tok:' + room),
  setToken: (t: string) => store.set('tok:' + room, t),
  unlocked: () => store.get('ok:' + room) === '1',
  unlock: () => store.set('ok:' + room, '1'),
});

export type Theme = 'verde' | 'azul' | 'vinho' | 'noite' | 'roxo';
export type MoneyMode = 'brl' | 'fichas';

export const THEMES: { id: Theme; label: string; swatch: string }[] = [
  { id: 'verde', label: 'Feltro', swatch: '#0f5a3e' },
  { id: 'azul', label: 'Oceano', swatch: '#174a85' },
  { id: 'vinho', label: 'Vinho', swatch: '#661b2d' },
  { id: 'noite', label: 'Grafite', swatch: '#22262f' },
  { id: 'roxo', label: 'Ametista', swatch: '#3e2177' },
];

interface Prefs { theme: Theme; money: MoneyMode; nick: string; set: (p: Partial<Omit<Prefs, 'set'>>) => void }
const Ctx = createContext<Prefs>(null as any);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>((store.get('tema') as Theme) || 'verde');
  const [money, setMoney] = useState<MoneyMode>((store.get('valor') as MoneyMode) || 'brl');
  const [nick, setNick] = useState<string>(store.get('nick') || '');
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const set: Prefs['set'] = p => {
    if (p.theme) { setTheme(p.theme); store.set('tema', p.theme); }
    if (p.money) { setMoney(p.money); store.set('valor', p.money); }
    if (p.nick !== undefined) { setNick(p.nick); store.set('nick', p.nick); }
  };
  return <Ctx.Provider value={{ theme, money, nick, set }}>{children}</Ctx.Provider>;
}

export const usePrefs = () => useContext(Ctx);
