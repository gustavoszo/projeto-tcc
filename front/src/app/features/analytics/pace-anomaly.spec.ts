import { Budget } from '../../core/models/budget.model';
import { budgetPace, robustAnomalies } from './insights.calc';
import { CATS, addDaysIso, tx } from './test-data';

const TODAY = '2026-12-15';

const budget = (limit: number, o: Partial<Budget> = {}): Budget => ({
  id: 1,
  categoryId: 1,
  categoryName: 'Mercado',
  limitValue: limit,
  currentSpent: 0,
  month: 12,
  year: 2026,
  ...o,
});

describe('budgetPace (ritmo do orçamento)', () => {
  it('sem histórico usa ritmo linear e projeta o mês inteiro', () => {
    const r = budgetPace({ budgets: [budget(1000)], transactions: [tx('2026-12-05', 300)], today: TODAY });
    expect(r.length).toBe(1);
    expect(r[0].baseline).toBe('linear');
    expect(r[0].spent).toBe(300);
    // 15 dias de 31: 300 ÷ (15/31) ≈ 620
    expect(r[0].projected).toBeCloseTo(620, 0);
    expect(r[0].status).toBe('ok');
  });

  it('marca como estourado quando o gasto já passou do limite', () => {
    const r = budgetPace({ budgets: [budget(500)], transactions: [tx('2026-12-02', 600)], today: TODAY });
    expect(r[0].status).toBe('estourado');
    expect(r[0].pctSpent).toBeCloseTo(120, 5);
  });

  it('marca como estoura quando a projeção passa do limite mas o gasto ainda não', () => {
    const r = budgetPace({ budgets: [budget(700)], transactions: [tx('2026-12-10', 400)], today: TODAY });
    expect(r[0].status).toBe('estoura');
    expect(r[0].overrunDay).not.toBeNull();
    expect(r[0].overrunDay!).toBeGreaterThan(15);
  });

  it('atenção entre 85% e 100% do limite projetado', () => {
    // projeção ≈ 620 → limite 700 → 88,6%
    const r = budgetPace({ budgets: [budget(700)], transactions: [tx('2026-12-05', 300)], today: TODAY });
    expect(r[0].status).toBe('atencao');
  });

  it('ignora orçamento de outro mês', () => {
    const r = budgetPace({ budgets: [budget(500, { month: 11 })], transactions: [tx('2026-12-05', 300)], today: TODAY });
    expect(r.length).toBe(0);
  });

  it('só conta despesas da categoria do orçamento', () => {
    const r = budgetPace({
      budgets: [budget(1000)],
      transactions: [tx('2026-12-05', 300), tx('2026-12-06', 999, { categoryId: 2 }), tx('2026-12-07', 999, { type: 'INCOME', categoryId: 1 })],
      today: TODAY,
    });
    expect(r[0].spent).toBe(300);
  });

  it('com 3+ meses de histórico usa o perfil do mês e devolve intervalo', () => {
    const hist = [11, 10, 9].flatMap((m) => [
      tx(`2026-${m}-03`.replace(/-(\d)-/, '-0$1-'), 100),
      tx(`2026-${m}-10`.replace(/-(\d)-/, '-0$1-'), 100),
      tx(`2026-${m}-20`.replace(/-(\d)-/, '-0$1-'), 100),
      tx(`2026-${m}-28`.replace(/-(\d)-/, '-0$1-'), 100),
    ]);
    const r = budgetPace({ budgets: [budget(1000)], transactions: [...hist, tx('2026-12-03', 100), tx('2026-12-10', 100)], today: TODAY });
    expect(r[0].baseline).toBe('historico');
    expect(r[0].p10).toBeLessThanOrEqual(r[0].projected + 1e-9);
    expect(r[0].p90).toBeGreaterThanOrEqual(r[0].projected - 1e-9);
  });

  it('ordena do mais crítico para o menos crítico', () => {
    const r = budgetPace({
      budgets: [budget(5000, { id: 1 }), budget(300, { id: 2, categoryId: 2, categoryName: 'Lazer' })],
      transactions: [tx('2026-12-05', 200), tx('2026-12-05', 200, { categoryId: 2 })],
      today: TODAY,
    });
    expect(r[0].categoryName).toBe('Lazer');
  });
});

describe('robustAnomalies (z-score robusto)', () => {
  const normais = (n: number, base = 100) =>
    Array.from({ length: n }, (_, i) => tx(addDaysIso(TODAY, -(i + 2) * 3), base + (i % 3) * 5, { description: `Item ${i}` }));

  it('exige pelo menos 5 despesas variáveis numa categoria', () => {
    const r = robustAnomalies({ transactions: normais(4), categories: CATS, today: TODAY });
    expect(r.ready).toBeFalse();
    expect(r.anomalies).toEqual([]);
  });

  it('marca um gasto muito acima do normal', () => {
    const outlier = tx(addDaysIso(TODAY, -2), 1000, { description: 'Compra grande' });
    const r = robustAnomalies({ transactions: [...normais(10), outlier], categories: CATS, today: TODAY });
    expect(r.ready).toBeTrue();
    expect(r.anomalies.map((a) => a.id)).toContain(outlier.id);
    const a = r.anomalies.find((x) => x.id === outlier.id)!;
    expect(a.z).toBeGreaterThan(3.5);
    expect(a.ratio).toBeGreaterThan(5);
  });

  it('não marca gastos dentro do padrão', () => {
    const r = robustAnomalies({ transactions: normais(12), categories: CATS, today: TODAY });
    expect(r.anomalies.length).toBe(0);
  });

  it('um gasto só ligeiramente maior não é anomalia (exige 1,3× a mediana)', () => {
    const iguais = Array.from({ length: 8 }, (_, i) => tx(addDaysIso(TODAY, -(i + 2) * 3), 100, { description: `A${i}` }));
    const leve = tx(addDaysIso(TODAY, -2), 120, { description: 'Leve' });
    const r = robustAnomalies({ transactions: [...iguais, leve], categories: CATS, today: TODAY });
    expect(r.anomalies.map((a) => a.id)).not.toContain(leve.id);
  });

  it('ignora recorrências e parcelas (não são gasto do dia a dia)', () => {
    const fixo = tx(addDaysIso(TODAY, -2), 5000, { recurringId: 9 });
    const parcela = tx(addDaysIso(TODAY, -3), 5000, { installmentTotal: 6, installmentNumber: 1 });
    const r = robustAnomalies({ transactions: [...normais(10), fixo, parcela], categories: CATS, today: TODAY });
    expect(r.anomalies.map((a) => a.id)).not.toContain(fixo.id);
    expect(r.anomalies.map((a) => a.id)).not.toContain(parcela.id);
  });

  it('ignora receitas', () => {
    const renda = tx(addDaysIso(TODAY, -2), 9000, { type: 'INCOME' });
    const r = robustAnomalies({ transactions: [...normais(10), renda], categories: CATS, today: TODAY });
    expect(r.anomalies.map((a) => a.id)).not.toContain(renda.id);
  });

  it('só avisa de anomalias recentes (últimos 45 dias)', () => {
    const antigo = tx(addDaysIso(TODAY, -120), 1000, { description: 'Velho' });
    const r = robustAnomalies({ transactions: [...normais(10), antigo], categories: CATS, today: TODAY });
    expect(r.anomalies.map((a) => a.id)).not.toContain(antigo.id);
  });

  it('um outlier extremo não esconde a si mesmo (a mediana resiste)', () => {
    const outliers = [tx(addDaysIso(TODAY, -2), 900, { description: 'X1' }), tx(addDaysIso(TODAY, -3), 950, { description: 'X2' })];
    const r = robustAnomalies({ transactions: [...normais(12), ...outliers], categories: CATS, today: TODAY });
    expect(r.anomalies.length).toBe(2);
  });
});
