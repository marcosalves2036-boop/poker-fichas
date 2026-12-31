import { useEffect, useState } from 'react';
import { ArrowLeft, Menu, QrCode, Settings, Undo2, WifiOff } from 'lucide-react';
import { act, addPlayer, awardPot, bbNow, level, log, name, rebuy, sbNow, startHand } from '../engine/engine';
import type { Move } from '../engine/engine';
import type { State } from '../engine/types';
import { checkPassword } from '../lib/api';
import { Money } from '../lib/format';
import { useTable } from '../hooks/useTable';
import { Felt } from '../components/Felt';
import { ActionBar } from '../components/ActionBar';
import { AlertOverlay, Logo, Toast } from '../components/ui';
import { GameMenu, InviteSheet, JoinSheet, PasswordSheet, PlayerMenu, ResultsSheet, type OwnerOps } from '../components/TableSheets';
import { go } from '../App';

function useNow(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export function Table({ room }: { room: string }) {
  const T = useTable(room);
  const { S, me, mutate, isOwner } = T;
  const [sheet, setSheet] = useState<null | 'menu' | 'me' | 'invite' | 'results'>(null);
  const [pwError, setPwError] = useState<string>();
  const now = useNow(1000);

  useEffect(() => { if (S?.ended) setSheet(s => s || 'results'); }, [S?.ended]);

  if (T.status === 'loading') return <div className="screen center"><Logo size={56} /><div className="loading-text">Abrindo a mesa…</div></div>;
  if (T.status === 'missing') return (
    <div className="screen center">
      <Logo size={56} /><h2>Mesa não encontrada</h2><p className="muted">Confira o código ou peça um link novo.</p>
      <button className="btn primary" onClick={() => go('/')}>Ver mesas abertas</button>
    </div>
  );
  if (T.status === 'locked') return (
    <div className="screen center">
      <Logo size={56} />
      <PasswordSheet title="Entrar" error={pwError} onBack={() => go('/')} onSubmit={async pw => {
        const ok = await checkPassword(room, pw);
        if (ok) T.unlock(); else setPwError(ok === null ? 'Sem conexão, tente de novo.' : 'Senha errada.');
      }} />
    </div>
  );
  if (!S) return null;

  if (!T.open) return (
    <div className="screen center">
      <Logo size={56} /><h2>Mesa fechada</h2><p className="muted">Quem criou a mesa encerrou ela.</p>
      <button className="btn primary" onClick={() => go('/')}>Ver mesas abertas</button>
    </div>
  );

  const doAct = (m: Move, to?: number) => mutate(s => act(s, me, m, to));
  const ownerOp = (fn: (s: State) => boolean | void) => mutate(fn, { owner: true });

  const ops: OwnerOps = {
    setBlinds: (sb, bb) => ownerOp(s => { s.cfg.sb = sb; s.cfg.bb = bb; log(s, `Blinds iniciais agora §${sb}§ / §${bb}§`); }),
    setTimer: m => ownerOp(s => { s.cfg.blindMin = m; s.lvAt = m ? Date.now() : 0; s.lv = 0; }),
    setMax: m => ownerOp(s => { s.cfg.max = m; }),
    move: (i, d) => ownerOp(s => {
      const j = i + d; if (j < 0 || j >= s.p.length || (s.h && s.h.street < 5)) return false;
      [s.p[i], s.p[j]] = [s.p[j], s.p[i]];
      if (s.dealer === i) s.dealer = j; else if (s.dealer === j) s.dealer = i;
      s.h = null;
    }),
    toggleAway: i => ownerOp(s => { s.p[i].away = !s.p[i].away; log(s, `${name(s, i)} ${s.p[i].away ? 'saiu da mesa' : 'voltou'}`); }),
    rebuyFor: i => mutate(s => { if (s.h && s.h.street < 5 && s.h.inH[i] && !s.h.fold[i]) return false; rebuy(s, i); }),
    reset: () => ownerOp(s => {
      s.p.forEach(p => { p.stack = s.cfg.buyin; p.inv = s.cfg.buyin; p.wins = 0; });
      Object.assign(s, { hand: 0, h: null, log: [], hands: [], lv: 0, lvAt: 0, ended: null, last: undefined, lastWin: undefined, lastLvl: undefined });
    }),
    endNight: () => ownerOp(s => { s.ended = { at: Date.now() }; log(s, 'Noite encerrada'); }),
    close: () => mutate(() => {}, { owner: true, open: false }),
  };

  const undo = () => mutate(s => {
    const u = s.undo; if (!u.length) return false;
    const prev = JSON.parse(u.pop()!);
    const cfg = s.cfg;
    Object.keys(s).forEach(k => { delete (s as any)[k]; });
    Object.assign(s, prev, { cfg, undo: u });
  }, { undo: false, owner: true });

  const lvMin = Number(S.cfg.blindMin) || 0;
  const nextLv = lvMin && S.lvAt ? S.lvAt + (level(S) + 1) * lvMin * 60000 - now : 0;
  const mmss = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

  return (
    <div className="screen table">
      <header className="table-top">
        <button className="icon-btn" onClick={() => go('/')} aria-label="Sair"><ArrowLeft size={20} /></button>
        <div className="table-title">
          <b>{S.cfg.title}</b>
          <span>
            {T.sync === 'offline' ? <><WifiOff size={11} /> sem conexão</> : <><i className={`dot ${T.sync}`} />{S.hand ? `Mão ${S.hand}` : 'Aguardando'}</>}
            {' · '}<Money c={sbNow(S)} />/<Money c={bbNow(S)} />
            {lvMin > 0 && S.lvAt ? <> · <span className={nextLv <= 0 ? 'warn' : ''}>{nextLv > 0 ? `sobe em ${mmss(nextLv)}` : 'sobe na próxima'}</span></> : null}
          </span>
        </div>
        <div className="top-actions">
          {isOwner && S.undo.length > 0 && <button className="icon-btn" onClick={undo} aria-label="Desfazer"><Undo2 size={18} /></button>}
          <button className="icon-btn" onClick={() => setSheet('invite')} aria-label="Convidar"><QrCode size={18} /></button>
          <button className="icon-btn" onClick={() => setSheet('menu')} aria-label="Menu do jogo"><Menu size={18} /></button>
          <button className="icon-btn" onClick={() => setSheet('me')} aria-label="Configurações"><Settings size={18} /></button>
        </div>
      </header>

      <main className="table-stage"><Felt S={S} me={me} /></main>

      {me >= 0 && (
        <ActionBar S={S} me={me} isOwner={isOwner}
          onAct={doAct}
          onDeal={() => mutate(s => startHand(s))}
          onAward={w => mutate(s => awardPot(s, w))}
          onFoldFor={i => ownerOp(s => act(s, i, 'fold'))} />
      )}

      {me < 0 && (
        <JoinSheet S={S} onBack={() => go('/')}
          onClaim={id => T.setMe(id)}
          onJoin={async nm => {
            let newId = '';
            const ok = await mutate(s => { if (s.p.length >= s.cfg.max || s.ended) return false; newId = addPlayer(s, nm); });
            if (ok && newId) T.setMe(newId);
          }} />
      )}

      <GameMenu open={sheet === 'menu'} onClose={() => setSheet(null)} S={S} me={me} isOwner={isOwner} ops={ops}
        onInvite={() => setSheet('invite')} onResults={() => setSheet('results')} />
      <PlayerMenu open={sheet === 'me'} onClose={() => setSheet(null)} S={S} me={me}
        onRename={nm => mutate(s => { log(s, `${s.p[me].name} agora é ${nm}`); s.p[me].name = nm; })}
        onRebuy={() => { ops.rebuyFor(me); setSheet(null); }}
        onAway={() => mutate(s => { s.p[me].away = !s.p[me].away; log(s, `${name(s, me)} ${s.p[me].away ? 'saiu da mesa' : 'voltou'}`); })}
        onSwitch={() => { T.setMe(''); setSheet(null); }}
        onLeave={() => go('/')} />
      <InviteSheet open={sheet === 'invite'} onClose={() => setSheet(null)} room={room} S={S} toast={T.showToast} />
      <ResultsSheet open={sheet === 'results'} onClose={() => setSheet(null)} S={S} toast={T.showToast} />

      <AlertOverlay alert={T.alert} onClose={() => T.setAlert(null)} />
      <Toast text={T.toast} />
    </div>
  );
}
