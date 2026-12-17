import { Budget } from '../../core/models/budget.model';
import { detectRepeated, monthVariance, spendingPatterns, suggestBudgets } from './insights.calc';
import { CATS, tx } from './test-data';

const TODAY = '2026-12-15';

describe('monthVariance (por que gastei mais?)', () => {
  it('sem despesa no mês anterior não compara', () => {
    const r = monthVariance({ transactions: [tx('2026-12-05', 100)], categories: CATS, today: TODAY });
    expect(r.ready).toBeFalse();
  });

  it('a soma dos efeitos fecha com a variação total', () => {
    const r = monthVariance({
      transactions: [
        tx('2026-11-03', 100), tx('2026-11-08', 100),
        tx('2026-12-03', 150), tx('2026-12-08', 150), tx('2026-12-10', 150),
        tx('2026-11-05', 200, { categoryId: 2 }),
      ],
      categories: CATS,
      today: TODAY,
    });
    expect(r.ready).toBeTrue();
    expect(r.curTotal - r.prevTotal).toBeCloseTo(r.items.reduce((s, i) => s + i.delta, 0) + r.others, 6);
  });

  it('separa efeito de volume (mais compras) do efeito de preço (compra mais cara)', () => {
    const r = monthVariance({
      transactions: [tx('2026-11-03', 100), tx('2026-11-08', 100), tx('2026-12-03', 100), tx('2026-12-08', 100), tx('2026-12-10', 100)],
      categories: CATS,
      today: TODAY,
    });
    const m = r.items.find((i) => i.name === 'Mercado')!;
    expect(m.volumeEffect).toBeCloseTo(100, 6);
    expect(m.priceEffect).toBeCloseTo(0, 6);
    const r2 = monthVariance({
      transactions: [tx('2026-11-03', 100), tx('2026-11-08', 100), tx('2026-12-03', 130), tx('2026-12-08', 130)],
      categories: CATS,
      today: TODAY,
    });
    const m2 = r2.items.find((i) => i.name === 'Mercado')!;
    expect(m2.volumeEffect).toBeCloseTo(0, 6);
    expect(m2.priceEffect).toBeCloseTo(60, 6);
  });

  it('compara só até o mesmo dia do mês anterior', () => {
    const r = monthVariance({
      transactions: [tx('2026-11-05', 100), tx('2026-11-25', 900), tx('2026-12-05', 100)],
      categories: CATS,
      today: TODAY,
    });
    expect(r.prevTotal).toBe(100);
  });
});

describe('detectRepeated (possíveis assinaturas)', () => {
  it('detecta cobrança mensal de mesmo valor e descrição', () => {
    const t = ['2026-09-10', '2026-10-10', '2026-11-10', '2026-12-10'].map((d) => tx(d, 39.9, { description: 'Streaming X', categoryId: 2 }));
    const r = detectRepeated({ transactions: t, categories: CATS, today: TODAY });
    expect(r.length).toBe(1);
    expect(r[0].name.toLowerCase()).toContain('streaming');
  });

  it('não sugere o que já é recorrente cadastrado', () => {
    const t = ['2026-09-10', '2026-10-10', '2026-11-10', '2026-12-10'].map((d) => tx(d, 39.9, { description: 'Streaming X', recurringId: 5 }));
    expect(detectRepeated({ transactions: t, categories: CATS, today: TODAY })).toEqual([]);
  });

  it('compras irregulares não viram assinatura', () => {
    const t = ['2026-10-02', '2026-10-05', '2026-11-20', '2026-12-01'].map((d) => tx(d, 80, { description: 'Padaria' }));
    expect(detectRepeated({ transactions: t, categories: CATS, today: TODAY })).toEqual([]);
  });

  it('menos de 3 ocorrências não bastam', () => {
    const t = ['2026-11-10', '2026-12-10'].map((d) => tx(d, 39.9, { description: 'Streaming X' }));
    expect(detectRepeated({ transactions: t, categories: CATS, today: TODAY })).toEqual([]);
  });
});

describe('spendingPatterns (hábitos)', () => {
  it('sem histórico suficiente não fica pronto', () => {
    expect(spendingPatterns({ transactions: [tx('2026-12-10', 50)], today: TODAY }).ready).toBeFalse();
  });

  it('com várias semanas de gastos distribuídos fica pronto', () => {
    const t = [];
    for (let i = 1; i <= 90; i++) {
      const d = new Date(2026, 11, 15 - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      t.push(tx(iso, 20 + (d.getDay() === 6 ? 80 : 0)));
    }
    const r = spendingPatterns({ transactions: t, today: TODAY });
    expect(r.ready).toBeTrue();
  });
});

describe('suggestBudgets (sugestão de orçamento)', () => {
  const bud: Budget[] = [];

  it('sem histórico suficiente não sugere', () => {
    const r = suggestBudgets({ transactions: [tx('2026-12-10', 50)], categories: CATS, budgets: bud, today: TODAY });
    expect(r.ready).toBeFalse();
  });

  it('com 3 meses de gastos em uma categoria sugere um valor perto da média', () => {
    const t = [10, 11].flatMap((m) => [tx(`2026-${m}-05`, 400), tx(`2026-${m}-20`, 400)]);
    t.push(tx('2026-09-05', 400), tx('2026-09-20', 400));
    const r = suggestBudgets({ transactions: t, categories: CATS, budgets: bud, today: TODAY });
    expect(r.ready).toBeTrue();
    expect(r.items[0].suggested).toBeGreaterThan(600);
    expect(r.items[0].suggested).toBeLessThan(1200);
  });
});
