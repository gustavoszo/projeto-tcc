import { tx } from '../analytics/test-data';
import { dailyBars, dayLabel, daysInMonth, groupByDay, monthLabel, shiftMonth, sumOf } from './ledger.logic';

const TODAY = '2026-12-15';

describe('ledger.logic: meses', () => {
  it('desloca o mês atravessando o ano', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-05', 0)).toBe('2026-05');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
  });

  it('dias do mês, com ano bissexto', () => {
    expect(daysInMonth('2026-12')).toBe(31);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2028-02')).toBe(29);
    expect(daysInMonth('2026-04')).toBe(30);
  });

  it('rótulo do mês', () => {
    expect(monthLabel('2026-12').toLowerCase()).toBe('dezembro 2026');
  });
});

describe('ledger.logic: dias', () => {
  it('Hoje, Ontem e dia da semana', () => {
    expect(dayLabel('2026-12-15', TODAY)).toBe('Hoje');
    expect(dayLabel('2026-12-14', TODAY)).toBe('Ontem');
    expect(dayLabel('2026-12-11', TODAY)).toBe('sex, 11/12');
  });

  it('agrupa por dia, do mais recente ao mais antigo, com o saldo do dia', () => {
    const g = groupByDay(
      [tx('2026-12-10', 30), tx('2026-12-12', 100, { type: 'INCOME' }), tx('2026-12-12', 40), tx('2026-12-10', 20)],
      TODAY
    );
    expect(g.map((x) => x.date)).toEqual(['2026-12-12', '2026-12-10']);
    expect(g[0].net).toBe(60);
    expect(g[1].net).toBe(-50);
    expect(g[0].items.length).toBe(2);
  });

  it('barras do mês: um valor por dia, marcando hoje e o futuro', () => {
    const bars = dailyBars([tx('2026-12-01', 50), tx('2026-12-01', 50), tx('2026-12-15', 25)], '2026-12', TODAY);
    expect(bars.length).toBe(31);
    expect(bars[0].value).toBe(100);
    expect(bars[0].pct).toBe(100);
    expect(bars[14].today).toBeTrue();
    expect(bars[15].future).toBeTrue();
    expect(bars[2].pct).toBe(0);
  });

  it('soma de valores', () => {
    expect(sumOf([tx('2026-12-01', 10.5), tx('2026-12-02', 4.5)])).toBe(15);
    expect(sumOf([])).toBe(0);
  });
});
