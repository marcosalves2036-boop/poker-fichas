import { useEffect, useState } from 'react';
import { ChevronRight, Hash, Lock, Pencil, Plus, RefreshCw, Users } from 'lucide-react';
import { listOpenTables, type LobbyRow } from '../lib/api';
import { ago, Money } from '../lib/format';
import { usePrefs } from '../lib/prefs';
import { Avatar, Field, Logo, Sheet } from '../components/ui';
import { go } from '../App';

export function Home() {
  const { nick, set } = usePrefs();
  const [rows, setRows] = useState<LobbyRow[] | null>(null);
  const [err, setErr] = useState(false);
  const [code, setCode] = useState(false);
  const [profile, setProfile] = useState(false);
  const [codeVal, setCodeVal] = useState('');
  const [nickVal, setNickVal] = useState(nick);

  const load = async () => {
    setErr(false);
    try { setRows(await listOpenTables()); } catch { setErr(true); setRows([]); }
  };
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);

  const openCode = () => {
    const v = codeVal.trim().toLowerCase().replace(/.*#\/?m?\/?/, '').replace(/^mesa-/, '');
    if (v) go(`/m/mesa-${v}`);
  };

  return (
    <div className="screen home">
      <header className="home-top">
        <div className="brand"><Logo size={36} /><div><b>Fichas</b><span>da mesa</span></div></div>
        <button className="profile-chip" onClick={() => { setNickVal(nick); setProfile(true); }}>
          <Avatar name={nick || '?'} size={30} /><span>{nick || 'Seu nome'}</span>
        </button>
      </header>

      <section className="hero">
        <span className="beta-pill">Beta</span>
        <h1>O baralho é seu.<br />As fichas ficam aqui.</h1>
        <p>Crie uma mesa, mande o link no grupo e cada um joga pelo próprio celular.</p>
        <div className="hero-actions">
          <button className="btn primary lg" onClick={() => go('/criar')}><Plus size={20} />Criar mesa</button>
          <button className="btn ghost lg" onClick={() => setCode(true)}><Hash size={18} />Tenho um código</button>
        </div>
      </section>

      <section className="lobby">
        <div className="section-head">
          <h2>Mesas abertas</h2>
          <button className="icon-btn" onClick={load} aria-label="Atualizar"><RefreshCw size={16} /></button>
        </div>
        {rows === null && <div className="skeleton-list">{[0, 1, 2].map(i => <div key={i} className="skeleton" />)}</div>}
        {rows && rows.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon"><Users size={26} /></div>
            <b>{err ? 'Sem conexão' : 'Nenhuma mesa aberta'}</b>
            <span>{err ? 'Confira a internet e tente de novo.' : 'Crie a primeira e chame a galera.'}</span>
          </div>
        )}
        <ul className="room-list">
          {rows?.map(r => {
            const i = r.info || {};
            return (
              <li key={r.id}>
                <button className="room" onClick={() => go(`/m/${r.id}`)}>
                  <div className="room-main">
                    <div className="room-title">{r.nome}{r.tem_senha && <Lock size={13} />}</div>
                    <div className="room-meta">
                      <span className={`tag ${i.tipo === 'real' ? 'cash' : 'fict'}`}>{i.tipo === 'real' ? 'Cash' : 'Fictício'}</span>
                      <span>Blinds <Money c={i.sb || 0} />/<Money c={i.bb || 0} /></span>
                      <span>Buy-in <Money c={i.buyin || 0} /></span>
                    </div>
                  </div>
                  <div className="room-side">
                    <span className="seats"><Users size={13} />{i.jog || 0}/{i.max || 9}</span>
                    <span className="when">{i.mao ? `Mão ${i.mao}` : ago(r.atualizada_em)}</span>
                  </div>
                  <ChevronRight size={18} className="chev" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <footer className="home-foot">Sem dinheiro de verdade no app. Valores só para controle da mesa.</footer>

      <Sheet open={code} onClose={() => setCode(false)} kicker="Entrar" title="Código da mesa"
        footer={<button className="btn primary block" onClick={openCode} disabled={!codeVal.trim()}>Abrir mesa</button>}>
        <Field label="Código ou link" hint="Ex.: q2d0p0 — aparece no topo da mesa de quem convidou.">
          <input autoFocus value={codeVal} onChange={e => setCodeVal(e.target.value)} onKeyDown={e => e.key === 'Enter' && openCode()} placeholder="q2d0p0" autoCapitalize="none" autoCorrect="off" />
        </Field>
      </Sheet>

      <Sheet open={profile} onClose={() => setProfile(false)} kicker="Perfil" title="Seu nome na mesa"
        footer={<button className="btn primary block" onClick={() => { set({ nick: nickVal.trim().slice(0, 16) }); setProfile(false); }}>Salvar</button>}>
        <div className="profile-preview"><Avatar name={nickVal || '?'} size={64} /></div>
        <Field label="Apelido" hint="Usado para preencher seu nome quando você entra numa mesa.">
          <div className="input-icon"><Pencil size={15} /><input value={nickVal} maxLength={16} onChange={e => setNickVal(e.target.value)} placeholder="Ex.: Marcos" /></div>
        </Field>
      </Sheet>
    </div>
  );
}
