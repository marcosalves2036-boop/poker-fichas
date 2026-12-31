// Motor do jogo: regras de apostas, rodadas, potes laterais e níveis de blind.
// As funções alteram o estado recebido (o chamador trabalha numa cópia e salva no banco).
import type { Config, Hand, State } from './types';

export const UNIT = 50; // menor ficha: R$ 0,50
export const STREETS = ['Pré-flop', 'Flop', 'Turn', 'River'];

export const rid = (k = 4) => Math.random().toString(36).slice(2, 2 + k) + Math.random().toString(36).slice(2, 2 + k);
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
/** Valor monetário guardado em texto: renderizado no formato escolhido por cada jogador. */
export const tok = (c: number) => `§${Math.round(c)}§`;

export function freshState(cfg: Config): State {
  return { cfg, p: [], dealer: 0, hand: 0, log: [], h: null, undo: [], hands: [], lv: 0, lvAt: 0, ended: null };
}

const n = (S: State) => S.p.length;
const all = (S: State) => S.p.map((_, i) => i);
export const name = (S: State, i: number) => S.p[i]?.name || `Jogador ${i + 1}`;
export const hasChips = (S: State, i: number) => S.p[i].stack > 0 && !S.p[i].away;
export const between = (S: State) => !S.h || S.h.street === 5;
export const inPlay = (S: State, i: number) => !!S.h && S.h.inH[i] && !S.h.fold[i];

export function level(S: State) { return S.lv || 0; }
export function sbNow(S: State) { return Math.max(UNIT, Math.round((S.cfg.sb * 2 ** level(S)) / UNIT) * UNIT); }
export function bbNow(S: State) { return Math.max(sbNow(S), Math.round((S.cfg.bb * 2 ** level(S)) / UNIT) * UNIT); }

export function log(S: State, msg: string) {
  S.log.unshift({ n: S.hand, msg });
  if (S.log.length > 80) S.log.length = 80;
}

function nextIdx(S: State, i: number, f: (j: number) => boolean) {
  const len = n(S);
  for (let k = 1; k <= len; k++) {
    const j = (((i + k) % len) + len) % len;
    if (f(j)) return j;
  }
  return -1;
}

function put(S: State, i: number, a: number) {
  const h = S.h!;
  S.p[i].stack -= a; h.bet[i] += a; h.com[i] += a;
}

/** Sobe o nível de blind se o tempo configurado passou. Vale a partir da mão que está começando. */
export function levelUp(S: State, now = Date.now()) {
  const m = Number(S.cfg.blindMin) || 0;
  if (m <= 0) return;
  if (!S.lvAt) { S.lvAt = now; S.lv = 0; return; }
  const lv = Math.floor((now - S.lvAt) / (m * 60000));
  if (lv > level(S)) {
    S.lv = lv;
    log(S, `Blinds subiram para ${tok(sbNow(S))} / ${tok(bbNow(S))}`);
    S.lastLvl = { id: rid(), sb: sbNow(S), bb: bbNow(S), lv };
  }
}

export function startHand(S: State, now = Date.now()): boolean {
  const live = all(S).filter(i => hasChips(S, i));
  if (live.length < 2 || S.ended) return false;
  levelUp(S, now);
  if (S.dealer >= n(S) || S.hand > 0 || !hasChips(S, S.dealer)) S.dealer = nextIdx(S, Math.min(S.dealer, n(S) - 1), j => hasChips(S, j));
  S.hand++;
  const d = S.dealer, len = n(S);
  let sb: number, bb: number;
  if (live.length === 2) { sb = d; bb = nextIdx(S, d, j => hasChips(S, j)); }
  else { sb = nextIdx(S, d, j => hasChips(S, j)); bb = nextIdx(S, sb, j => hasChips(S, j)); }
  const z = () => Array(len).fill(0), f = () => Array(len).fill(false);
  const h: Hand = S.h = {
    feed: [`Mão #${S.hand} · SB ${name(S, sb)} · BB ${name(S, bb)}`],
    street: 0, bet: z(), com: z(), inH: all(S).map(i => hasChips(S, i)), fold: f(), acted: f(),
    cur: 0, minR: bbNow(S), toAct: -1, sb, bb, start: S.p.map(x => x.stack), res: z(), won: z(), pots: null, pi: 0, msg: '',
  };
  put(S, sb, Math.min(sbNow(S), S.p[sb].stack));
  put(S, bb, Math.min(bbNow(S), S.p[bb].stack));
  h.cur = Math.max(...h.bet);
  next(S, live.length === 2 ? sb : nextIdx(S, bb, j => h.inH[j]));
  S.last = { id: rid(), kind: 'deal', hand: S.hand, sb, bb };
  return true;
}

function needs(S: State, i: number) {
  const h = S.h!;
  if (!inPlay(S, i) || S.p[i].stack === 0) return false;
  if (h.bet[i] < h.cur) return true;
  if (!all(S).some(j => j !== i && inPlay(S, j) && S.p[j].stack > 0)) return false;
  return !h.acted[i];
}

function next(S: State, start: number) {
  const h = S.h!, len = n(S);
  if (all(S).filter(i => inPlay(S, i)).length === 1) return winFold(S);
  for (let k = 0; k < len; k++) {
    const j = (start + k) % len;
    if (needs(S, j)) { h.toAct = j; return; }
  }
  endRound(S);
}

function endRound(S: State) {
  const h = S.h!;
  const sorted = [...h.bet].sort((x, y) => y - x);
  const top = h.bet.indexOf(sorted[0]), excess = sorted[0] - (sorted[1] || 0);
  if (excess > 0) { S.p[top].stack += excess; h.bet[top] -= excess; h.com[top] -= excess; }
  h.bet = h.bet.map(() => 0); h.cur = 0; h.minR = bbNow(S); h.acted = h.acted.map(() => false);
  const withChips = all(S).filter(i => inPlay(S, i) && S.p[i].stack > 0).length;
  if (h.street >= 3 || withChips <= 1) { h.runout = h.street < 3; h.street = 4; h.toAct = -1; buildPots(S); return; }
  h.street++;
  next(S, nextIdx(S, S.dealer, j => inPlay(S, j)));
}

function winFold(S: State) {
  const h = S.h!, w = all(S).find(i => inPlay(S, i))!, t = sum(h.com);
  S.p[w].stack += t; h.won[w] = t;
  finish(S, `${name(S, w)} levou ${tok(t)}`);
}

function buildPots(S: State) {
  const h = S.h!, cont = all(S).filter(i => inPlay(S, i));
  const levels = [...new Set(cont.map(i => h.com[i]))].sort((a, b) => a - b);
  const pots: { amt: number; el: number[] }[] = [];
  let prev = 0;
  for (const L of levels) {
    const amt = sum(all(S).map(i => Math.min(h.com[i], L) - Math.min(h.com[i], prev)));
    const el = cont.filter(i => h.com[i] >= L);
    if (amt > 0) {
      const last = pots[pots.length - 1];
      if (last && last.el.join() === el.join()) last.amt += amt; else pots.push({ amt, el });
    }
    prev = L;
  }
  if (pots.length) pots[pots.length - 1].amt += sum(h.com) - sum(pots.map(p => p.amt));
  h.pots = pots; h.pi = 0;
  autoPots(S);
}

function autoPots(S: State) {
  const h = S.h!;
  while (h.pots && h.pi < h.pots.length && h.pots[h.pi].el.length === 1) { give(S, h.pots[h.pi], h.pots[h.pi].el); h.pi++; }
  if (h.pots && h.pi >= h.pots.length) finish(S, all(S).filter(i => h.won[i] > 0).map(i => `${name(S, i)} levou ${tok(h.won[i])}`).join(' · '));
}

function give(S: State, pot: { amt: number }, winners: number[]) {
  const h = S.h!, len = n(S), k = winners.length;
  const base = Math.floor(pot.amt / k / UNIT) * UNIT;
  let rem = pot.amt - base * k;
  winners.forEach(i => { S.p[i].stack += base; h.won[i] += base; });
  // fichas que sobram da divisão vão para quem está à esquerda do dealer
  const order = Array.from({ length: len }, (_, o) => (S.dealer + 1 + o) % len).filter(i => winners.includes(i));
  for (const i of order) { if (rem <= 0) break; S.p[i].stack += UNIT; h.won[i] += UNIT; rem -= UNIT; }
}

function finish(S: State, msg: string) {
  const h = S.h!;
  h.street = 5; h.toAct = -1; h.msg = msg;
  S.lastWin = { id: rid(), msg };
  h.res = all(S).map(i => S.p[i].stack - h.start[i]);
  h.feed.push('🏆 ' + msg);
  S.hands = [{ n: S.hand, feed: h.feed.slice(-30) }, ...(S.hands || [])].slice(0, 12);
  all(S).forEach(i => { if (h.won[i] > 0) S.p[i].wins = (S.p[i].wins || 0) + 1; });
  log(S, msg);
  all(S).forEach(i => { if (h.inH[i] && S.p[i].stack <= 0) log(S, `${name(S, i)} quebrou`); });
  const live = all(S).filter(i => hasChips(S, i));
  if (live.length === 1 && n(S) > 1) log(S, `👑 ${name(S, live[0])} é o rei da mesa!`);
}

export function limits(S: State, i: number) {
  const h = S.h!;
  const max = h.bet[i] + S.p[i].stack;
  const base = h.cur === 0 ? bbNow(S) : h.cur + h.minR;
  return { min: Math.min(base, max), max, can: max > h.cur && all(S).some(j => j !== i && inPlay(S, j) && S.p[j].stack > 0) };
}

export function clampBet(S: State, i: number, x: number) {
  const z = limits(S, i);
  return Math.max(z.min, Math.min(z.max, Math.round(x / UNIT) * UNIT));
}

export type Move = 'fold' | 'check' | 'call' | 'raise';

export function act(S: State, p: number, type: Move, to = 0): boolean {
  const h = S.h;
  if (!h || h.toAct !== p || h.street > 3) return false;
  if (type === 'check' && h.bet[p] !== h.cur) return false;
  const before = h.bet[p], cur0 = h.cur, st0 = h.street;
  if (type === 'fold') h.fold[p] = true;
  else if (type === 'call') put(S, p, Math.min(h.cur - h.bet[p], S.p[p].stack));
  else if (type === 'raise') {
    const t = clampBet(S, p, to), inc = t - h.cur;
    put(S, p, t - h.bet[p]);
    if (inc >= h.minR) h.minR = inc;
    if (h.bet[p] > h.cur) { h.cur = h.bet[p]; h.acted = h.acted.map(() => false); }
  }
  h.acted[p] = true;
  const kind = type === 'raise' ? (cur0 === 0 ? 'bet' : 'raise') : type;
  const amt = h.bet[p] - before, allin = type !== 'fold' && type !== 'check' && S.p[p].stack === 0;
  const desc = { fold: 'desistiu', check: 'passou', call: `pagou ${tok(amt)}`, bet: `apostou ${tok(h.bet[p])}`, raise: `aumentou para ${tok(h.bet[p])}` }[kind];
  h.feed.push(`${name(S, p)} ${desc}${allin ? ' (all-in)' : ''}`);
  const toTotal = h.bet[p];
  next(S, (p + 1) % n(S));
  const after = S.h!;
  if (after.street !== st0 && after.street < 4) after.feed.push(`— ${STREETS[after.street]} —`);
  S.last = { id: rid(), who: p, kind, amt, to: toTotal, allin, hand: S.hand, pot: after.street === 5 ? 0 : sum(after.com), street: after.street, newStreet: after.street !== st0 && after.street < 4 };
  return true;
}

export function awardPot(S: State, winners: number[]): boolean {
  const h = S.h;
  if (!h || h.street !== 4 || !h.pots || !winners.length) return false;
  give(S, h.pots[h.pi], winners); h.pi++;
  autoPots(S);
  return true;
}

export function addPlayer(S: State, playerName: string): string {
  const id = rid(5);
  S.p.push({ id, name: playerName, stack: S.cfg.buyin, inv: S.cfg.buyin });
  const h = S.h;
  if (h && h.street < 5) { h.bet.push(0); h.com.push(0); h.inH.push(false); h.fold.push(true); h.acted.push(false); h.res.push(0); h.won.push(0); h.start.push(S.cfg.buyin); }
  else if (h) h.res.push(0);
  log(S, `${playerName} sentou na mesa`);
  return id;
}

export function rebuy(S: State, i: number) {
  S.p[i].stack += S.cfg.buyin; S.p[i].inv += S.cfg.buyin;
  log(S, `${name(S, i)} fez recompra (+${tok(S.cfg.buyin)})`);
}

/** Quem paga quanto para quem, com o menor número de transferências. */
export function settle(S: State) {
  const bal = all(S).map(i => ({ i, v: S.p[i].stack - S.p[i].inv }));
  const cr = bal.filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const db = bal.filter(x => x.v < 0).map(x => ({ i: x.i, v: -x.v })).sort((a, b) => b.v - a.v);
  const out: { from: number; to: number; amt: number }[] = [];
  let ci = 0, di = 0;
  while (ci < cr.length && di < db.length) {
    const a = Math.min(cr[ci].v, db[di].v);
    out.push({ from: db[di].i, to: cr[ci].i, amt: a });
    cr[ci].v -= a; db[di].v -= a;
    if (!cr[ci].v) ci++;
    if (!db[di].v) di++;
  }
  return out;
}

export function pushUndo(S: State) {
  const c: any = { ...S };
  delete c.cfg; delete c.undo;
  S.undo = [...(S.undo || []).slice(-11), JSON.stringify(c)];
}

export function potNow(S: State) {
  const h = S.h;
  if (!h || h.street === 5) return 0;
  if (h.street === 4 && h.pots) return sum(h.pots.slice(h.pi).map(p => p.amt));
  return sum(h.com);
}
