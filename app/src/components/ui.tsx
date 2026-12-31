import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { hue, initials, Rich } from '../lib/format';
import type { Alert } from '../hooks/useTable';

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="logo">
      <defs>
        <radialGradient id="lg" cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="#ffd978" /><stop offset="1" stopColor="#c98a12" /></radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="url(#lg)" />
      <circle cx="24" cy="24" r="22" fill="none" stroke="#fff" strokeWidth="4.5" strokeDasharray="5.8 8.6" opacity=".95" />
      <circle cx="24" cy="24" r="14.5" fill="#0d1f17" />
      <path d="M24 14.5c3.3 3.9 7.8 6.3 7.8 10a3.9 3.9 0 0 1-6.8 2.5l1 4.1h-4l1-4.1a3.9 3.9 0 0 1-6.8-2.5c0-3.7 4.5-6.1 7.8-10z" fill="#f5c451" />
    </svg>
  );
}

export function Avatar({ name, size = 48 }: { name: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36, background: `linear-gradient(150deg, hsl(${hue(name)} 60% 52%), hsl(${(hue(name) + 30) % 360} 55% 32%))` }}>
      {initials(name)}
    </span>
  );
}

export function Sheet({ open, onClose, title, kicker, children, footer }: { open: boolean; onClose: () => void; title?: ReactNode; kicker?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true">
        <div className="grabber" />
        {(title || kicker) && (
          <header className="sheet-head">
            <div>{kicker && <div className="kicker">{kicker}</div>}{title && <h2>{title}</h2>}</div>
            <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
          </header>
        )}
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </section>
    </div>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup">
      {options.map(o => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} type="button">{o.label}</button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span className="field-label">{label}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

export function Stepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="stepper">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Menos">−</button>
      <b>{value}</b>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="Mais">+</button>
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  return text ? <div className="toast" role="status">{text}</div> : null;
}

export function AlertOverlay({ alert, onClose }: { alert: Alert | null; onClose: () => void }) {
  useEffect(() => {
    if (!alert) return;
    const t = window.setTimeout(onClose, alert.turn || alert.tone === 'turn' ? 5000 : 3500);
    return () => clearTimeout(t);
  }, [alert, onClose]);
  if (!alert) return null;
  return (
    <div className={`alert tone-${alert.tone}`} onClick={onClose} role="alert">
      <div className="alert-title"><Rich text={alert.title} /></div>
      {alert.sub && <div className="alert-sub"><Rich text={alert.sub} /></div>}
      {alert.turn && <div className="alert-turn">É a sua vez · <Rich text={alert.turn} /></div>}
      <div className="alert-hint">toque para fechar</div>
    </div>
  );
}
