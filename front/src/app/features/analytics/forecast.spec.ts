import { forecastBalance, mulberry32 } from './insights.calc';
import { addDaysIso, dailySpending, tx } from './test-data';

const TODAY = '2026-12-15';

describe('forecastBalance (previsão de saldo)', () => {
  it('não projeta com menos de 4 semanas de histórico', () => {
    const r = forecastBalance({
      transactions: [tx('2026-12-10', 50), tx('2026-12-12', 30)],
      recurring: [],
      balance: 1000,
      today: TODAY,
    });
    expect(r.ready).toBeFalse();
    expect(r.reason).toContain('4 semanas');
  });

  it('sem nenhum lançamento também não projeta', () => {
    expect(forecastBalance({ transactions: [], recurring: [], balance: 0, today: TODAY }).ready).toBeFalse();
  });

  it('com gasto estável, o gasto diário previsto fica perto do real', () => {
    const noise = mulberry32(1);
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, noise),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    expect(r.ready).toBeTrue();
    expect(r.dailyVariable).toBeGreaterThan(24);
    expect(r.dailyVariable).toBeLessThan(36);
  });

  it('projeta 90 dias, com a faixa envolvendo a linha central', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, mulberry32(2)),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    expect(r.mid.length).toBe(90);
    expect(r.dates[0]).toBe(addDaysIso(TODAY, 1));
    for (let i = 0; i < 90; i++) {
      expect(r.low[i]).toBeLessThanOrEqual(r.mid[i]);
      expect(r.high[i]).toBeGreaterThanOrEqual(r.mid[i]);
    }
  });

  it('a faixa cresce com o horizonte (incerteza acumula)', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, mulberry32(3)),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    const w = (i: number) => r.high[i] - r.low[i];
    expect(w(89)).toBeGreaterThan(w(6));
  });

  it('a faixa segue a fórmula: ruído semanal + erro acumulado do nível', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, mulberry32(3)),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    const w = (i: number) => r.high[i] - r.low[i];
    const k = 0.2 / (2 - 0.2); // α/(2−α) com α = 0,2
    const h = (i: number) => (i + 1) / 7;
    const esperado = Math.sqrt((h(89) + h(89) ** 2 * k) / (h(6) + h(6) ** 2 * k));
    expect(w(89) / w(6)).toBeCloseTo(esperado, 2);
    // cresce mais rápido que a raiz do tempo, porque o erro do nível se acumula em linha reta
    expect(w(89) / w(6)).toBeGreaterThan(Math.sqrt(90 / 7));
  });

  it('renda não recorrente que varia alarga a faixa; renda estável não', () => {
    const gastos = dailySpending(TODAY, 84, 30, mulberry32(4));
    const salarios = (valores: number[]) =>
      ['2026-09-05', '2026-10-05', '2026-11-05'].map((d, i) => tx(d, valores[i], { type: 'INCOME' }));
    const base = forecastBalance({ transactions: gastos, recurring: [], balance: 5000, today: TODAY });
    const estavel = forecastBalance({ transactions: [...gastos, ...salarios([3000, 3000, 3000])], recurring: [], balance: 5000, today: TODAY });
    const variavel = forecastBalance({ transactions: [...gastos, ...salarios([1500, 3000, 4500])], recurring: [], balance: 5000, today: TODAY });
    const w = (r: typeof base, i: number) => r.high[i] - r.low[i];
    const dia = (r: typeof base, iso: string) => r.dates.indexOf(iso);
    // antes da primeira entrada de renda estimada (05/01/2027) a faixa é igual à da base
    expect(w(variavel, dia(variavel, '2027-01-04'))).toBeCloseTo(w(base, dia(base, '2027-01-04')), 6);
    // renda estável não adiciona incerteza; renda variável adiciona
    expect(w(estavel, 89)).toBeCloseTo(w(base, 89), 6);
    expect(w(variavel, 89)).toBeGreaterThan(w(base, 89));
    // e a faixa dá um salto no dia em que a renda estimada entra
    const antes = w(variavel, dia(variavel, '2027-01-04'));
    const depois = w(variavel, dia(variavel, '2027-01-05'));
    expect(depois).toBeGreaterThan(antes);
  });

  it('sem ruído nenhum, a faixa colapsa na linha central', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, () => 0.5),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    expect(r.high[89] - r.low[89]).toBeCloseTo(0, 6);
  });

  it('o saldo cai sem receita, na velocidade do gasto diário', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, () => 0.5),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    expect(r.mid[0]).toBeCloseTo(5000 - r.dailyVariable, 1);
    expect(r.mid[89]).toBeCloseTo(5000 - 90 * r.dailyVariable, 0);
  });

  it('recorrência de despesa entra na data certa', () => {
    const base = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, () => 0.5),
      recurring: [],
      balance: 5000,
      today: TODAY,
    });
    const comAluguel = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, () => 0.5),
      recurring: [
        { id: 1, categoryId: 1, description: 'Aluguel', value: 1000, type: 'EXPENSE', startDate: '2026-11-20', nextDate: '2026-12-20', totalOccurrences: null, generatedOccurrences: 1 },
      ],
      balance: 5000,
      today: TODAY,
    });
    const i = comAluguel.dates.indexOf('2026-12-20');
    expect(base.mid[i] - comAluguel.mid[i]).toBeCloseTo(1000, 1);
    expect(base.mid[i - 1] - comAluguel.mid[i - 1]).toBeCloseTo(0, 1);
  });

  it('parcela futura já lançada reduz o saldo na data', () => {
    const parcela = tx('2026-12-30', 400, { installmentNumber: 2, installmentTotal: 4 });
    const a = forecastBalance({ transactions: dailySpending(TODAY, 84, 30, () => 0.5), recurring: [], balance: 5000, today: TODAY });
    const b = forecastBalance({ transactions: [...dailySpending(TODAY, 84, 30, () => 0.5), parcela], recurring: [], balance: 5000, today: TODAY });
    const i = b.dates.indexOf('2026-12-30');
    expect(a.mid[i] - b.mid[i]).toBeCloseTo(400, 1);
  });

  it('uma compra enorme isolada não distorce o ritmo normal', () => {
    const normal = dailySpending(TODAY, 84, 30, () => 0.5);
    const comOutlier = [...normal, tx(addDaysIso(TODAY, -30), 20_000)];
    const a = forecastBalance({ transactions: normal, recurring: [], balance: 5000, today: TODAY });
    const b = forecastBalance({ transactions: comOutlier, recurring: [], balance: 5000, today: TODAY });
    expect(b.dailyVariable).toBeLessThan(a.dailyVariable * 2);
  });

  it('avisa a primeira data de saldo negativo', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, () => 0.5),
      recurring: [],
      balance: 100,
      today: TODAY,
    });
    expect(r.firstNegativeMid).not.toBeNull();
    expect(r.minMid).toBeLessThan(0);
  });

  it('saldo grande o bastante nunca fica negativo', () => {
    const r = forecastBalance({
      transactions: dailySpending(TODAY, 84, 30, () => 0.5),
      recurring: [],
      balance: 100_000,
      today: TODAY,
    });
    expect(r.firstNegativeMid).toBeNull();
  });
});
