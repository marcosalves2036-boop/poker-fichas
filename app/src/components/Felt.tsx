// A mesa: feltro oval com os lugares em volta, apostas na frente de cada um e o pote no centro.
import { Avatar } from './ui';
import { Money, Rich } from '../lib/format';
import { STREETS, hasChips, potNow } from '../engine/engine';
import type { State } from '../engine/types';

export function Felt({ S, me }: { S: State; me: number }) {
  const h = S.h, live = !!h && h.street < 5, n = S.p.length, base = me >= 0 ? me : 0;
  const alive = S.p.map((_, i) => i).filter(i => hasChips(S, i));
  const feed = h?.feed?.slice(-2) || [];
  const status = !h ? 'Aguardando a primeira mão'
    : h.street === 5 ? (alive.length === 1 && n > 1 ? `${S.p[alive[0]].name} é o rei da mesa` : 'Mão encerrada')
    : h.street === 4 ? 'Showdown' : `Vez de ${S.p[h.toAct]?.name}`;

  return (
    <div className="felt">
      <div className="felt-rail"><div className="felt-cloth" /></div>
      <div className="felt-center">
        <div className="streets">{STREETS.map((t, k) => <span key={t} className={h && h.street === k ? 'on' : ''}>{t}</span>)}</div>
        <div className="pot"><span>Pote</span><b><Money c={potNow(S)} /></b></div>
        <div className="feed">{feed.map((t, i) => <div key={i}><Rich text={t} /></div>)}</div>
        <div className="status">{status}</div>
      </div>
      {Array.from({ length: n }, (_, k) => {
        const i = (base + k) % n, a = ((90 + (k * 360) / n) * Math.PI) / 180;
        const x = 50 + 43 * Math.cos(a), y = 50 + 43 * Math.sin(a), bx = 50 + 25 * Math.cos(a), by = 50 + 26 * Math.sin(a);
        const pl = S.p[i], inh = live && h!.inH[i];
        const folded = !!(inh && h!.fold[i]);
        const dim = pl.away || (!hasChips(S, i) && !inh) || folded;
        const badge = pl.away ? 'Fora' : !hasChips(S, i) && !inh ? 'Sem fichas' : live && !inh ? 'Próxima' : folded ? 'Desistiu' : inh && pl.stack === 0 ? 'All-in' : null;
        const turn = !!h && h.toAct === i;
        return (
          <div key={pl.id} className="seat-wrap">
            {inh && h!.bet[i] > 0 && <div className="bet" style={{ left: `${bx}%`, top: `${by}%` }}><i className="bet-chip" /><Money c={h!.bet[i]} /></div>}
            <div className={`seat${turn ? ' turn' : ''}${dim ? ' dim' : ''}${me === i ? ' me' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
              <div className="seat-avatar">
                <Avatar name={pl.name} size={50} />
                {S.dealer === i && S.hand > 0 && (live || hasChips(S, i)) && <span className="dealer">D</span>}
                {live && h!.sb === i && <span className="blind">SB</span>}
                {live && h!.bb === i && <span className="blind bb">BB</span>}
              </div>
              <div className="seat-plate">
                <div className="seat-name">{me === i ? 'Você' : pl.name}</div>
                <div className="seat-stack"><Money c={pl.stack} /></div>
              </div>
              {badge && <span className={`seat-badge${badge === 'All-in' ? ' allin' : ''}`}>{badge}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
