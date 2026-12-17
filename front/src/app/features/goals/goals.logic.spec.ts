import { Goal } from '../../core/models/goal.model';
import { ForecastResult } from '../analytics/insights.calc';
import {
  addMonthsIso, checkMove, goalLine, isDone, monthsLeft, movementSeries, overallProgress, perMonth,
  progressPct, remaining, statusOf, totalPerMonth,
} from './goals.logic';

const TODAY = '2026-12-15';
const goal = (o: Partial<Goal> = {}): Goal => ({
  id: 1, name: 'Viagem', type: 'GOAL', targetValue: 6000, savedValue: 1500, deadline: null, icon: null, color: null, ...o,
});

const forecast = (mid: number[]): ForecastResult => ({
  ready: true,
  dates: mid.map((_, i) => `2026-12-${String(16 + i).padStart(2, '0')}`),
  labels: [],
  mid,
  low: mid,
  high: mid,
  dailyVariable: 0,
  firstNegativeMid: null,
  firstNegativeLow: null,
  minMid: Math.min(...mid),
});

describe('goals.logic: valores e prazos', () => {
  it('faltante, progresso e conclusão', () => {
    expect(remaining(goal())).toBe(4500);
    expect(progressPct(goal())).toBe(25);
    expect(isDone(goal())).toBeFalse();
    expect(isDone(goal({ savedValue: 6000 }))).toBeTrue();
    expect(remaining(goal({ savedValue: 7000 }))).toBe(0);
    expect(progressPct(goal({ savedValue: 9000 }))).toBe(100);
  });

  it('meta sem alvo: progresso zero e nunca concluída', () => {
    const g = goal({ type: 'INVESTMENT', targetValue: null });
    expect(progressPct(g)).toBe(0);
    expect(isDone(g)).toBeFalse();
  });

  it('meses até o prazo: no mínimo 1, e nulo se já passou', () => {
    expect(monthsLeft('2026-12-20', TODAY)).toBe(1);
    expect(monthsLeft('2027-06-15', TODAY)).toBe(6);
    expect(monthsLeft('2026-12-01', TODAY)).toBeNull();
  });

  it('somar meses a uma data', () => {
    expect(addMonthsIso('2026-12-15', 2)).toBe('2027-02-15');
  });

  it('quanto guardar por mês até o prazo', () => {
    expect(perMonth(goal({ deadline: '2027-06-15' }), TODAY)).toBeCloseTo(4500 / 6, 6);
    expect(perMonth(goal(), TODAY)).toBeNull();
    expect(perMonth(goal({ deadline: '2026-01-01' }), TODAY)).toBeNull();
    expect(perMonth(goal({ deadline: '2027-06-15', savedValue: 6000 }), TODAY)).toBeNull();
  });

  it('total por mês soma só as metas com prazo', () => {
    const gs = [goal({ deadline: '2027-06-15' }), goal({ id: 2 }), goal({ id: 3, deadline: '2027-02-15', savedValue: 0, targetValue: 600 })];
    expect(totalPerMonth(gs, TODAY)).toBeCloseTo(4500 / 6 + 600 / 2, 6);
  });

  it('progresso geral limita cada meta ao próprio alvo', () => {
    const r = overallProgress([goal({ savedValue: 9000 }), goal({ id: 2, targetValue: 4000, savedValue: 1000 })]);
    expect(r.saved).toBe(7000);
    expect(r.target).toBe(10_000);
    expect(r.pct).toBe(70);
    expect(r.count).toBe(2);
  });

  it('progresso geral ignora investimento sem alvo', () => {
    expect(overallProgress([goal({ type: 'INVESTMENT', targetValue: null })]).count).toBe(0);
  });
});

describe('goals.logic: situação da meta', () => {
  const f = (p50: number | null) => ({ p50Months: p50 }) as never;

  it('concluída, sem prazo, atrasada', () => {
    expect(statusOf(goal({ savedValue: 6000 }), TODAY)).toBe('done');
    expect(statusOf(goal(), TODAY)).toBe('open');
    expect(statusOf(goal({ deadline: '2026-01-01' }), TODAY)).toBe('late');
  });

  it('pela previsão: no prazo ou em risco', () => {
    const g = goal({ deadline: '2027-06-15' });
    expect(statusOf(g, TODAY, f(4))).toBe('ontrack');
    expect(statusOf(g, TODAY, f(9))).toBe('risk');
    expect(statusOf(g, TODAY, f(null))).toBe('risk');
    expect(statusOf(g, TODAY)).toBe('ontrack');
  });

  it('frase do cartão', () => {
    expect(goalLine(goal({ savedValue: 6000 }), TODAY)).toContain('alcançada');
    expect(goalLine(goal({ targetValue: null }), TODAY)).toContain('Sem valor alvo');
    expect(goalLine(goal({ deadline: '2027-06-15' }), TODAY)).toContain('/mês');
    expect(goalLine(goal(), TODAY)).toContain('Defina um prazo');
    expect(goalLine(goal(), TODAY, f(null))).toContain('mais de 5 anos');
  });
});

describe('goals.logic: guardar e resgatar', () => {
  const noForecast = { ...forecast([]), ready: false } as ForecastResult;

  it('valor precisa ser positivo', () => {
    expect(checkMove({ mode: 'deposit', amount: 0, balance: 100, saved: 0, forecast: noForecast, today: TODAY }).error).toContain('maior que zero');
  });

  it('não guarda mais que o saldo', () => {
    const r = checkMove({ mode: 'deposit', amount: 200, balance: 100, saved: 0, forecast: noForecast, today: TODAY });
    expect(r.error).toContain('Saldo insuficiente');
  });

  it('guardar reduz o saldo; resgatar devolve', () => {
    expect(checkMove({ mode: 'deposit', amount: 40, balance: 100, saved: 0, forecast: noForecast, today: TODAY }).balanceAfter).toBe(60);
    expect(checkMove({ mode: 'withdraw', amount: 40, balance: 100, saved: 50, forecast: noForecast, today: TODAY }).balanceAfter).toBe(140);
  });

  it('não resgata mais do que está guardado', () => {
    expect(checkMove({ mode: 'withdraw', amount: 80, balance: 100, saved: 50, forecast: noForecast, today: TODAY }).error).toContain('guardados');
  });

  it('avisa (sem impedir) quando a previsão do mês ficaria negativa', () => {
    const r = checkMove({ mode: 'deposit', amount: 80, balance: 100, saved: 0, forecast: forecast([90, 70, 60]), today: TODAY });
    expect(r.error).toBeNull();
    expect(r.warning).toContain('negativo');
  });

  it('sem risco previsto, não avisa', () => {
    const r = checkMove({ mode: 'deposit', amount: 10, balance: 100, saved: 0, forecast: forecast([900, 800]), today: TODAY });
    expect(r.warning).toBeNull();
  });
});

describe('goals.logic: histórico de movimentos', () => {
  it('sem movimentos, série vazia', () => {
    expect(movementSeries([], TODAY)).toEqual({ labels: [], net: [], cumulative: [] });
  });

  it('acumula depósitos e resgates por mês', () => {
    const r = movementSeries(
      [
        { id: 1, type: 'DEPOSIT', amount: 500, createdAt: '2026-10-05T10:00:00' },
        { id: 2, type: 'DEPOSIT', amount: 300, createdAt: '2026-11-05T10:00:00' },
        { id: 3, type: 'WITHDRAW', amount: 100, createdAt: '2026-11-20T10:00:00' },
      ] as never,
      TODAY
    );
    expect(r.net.slice(0, 2)).toEqual([500, 200]);
    expect(r.cumulative[1]).toBe(700);
  });
});
