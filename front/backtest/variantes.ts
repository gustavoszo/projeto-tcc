/**
 * Variantes da faixa de previsão, só para comparar no backtest (não usadas pela tela).
 * A linha central é idêntica à de forecastBalance; muda apenas a largura da faixa.
 *   atual  : 1,2816 · σ · √(h/7)                      (versão em produção)
 *   nivel  : soma a incerteza do nível estimado (cresce linear com h)
 *   renda  : nivel + variação da renda não recorrente
 *   empirica: quantis 10/90 dos erros do próprio histórico do usuário (origem móvel)
 */
import { RecurringTransaction } from '../src/app/core/models/recurring.model';
import { Transaction } from '../src/app/core/models/transaction.model';
import { mean, median, monthKeyOf, std, toDate, toIso, quantileSorted } from '../src/app/features/analytics/insights.calc';

export type Band = 'atual' | 'nivel' | 'renda' | 'empirica';
const Z = 1.2816;
const ALPHA = 0.2;
const num = (v: number | string) => Number(v);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);
const dim = (k: number) => new Date(Math.floor(k / 12), (k % 12) + 1, 0).getDate();
const isVar = (t: Transaction) => t.type === 'EXPENSE' && !t.recurringId && !(t.installmentTotal && t.installmentTotal > 1);
const addMonthsClamp = (d: Date, n: number) => {
  const f = new Date(d.getFullYear(), d.getMonth() + n, 1);
  return new Date(f.getFullYear(), f.getMonth(), Math.min(d.getDate(), new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate()));
};

interface VarModel { daily: number; sigmaWeek: number; nWeeks: number; expectedIncome: number; incomeDay: number; incomeSd: number; monthsWithIncome: Set<number> }

/** Parte incerta do modelo (igual a forecastBalance): ritmo de gasto variável e renda esperada. */
function varModel(tx: Transaction[], todayIso: string): VarModel | null {
  const today = toDate(todayIso);
  const nowKey = monthKeyOf(todayIso);
  const firstIso = tx.map((t) => t.date).sort()[0];
  if (!firstIso || dayDiff(toDate(firstIso), today) < 28) return null;
  const start = addDays(today, -84);
  let weekly = new Array<number>(12).fill(0);
  for (const t of tx) {
    if (!isVar(t) || t.date > todayIso) continue;
    const d = toDate(t.date);
    if (d < start || d >= today) continue;
    const idx = Math.floor(dayDiff(start, d) / 7);
    if (idx >= 0 && idx < 12) weekly[idx] += num(t.value);
  }
  weekly = weekly.slice(Math.max(0, Math.ceil(dayDiff(start, toDate(firstIso)) / 7)));
  if (weekly.length < 3) return null;
  const wMed = median(weekly);
  const wMad = median(weekly.map((x) => Math.abs(x - wMed)));
  const cap = wMad > 0 ? wMed + 3 * 1.4826 * wMad : wMed > 0 ? wMed * 2.5 : Infinity;
  weekly = weekly.map((x) => Math.min(x, cap));
  let level = mean(weekly.slice(0, Math.min(2, weekly.length)));
  const errors: number[] = [];
  for (const x of weekly) { const e = x - level; errors.push(e); level += ALPHA * e; }
  const incomeByMonth = new Map<number, number>();
  const incomeDays: number[] = [];
  const monthsWithIncome = new Set<number>();
  for (const t of tx) {
    if (t.type !== 'INCOME' || t.recurringId || t.date > todayIso) continue;
    const k = monthKeyOf(t.date);
    if (k >= nowKey) monthsWithIncome.add(k);
    if (k >= nowKey - 3 && k < nowKey) { incomeByMonth.set(k, (incomeByMonth.get(k) ?? 0) + num(t.value)); incomeDays.push(Number(t.date.slice(8, 10))); }
  }
  const inc = [...incomeByMonth.values()];
  return {
    daily: Math.max(level, 0) / 7,
    sigmaWeek: std(errors),
    nWeeks: weekly.length,
    expectedIncome: inc.length ? median(inc) : 0,
    incomeDay: incomeDays.length ? Math.round(median(incomeDays)) : 1,
    incomeSd: inc.length >= 2 ? std(inc) : 0,
    monthsWithIncome,
  };
}

/** Datas (índice do dia, 1..horizon) em que entra a renda esperada. */
function incomeDays(m: VarModel, todayIso: string, horizon: number): number[] {
  const today = toDate(todayIso);
  const nowKey = monthKeyOf(todayIso);
  const out: number[] = [];
  if (m.expectedIncome <= 0) return out;
  for (let k = nowKey; k <= nowKey + Math.ceil(horizon / 28) + 1; k++) {
    if (m.monthsWithIncome.has(k)) continue;
    const d = new Date(Math.floor(k / 12), k % 12, Math.min(m.incomeDay, dim(k)));
    const i = dayDiff(today, d);
    if (i >= 1 && i <= horizon) out.push(i);
  }
  return out;
}

/** Parte variável prevista acumulada até o dia i (renda esperada − gasto do dia a dia). */
function varPath(m: VarModel, todayIso: string, horizon: number): number[] {
  const inc = new Set(incomeDays(m, todayIso, horizon));
  const path: number[] = [];
  let acc = 0;
  for (let i = 1; i <= horizon; i++) { acc += (inc.has(i) ? m.expectedIncome : 0) - m.daily; path.push(acc); }
  return path;
}

export function forecastVariant(p: { transactions: Transaction[]; recurring: RecurringTransaction[]; balance: number; today: string; band: Band; horizon?: number }) {
  const horizon = p.horizon ?? 90;
  const m = varModel(p.transactions, p.today);
  if (!m) return null;
  const today = toDate(p.today);
  const end = addDays(today, horizon);
  const flows = new Map<string, number>();
  const add = (iso: string, v: number) => flows.set(iso, (flows.get(iso) ?? 0) + v);
  for (const t of p.transactions) if (t.date > p.today && toDate(t.date) <= end) add(t.date, t.type === 'INCOME' ? num(t.value) : -num(t.value));
  for (const r of p.recurring) {
    const rem = r.totalOccurrences == null ? 999 : r.totalOccurrences - r.generatedOccurrences;
    for (let k = 0; k < Math.min(rem, 15); k++) {
      let d = addMonthsClamp(toDate(r.nextDate), k);
      if (d <= today) d = addDays(today, 1);
      if (d > end) break;
      add(toIso(d), r.type === 'INCOME' ? num(r.value) : -num(r.value));
    }
  }
  const vp = varPath(m, p.today, horizon);
  const incIdx = incomeDays(m, p.today, horizon);

  // Faixa empírica: erros da parte variável em origens passadas do próprio usuário.
  let empLo: number[] | null = null;
  let empHi: number[] | null = null;
  if (p.band === 'empirica') {
    const errs: number[][] = Array.from({ length: horizon }, () => []);
    for (let back = 7; back <= 400; back += 7) {
      const origin = toIso(addDays(today, -back));
      const past = p.transactions.filter((t) => t.date <= origin);
      const mo = varModel(past, origin);
      if (!mo) break;
      const pred = varPath(mo, origin, horizon);
      let actual = 0;
      const realByDay = new Map<number, number>();
      for (const t of p.transactions) {
        if (t.date <= origin || t.date > p.today) continue;
        if (!(isVar(t) || (t.type === 'INCOME' && !t.recurringId))) continue;
        const i = dayDiff(toDate(origin), toDate(t.date));
        realByDay.set(i, (realByDay.get(i) ?? 0) + (t.type === 'INCOME' ? num(t.value) : -num(t.value)));
      }
      for (let i = 1; i <= Math.min(horizon, back); i++) { actual += realByDay.get(i) ?? 0; errs[i - 1].push(actual - pred[i - 1]); }
    }
    if (errs[horizon - 1].length >= 5 || errs[29].length >= 8) {
      empLo = []; empHi = [];
      for (let i = 1; i <= horizon; i++) {
        let e = errs[i - 1];
        // sem erros suficientes neste horizonte: reescala os de um horizonte mais curto pela raiz do tempo
        if (e.length < 5) { let j = i - 1; while (j > 1 && errs[j - 1].length < 5) j--; e = errs[j - 1].map((x) => x * Math.sqrt(i / j)); }
        const s = [...e].sort((a, b) => a - b);
        empLo.push(quantileSorted(s, 0.1)); empHi.push(quantileSorted(s, 0.9));
      }
    }
  }

  const mid: number[] = [], low: number[] = [], high: number[] = [];
  let bal = p.balance;
  for (let i = 1; i <= horizon; i++) {
    bal += flows.get(toIso(addDays(today, i))) ?? 0;
    const c = bal + vp[i - 1];
    const w = i / 7;
    let varTotal = m.sigmaWeek ** 2 * w;
    if (p.band !== 'atual') varTotal += (w * m.sigmaWeek) ** 2 * (ALPHA / (2 - ALPHA)); // erro do nível estimado
    if (p.band === 'renda' || p.band === 'empirica') varTotal += incIdx.filter((k) => k <= i).length * m.incomeSd ** 2;
    mid.push(c);
    if (empLo && empHi) { low.push(c + empLo[i - 1]); high.push(c + empHi[i - 1]); }
    else { const d = Z * Math.sqrt(varTotal); low.push(c - d); high.push(c + d); }
  }
  return { mid, low, high, empirical: !!empLo };
}
