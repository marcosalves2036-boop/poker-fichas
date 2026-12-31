import { useEffect, useState } from 'react';
import { Home } from './screens/Home';
import { Create } from './screens/Create';
import { Table } from './screens/Table';

/** Rotas por hash (funciona no GitHub Pages sem configuração de servidor). */
export function go(path: string, replace = false) {
  const h = '#' + path;
  if (replace) history.replaceState(null, '', h); else history.pushState(null, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

function parse(hash: string): { name: 'home' } | { name: 'create' } | { name: 'table'; room: string } {
  const h = hash.replace(/^#\/?/, '');
  const legacy = h.match(/^(mesa-[a-z0-9]+)$/i);
  if (legacy) return { name: 'table', room: legacy[1].toLowerCase() };
  const m = h.match(/^m\/(mesa-[a-z0-9]+)/i);
  if (m) return { name: 'table', room: m[1].toLowerCase() };
  if (h.startsWith('criar')) return { name: 'create' };
  return { name: 'home' };
}

export function App() {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => { setRoute(parse(location.hash)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => { window.removeEventListener('hashchange', on); window.removeEventListener('popstate', on); };
  }, []);
  if (route.name === 'create') return <Create />;
  if (route.name === 'table') return <Table key={route.room} room={route.room} />;
  return <Home />;
}
