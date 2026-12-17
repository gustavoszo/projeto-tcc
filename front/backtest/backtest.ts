/**
 * Backtest dos métodos estatísticos da tela de Análises (previsão de saldo e
 * gastos fora do padrão), com dados sintéticos e semente fixa.
 *
 * Como funciona:
 *  - gera 40 perfis de usuário, com 12 meses de lançamentos de um processo
 *    conhecido (renda mensal, aluguel recorrente, gasto diário com cauda pesada);
 *  - previsão: em 4 datas de corte por usuário, usa só o passado, prevê o saldo
 *    e compara com o saldo que de fato aconteceu em 7, 30, 60 e 90 dias;
 *  - anomalias: injeta gastos de 2x a 8x o valor típico nos últimos 45 dias e mede
 *    precisão e revocação (comparando com um z-score clássico, média e desvio).
 *
 * Executar: npm run backtest  (grava backtest/resultados_backtest.json)
 */
import { writeFileSync } from 'node:fs';
import { Band, forecastVariant } from './variantes';
import { Category } from '../src/app/core/models/category.model';
import { RecurringTransaction } from '../src/app/core/models/recurring.model';
import { Transaction } from '../src/app/core/models/transaction.model';
import { forecastBalance, mean, mulberry32, robustAnomalies, std, toDate, toIso } from '../src/app/features/analytics/insights.calc';

const SEED = 20261216;
// IDEAL=1: dados que seguem exatamente as hipóteses do modelo (gasto diário normal, renda fixa, sem cauda pesada)
const IDEAL = process.env['IDEAL'] === '1';
const N_USERS = 40;
const HORIZONS = [7, 30, 60, 90];
const CUTS = ['2026-06-15', '2026-07-15', '2026-08-15', '2026-09-15'];
const OPENING_BALANCE = 8000;

const rand = mulberry32(SEED);
const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const lognormal = (mu: number, sigma: number) => Math.exp(Math.log(mu) + sigma * normal() - (sigma * sigma) / 2);

const CATS: Category[] = [
  { id: 1, name: 'Mercado', type: 'EXPENSE', isDefault: true },
  { id: 2, name: 'Transporte', type: 'EXPENSE', isDefault: true },
  { id: 3, name: 'Lazer', type: 'EXPENSE', isDefault: true },
  { id: 4, name: 'Salário', type: 'INCOME', isDefault: true },
  { id: 5, name: 'Moradia', type: 'EXPENSE', isDefault: true },
];

interface UserSeries {
  transactions: Transaction[];
  rent: number;
  rentDay: number;
  injected: Map<number, number>; // id do lançamento -> multiplicador
}

let nextId = 1;
const iso = (y: number, m: number, d: number) => toIso(new Date(y, m, d));

function buildUser(): UserSeries {
  const income = 3000 + rand() * 6000;
  if (IDEAL) return buildIdeal(income);
  const rent = income * (0.18 + rand() * 0.17);
  const rentDay = 5 + Math.floor(rand() * 10);
  const dailyMean = (income * (0.25 + rand() * 0.2)) / 30; // gasto variável médio por dia
  const volatility = 0.35 + rand() * 0.45; // dispersão do valor de cada compra
  const purchaseProb = 0.45 + rand() * 0.35;
  const transactions: Transaction[] = [];
  const push = (date: string, value: number, o: Partial<Transaction>) =>
    transactions.push({ id: nextId++, userId: 1, categoryId: 1, description: 'Compra', value: Math.round(value * 100) / 100, type: 'EXPENSE', date, ...o });

  for (let m = 0; m < 12; m++) {
    push(iso(2026, m, 5), income * (0.97 + rand() * 0.06), { type: 'INCOME', categoryId: 4, description: 'Salário' });
    push(iso(2026, m, rentDay), rent, { categoryId: 5, description: 'Aluguel', recurringId: 1 });
  }
  const start = new Date(2026, 0, 1);
  for (let i = 0; i < 365; i++) {
    const d = new Date(start.getFullYear(), 0, 1 + i);
    if (rand() > purchaseProb) continue;
    const weekend = d.getDay() === 0 || d.getDay() === 6 ? 1.5 : 1;
    const cat = [1, 1, 1, 2, 3][Math.floor(rand() * 5)];
    const big = rand() < 0.01 ? 5 : 1; // compra grande ocasional (cauda pesada)
    push(toIso(d), lognormal((dailyMean / purchaseProb) * weekend * big, volatility), {
      categoryId: cat,
      description: ['Supermercado', 'Aplicativo de transporte', 'Restaurante'][cat === 1 ? 0 : cat === 2 ? 1 : 2],
    });
  }
  return { transactions, rent, rentDay, injected: new Map() };
}

function buildIdeal(income: number): UserSeries {
  const rent = income * 0.25;
  const rentDay = 10;
  const daily = (income * 0.4) / 30;
  const transactions: Transaction[] = [];
  const push = (date: string, value: number, o: Partial<Transaction>) =>
    transactions.push({ id: nextId++, userId: 1, categoryId: 1, description: 'Compra', value: Math.round(value * 100) / 100, type: 'EXPENSE', date, ...o });
  for (let m = 0; m < 12; m++) {
    push(iso(2026, m, 5), income, { type: 'INCOME', categoryId: 4, description: 'Salário' });
    push(iso(2026, m, rentDay), rent, { categoryId: 5, description: 'Aluguel', recurringId: 1 });
  }
  for (let i = 0; i < 365; i++) push(toIso(new Date(2026, 0, 1 + i)), Math.max(1, daily * (1 + 0.3 * normal())), {});
  return { transactions, rent, rentDay, injected: new Map() };
}

const signed = (t: Transaction) => (t.type === 'INCOME' ? Number(t.value) : -Number(t.value));
const balanceAt = (all: Transaction[], date: string) =>
  OPENING_BALANCE + all.filter((t) => t.date <= date).reduce((s, t) => s + signed(t), 0);
const addDays = (isoDate: string, n: number) => {
  const d = toDate(isoDate);
  d.setDate(d.getDate() + n);
  return toIso(d);
};

// ---------------------------------------------------------------------------
// 1. Previsão de saldo
// ---------------------------------------------------------------------------
interface Acc { n: number; covered: number; absErr: number; absErrFlat: number; absErrTrend: number; relWidth: number; bias: number }
const acc: Record<number, Acc> = Object.fromEntries(HORIZONS.map((h) => [h, { n: 0, covered: 0, absErr: 0, absErrFlat: 0, absErrTrend: 0, relWidth: 0, bias: 0 }]));
let forecastsRun = 0;
let forecastsNotReady = 0;

const users: UserSeries[] = Array.from({ length: N_USERS }, buildUser);

for (const u of users) {
  for (const cut of CUTS) {
    const past = u.transactions.filter((t) => t.date <= cut);
    const day = Number(cut.slice(8, 10));
    const nextRent = day < u.rentDay ? iso(2026, Number(cut.slice(5, 7)) - 1, u.rentDay) : iso(2026, Number(cut.slice(5, 7)), u.rentDay);
    const recurring: RecurringTransaction[] = [
      { id: 1, categoryId: 5, description: 'Aluguel', value: u.rent, type: 'EXPENSE', startDate: iso(2026, 0, u.rentDay), nextDate: nextRent, totalOccurrences: null, generatedOccurrences: past.filter((t) => t.recurringId === 1).length },
    ];
    const bal = balanceAt(u.transactions, cut) - 0;
    const f = forecastBalance({ transactions: past, recurring, balance: bal, today: cut });
    forecastsRun++;
    if (!f.ready) { forecastsNotReady++; continue; }

    // referências ingênuas: saldo parado e tendência linear dos últimos 90 dias
    const bal90 = balanceAt(u.transactions, addDays(cut, -90));
    const trendPerDay = (bal - bal90) / 90;

    for (const h of HORIZONS) {
      const actual = balanceAt(u.transactions, addDays(cut, h));
      const i = h - 1;
      const a = acc[h];
      a.n++;
      if (actual >= f.low[i] && actual <= f.high[i]) a.covered++;
      a.absErr += Math.abs(actual - f.mid[i]);
      a.absErrFlat += Math.abs(actual - bal);
      a.absErrTrend += Math.abs(actual - (bal + trendPerDay * h));
      a.relWidth += (f.high[i] - f.low[i]) / Math.max(1, Math.abs(f.mid[i]));
      a.bias += f.mid[i] - actual;
    }
  }
}

// Variantes da faixa (mesma linha central, largura diferente)
const BANDS: Band[] = ['atual', 'nivel', 'renda', 'empirica'];
const vacc: Record<string, Record<number, { n: number; cov: number; width: number; mae: number }>> = {};
let empUsed = 0, empTotal = 0;
for (const b of BANDS) vacc[b] = Object.fromEntries(HORIZONS.map((h) => [h, { n: 0, cov: 0, width: 0, mae: 0 }]));
for (const u of users) {
  for (const cut of CUTS) {
    const past = u.transactions.filter((t) => t.date <= cut);
    const day = Number(cut.slice(8, 10));
    const nextRent = day < u.rentDay ? iso(2026, Number(cut.slice(5, 7)) - 1, u.rentDay) : iso(2026, Number(cut.slice(5, 7)), u.rentDay);
    const recurring: RecurringTransaction[] = [
      { id: 1, categoryId: 5, description: 'Aluguel', value: u.rent, type: 'EXPENSE', startDate: iso(2026, 0, u.rentDay), nextDate: nextRent, totalOccurrences: null, generatedOccurrences: past.filter((t) => t.recurringId === 1).length },
    ];
    const bal = balanceAt(u.transactions, cut);
    for (const b of BANDS) {
      const f = forecastVariant({ transactions: past, recurring, balance: bal, today: cut, band: b });
      if (!f) continue;
      if (b === 'empirica') { empTotal++; if (f.empirical) empUsed++; }
      for (const h of HORIZONS) {
        const actual = balanceAt(u.transactions, addDays(cut, h));
        const a = vacc[b][h];
        a.n++;
        if (actual >= f.low[h - 1] && actual <= f.high[h - 1]) a.cov++;
        a.width += f.high[h - 1] - f.low[h - 1];
        a.mae += Math.abs(actual - f.mid[h - 1]);
      }
    }
  }
}
const variantResults = BANDS.map((b) => ({
  faixa: b,
  porHorizonte: HORIZONS.map((h) => ({ horizonDays: h, coverage80: Number((vacc[b][h].cov / vacc[b][h].n).toFixed(3)), larguraMedia: Math.round(vacc[b][h].width / vacc[b][h].n), mae: Math.round(vacc[b][h].mae / vacc[b][h].n) })),
}));

const forecastResults = HORIZONS.map((h) => {
  const a = acc[h];
  return {
    horizonDays: h,
    n: a.n,
    coverage80: Number((a.covered / a.n).toFixed(3)),
    maeModel: Math.round(a.absErr / a.n),
    maeFlatBalance: Math.round(a.absErrFlat / a.n),
    maeLinearTrend: Math.round(a.absErrTrend / a.n),
    meanBias: Math.round(a.bias / a.n),
    gainVsLinearTrendPct: Number((((a.absErrTrend - a.absErr) / a.absErrTrend) * 100).toFixed(1)),
  };
});

// ---------------------------------------------------------------------------
// 2. Gastos fora do padrão
// ---------------------------------------------------------------------------
const TODAY = '2026-12-15';
const MULTIPLIERS = [2, 3, 5, 8];
let tp = 0, fp = 0, fn = 0;
let tpNaive = 0, fpNaive = 0, fnNaive = 0;
const byMultiplier: Record<number, { injected: number; found: number; foundNaive: number }> = Object.fromEntries(MULTIPLIERS.map((m) => [m, { injected: 0, found: 0, foundNaive: 0 }]));

for (const u of users) {
  const txs = u.transactions.filter((t) => t.date <= TODAY).map((t) => ({ ...t }));
  const recentFrom = addDays(TODAY, -45);
  const candidates = txs.filter((t) => t.type === 'EXPENSE' && !t.recurringId && t.date >= recentFrom);
  const injected = new Map<number, number>();
  for (const t of candidates) {
    if (rand() < 0.12) {
      const m = MULTIPLIERS[Math.floor(rand() * MULTIPLIERS.length)];
      t.value = Math.round(Number(t.value) * m * 100) / 100;
      injected.set(t.id, m);
    }
  }

  const robust = robustAnomalies({ transactions: txs, categories: CATS, today: TODAY });
  const flagged = new Set(robust.anomalies.map((a) => a.id));

  // z-score clássico por categoria: z = (x − média) ÷ desvio-padrão, limite 3
  const naive = new Set<number>();
  for (const cat of [1, 2, 3]) {
    const list = txs.filter((t) => t.categoryId === cat && t.type === 'EXPENSE' && !t.recurringId && t.date >= addDays(TODAY, -183));
    if (list.length < 5) continue;
    const vals = list.map((t) => Number(t.value));
    const m = mean(vals);
    const s = std(vals);
    for (const t of list) if (t.date >= recentFrom && s > 0 && (Number(t.value) - m) / s > 3) naive.add(t.id);
  }

  for (const t of candidates) {
    const isAnom = injected.has(t.id);
    if (isAnom) {
      const b = byMultiplier[injected.get(t.id)!];
      b.injected++;
      if (flagged.has(t.id)) b.found++;
      if (naive.has(t.id)) b.foundNaive++;
    }
    if (flagged.has(t.id) && isAnom) tp++;
    else if (flagged.has(t.id)) fp++;
    else if (isAnom) fn++;
    if (naive.has(t.id) && isAnom) tpNaive++;
    else if (naive.has(t.id)) fpNaive++;
    else if (isAnom) fnNaive++;
  }
}

const prf = (tpv: number, fpv: number, fnv: number) => {
  const precision = tpv / Math.max(1, tpv + fpv);
  const recall = tpv / Math.max(1, tpv + fnv);
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { tp: tpv, fp: fpv, fn: fnv, precision: Number(precision.toFixed(3)), recall: Number(recall.toFixed(3)), f1: Number(f1.toFixed(3)) };
};

const result = {
  geradoPor: 'front/backtest/backtest.ts',
  semente: SEED,
  perfisSinteticos: N_USERS,
  previsaoDeSaldo: {
    previsoesExecutadas: forecastsRun,
    previsoesSemDadosSuficientes: forecastsNotReady,
    datasDeCorte: CUTS,
    porHorizonte: forecastResults,
    variantesDaFaixa: variantResults,
    faixaEmpiricaUsada: `${empUsed} de ${empTotal}`,
    leitura: 'coverage80 é a fração de vezes em que o saldo real ficou dentro da faixa prevista (o alvo nominal é 0,80); mae* é o erro absoluto médio em R$.',
  },
  gastosForaDoPadrao: {
    metodoRobusto: prf(tp, fp, fn),
    zScoreClassico: prf(tpNaive, fpNaive, fnNaive),
    revocacaoPorMultiplicador: MULTIPLIERS.map((m) => ({
      multiplicador: m,
      injetados: byMultiplier[m].injected,
      robusto: Number((byMultiplier[m].found / Math.max(1, byMultiplier[m].injected)).toFixed(3)),
      zScoreClassico: Number((byMultiplier[m].foundNaive / Math.max(1, byMultiplier[m].injected)).toFixed(3)),
    })),
    leitura: 'Anomalias são gastos do dia a dia multiplicados por 2 a 8 nos últimos 45 dias; falso positivo é qualquer outro gasto marcado, inclusive compras grandes naturais do processo.',
  },
};

writeFileSync(new URL(IDEAL ? './resultados_backtest_ideal.json' : './resultados_backtest.json', `file://${process.cwd()}/backtest/`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
