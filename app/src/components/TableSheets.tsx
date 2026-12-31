// Painéis da mesa: entrada, senha, convite, menu do jogo, configurações do jogador e resultado da noite.
import { useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import {
  ArrowDown, ArrowUp, Banknote, Copy, DoorOpen, History, Lock, LogIn, LogOut, Moon, Power,
  RotateCcw, Share2, Trash2, Trophy, UserRoundCog, Users, Wallet,
} from 'lucide-react';
import { settle } from '../engine/engine';
import type { State } from '../engine/types';
import { brl, Money, Rich } from '../lib/format';
import { THEMES, usePrefs } from '../lib/prefs';
import { Avatar, Field, Segmented, Sheet, Stepper } from './ui';

const BLINDS = [[50, 100], [100, 200], [250, 500], [500, 1000], [1000, 2000]];
const TIMERS = [0, 10, 15, 20, 30];

export const inviteUrl = (room: string) => `${location.origin}${location.pathname}#/m/${room}`;
export async function share(text: string, url?: string) {
  try { if (navigator.share) { await navigator.share({ text, url }); return 'shared'; } } catch { return 'cancel'; }
  try { await navigator.clipboard.writeText(url ? `${text}\n${url}` : text); return 'copied'; } catch { return 'fail'; }
}

/* ---------- Entrar na mesa ---------- */
export function JoinSheet({ S, onJoin, onClaim, onBack }: { S: State; onJoin: (name: string) => void; onClaim: (id: string) => void; onBack: () => void }) {
  const { nick } = usePrefs();
  const [name, setName] = useState(nick);
  const full = S.p.length >= S.cfg.max;
  const taken = S.p.some(p => p.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <Sheet open onClose={onBack} kicker={S.cfg.title} title="Sentar na mesa"
      footer={!full && !S.ended && <button className="btn primary block lg" disabled={!name.trim() || taken} onClick={() => onJoin(name.trim().slice(0, 16))}><LogIn size={18} />Entrar com <Money c={S.cfg.buyin} /></button>}>
      {!full && !S.ended && (
        <Field label="Seu nome" hint={taken ? 'Esse nome já está na mesa. Se for você, toque nele abaixo.' : `${S.p.length} de ${S.cfg.max} lugares ocupados`}>
          <input autoFocus value={name} maxLength={16} onChange={e => setName(e.target.value)} placeholder="Ex.: Marcos" />
        </Field>
      )}
      {(full || S.ended) && <p className="note">{S.ended ? 'A noite já foi encerrada.' : 'A mesa está cheia.'} Se você já estava jogando, toque no seu nome.</p>}
      {S.p.length > 0 && (
        <>
          <div className="list-label">Já estava na mesa? Toque no seu nome</div>
          <div className="claim-grid">
            {S.p.map(p => <button key={p.id} className="claim" onClick={() => onClaim(p.id)}><Avatar name={p.name} size={36} /><span>{p.name}</span></button>)}
          </div>
        </>
      )}
    </Sheet>
  );
}

export function PasswordSheet({ title, onSubmit, onBack, error }: { title: string; onSubmit: (pw: string) => void; onBack: () => void; error?: string }) {
  const [pw, setPw] = useState('');
  return (
    <Sheet open onClose={onBack} kicker={title} title="Mesa com senha"
      footer={<button className="btn primary block lg" disabled={!pw} onClick={() => onSubmit(pw)}><Lock size={16} />Entrar</button>}>
      <Field label="Senha" hint={error}>
        <input autoFocus type="password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && pw && onSubmit(pw)} autoComplete="off" />
      </Field>
    </Sheet>
  );
}

/* ---------- Convite ---------- */
export function InviteSheet({ open, room, S, onClose, toast }: { open: boolean; room: string; S: State; onClose: () => void; toast: (t: string) => void }) {
  const url = inviteUrl(room);
  const svg = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }, [url]);
  const code = room.replace(/^mesa-/, '');
  return (
    <Sheet open={open} onClose={onClose} kicker="Convidar" title={S.cfg.title}>
      <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="code-box"><span>Código</span><b>{code}</b></div>
      <div className="btn-row">
        <button className="btn primary grow" onClick={async () => { const r = await share(`Bora jogar na mesa "${S.cfg.title}"`, url); if (r === 'copied') toast('Link copiado'); }}><Share2 size={16} />Enviar link</button>
        <button className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch { toast(url); } }}><Copy size={16} /></button>
      </div>
    </Sheet>
  );
}

/* ---------- Menu do jogo ---------- */
type GameTab = 'placar' | 'maos' | 'mesa';
export interface OwnerOps {
  setBlinds: (sb: number, bb: number) => void; setTimer: (m: number) => void; setMax: (m: number) => void;
  move: (i: number, d: -1 | 1) => void; toggleAway: (i: number) => void; rebuyFor: (i: number) => void;
  reset: () => void; endNight: () => void; close: () => void;
}
export function GameMenu({ open, onClose, S, me, isOwner, ops, onInvite, onResults }: { open: boolean; onClose: () => void; S: State; me: number; isOwner: boolean; ops: OwnerOps; onInvite: () => void; onResults: () => void }) {
  const [tab, setTab] = useState<GameTab>('placar');
  const [confirm, setConfirm] = useState<null | 'reset' | 'end' | 'close'>(null);
  useEffect(() => { if (!open) setConfirm(null); }, [open]);
  const between = !S.h || S.h.street === 5;
  const tabs: { value: GameTab; label: string }[] = [{ value: 'placar', label: 'Placar' }, { value: 'maos', label: 'Mãos' }];
  if (isOwner) tabs.push({ value: 'mesa', label: 'Mesa' });
  const ranked = S.p.map((p, i) => ({ p, i, net: p.stack - p.inv })).sort((a, b) => b.net - a.net);
  const curBlind = BLINDS.findIndex(([s, b]) => s === S.cfg.sb && b === S.cfg.bb);

  return (
    <Sheet open={open} onClose={onClose} kicker="Menu do jogo" title={S.cfg.title}>
      <Segmented value={tab} onChange={setTab} options={tabs} />

      {tab === 'placar' && (
        <div className="stack-gap">
          <div className="board">
            {ranked.map(({ p, i, net }, k) => (
              <div key={p.id} className={`board-row ${i === me ? 'me' : ''}`}>
                <span className="rank">{k + 1}</span>
                <Avatar name={p.name} size={32} />
                <div className="board-name"><b>{p.name}{p.away ? ' · fora' : ''}</b><span>Investiu <Money c={p.inv} />{p.wins ? ` · ${p.wins} mãos` : ''}</span></div>
                <div className="board-num"><b><Money c={p.stack} /></b><span className={net > 0 ? 'pos' : net < 0 ? 'neg' : ''}><Money c={net} sign /></span></div>
              </div>
            ))}
          </div>
          <button className="btn ghost block" onClick={onResults}><Trophy size={16} />Acerto de contas</button>
          <button className="btn ghost block" onClick={onInvite}><Users size={16} />Convidar jogadores</button>
        </div>
      )}

      {tab === 'maos' && (
        <div className="stack-gap">
          {!(S.hands || []).length && <p className="note"><History size={15} /> Nenhuma mão terminada ainda.</p>}
          {(S.hands || []).map(hd => (
            <details key={hd.n} className="hand-card">
              <summary><b>Mão #{hd.n}</b><span><Rich text={(hd.feed[hd.feed.length - 1] || '').replace('🏆 ', '')} /></span></summary>
              <ol>{hd.feed.map((t, i) => <li key={i}><Rich text={t.replace('🏆 ', '')} /></li>)}</ol>
            </details>
          ))}
        </div>
      )}

      {tab === 'mesa' && isOwner && (
        <div className="stack-gap">
          <div className="field"><span className="field-label">Blinds iniciais</span>
            <Segmented value={curBlind} onChange={i => ops.setBlinds(BLINDS[i][0], BLINDS[i][1])} options={BLINDS.map(([s, b], i) => ({ value: i, label: `${brl(s).slice(3)}/${brl(b).slice(3)}` }))} />
          </div>
          <div className="field"><span className="field-label">Subir blinds a cada</span>
            <Segmented value={S.cfg.blindMin || 0} onChange={ops.setTimer} options={TIMERS.map(t => ({ value: t, label: t ? `${t}m` : 'Nunca' }))} />
          </div>
          <div className="row-field"><span className="field-label">Lugares</span><Stepper value={S.cfg.max} min={Math.max(2, S.p.length)} max={10} onChange={ops.setMax} /></div>
          <div className="row-field"><span className="field-label">Buy-in</span><b><Money c={S.cfg.buyin} /> · fixo</b></div>

          <div className="list-label">Jogadores {between ? '' : '· ordem muda só entre as mãos'}</div>
          <div className="seat-admin">
            {S.p.map((p, i) => (
              <div key={p.id} className="seat-admin-row">
                <Avatar name={p.name} size={28} /><span className="grow">{p.name}{p.away ? ' · fora' : ''}</span>
                <button className="icon-btn" disabled={!between || i === 0} onClick={() => ops.move(i, -1)} aria-label="Subir"><ArrowUp size={15} /></button>
                <button className="icon-btn" disabled={!between || i === S.p.length - 1} onClick={() => ops.move(i, 1)} aria-label="Descer"><ArrowDown size={15} /></button>
                <button className="icon-btn" onClick={() => ops.rebuyFor(i)} aria-label="Recompra"><Banknote size={15} /></button>
                <button className="icon-btn" onClick={() => ops.toggleAway(i)} aria-label={p.away ? 'Voltar' : 'Tirar da mesa'}>{p.away ? <LogIn size={15} /> : <LogOut size={15} />}</button>
              </div>
            ))}
          </div>

          <div className="danger-zone">
            {confirm === null && (
              <>
                <button className="btn ghost block" disabled={!between || !!S.ended} onClick={() => setConfirm('end')}><Moon size={16} />Encerrar a noite</button>
                <button className="btn ghost block" disabled={!between} onClick={() => setConfirm('reset')}><RotateCcw size={16} />Zerar e recomeçar</button>
                <button className="btn danger block" onClick={() => setConfirm('close')}><Power size={16} />Fechar a mesa</button>
              </>
            )}
            {confirm && (
              <div className="confirm">
                <b>{{ end: 'Encerrar a noite e mostrar o acerto?', reset: 'Todo mundo volta com o buy-in e o histórico some.', close: 'A mesa sai da lista e ninguém mais joga nela.' }[confirm]}</b>
                <div className="btn-row">
                  <button className="btn ghost grow" onClick={() => setConfirm(null)}>Cancelar</button>
                  <button className={`btn ${confirm === 'close' ? 'danger' : 'primary'} grow`} onClick={() => { const c = confirm; setConfirm(null); if (c === 'end') ops.endNight(); else if (c === 'reset') ops.reset(); else ops.close(); }}>Confirmar</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ---------- Configurações do jogador ---------- */
export function PlayerMenu({ open, onClose, S, me, onRename, onRebuy, onAway, onSwitch, onLeave }: {
  open: boolean; onClose: () => void; S: State; me: number;
  onRename: (n: string) => void; onRebuy: () => void; onAway: () => void; onSwitch: () => void; onLeave: () => void;
}) {
  const { theme, money, set } = usePrefs();
  const p = me >= 0 ? S.p[me] : null;
  const [name, setName] = useState(p?.name || '');
  useEffect(() => { if (open) setName(p?.name || ''); }, [open, p?.name]);
  const inHand = !!(S.h && S.h.street < 5 && me >= 0 && S.h.inH[me] && !S.h.fold[me]);
  return (
    <Sheet open={open} onClose={onClose} kicker="Configurações" title="Você">
      {p && (
        <div className="stack-gap">
          <div className="me-card">
            <Avatar name={p.name} size={52} />
            <div><b>{p.name}</b><span><Money c={p.stack} /> na mesa · investiu <Money c={p.inv} /></span></div>
          </div>
          <Field label="Nome">
            <div className="btn-row">
              <input className="grow" value={name} maxLength={16} onChange={e => setName(e.target.value)} />
              <button className="btn ghost" disabled={!name.trim() || name.trim() === p.name} onClick={() => onRename(name.trim())}>Salvar</button>
            </div>
          </Field>
          <div className="tile-grid">
            <button className="tile" disabled={inHand || !!S.ended} onClick={onRebuy}><Wallet size={20} /><b>Recompra</b><span><Money c={S.cfg.buyin} /></span></button>
            <button className="tile" onClick={onAway}>{p.away ? <LogIn size={20} /> : <DoorOpen size={20} />}<b>{p.away ? 'Voltar' : 'Sair da mesa'}</b><span>{p.away ? 'entra na próxima' : 'guarda as fichas'}</span></button>
            <button className="tile" onClick={onSwitch}><UserRoundCog size={20} /><b>Trocar jogador</b><span>neste celular</span></button>
            <button className="tile" onClick={onLeave}><Trash2 size={20} /><b>Ir para o início</b><span>lista de mesas</span></button>
          </div>
        </div>
      )}
      <div className="list-label">Tema</div>
      <div className="theme-row">
        {THEMES.map(t => <button key={t.id} className={`swatch ${theme === t.id ? 'on' : ''}`} style={{ background: t.swatch }} onClick={() => set({ theme: t.id })}><span>{t.label}</span></button>)}
      </div>
      <div className="field"><span className="field-label">Mostrar valores em</span>
        <Segmented value={money} onChange={m => set({ money: m })} options={[{ value: 'brl', label: 'Reais' }, { value: 'fichas', label: 'Fichas' }]} />
      </div>
    </Sheet>
  );
}

/* ---------- Resultado / acerto ---------- */
export function ResultsSheet({ open, onClose, S, toast }: { open: boolean; onClose: () => void; S: State; toast: (t: string) => void }) {
  const ranked = S.p.map(p => ({ p, net: p.stack - p.inv })).sort((a, b) => b.net - a.net);
  const tr = settle(S);
  const text = () => [
    `${S.cfg.title} · resultado`,
    ...ranked.map(({ p, net }) => `${p.name}: ${net >= 0 ? '+' : '−'}${brl(Math.abs(net))}`),
    '', 'Acerto:',
    ...(tr.length ? tr.map(t => `${S.p[t.from].name} paga ${brl(t.amt)} para ${S.p[t.to].name}`) : ['Ninguém deve nada']),
  ].join('\n');
  return (
    <Sheet open={open} onClose={onClose} kicker={S.ended ? 'Noite encerrada' : 'Parcial'} title="Acerto de contas"
      footer={<button className="btn primary block" onClick={async () => { const r = await share(text()); if (r === 'copied') toast('Resultado copiado'); }}><Share2 size={16} />Compartilhar resultado</button>}>
      {ranked[0] && ranked[0].net > 0 && (
        <div className="podium"><Trophy size={22} /><div><span>Maior ganho</span><b>{ranked[0].p.name} · <Money c={ranked[0].net} sign /></b></div></div>
      )}
      <div className="board compact">
        {ranked.map(({ p, net }) => (
          <div key={p.id} className="board-row"><Avatar name={p.name} size={28} /><div className="board-name"><b>{p.name}</b></div>
            <div className="board-num"><span className={net > 0 ? 'pos' : net < 0 ? 'neg' : ''}><Money c={net} sign /></span></div></div>
        ))}
      </div>
      <div className="list-label">Quem paga quem</div>
      {!tr.length && <p className="note">Ninguém deve nada.</p>}
      <div className="transfers">
        {tr.map((t, k) => (
          <div key={k} className="transfer"><b>{S.p[t.from].name}</b><span className="arrow">paga <Money c={t.amt} /> para</span><b>{S.p[t.to].name}</b></div>
        ))}
      </div>
    </Sheet>
  );
}
