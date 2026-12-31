import { useState } from 'react';
import { ArrowLeft, Banknote, Construction, Dices, Lock, Timer } from 'lucide-react';
import { createTable } from '../lib/api';
import { brl, parseMoney } from '../lib/format';
import { store, tableKeys, usePrefs } from '../lib/prefs';
import { addPlayer, freshState, rid } from '../engine/engine';
import type { GameType } from '../engine/types';
import { infoOf } from '../hooks/useTable';
import { Field, Segmented, Stepper } from '../components/ui';
import { go } from '../App';

const BLINDS = [[50, 100], [100, 200], [250, 500], [500, 1000]];
const TIMERS = [0, 10, 15, 20, 30];

export function Create() {
  const { nick, set } = usePrefs();
  const [tipo, setTipo] = useState<GameType>('ficticio');
  const [title, setTitle] = useState('');
  const [name, setName] = useState(nick);
  const [max, setMax] = useState(6);
  const [buyin, setBuyin] = useState('15');
  const [blind, setBlind] = useState(0);
  const [timer, setTimer] = useState(0);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [cashAlert, setCashAlert] = useState(false);
  const [error, setError] = useState('');

  const bi = parseMoney(buyin);
  const [sb, bb] = BLINDS[blind];
  const ok = !!bi && bi >= bb * 2 && name.trim().length > 0;

  const submit = async () => {
    if (tipo === 'real') { setCashAlert(true); return; }
    if (!ok || !bi) return;
    setBusy(true); setError('');
    const id = 'mesa-' + rid(3);
    const token = rid(12) + rid(12);
    const S = freshState({ title: title.trim() || 'Mesa de poker', max, buyin: bi, sb, bb, blindMin: timer, tipo });
    const meId = addPlayer(S, name.trim().slice(0, 16));
    S.p[0].owner = true;
    S.log = [];
    const created = await createTable(id, S.cfg.title, pw || null, token, S, infoOf(S));
    setBusy(false);
    if (!created) { setError('Não consegui criar a mesa. Confira a internet e tente de novo.'); return; }
    const k = tableKeys(id);
    k.setToken(token); k.setMe(meId); k.unlock();
    if (!nick) set({ nick: name.trim().slice(0, 16) });
    store.set('criada', id);
    go(`/m/${id}`, true);
  };

  return (
    <div className="screen create">
      <header className="bar">
        <button className="icon-btn" onClick={() => go('/')} aria-label="Voltar"><ArrowLeft size={20} /></button>
        <h1>Nova mesa</h1>
        <span />
      </header>

      <div className="form">
        <section className="card">
          <h3>Tipo de jogo</h3>
          <div className="type-grid">
            <button type="button" className={`type ${tipo === 'ficticio' ? 'on' : ''}`} onClick={() => setTipo('ficticio')}><Dices size={22} /><b>Fictício</b></button>
            <button type="button" className={`type ${tipo === 'real' ? 'on' : ''}`} onClick={() => setTipo('real')}><Banknote size={22} /><b>Cash game</b></button>
          </div>
        </section>

        <section className="card">
          <Field label="Nome da mesa"><input value={title} maxLength={28} onChange={e => setTitle(e.target.value)} placeholder="Mesa de poker" /></Field>
          <Field label="Seu nome"><input value={name} maxLength={16} onChange={e => setName(e.target.value)} placeholder="Ex.: Marcos" /></Field>
          <div className="row-field"><span className="field-label">Jogadores</span><Stepper value={max} min={2} max={10} onChange={setMax} /></div>
        </section>

        <section className="card">
          <Field label="Buy-in (R$)" hint={bi ? `Recompra sempre igual: ${brl(bi)}. Não muda depois de criada.` : 'Valor inválido'}>
            <input inputMode="decimal" value={buyin} onChange={e => setBuyin(e.target.value)} />
          </Field>
          <div className="field"><span className="field-label">Blinds (SB / BB)</span>
            <Segmented value={blind} onChange={setBlind} options={BLINDS.map(([s, b], i) => ({ value: i, label: `${brl(s).replace('R$ ', '')}/${brl(b).replace('R$ ', '')}` }))} />
          </div>
          <div className="field"><span className="field-label"><Timer size={14} /> Subir blinds a cada</span>
            <Segmented value={timer} onChange={setTimer} options={TIMERS.map(t => ({ value: t, label: t ? `${t} min` : 'Nunca' }))} />
          </div>
        </section>

        <section className="card">
          <Field label="Senha (opcional)" hint="Quem tiver o link precisa da senha para entrar.">
            <div className="input-icon"><Lock size={15} /><input type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder="Sem senha" autoComplete="new-password" /></div>
          </Field>
        </section>
        {error && <div className="form-error">{error}</div>}
        {bi && bi < bb * 2 && <div className="form-error">O buy-in precisa ser pelo menos 2 big blinds.</div>}
      </div>

      <div className="sticky-cta">
        <button className="btn primary block lg" disabled={!ok || busy} onClick={submit}>{busy ? 'Criando…' : 'Criar mesa'}</button>
      </div>

      {cashAlert && (
        <div className="alert tone-raise" onClick={() => setCashAlert(false)} role="alert">
          <Construction size={44} />
          <div className="alert-title">Cash game em desenvolvimento</div>
          <div className="alert-sub">Por enquanto, crie a mesa como Fictício.</div>
          <div className="alert-hint">toque para fechar</div>
        </div>
      )}
    </div>
  );
}
