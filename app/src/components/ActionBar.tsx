// Barra inferior: muda conforme o momento da mão (minha vez, esperando, showdown, entre mãos).
import { useMemo, useState } from 'react';
import { Check, Crown, Play, Trophy } from 'lucide-react';
import { clampBet, limits, potNow, UNIT } from '../engine/engine';
import type { Move } from '../engine/engine';
import type { State } from '../engine/types';
import { Money } from '../lib/format';
import { Avatar, Sheet } from './ui';

interface Props {
  S: State; me: number; isOwner: boolean;
  onAct: (m: Move, to?: number) => void;
  onDeal: () => void;
  onAward: (w: number[]) => void;
  onFoldFor: (i: number) => void;
}

export function ActionBar({ S, me, isOwner, onAct, onDeal, onAward, onFoldFor }: Props) {
  const h = S.h;
  const [raise, setRaise] = useState(false);
  const [pick, setPick] = useState<number[]>([]);

  if (S.ended) return <div className="dock"><div className="dock-info"><Crown size={18} />Noite encerrada · veja o resultado no menu</div></div>;

  if (!h || h.street === 5) {
    const live = S.p.filter(p => p.stack > 0 && !p.away).length;
    return (
      <div className="dock">
        {me >= 0 && <div className="dock-me"><span>Suas fichas</span><b><Money c={S.p[me].stack} /></b></div>}
        <button className="btn primary lg grow" disabled={live < 2} onClick={onDeal}>
          <Play size={18} />{live < 2 ? 'Precisa de 2 jogadores com fichas' : S.hand ? 'Próxima mão' : 'Começar o jogo'}
        </button>
      </div>
    );
  }

  if (h.street === 4 && h.pots) {
    const pot = h.pots[h.pi];
    const label = h.pots.length > 1 ? (h.pi === 0 ? 'Pote principal' : `Pote lateral ${h.pi}`) : 'Pote';
    return (
      <div className="dock column">
        <div className="dock-title"><Trophy size={16} />Quem ganhou? · {label} <Money c={pot.amt} /></div>
        <div className="pick-row">
          {pot.el.map(i => (
            <button key={i} className={`pick ${pick.includes(i) ? 'on' : ''}`} onClick={() => setPick(p => (p.includes(i) ? p.filter(x => x !== i) : [...p, i]))}>
              <Avatar name={S.p[i].name} size={34} /><span>{i === me ? 'Você' : S.p[i].name}</span>{pick.includes(i) && <Check size={14} className="pick-check" />}
            </button>
          ))}
        </div>
        <button className="btn primary block" disabled={!pick.length} onClick={() => { onAward(pick); setPick([]); }}>
          {pick.length > 1 ? `Dividir entre ${pick.length}` : 'Confirmar vencedor'}
        </button>
      </div>
    );
  }

  const myTurn = me >= 0 && h.toAct === me;
  if (!myTurn) {
    const who = S.p[h.toAct];
    return (
      <div className="dock">
        {me >= 0 && <div className="dock-me"><span>Suas fichas</span><b><Money c={S.p[me].stack} /></b></div>}
        <div className="dock-wait"><span className="pulse" />Vez de <b>{who?.name}</b></div>
        {isOwner && who && (who.away || h.toAct !== me) && <button className="btn ghost sm" onClick={() => onFoldFor(h.toAct)}>Desistir por ele</button>}
      </div>
    );
  }

  const toCall = Math.min(h.cur - h.bet[me], S.p[me].stack);
  const z = limits(S, me);
  return (
    <>
      <div className="dock actions">
        <button className="act fold" onClick={() => onAct('fold')}>Desistir</button>
        {toCall === 0
          ? <button className="act check" onClick={() => onAct('check')}>Passar</button>
          : <button className="act call" onClick={() => onAct('call')}>{toCall >= S.p[me].stack ? 'All-in' : 'Pagar'}<small><Money c={toCall} /></small></button>}
        {z.can && <button className="act raise" onClick={() => setRaise(true)}>{h.cur === 0 ? 'Apostar' : 'Aumentar'}</button>}
      </div>
      {raise && <RaiseSheet open S={S} me={me} onClose={() => setRaise(false)} onConfirm={to => { setRaise(false); onAct('raise', to); }} />}
    </>
  );
}

function RaiseSheet({ open, S, me, onClose, onConfirm }: { open: boolean; S: State; me: number; onClose: () => void; onConfirm: (to: number) => void }) {
  const h = S.h!;
  const z = useMemo(() => (open ? limits(S, me) : { min: 0, max: 0, can: false }), [open, S, me]);
  const [v, setV] = useState(0);
  const val = Math.max(z.min, Math.min(z.max, v || z.min));
  if (!open) return null;
  const pot = potNow(S);
  const toCall = h.cur - h.bet[me];
  const presets = [
    { label: 'Mínimo', to: z.min },
    { label: '½ pote', to: h.cur + Math.round((pot + toCall) / 2) },
    { label: 'Pote', to: h.cur + pot + toCall },
    { label: 'All-in', to: z.max },
  ].map(p => ({ ...p, to: clampBet(S, me, p.to) }));
  const steps = Math.max(1, Math.round((z.max - z.min) / UNIT));
  return (
    <Sheet open onClose={onClose} kicker={h.cur === 0 ? 'Apostar' : 'Aumentar'} title={<><span className="muted">para </span><Money c={val} /></>}
      footer={<button className="btn primary block lg" onClick={() => onConfirm(val)}>{val >= z.max ? 'Ir all-in' : 'Confirmar'} · <Money c={val} /></button>}>
      <div className="preset-row">
        {presets.map(p => <button key={p.label} className={`chip-btn ${val === p.to ? 'on' : ''}`} onClick={() => setV(p.to)}>{p.label}</button>)}
      </div>
      <div className="slider-wrap">
        <button className="round" onClick={() => setV(clampBet(S, me, val - Math.max(UNIT, S.cfg.bb / 2)))}>−</button>
        <input type="range" min={0} max={steps} value={Math.round((val - z.min) / UNIT)} onChange={e => setV(z.min + Number(e.target.value) * UNIT)} />
        <button className="round" onClick={() => setV(clampBet(S, me, val + Math.max(UNIT, S.cfg.bb / 2)))}>+</button>
      </div>
      <div className="slider-legend"><span><Money c={z.min} /></span><span>Pote <Money c={pot} /></span><span><Money c={z.max} /></span></div>
    </Sheet>
  );
}
