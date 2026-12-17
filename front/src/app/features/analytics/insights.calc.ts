/**
 * Cálculos dos insights da tela de Análises.
 *
 * Funções puras (sem Angular, sem HTTP), por isso fáceis de testar.
 * Tudo é determinístico: nenhum insight daqui depende da LLM.
 */
import { Transaction } from '../../core/models/transaction.model';
import { Budget } from '../../core/models/budget.model';
import { Goal } from '../../core/models/goal.model';
import { RecurringTransaction } from '../../core/models/recurring.model';
import { Category } from '../../core/models/category.model';

// ------------------------------------------------------------------
// Utilitários de data e estatística
// ------------------------------------------------------------------

export function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function monthKeyOf(iso: string): number {
  const [y, m] = iso.split('-').map(Number);
  return y * 12 + (m - 1);
}

function dayOf(iso: string): number {
  return Number(iso.slice(8, 10));
}

function daysInMonthKey(key: number): number {
  return new Date(Math.floor(key / 12), (key % 12) + 1, 0).getDate();
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function addMonthsClamp(d: Date, n: number): Date {
  const first = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(d.getDate(), dim));
}

function dayDiff(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0);

export function std(a: number[]): number {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(sum(a.map((x) => (x - m) ** 2)) / (a.length - 1));
}

export function quantileSorted(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export const median = (a: number[]) => quantileSorted([...a].sort((x, y) => x - y), 0.5);
const clamp = (x: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, x));

/** Gerador pseudoaleatório com semente (resultados estáveis entre renderizações). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Despesa "do dia a dia": exclui o que veio de recorrência ou parcelamento. */
function isVariableExpense(t: Transaction): boolean {
  return t.type === 'EXPENSE' && !t.recurringId && !(t.installmentTotal && t.installmentTotal > 1);
}

const num = (v: number | string) => Number(v);

// Função gama incompleta regularizada (Numerical Recipes), usada no p-valor do teste de Kruskal-Wallis.
function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const cj of c) ser += cj / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let ap = a;
    let del = 1 / a;
    let s = del;
    for (let n = 0; n < 300; n++) {
      ap++;
      del *= x / ap;
      s += del;
      if (Math.abs(del) < Math.abs(s) * 1e-12) break;
    }
    return 1 - s * Math.exp(-x + a * Math.log(x) - lgamma(a));
  }
  let b = x + 1 - a;
  let c = 1 / 1e-30;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 300; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = b + an / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}

/** P(X ≥ x) para X ~ qui-quadrado com k graus de liberdade. */
export function chiSquareSurvival(x: number, k: number): number {
  return gammaQ(k / 2, x / 2);
}

/** Teste de Kruskal-Wallis (com correção de empates). Devolve H e o p-valor. */
export function kruskalWallis(groups: number[][]): { h: number; p: number } | null {
  const valid = groups.filter((g) => g.length > 0);
  if (valid.length < 2) return null;
  const all = valid.flatMap((g, gi) => g.map((v) => ({ v, gi })));
  const n = all.length;
  all.sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(n);
  let tieTerm = 0;
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && all[j + 1].v === all[i].v) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[k] = avg;
    const t = j - i + 1;
    tieTerm += t ** 3 - t;
    i = j + 1;
  }
  const rankSum = new Map<number, number>();
  all.forEach((o, i) => rankSum.set(o.gi, (rankSum.get(o.gi) ?? 0) + ranks[i]));
  let h = 0;
  valid.forEach((g, gi) => {
    const r = rankSum.get(gi) ?? 0;
    h += (r * r) / g.length;
  });
  h = (12 / (n * (n + 1))) * h - 3 * (n + 1);
  const correction = 1 - tieTerm / (n ** 3 - n);
  if (correction <= 0) return null;
  h /= correction;
  return { h, p: chiSquareSurvival(h, valid.length - 1) };
}

// ------------------------------------------------------------------
// 1. Previsão de saldo (90 dias)
// ------------------------------------------------------------------

export interface ForecastResult {
  ready: boolean;
  reason?: string;
  dates: string[];
  labels: string[];
  mid: number[];
  low: number[];
  high: number[];
  dailyVariable: number;
  firstNegativeMid: string | null;
  firstNegativeLow: string | null;
  minMid: number;
}

const EMPTY_FORECAST: ForecastResult = {
  ready: false,
  dates: [],
  labels: [],
  mid: [],
  low: [],
  high: [],
  dailyVariable: 0,
  firstNegativeMid: null,
  firstNegativeLow: null,
  minMid: 0,
};

/**
 * Parte certa: parcelas lançadas e recorrências ativas (datas conhecidas).
 * Parte incerta: despesas variáveis, previstas por suavização exponencial
 * simples sobre o total semanal; a faixa de 80% cresce com a raiz do tempo.
 * Receita esperada: mediana mensal das receitas não recorrentes dos últimos 3 meses.
 */
export function forecastBalance(p: {
  transactions: Transaction[];
  recurring: RecurringTransaction[];
  balance: number;
  today: string;
  horizon?: number;
}): ForecastResult {
  const horizon = p.horizon ?? 90;
  const today = toDate(p.today);
  const nowKey = monthKeyOf(p.today);
  const firstIso = p.transactions.map((t) => t.date).sort()[0];
  if (!firstIso || dayDiff(toDate(firstIso), today) < 28) {
    return { ...EMPTY_FORECAST, reason: 'Precisa de pelo menos 4 semanas de lançamentos para projetar o saldo.' };
  }

  // Série semanal das despesas variáveis nas últimas 12 semanas.
  const start = addDays(today, -84);
  let weekly = new Array<number>(12).fill(0);
  for (const t of p.transactions) {
    if (!isVariableExpense(t) || t.date > p.today) continue;
    const d = toDate(t.date);
    if (d < start || d >= today) continue;
    const idx = Math.floor(dayDiff(start, d) / 7);
    if (idx >= 0 && idx < 12) weekly[idx] += num(t.value);
  }
  const firstWeek = Math.max(0, Math.ceil(dayDiff(start, toDate(firstIso)) / 7));
  weekly = weekly.slice(firstWeek);
  if (weekly.length < 3) {
    return { ...EMPTY_FORECAST, reason: 'Histórico curto demais para separar os gastos variáveis.' };
  }

  // Limita semanas atípicas (ex.: uma compra grande) para não distorcer o ritmo normal.
  const wMed = median(weekly);
  const wMad = median(weekly.map((x) => Math.abs(x - wMed)));
  const wCap = wMad > 0 ? wMed + 3 * 1.4826 * wMad : wMed > 0 ? wMed * 2.5 : Infinity;
  weekly = weekly.map((x) => Math.min(x, wCap));

  const alpha = 0.2; // peso baixo: gastos semanais são irregulares, então o histórico longo pesa mais
  let level = mean(weekly.slice(0, Math.min(2, weekly.length)));
  const errors: number[] = [];
  for (const x of weekly) {
    const err = x - level;
    errors.push(err);
    level += alpha * err;
  }
  const sigmaWeek = std(errors);
  const dailyVariable = Math.max(level, 0) / 7;

  // Receita esperada (não recorrente).
  const incomeByMonth = new Map<number, number>();
  const incomeDays: number[] = [];
  const monthsWithIncome = new Set<number>();
  for (const t of p.transactions) {
    if (t.type !== 'INCOME' || t.recurringId) continue;
    const k = monthKeyOf(t.date);
    if (k >= nowKey) monthsWithIncome.add(k);
    if (k >= nowKey - 3 && k < nowKey) {
      incomeByMonth.set(k, (incomeByMonth.get(k) ?? 0) + num(t.value));
      incomeDays.push(dayOf(t.date));
    }
  }
  const monthlyIncomes = [...incomeByMonth.values()];
  const expectedIncome = monthlyIncomes.length ? median(monthlyIncomes) : 0;
  const incomeDay = incomeDays.length ? Math.round(median(incomeDays)) : 1;
  // Quanto a renda não recorrente costuma variar de um mês para outro (0 se houver menos de 2 meses).
  const incomeSd = monthlyIncomes.length >= 2 ? std(monthlyIncomes) : 0;

  // Fluxos de caixa conhecidos por data.
  const end = addDays(today, horizon);
  const flows = new Map<string, number>();
  const addFlow = (iso: string, v: number) => flows.set(iso, (flows.get(iso) ?? 0) + v);
  const expectedIncomeDates = new Set<string>(); // datas em que entra a renda estimada (incerta)

  for (const t of p.transactions) {
    if (t.date > p.today && toDate(t.date) <= end) {
      addFlow(t.date, t.type === 'INCOME' ? num(t.value) : -num(t.value));
    }
  }
  for (const r of p.recurring) {
    const remaining = r.totalOccurrences == null ? 999 : r.totalOccurrences - r.generatedOccurrences;
    const base = toDate(r.nextDate);
    for (let k = 0; k < Math.min(remaining, 15); k++) {
      let d = addMonthsClamp(base, k);
      if (d <= today) d = addDays(today, 1);
      if (d > end) break;
      addFlow(toIso(d), r.type === 'INCOME' ? num(r.value) : -num(r.value));
    }
  }
  if (expectedIncome > 0) {
    for (let k = nowKey; k <= nowKey + Math.ceil(horizon / 28) + 1; k++) {
      if (monthsWithIncome.has(k)) continue;
      const dim = daysInMonthKey(k);
      const d = new Date(Math.floor(k / 12), k % 12, Math.min(incomeDay, dim));
      if (d > today && d <= end) {
        addFlow(toIso(d), expectedIncome);
        expectedIncomeDates.add(toIso(d));
      }
    }
  }

  const dates: string[] = [];
  const labels: string[] = [];
  const mid: number[] = [];
  const low: number[] = [];
  const high: number[] = [];
  let balance = p.balance;
  let firstNegativeMid: string | null = null;
  let firstNegativeLow: string | null = null;
  let incomeEntries = 0; // quantas rendas estimadas já entraram até o dia i
  for (let i = 1; i <= horizon; i++) {
    const d = addDays(today, i);
    const iso = toIso(d);
    balance += (flows.get(iso) ?? 0) - dailyVariable;
    if (expectedIncomeDates.has(iso)) incomeEntries++;
    // Variância do saldo no dia i, somando três fontes de incerteza:
    //  1) gasto semanal que oscila em torno do nível (cresce com o tempo);
    //  2) erro ao estimar o próprio nível de gasto, que se acumula em linha reta com os dias
    //     (variância do nível da suavização exponencial: σ²·α/(2−α));
    //  3) variação da renda não recorrente a cada vez que ela entra na previsão.
    const weeks = i / 7;
    const variance =
      sigmaWeek ** 2 * weeks +
      (weeks * sigmaWeek) ** 2 * (alpha / (2 - alpha)) +
      incomeEntries * incomeSd ** 2;
    const delta = 1.2816 * Math.sqrt(variance);
    dates.push(iso);
    labels.push(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`);
    mid.push(Math.round(balance * 100) / 100);
    low.push(Math.round((balance - delta) * 100) / 100);
    high.push(Math.round((balance + delta) * 100) / 100);
    if (firstNegativeMid === null && balance < 0) firstNegativeMid = iso;
    if (firstNegativeLow === null && balance - delta < 0) firstNegativeLow = iso;
  }

  return {
    ready: true,
    dates,
    labels,
    mid,
    low,
    high,
    dailyVariable,
    firstNegativeMid,
    firstNegativeLow,
    minMid: Math.min(...mid),
  };
}

// ------------------------------------------------------------------
// 2. Ritmo do orçamento
// ------------------------------------------------------------------

export type PaceStatus = 'ok' | 'atencao' | 'estoura' | 'estourado';

export interface BudgetPace {
  budgetId: number;
  categoryId: number;
  categoryName: string;
  limit: number;
  spent: number;
  projected: number;
  p10: number;
  p90: number;
  pctSpent: number;
  pctProjected: number;
  overrunDay: number | null;
  status: PaceStatus;
  baseline: 'historico' | 'linear';
}

/**
 * Perfil intra-mês: fração do gasto mensal da categoria que costuma ter
 * acontecido até cada dia. Projeção = gasto até hoje ÷ fração típica.
 * O intervalo (p10–p90) vem de reaplicar a fração de cada mês passado.
 */
export function budgetPace(p: {
  budgets: Budget[];
  transactions: Transaction[];
  today: string;
  months?: number;
}): BudgetPace[] {
  const nowKey = monthKeyOf(p.today);
  const dim = daysInMonthKey(nowKey);
  const day = dayOf(p.today);
  const monthsBack = p.months ?? 6;
  const result: BudgetPace[] = [];

  for (const b of p.budgets) {
    if (b.month * 1 !== (nowKey % 12) + 1 || b.year !== Math.floor(nowKey / 12)) continue;
    const expenses = p.transactions.filter(
      (t) => t.type === 'EXPENSE' && t.categoryId === b.categoryId && t.date <= p.today
    );
    const spent = sum(expenses.filter((t) => monthKeyOf(t.date) === nowKey).map((t) => num(t.value)));

    // Curvas acumuladas dos meses anteriores (dia 1..31).
    const curves: number[][] = [];
    for (let k = nowKey - monthsBack; k < nowKey; k++) {
      const inMonth = expenses.filter((t) => monthKeyOf(t.date) === k);
      const total = sum(inMonth.map((t) => num(t.value)));
      if (total <= 0) continue;
      const kd = daysInMonthKey(k);
      const curve: number[] = [];
      for (let d = 1; d <= 31; d++) {
        const upTo = Math.min(d, kd);
        curve.push(sum(inMonth.filter((t) => dayOf(t.date) <= upTo).map((t) => num(t.value))) / total);
      }
      curves.push(curve);
    }

    const useHistory = curves.length >= 2;
    const fracAt = (d: number) =>
      useHistory ? mean(curves.map((c) => c[Math.min(d, 31) - 1])) : Math.min(d, dim) / dim;
    const f = fracAt(day);
    const histTotals: number[] = [];
    for (let k = nowKey - monthsBack; k < nowKey; k++) {
      const t = sum(expenses.filter((x) => monthKeyOf(x.date) === k).map((x) => num(x.value)));
      if (t > 0) histTotals.push(t);
    }

    let projected: number;
    if (f >= 0.15) projected = Math.max(spent, spent / f);
    else projected = Math.max(spent, histTotals.length ? mean(histTotals) : spent);

    let p10 = projected;
    let p90 = projected;
    if (useHistory && curves.length >= 3) {
      const props = curves
        .map((c) => c[Math.min(day, 31) - 1])
        .filter((fr) => fr >= 0.15)
        .map((fr) => Math.max(spent, spent / fr))
        .sort((a, b2) => a - b2);
      if (props.length >= 3) {
        p10 = quantileSorted(props, 0.1);
        p90 = quantileSorted(props, 0.9);
      }
    }

    let overrunDay: number | null = null;
    if (spent >= b.limitValue) overrunDay = day;
    else if (projected > b.limitValue) {
      for (let d = day; d <= dim; d++) {
        const expected = spent + (projected - spent) * ((fracAt(d) - f) / Math.max(1 - f, 1e-6));
        if (expected >= b.limitValue) {
          overrunDay = d;
          break;
        }
      }
    }

    const status: PaceStatus =
      spent >= b.limitValue ? 'estourado' : projected > b.limitValue ? 'estoura' : projected > 0.85 * b.limitValue ? 'atencao' : 'ok';

    result.push({
      budgetId: b.id,
      categoryId: b.categoryId,
      categoryName: b.categoryName,
      limit: b.limitValue,
      spent,
      projected,
      p10,
      p90,
      pctSpent: b.limitValue > 0 ? (spent / b.limitValue) * 100 : 0,
      pctProjected: b.limitValue > 0 ? (projected / b.limitValue) * 100 : 0,
      overrunDay,
      status,
      baseline: useHistory ? 'historico' : 'linear',
    });
  }
  return result.sort((a, b2) => b2.pctProjected - a.pctProjected);
}

// ------------------------------------------------------------------
// 3. Gastos fora do padrão (estatística robusta)
// ------------------------------------------------------------------

export interface RobustAnomaly {
  id: number;
  categoryName: string;
  date: string;
  value: number;
  median: number;
  z: number;
  ratio: number;
}

export interface AnomalyPoint {
  x: number;
  y: number;
  label: string;
  anomaly: boolean;
}

export interface AnomalyResult {
  ready: boolean;
  reason?: string;
  categories: string[];
  points: AnomalyPoint[];
  anomalies: RobustAnomaly[];
}

/**
 * Z-score robusto por categoria: z = (valor − mediana) ÷ (1,4826 × MAD).
 * Marca como fora do padrão quando z > 3,5 e o valor é ≥ 1,3× a mediana.
 * Só usa despesas variáveis (sem parcelas e recorrências) e categorias
 * com pelo menos 5 lançamentos nos últimos 6 meses. Lançamentos com a mesma
 * descrição (4+) são comparados entre si; os demais, com a categoria toda.
 */
export function robustAnomalies(p: {
  transactions: Transaction[];
  categories: Category[];
  today: string;
  recentDays?: number;
}): AnomalyResult {
  const today = toDate(p.today);
  const from = toIso(addDays(today, -183));
  const recentFrom = toIso(addDays(today, -(p.recentDays ?? 45)));
  const names = new Map(p.categories.map((c) => [c.id, c.name]));

  const byCategory = new Map<number, Transaction[]>();
  for (const t of p.transactions) {
    if (!isVariableExpense(t) || t.date > p.today || t.date < from) continue;
    const list = byCategory.get(t.categoryId) ?? [];
    list.push(t);
    byCategory.set(t.categoryId, list);
  }

  const eligible = [...byCategory.entries()]
    .filter(([, list]) => list.length >= 5)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 8);

  if (!eligible.length) {
    return {
      ready: false,
      reason: 'Precisa de pelo menos 5 despesas variáveis em uma categoria para saber o que é normal para você.',
      categories: [],
      points: [],
      anomalies: [],
    };
  }

  const categories: string[] = [];
  const points: AnomalyPoint[] = [];
  const anomalies: RobustAnomaly[] = [];

  eligible.forEach(([categoryId, list], index) => {
    const name = names.get(categoryId) ?? 'Sem categoria';
    categories.push(name);
    for (const t of list) {
      // Compara com lançamentos da mesma descrição quando há histórico suficiente
      // (ex.: "Supermercado" com "Supermercado"); senão, com a categoria toda.
      const desc = normalizeText(t.description ?? '');
      const peers = desc
        ? list.filter((o) => o.id !== t.id && normalizeText(o.description ?? '') === desc)
        : [];
      const baseline = peers.length >= 4 ? peers : list.filter((o) => o.id !== t.id);
      const others = baseline.map((o) => num(o.value));
      const med = median(others);
      const mad = median(others.map((v) => Math.abs(v - med)));
      let sigma = 1.4826 * mad;
      if (sigma === 0) sigma = 1.2533 * mean(others.map((v) => Math.abs(v - med)));
      if (sigma === 0) sigma = 0.1 * Math.abs(med) + 0.01;
      const v = num(t.value);
      const z = (v - med) / sigma;
      const flagged = z > 3.5 && v >= 1.3 * med;
      const jitter = (((t.id * 37) % 100) / 100 - 0.5) * 0.5;
      points.push({ x: index + jitter, y: v, label: `${name}: ${t.date}`, anomaly: flagged });
      if (flagged && t.date >= recentFrom) {
        anomalies.push({ id: t.id, categoryName: name, date: t.date, value: v, median: med, z, ratio: med > 0 ? v / med : 0 });
      }
    }
  });

  anomalies.sort((a, b) => b.z - a.z);
  return { ready: true, categories, points, anomalies };
}

// ------------------------------------------------------------------
// 4. Por que gastei mais? (decomposição preço × volume)
// ------------------------------------------------------------------

export interface VarianceItem {
  name: string;
  delta: number;
  volumeEffect: number;
  priceEffect: number;
  prevCount: number;
  curCount: number;
  prevTicket: number;
  curTicket: number;
}

export interface VarianceResult {
  ready: boolean;
  reason?: string;
  upToDay: number;
  prevTotal: number;
  curTotal: number;
  items: VarianceItem[];
  others: number;
}

/** Compara o mês atual até hoje com o mês anterior até o mesmo dia (comparação justa). */
export function monthVariance(p: { transactions: Transaction[]; categories: Category[]; today: string; top?: number }): VarianceResult {
  const nowKey = monthKeyOf(p.today);
  const day = dayOf(p.today);
  const prevKey = nowKey - 1;
  const prevDay = Math.min(day, daysInMonthKey(prevKey));
  const names = new Map(p.categories.map((c) => [c.id, c.name]));

  const agg = (key: number, upTo: number) => {
    const m = new Map<number, { count: number; total: number }>();
    for (const t of p.transactions) {
      if (t.type !== 'EXPENSE' || t.date > p.today || monthKeyOf(t.date) !== key || dayOf(t.date) > upTo) continue;
      const cur = m.get(t.categoryId) ?? { count: 0, total: 0 };
      cur.count++;
      cur.total += num(t.value);
      m.set(t.categoryId, cur);
    }
    return m;
  };

  const prev = agg(prevKey, prevDay);
  const cur = agg(nowKey, day);
  if (!prev.size) {
    return { ready: false, reason: 'Sem despesas no mês anterior para comparar.', upToDay: day, prevTotal: 0, curTotal: 0, items: [], others: 0 };
  }

  const ids = new Set([...prev.keys(), ...cur.keys()]);
  const items: VarianceItem[] = [];
  for (const id of ids) {
    const a = prev.get(id) ?? { count: 0, total: 0 };
    const b = cur.get(id) ?? { count: 0, total: 0 };
    const pt = a.count ? a.total / a.count : b.count ? b.total / b.count : 0;
    const ct = b.count ? b.total / b.count : 0;
    const volumeEffect = (b.count - a.count) * pt;
    const priceEffect = a.count ? (ct - pt) * b.count : 0;
    items.push({
      name: names.get(id) ?? 'Sem categoria',
      delta: b.total - a.total,
      volumeEffect,
      priceEffect,
      prevCount: a.count,
      curCount: b.count,
      prevTicket: a.count ? a.total / a.count : 0,
      curTicket: ct,
    });
  }
  items.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
  const top = p.top ?? 6;
  const shown = items.slice(0, top);
  const others = sum(items.slice(top).map((i) => i.delta));

  return {
    ready: true,
    upToDay: day,
    prevTotal: sum([...prev.values()].map((v) => v.total)),
    curTotal: sum([...cur.values()].map((v) => v.total)),
    items: shown,
    others,
  };
}

// ------------------------------------------------------------------
// 5. Gastos fixos repetidos não cadastrados (possíveis assinaturas)
// ------------------------------------------------------------------

export interface RepeatedExpense {
  name: string;
  categoryName: string;
  monthly: number;
  annual: number;
  lastDate: string;
  occurrences: number;
  priceChangePct: number | null;
}

function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Agrupa lançamentos por categoria + descrição parecida e confirma o ritmo
 * mensal: 3+ ocorrências, intervalo mediano de 26 a 35 dias, baixa variação
 * nos intervalos (CV < 0,25) e valores dentro de 12% um do outro.
 */
export function detectRepeated(p: { transactions: Transaction[]; categories: Category[]; today: string }): RepeatedExpense[] {
  const today = toDate(p.today);
  const from = toIso(addDays(today, -366));
  const names = new Map(p.categories.map((c) => [c.id, c.name]));
  const groups = new Map<string, Transaction[]>();

  for (const t of p.transactions) {
    if (!isVariableExpense(t) || t.date > p.today || t.date < from) continue;
    const norm = normalizeText(t.description ?? '');
    if (!norm) continue;
    const key = `${t.categoryId}|${norm}`;
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  const out: RepeatedExpense[] = [];
  for (const list of groups.values()) {
    if (list.length < 3) continue;
    list.sort((a, b) => a.date.localeCompare(b.date));
    const values = list.map((t) => num(t.value));
    if (Math.min(...values) <= 0 || Math.max(...values) / Math.min(...values) > 1.12) continue;
    const gaps: number[] = [];
    for (let i = 1; i < list.length; i++) gaps.push(dayDiff(toDate(list[i - 1].date), toDate(list[i].date)));
    const med = median(gaps);
    const cv = mean(gaps) > 0 ? std(gaps) / mean(gaps) : 1;
    if (med < 26 || med > 35 || cv >= 0.25) continue;
    const last = list[list.length - 1];
    if (dayDiff(toDate(last.date), today) > 70) continue;
    const change = values[values.length - 1] / values[0] - 1;
    out.push({
      name: last.description,
      categoryName: names.get(last.categoryId) ?? 'Sem categoria',
      monthly: values[values.length - 1],
      annual: values[values.length - 1] * 12,
      lastDate: last.date,
      occurrences: list.length,
      priceChangePct: Math.abs(change) >= 0.03 ? change * 100 : null,
    });
  }
  return out.sort((a, b) => b.monthly - a.monthly);
}

// ------------------------------------------------------------------
// 6. Chance de atingir cada meta (Monte Carlo com bootstrap)
// ------------------------------------------------------------------

export interface GoalForecast {
  name: string;
  saved: number;
  target: number;
  remaining: number;
  pWithin: number;
  p50Months: number | null;
  p90Months: number | null;
  neededPerMonth: number;
  /** Meses considerados na chance: até o prazo da meta ou, sem prazo, o horizonte padrão. */
  horizonMonths: number;
  hasDeadline: boolean;
}

export interface GoalForecastResult {
  ready: boolean;
  reason?: string;
  horizon: number;
  monthlySurplusMedian: number;
  goals: GoalForecast[];
}

/** Meses completos de histórico exigidos para sortear sobras; com menos, o resultado seria ruído. */
export const MIN_MESES_SIMULACAO = 4;

/** Meses (no mínimo 1) até o prazo; null se o prazo já passou. */
function monthsToDeadline(deadline: string, today: string): number | null {
  const days = Math.round((toDate(deadline).getTime() - toDate(today).getTime()) / 86_400_000);
  return days < 0 ? null : Math.max(1, Math.ceil(days / 30.4375 - 0.25));
}

/**
 * Sorteia (com reposição) as sobras mensais que o usuário realmente teve e
 * acumula até 60 meses, 2.000 cenários. A sobra é dividida igualmente entre
 * as metas ativas; meses negativos não tiram do que já foi guardado.
 */
export function goalForecast(p: {
  goals: Goal[];
  transactions: Transaction[];
  today: string;
  horizon?: number;
  runs?: number;
}): GoalForecastResult {
  const horizon = p.horizon ?? 12;
  const runs = p.runs ?? 2000;
  const maxMonths = 60;
  const nowKey = monthKeyOf(p.today);

  const surplus = new Map<number, number>();
  for (const t of p.transactions) {
    const k = monthKeyOf(t.date);
    if (t.date > p.today || k >= nowKey || k < nowKey - 6) continue;
    surplus.set(k, (surplus.get(k) ?? 0) + (t.type === 'INCOME' ? num(t.value) : -num(t.value)));
  }
  const history = [...surplus.values()];
  const active = p.goals.filter(
    (g) => g.type === 'GOAL' && g.targetValue && num(g.targetValue) > num(g.savedValue)
  );

  if (!active.length) {
    return { ready: false, reason: 'Crie uma meta com valor alvo para ver a chance de atingi-la.', horizon, monthlySurplusMedian: 0, goals: [] };
  }
  if (history.length < MIN_MESES_SIMULACAO) {
    return {
      ready: false,
      reason: `Precisa de pelo menos ${MIN_MESES_SIMULACAO} meses completos de lançamentos para estimar quanto sobra por mês (você tem ${history.length}).`,
      horizon, monthlySurplusMedian: 0, goals: [] };
  }

  const rand = mulberry32(42);
  const n = active.length;
  const hits: number[][] = active.map(() => []);
  for (let r = 0; r < runs; r++) {
    let cum = 0;
    const hit = new Array<number>(n).fill(Infinity);
    for (let m = 1; m <= maxMonths; m++) {
      cum += Math.max(0, history[Math.floor(rand() * history.length)]) / n;
      active.forEach((g, i) => {
        if (hit[i] === Infinity && num(g.savedValue) + cum >= num(g.targetValue as number)) hit[i] = m;
      });
    }
    hit.forEach((h, i) => hits[i].push(h));
  }

  const goals = active.map((g, i) => {
    const sorted = [...hits[i]].sort((a, b) => a - b);
    const q = (x: number) => {
      const v = quantileSorted(sorted, x);
      return Number.isFinite(v) ? Math.ceil(v) : null;
    };
    const remaining = num(g.targetValue as number) - num(g.savedValue);
    const left = g.deadline ? monthsToDeadline(g.deadline, p.today) : null;
    const h = left ?? horizon;
    return {
      name: g.name,
      saved: num(g.savedValue),
      target: num(g.targetValue as number),
      remaining,
      pWithin: sorted.filter((x) => x <= h).length / sorted.length,
      p50Months: q(0.5),
      p90Months: q(0.9),
      neededPerMonth: remaining / h,
      horizonMonths: h,
      hasDeadline: left != null,
    };
  });

  return { ready: true, horizon, monthlySurplusMedian: median(history), goals };
}

// ------------------------------------------------------------------
// 7. Índice de saúde financeira
// ------------------------------------------------------------------

export interface HealthComponent {
  key: string;
  label: string;
  score: number;
  weight: number;
  detail: string;
}

export type MonthRisk = 'BAIXO' | 'MEDIO' | 'ALTO';

/** Ajuste aplicado à nota final conforme o risco do mês (não é um componente/KPI). */
export interface RiskAdjustment {
  risk: MonthRisk;
  points: number;
  capped: boolean;
  applied: boolean;
  note: string;
}

/**
 * Penalidade por nível de risco e teto da nota. O risco olha só o mês corrente,
 * enquanto os componentes olham 3 a 6 meses: por isso ele ajusta a nota em vez
 * de entrar como mais um KPI (evita contar duas vezes poupança e orçamentos).
 */
export const RISK_RULES: Record<MonthRisk, { penalty: number; cap: number }> = {
  BAIXO: { penalty: 0, cap: 100 },
  MEDIO: { penalty: 5, cap: 100 },
  ALTO: { penalty: 15, cap: 59 },
};

export interface HealthResult {
  ready: boolean;
  reason?: string;
  score: number;
  /** Nota só dos componentes, antes do ajuste de risco. */
  baseScore: number;
  riskAdjustment: RiskAdjustment | null;
  components: HealthComponent[];
  weakest: HealthComponent | null;
}

const BRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Índice 0–100: média ponderada de cinco componentes normalizados por faixas
 * de referência (poupança 20% = nota 100; reserva 6 meses = 100; compromisso
 * fixo ≤ 30% da renda = 100; volatilidade CV ≥ 40% = 0; orçamentos cumpridos).
 */
export function healthIndex(p: {
  transactions: Transaction[];
  recurring: RecurringTransaction[];
  budgets: Budget[];
  goals: Goal[];
  balance: number;
  today: string;
  /** Risco do mês vindo de /analytics/insights (LLM ou regras). */
  monthRisk?: MonthRisk | null;
  /** Receitas do mês segundo o mesmo endpoint; sem receita ainda, o risco não é aplicado. */
  monthIncome?: number | null;
}): HealthResult {
  const nowKey = monthKeyOf(p.today);
  const income = new Map<number, number>();
  const expense = new Map<number, number>();
  for (const t of p.transactions) {
    const k = monthKeyOf(t.date);
    if (t.date > p.today || k >= nowKey || k < nowKey - 6) continue;
    const target = t.type === 'INCOME' ? income : expense;
    target.set(k, (target.get(k) ?? 0) + num(t.value));
  }
  const months = [...new Set([...income.keys(), ...expense.keys()])].sort();
  const last3 = months.slice(-3);
  if (last3.length < 1) {
    return { ready: false, reason: 'Precisa de pelo menos 1 mês completo de lançamentos.', score: 0, baseScore: 0, riskAdjustment: null, components: [], weakest: null };
  }
  const avgIncome = mean(last3.map((k) => income.get(k) ?? 0));
  const avgExpense = mean(last3.map((k) => expense.get(k) ?? 0));
  const components: HealthComponent[] = [];

  if (avgIncome > 0) {
    const rate = (avgIncome - avgExpense) / avgIncome;
    components.push({
      key: 'poupanca',
      label: 'Taxa de poupança',
      weight: 0.3,
      score: clamp((rate / 0.2) * 100),
      detail: `Sobra ${(rate * 100).toFixed(0)}% da renda (referência: 20%).`,
    });
  }

  if (avgExpense > 0) {
    const saved = sum(p.goals.map((g) => num(g.savedValue)));
    const reserve = (Math.max(p.balance, 0) + saved) / avgExpense;
    components.push({
      key: 'reserva',
      label: 'Reserva de emergência',
      weight: 0.25,
      score: clamp((reserve / 6) * 100),
      detail: `Cobre ${reserve.toFixed(1)} mês(es) de despesas (referência: 6).`,
    });
  }

  if (avgIncome > 0) {
    const nextKey = nowKey + 1;
    const recurringExpense = sum(p.recurring.filter((r) => r.type === 'EXPENSE').map((r) => num(r.value)));
    const installments = sum(
      p.transactions
        .filter((t) => t.type === 'EXPENSE' && t.date > p.today && monthKeyOf(t.date) === nextKey && !t.recurringId)
        .map((t) => num(t.value))
    );
    const ratio = (recurringExpense + installments) / avgIncome;
    components.push({
      key: 'compromisso',
      label: 'Compromissos fixos',
      weight: 0.2,
      score: clamp(100 - ((ratio - 0.3) / 0.3) * 100),
      detail: `${BRL(recurringExpense + installments)} por mês em recorrências e parcelas (${(ratio * 100).toFixed(0)}% da renda; ideal até 30%).`,
    });
  }

  const expenses6 = months.map((k) => expense.get(k) ?? 0).filter((v) => v > 0);
  if (expenses6.length >= 3 && mean(expenses6) > 0) {
    const cv = std(expenses6) / mean(expenses6);
    components.push({
      key: 'volatilidade',
      label: 'Estabilidade dos gastos',
      weight: 0.1,
      score: clamp(100 - (cv / 0.4) * 100),
      detail: `Os gastos mensais variam ${(cv * 100).toFixed(0)}% em torno da média.`,
    });
  }

  if (p.budgets.length) {
    const ok = p.budgets.filter((b) => b.currentSpent <= b.limitValue).length;
    components.push({
      key: 'orcamentos',
      label: 'Orçamentos cumpridos',
      weight: 0.15,
      score: (ok / p.budgets.length) * 100,
      detail: `${ok} de ${p.budgets.length} orçamentos dentro do limite neste mês.`,
    });
  }

  if (!components.length) {
    return { ready: false, reason: 'Sem receitas ou despesas suficientes para calcular.', score: 0, baseScore: 0, riskAdjustment: null, components: [], weakest: null };
  }
  const totalWeight = sum(components.map((c) => c.weight));
  const baseScore = sum(components.map((c) => c.score * c.weight)) / totalWeight;
  const sorted = [...components].sort((a, b) => a.score - b.score);
  const riskAdjustment = applyRisk(baseScore, p.monthRisk ?? null, p.monthIncome ?? null);
  const score = riskAdjustment?.applied ? baseScore - riskAdjustment.points : baseScore;
  return { ready: true, score, baseScore, riskAdjustment, components: sorted, weakest: sorted[0] };
}

function applyRisk(base: number, risk: MonthRisk | null, monthIncome: number | null): RiskAdjustment | null {
  if (!risk) return null;
  // No início do mês, antes de cair o salário, o risco sai ALTO por falta de receita:
  // nesse caso ele não penaliza a nota.
  if (monthIncome !== null && monthIncome <= 0) {
    return { risk, points: 0, capped: false, applied: false, note: 'Risco do mês ainda não considerado: nenhuma receita lançada neste mês.' };
  }
  const rule = RISK_RULES[risk];
  const afterPenalty = base - rule.penalty;
  const final = Math.max(0, Math.min(afterPenalty, rule.cap));
  const points = base - final;
  const capped = afterPenalty > rule.cap;
  const label = risk === 'ALTO' ? 'alto' : risk === 'MEDIO' ? 'médio' : 'baixo';
  const note =
    points <= 0
      ? `Risco do mês ${label}: sem ajuste na nota.`
      : `Risco do mês ${label}: −${Math.round(points)} pontos${capped ? ` (nota limitada a ${rule.cap})` : ''}.`;
  return { risk, points, capped, applied: true, note };
}

// ------------------------------------------------------------------
// 8. Padrões de comportamento de gasto
// ------------------------------------------------------------------

export interface PatternResult {
  ready: boolean;
  reason?: string;
  weekdayLabels: string[];
  weekdayMeans: number[];
  pValue: number | null;
  significant: boolean;
  peakDay: string | null;
  peakRatio: number | null;
  days: number;
  salary: { ratio: number; months: number; afterAvg: number; otherAvg: number } | null;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/**
 * Média de gasto variável por dia da semana (dias sem gasto contam como 0),
 * com teste de Kruskal-Wallis para saber se a diferença é real. Também mede o
 * "efeito salário": gasto diário nos 7 dias após a maior receita do mês.
 */
export function spendingPatterns(p: { transactions: Transaction[]; today: string }): PatternResult {
  const today = toDate(p.today);
  const firstIso = p.transactions.map((t) => t.date).sort()[0];
  const base: PatternResult = {
    ready: false,
    weekdayLabels: WEEKDAYS,
    weekdayMeans: [],
    pValue: null,
    significant: false,
    peakDay: null,
    peakRatio: null,
    days: 0,
    salary: null,
  };
  if (!firstIso || dayDiff(toDate(firstIso), today) < 56) {
    return { ...base, reason: 'Precisa de pelo menos 8 semanas de lançamentos para achar padrões confiáveis.' };
  }

  const startDate = addDays(today, -Math.min(91, dayDiff(toDate(firstIso), today)));
  const perDay = new Map<string, number>();
  for (const t of p.transactions) {
    if (!isVariableExpense(t) || t.date > p.today) continue;
    perDay.set(t.date, (perDay.get(t.date) ?? 0) + num(t.value));
  }

  const groups: number[][] = [[], [], [], [], [], [], []];
  let days = 0;
  for (let d = new Date(startDate); d < today; d = addDays(d, 1)) {
    groups[d.getDay()].push(perDay.get(toIso(d)) ?? 0);
    days++;
  }
  const means = groups.map((g) => mean(g));
  const test = kruskalWallis(groups);
  const overall = mean(groups.flat());
  let peak = 0;
  means.forEach((m, i) => {
    if (m > means[peak]) peak = i;
  });
  const significant = !!test && test.p < 0.05;

  // Efeito salário
  const nowKey = monthKeyOf(p.today);
  let afterTotal = 0;
  let afterDays = 0;
  let otherTotal = 0;
  let otherDays = 0;
  let monthsUsed = 0;
  for (let k = nowKey - 4; k <= nowKey; k++) {
    const incomes = p.transactions.filter((t) => t.type === 'INCOME' && monthKeyOf(t.date) === k && t.date <= p.today);
    if (!incomes.length) continue;
    const big = incomes.reduce((a, b) => (num(b.value) > num(a.value) ? b : a));
    const startDay = dayOf(big.date);
    const lastDay = k === nowKey ? dayOf(p.today) : daysInMonthKey(k);
    if (lastDay - startDay < 7) continue;
    monthsUsed++;
    for (let d = 1; d <= lastDay; d++) {
      const iso = `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const v = perDay.get(iso) ?? 0;
      if (d >= startDay && d < startDay + 7) {
        afterTotal += v;
        afterDays++;
      } else {
        otherTotal += v;
        otherDays++;
      }
    }
  }
  const afterAvg = afterDays ? afterTotal / afterDays : 0;
  const otherAvg = otherDays ? otherTotal / otherDays : 0;
  const salary =
    monthsUsed >= 2 && otherDays >= 10 && otherAvg > 0 ? { ratio: afterAvg / otherAvg, months: monthsUsed, afterAvg, otherAvg } : null;

  return {
    ready: true,
    weekdayLabels: WEEKDAYS,
    weekdayMeans: means,
    pValue: test ? test.p : null,
    significant,
    peakDay: WEEKDAYS[peak],
    peakRatio: overall > 0 ? means[peak] / overall : null,
    days,
    salary,
  };
}

// ------------------------------------------------------------------
// 9. Orçamento sugerido + regra 50/30/20
// ------------------------------------------------------------------

export interface BudgetSuggestion {
  categoryId: number;
  name: string;
  typical: number;
  suggested: number;
  current: number | null;
  spentThisMonth: number;
}

export interface SuggestionResult {
  ready: boolean;
  reason?: string;
  items: BudgetSuggestion[];
  rule: { needs: number; wants: number; savings: number } | null;
}

const NEED_HINTS = ['moradia', 'aliment', 'transporte', 'contas', 'saude', 'educa', 'mercado'];

/**
 * Limite sugerido = percentil 70 do total mensal da categoria nos últimos 6
 * meses completos (arredondado para cima em R$ 10): um limite que o usuário já
 * cumpriu na maioria dos meses, mas que ainda desafia.
 */
export function suggestBudgets(p: {
  transactions: Transaction[];
  categories: Category[];
  budgets: Budget[];
  today: string;
}): SuggestionResult {
  const nowKey = monthKeyOf(p.today);
  const posted = p.transactions.filter((t) => t.date <= p.today);
  const firstKey = posted.length ? Math.min(...posted.map((t) => monthKeyOf(t.date))) : nowKey;
  const startKey = Math.max(nowKey - 6, firstKey);
  const windowKeys: number[] = [];
  for (let k = startKey; k < nowKey; k++) windowKeys.push(k);
  if (windowKeys.length < 3) {
    return { ready: false, reason: 'Precisa de pelo menos 3 meses completos de lançamentos.', items: [], rule: null };
  }

  const names = new Map(p.categories.map((c) => [c.id, c.name]));
  const totals = new Map<number, number[]>();
  for (const t of posted) {
    const k = monthKeyOf(t.date);
    if (t.type !== 'EXPENSE' || k < startKey || k >= nowKey) continue;
    const arr = totals.get(t.categoryId) ?? new Array<number>(windowKeys.length).fill(0);
    arr[k - startKey] += num(t.value);
    totals.set(t.categoryId, arr);
  }

  const budgetByCat = new Map(p.budgets.map((b) => [b.categoryId, b]));
  const items: BudgetSuggestion[] = [];
  for (const [categoryId, arr] of totals) {
    if (arr.filter((v) => v > 0).length < 2) continue;
    const sorted = [...arr].sort((a, b) => a - b);
    const spentNow = sum(
      posted.filter((t) => t.type === 'EXPENSE' && t.categoryId === categoryId && monthKeyOf(t.date) === nowKey).map((t) => num(t.value))
    );
    items.push({
      categoryId,
      name: names.get(categoryId) ?? 'Sem categoria',
      typical: median(arr),
      suggested: Math.ceil(quantileSorted(sorted, 0.7) / 10) * 10,
      current: budgetByCat.get(categoryId)?.limitValue ?? null,
      spentThisMonth: spentNow,
    });
  }
  items.sort((a, b) => b.suggested - a.suggested);

  // Regra 50/30/20 sobre a renda média do período.
  const incomeTotals = windowKeys.map((k) =>
    sum(posted.filter((t) => t.type === 'INCOME' && monthKeyOf(t.date) === k).map((t) => num(t.value)))
  );
  const avgIncome = mean(incomeTotals.filter((v) => v > 0));
  let rule: SuggestionResult['rule'] = null;
  if (avgIncome > 0) {
    let needs = 0;
    let wants = 0;
    for (const [categoryId, arr] of totals) {
      const name = normalizeText(names.get(categoryId) ?? '');
      const monthly = mean(arr);
      if (NEED_HINTS.some((h) => name.includes(h))) needs += monthly;
      else wants += monthly;
    }
    const needsPct = (needs / avgIncome) * 100;
    const wantsPct = (wants / avgIncome) * 100;
    rule = { needs: needsPct, wants: wantsPct, savings: 100 - needsPct - wantsPct };
  }

  if (!items.length) {
    return { ready: false, reason: 'Ainda não há despesas repetidas o suficiente para sugerir limites.', items: [], rule };
  }
  return { ready: true, items: items.slice(0, 8), rule };
}
