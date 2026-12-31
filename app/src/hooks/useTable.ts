// Estado da mesa sincronizado com o Supabase: carrega, escuta mudanças ao vivo e salva cada jogada.
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadTable, saveTable, subscribeTable } from '../lib/api';
import { tableKeys } from '../lib/prefs';
import { bbNow, hasChips, pushUndo, sbNow } from '../engine/engine';
import type { State } from '../engine/types';

export type Status = 'loading' | 'missing' | 'locked' | 'ready';
export type Sync = 'connecting' | 'live' | 'saving' | 'offline';

export interface Alert { id: string; tone: 'info' | 'raise' | 'allin' | 'fold' | 'turn' | 'win'; title: string; sub?: string; turn?: string }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export function infoOf(S: State) {
  return { tipo: S.cfg.tipo || 'ficticio', jog: S.p.filter(x => !x.away).length, com_fichas: S.p.filter((_, i) => hasChips(S, i)).length, max: S.cfg.max, buyin: S.cfg.buyin, sb: sbNow(S), bb: bbNow(S), mao: S.hand };
}

export function useTable(room: string) {
  const keys = tableKeys(room);
  const [S, setS] = useState<State | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [sync, setSync] = useState<Sync>('connecting');
  const [open, setOpen] = useState(true);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [meId, setMeId] = useState<string | null>(keys.me());
  const rev = useRef(0);
  const busy = useRef(false);
  const seen = useRef<{ last?: string; win?: string; lvl?: string; turn?: string | null }>({});
  const pendingRow = useRef<any>(null);
  const meRef = useRef(meId); meRef.current = meId;

  const showToast = useCallback((t: string) => { setToast(t); window.setTimeout(() => setToast(null), 3200); }, []);

  const announce = useCallback((st: State, fromMe: boolean) => {
    const me = st.p.findIndex(x => x.id === meRef.current);
    const L = st.last, W = st.lastWin, LL = st.lastLvl;
    let a: Alert | null = null;
    if (LL && LL.id !== seen.current.lvl) { seen.current.lvl = LL.id; a = { id: LL.id, tone: 'raise', title: 'Blinds subiram', sub: `Agora §${LL.sb}§ / §${LL.bb}§ · nível ${LL.lv + 1}` }; }
    if (W && W.id !== seen.current.win) { seen.current.win = W.id; a = { id: W.id, tone: 'win', title: W.msg, sub: 'Fim da mão' }; }
    else if (L && L.id !== seen.current.last) {
      seen.current.last = L.id;
      const who = L.who !== undefined ? st.p[L.who]?.name : '';
      const pot = `Pote §${L.pot || 0}§` + (L.newStreet ? ` · vem o ${['Pré-flop', 'Flop', 'Turn', 'River'][L.street || 0]}` : '');
      if (L.kind === 'deal') { if (!fromMe && !a) a = { id: L.id, tone: 'info', title: `Mão #${L.hand} começou`, sub: `SB ${st.p[L.sb!]?.name} · BB ${st.p[L.bb!]?.name}` }; }
      else if (L.who !== me) {
        if (L.allin) a = { id: L.id, tone: 'allin', title: `${who} foi all-in`, sub: `Total na rodada §${L.to}§ · ${pot}` };
        else if (L.kind === 'raise') a = { id: L.id, tone: 'raise', title: `${who} aumentou para §${L.to}§`, sub: `+§${L.amt}§ · ${pot}` };
        else if (L.kind === 'bet') a = { id: L.id, tone: 'raise', title: `${who} apostou §${L.to}§`, sub: pot };
        else if (L.kind === 'call') a = { id: L.id, tone: 'info', title: `${who} pagou §${L.amt}§`, sub: pot };
        else if (L.kind === 'check') a = { id: L.id, tone: 'info', title: `${who} passou`, sub: pot };
        else if (L.kind === 'fold') a = { id: L.id, tone: 'fold', title: `${who} desistiu`, sub: pot };
      }
    }
    const h = st.h;
    const turnKey = h && h.street < 4 && me >= 0 && h.toAct === me ? `${st.hand}:${h.street}:${L?.id}` : null;
    if (turnKey && turnKey !== seen.current.turn) {
      seen.current.turn = turnKey;
      const call = Math.min(h!.cur - h!.bet[me], st.p[me].stack);
      const line = call > 0 ? `Para continuar: pagar §${call}§` : 'Você pode passar ou apostar';
      if (a) a = { ...a, turn: line, tone: a.tone === 'info' ? 'turn' : a.tone };
      else a = { id: turnKey, tone: 'turn', title: 'É a sua vez', sub: line };
      try { navigator.vibrate?.([60, 40, 60]); } catch { /* iOS não vibra */ }
    } else if (!turnKey) seen.current.turn = null;
    if (a) setAlert(a);
  }, []);

  const markSeen = (st: State) => {
    seen.current = { last: st.last?.id, win: st.lastWin?.id, lvl: st.lastLvl?.id, turn: null };
  };

  const apply = useCallback((row: any, notify: boolean) => {
    if (!row?.estado || Number(row.rev) < rev.current) return false;
    const st = row.estado as State;
    if (!st.cfg || !Array.isArray(st.p)) return false;
    st.undo = st.undo || []; st.log = st.log || [];
    rev.current = Number(row.rev);
    setOpen(row.aberta !== false);
    setS(st);
    if (notify) announce(st, false);
    return true;
  }, [announce]);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    try { const r = await loadTable(room); if (r && Number(r.rev) > rev.current) apply(r, true); } catch { /* sem rede */ }
  }, [room, apply]);

  const start = useCallback((row: any) => {
    apply(row, false); markSeen(row.estado); setStatus('ready'); setSync('live');
  }, [apply]);

  useEffect(() => {
    let ch: any, poll: number;
    (async () => {
      try {
        const row = await loadTable(room);
        if (!row) { setStatus('missing'); setSync('offline'); return; }
        if (row.tem_senha && !keys.unlocked()) { pendingRow.current = row; setStatus('locked'); setSync('live'); }
        else start(row);
        ch = subscribeTable(room, r => { if (!busy.current && Number(r.rev) > rev.current) apply(r, true); }, st => {
          if (st === 'SUBSCRIBED') { setSync('live'); refresh(); } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setSync('offline');
        });
        poll = window.setInterval(refresh, 8000);
      } catch { setSync('offline'); window.setTimeout(() => location.reload(), 5000); }
    })();
    const onVis = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { ch?.unsubscribe(); clearInterval(poll); document.removeEventListener('visibilitychange', onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]);

  const unlock = () => { keys.unlock(); if (pendingRow.current) start(pendingRow.current); };

  /** Aplica uma alteração e salva. Se outro celular salvou antes, recarrega e avisa. */
  const mutate = useCallback(async (fn: (s: State) => boolean | void, opts: { undo?: boolean; owner?: boolean; open?: boolean } = {}) => {
    if (busy.current || !S) { if (busy.current) showToast('Salvando, espera um instante…'); return false; }
    const draft = clone(S);
    if (opts.undo !== false) pushUndo(draft);
    if (fn(draft) === false) return false;
    const nextOpen = opts.open ?? open;
    busy.current = true; setSync('saving'); setS(draft);
    const ok = await saveTable(room, rev.current + 1, draft, infoOf(draft), nextOpen, keys.token());
    busy.current = false;
    if (ok) { rev.current++; setOpen(nextOpen); setSync('live'); announce(draft, true); return true; }
    try { const r = await loadTable(room); if (r) { rev.current = 0; apply(r, false); } } catch { /* sem rede */ }
    setSync('live');
    showToast(opts.owner ? 'Só quem criou a mesa pode mudar isso.' : 'Alguém jogou ao mesmo tempo. A mesa foi atualizada.');
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [S, open, room, announce, apply, showToast]);

  const setMe = (id: string) => { keys.setMe(id); setMeId(id); };
  const me = S ? S.p.findIndex(x => x.id === meId) : -1;

  return { S, status, sync, open, alert, setAlert, toast, showToast, me, setMe, mutate, unlock, isOwner: !!keys.token(), keys };
}
