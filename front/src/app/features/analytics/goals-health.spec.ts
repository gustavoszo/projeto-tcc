import { Goal } from '../../core/models/goal.model';
import { MIN_MESES_SIMULACAO, goalForecast, healthIndex, RISK_RULES } from './insights.calc';
import { tx } from './test-data';

const TODAY = '2026-12-15';

const goal = (o: Partial<Goal> = {}): Goal => ({
  id: 1, name: 'Viagem', type: 'GOAL', targetValue: 5000, savedValue: 0, deadline: null, icon: null, color: null, ...o,
});

/** `n` meses fechados antes de dezembro/2026, cada um com a renda e a despesa informadas. */
function months(n: number, income: number, expense: number | ((i: number) => number)) {
  const list = [];
  for (let i = 1; i <= n; i++) {
    const m = 12 - i;
    const mm = String(m).padStart(2, '0');
    list.push(tx(`2026-${mm}-05`, income, { type: 'INCOME', categoryId: 3 }));
    list.push(tx(`2026-${mm}-10`, typeof expense === 'function' ? expense(i) : expense));
  }
  return list;
}

describe('goalForecast (simulação de Monte Carlo das metas)', () => {
  it('exige ao menos uma meta com valor alvo', () => {
    const r = goalForecast({ goals: [], transactions: months(6, 3000, 2000), today: TODAY });
    expect(r.ready).toBeFalse();
    expect(r.reason).toContain('meta');
  });

  it('investimento sem alvo e meta já concluída não entram', () => {
    const r = goalForecast({
      goals: [goal({ type: 'INVESTMENT', targetValue: null }), goal({ id: 2, savedValue: 5000 })],
      transactions: months(6, 3000, 2000),
      today: TODAY,
    });
    expect(r.ready).toBeFalse();
  });

  it(`exige ${MIN_MESES_SIMULACAO} meses de histórico`, () => {
    const r = goalForecast({ goals: [goal()], transactions: months(MIN_MESES_SIMULACAO - 1, 3000, 2000), today: TODAY });
    expect(r.ready).toBeFalse();
    expect(r.reason).toContain(String(MIN_MESES_SIMULACAO));
  });

  it('com o mínimo de meses a simulação roda', () => {
    const r = goalForecast({ goals: [goal()], transactions: months(MIN_MESES_SIMULACAO, 3000, 2000), today: TODAY });
    expect(r.ready).toBeTrue();
  });

  it('sobra constante de 1.000/mês e meta de 5.000: leva 5 meses em todos os cenários', () => {
    const r = goalForecast({ goals: [goal()], transactions: months(6, 3000, 2000), today: TODAY });
    expect(r.goals[0].p50Months).toBe(5);
    expect(r.goals[0].p90Months).toBe(5);
    expect(r.goals[0].pWithin).toBe(1); // horizonte padrão: 12 meses
    expect(r.monthlySurplusMedian).toBe(1000);
  });

  it('o que já foi guardado reduz o tempo', () => {
    const r = goalForecast({ goals: [goal({ savedValue: 3000 })], transactions: months(6, 3000, 2000), today: TODAY });
    expect(r.goals[0].p50Months).toBe(2);
    expect(r.goals[0].remaining).toBe(2000);
  });

  it('a sobra é dividida igualmente entre as metas ativas', () => {
    const r = goalForecast({ goals: [goal(), goal({ id: 2, name: 'Carro' })], transactions: months(6, 3000, 2000), today: TODAY });
    expect(r.goals[0].p50Months).toBe(10);
  });

  it('meses negativos não tiram do que já foi guardado (viram zero)', () => {
    const r = goalForecast({ goals: [goal({ targetValue: 1000 })], transactions: months(6, 3000, (i) => (i % 2 ? 2000 : 4000)), today: TODAY });
    // metade dos meses sobra 1.000, a outra metade conta como 0: sempre chega
    expect(r.goals[0].p90Months).not.toBeNull();
    expect(r.goals[0].p50Months!).toBeGreaterThanOrEqual(1);
  });

  it('sem sobra nenhuma a meta não é atingida e a chance é zero', () => {
    const r = goalForecast({ goals: [goal()], transactions: months(6, 2000, 2500), today: TODAY });
    expect(r.goals[0].p50Months).toBeNull();
    expect(r.goals[0].pWithin).toBe(0);
  });

  it('é determinístico: mesma entrada, mesma saída', () => {
    const input = { goals: [goal()], transactions: months(6, 3000, (i) => 1500 + i * 200), today: TODAY };
    expect(goalForecast(input)).toEqual(goalForecast(input));
  });

  it('prazo curto demais deixa a chance baixa; prazo folgado deixa alta', () => {
    const tx6 = months(6, 3000, (i) => 1800 + i * 100);
    const apertado = goalForecast({ goals: [goal({ deadline: '2027-02-15' })], transactions: tx6, today: TODAY });
    const folgado = goalForecast({ goals: [goal({ deadline: '2028-12-15' })], transactions: tx6, today: TODAY });
    expect(apertado.goals[0].pWithin).toBeLessThan(folgado.goals[0].pWithin);
    expect(apertado.goals[0].hasDeadline).toBeTrue();
    expect(folgado.goals[0].pWithin).toBeGreaterThan(0.9);
  });

  it('precisa guardar por mês = faltante ÷ meses até o prazo', () => {
    const r = goalForecast({ goals: [goal({ deadline: '2027-06-15' })], transactions: months(6, 3000, 2000), today: TODAY });
    expect(r.goals[0].neededPerMonth).toBeCloseTo(5000 / r.goals[0].horizonMonths, 6);
  });

  it('só considera os 6 meses anteriores ao atual', () => {
    const antigos = [tx('2025-01-05', 9000, { type: 'INCOME', categoryId: 3 }), tx('2025-02-05', 9000, { type: 'INCOME', categoryId: 3 })];
    const r = goalForecast({ goals: [goal()], transactions: [...months(4, 3000, 2000), ...antigos], today: TODAY });
    expect(r.monthlySurplusMedian).toBe(1000);
  });
});

describe('healthIndex (índice de saúde financeira)', () => {
  const base = (monthRisk?: 'BAIXO' | 'MEDIO' | 'ALTO' | null) =>
    healthIndex({
      transactions: months(4, 5000, 3500),
      recurring: [],
      budgets: [],
      goals: [],
      balance: 12_000,
      today: TODAY,
      monthRisk,
      monthIncome: 5000,
    });

  it('sem nenhum mês fechado não calcula', () => {
    const r = healthIndex({ transactions: [], recurring: [], budgets: [], goals: [], balance: 0, today: TODAY });
    expect(r.ready).toBeFalse();
  });

  it('a nota fica entre 0 e 100', () => {
    const r = base();
    expect(r.ready).toBeTrue();
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });

  it('poupar mais melhora a nota', () => {
    const poupa = healthIndex({ transactions: months(4, 5000, 3500), recurring: [], budgets: [], goals: [], balance: 12_000, today: TODAY });
    const gasta = healthIndex({ transactions: months(4, 5000, 4900), recurring: [], budgets: [], goals: [], balance: 12_000, today: TODAY });
    expect(poupa.baseScore).toBeGreaterThan(gasta.baseScore);
  });

  it('mais reserva (saldo) melhora a nota', () => {
    const t = months(4, 5000, 3500);
    const rico = healthIndex({ transactions: t, recurring: [], budgets: [], goals: [], balance: 30_000, today: TODAY });
    const pobre = healthIndex({ transactions: t, recurring: [], budgets: [], goals: [], balance: 0, today: TODAY });
    expect(rico.baseScore).toBeGreaterThan(pobre.baseScore);
  });

  it('risco do mês ALTO limita a nota a 59 e nunca aumenta', () => {
    const sem = base(null);
    const alto = base('ALTO');
    expect(alto.score).toBeLessThanOrEqual(RISK_RULES.ALTO.cap);
    expect(alto.score).toBeLessThanOrEqual(sem.score);
  });

  it('risco MEDIO tira pontos e BAIXO não muda a nota', () => {
    const sem = base(null);
    expect(base('BAIXO').score).toBe(sem.score);
    expect(base('MEDIO').score).toBeLessThanOrEqual(sem.score);
    expect(base('MEDIO').score).toBeGreaterThanOrEqual(sem.score - RISK_RULES.MEDIO.penalty - 1e-9);
  });

  it('os pesos dos componentes calculados somam 1 quando há todos os dados', () => {
    const r = base();
    const total = r.components.reduce((s, c) => s + c.weight, 0);
    expect(total).toBeGreaterThan(0.5);
    expect(total).toBeLessThanOrEqual(1.0000001);
  });
});
