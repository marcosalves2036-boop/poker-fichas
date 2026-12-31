// Formato do estado salvo no Supabase (coluna `estado`). Compatível com as mesas já criadas na beta.
// Todos os valores em centavos.

export type GameType = 'ficticio' | 'real';

export interface Config {
  title: string;
  max: number;
  buyin: number;
  sb: number;
  bb: number;
  blindMin?: number; // minutos para dobrar os blinds (0 = não sobe)
  tipo?: GameType;
}

export interface Player {
  id: string;
  name: string;
  stack: number;
  inv: number; // total já investido (buy-in + recompras)
  away?: boolean;
  owner?: boolean;
  wins?: number;
}

export interface Pot { amt: number; el: number[] }

export interface Hand {
  feed: string[];
  street: number; // 0 pré-flop · 1 flop · 2 turn · 3 river · 4 showdown · 5 fim
  bet: number[];
  com: number[];
  inH: boolean[];
  fold: boolean[];
  acted: boolean[];
  cur: number;
  minR: number;
  toAct: number;
  sb: number;
  bb: number;
  start: number[];
  res: number[];
  won: number[];
  pots: Pot[] | null;
  pi: number;
  msg: string;
  runout?: boolean;
}

export type ActionKind = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'deal';

export interface LastAction {
  id: string;
  kind: ActionKind;
  who?: number;
  amt?: number;
  to?: number;
  allin?: boolean;
  pot?: number;
  street?: number;
  newStreet?: boolean;
  hand: number;
  sb?: number;
  bb?: number;
}

export interface HandRecord { n: number; feed: string[] }

export interface State {
  cfg: Config;
  p: Player[];
  dealer: number;
  hand: number;
  log: { n: number; msg: string }[];
  h: Hand | null;
  undo: string[];
  hands?: HandRecord[];
  lv?: number;
  lvAt?: number;
  ended?: { at: number } | null;
  last?: LastAction;
  lastWin?: { id: string; msg: string };
  lastLvl?: { id: string; sb: number; bb: number; lv: number };
}
