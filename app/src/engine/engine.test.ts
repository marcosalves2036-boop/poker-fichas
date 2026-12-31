import { describe, expect, it } from 'vitest';
import { act, addPlayer, awardPot, bbNow, freshState, limits, potNow, rebuy, sbNow, settle, startHand, sum } from './engine';
import type { State } from './types';

const cfg = { title: 'Teste', max: 9, buyin: 1500, sb: 50, bb: 100 };
const total = (S: State) => sum(S.p.map(p => p.stack)) + (S.h && S.h.street < 5 ? sum(S.h.com) : 0);
function table(nPlayers: number, stacks?: number[]) {
  const S = freshState({ ...cfg });
  for (let i = 0; i < nPlayers; i++) addPlayer(S, `P${i}`);
  if (stacks) stacks.forEach((s, i) => { S.p[i].stack = s; });
  S.dealer = 0;
  return S;
}

describe('blinds e ordem', () => {
  it('heads-up: dealer é o SB e fala primeiro no pré-flop', () => {
    const S = table(2);
    startHand(S);
    expect(S.h!.sb).toBe(S.dealer);
    expect(S.h!.toAct).toBe(S.dealer);
    expect(potNow(S)).toBe(150);
  });
  it('3+ jogadores: quem fala primeiro é o jogador depois do BB', () => {
    const S = table(4);
    startHand(S);
    const h = S.h!;
    expect(h.toAct).toBe((h.bb + 1) % 4);
  });
});

describe('rodadas', () => {
  it('limp, check e passa para o flop', () => {
    const S = table(2);
    startHand(S);
    act(S, S.h!.toAct, 'call');
    act(S, S.h!.toAct, 'check');
    expect(S.h!.street).toBe(1);
  });
  it('fold entrega o pote e conserva o total de fichas', () => {
    const S = table(3);
    const before = total(S);
    startHand(S);
    act(S, S.h!.toAct, 'raise', 400);
    act(S, S.h!.toAct, 'fold');
    act(S, S.h!.toAct, 'fold');
    expect(S.h!.street).toBe(5);
    expect(total(S)).toBe(before);
  });
  it('aumento mínimo respeita o tamanho do último aumento', () => {
    const S = table(3);
    startHand(S);
    act(S, S.h!.toAct, 'raise', 400); // aumento de 300
    const z = limits(S, S.h!.toAct);
    expect(z.min).toBe(700);
  });
});

describe('potes laterais', () => {
  it('três all-ins de valores diferentes geram pote principal e laterais corretos', () => {
    const S = table(4, [500, 1500, 2500, 2500]);
    const before = total(S);
    startHand(S);
    let guard = 0;
    while (S.h!.street < 4 && guard++ < 20) {
      const i = S.h!.toAct;
      if (i === 3) act(S, i, 'fold');
      else if (limits(S, i).can) act(S, i, 'raise', limits(S, i).max);
      else act(S, i, 'call');
    }
    const pots = S.h!.pots!.map(p => p.amt);
    expect(sum(pots) + 0).toBe(sum(S.h!.com));
    expect(pots[0]).toBe(500 * 3 + Math.min(100, S.h!.com[3]));
    while (S.h!.street === 4) awardPot(S, [S.h!.pots![S.h!.pi].el[0]]);
    expect(total(S)).toBe(before);
  });
});

describe('níveis de blind', () => {
  it('dobram depois do tempo configurado, a partir da mão seguinte', () => {
    const S = table(2);
    S.cfg.blindMin = 10;
    const t0 = 1_000_000;
    startHand(S, t0);
    expect(bbNow(S)).toBe(100);
    S.h!.street = 5;
    startHand(S, t0 + 11 * 60000);
    expect(sbNow(S)).toBe(100);
    expect(bbNow(S)).toBe(200);
  });
});

describe('acerto', () => {
  it('recompra entra no investido e o acerto fecha em zero', () => {
    const S = table(3);
    rebuy(S, 0);
    S.p[0].stack = 0; S.p[1].stack = 3000 + 1500; S.p[2].stack = 1500;
    const t = settle(S);
    expect(t).toEqual([{ from: 0, to: 1, amt: 3000 }]);
  });
});
