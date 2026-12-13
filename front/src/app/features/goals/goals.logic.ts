import { Goal, GoalMovement } from '../../core/models/goal.model';
import { ForecastResult, GoalForecast, toDate, toIso } from '../analytics/insights.calc';
import { Tone, brl, brl2, fmtDate } from '../analytics/insights.text';

// ---------- Aparência escolhida pelo usuário ----------

export const GOAL_ICONS: { name: string; label: string }[] = [
  { name: 'savings', label: 'Cofrinho' },
  { name: 'shield', label: 'Reserva' },
  { name: 'flight', label: 'Viagem' },
  { name: 'home', label: 'Casa' },
  { name: 'directions_car', label: 'Carro' },
  { name: 'school', label: 'Estudos' },
  { name: 'favorite', label: 'Pessoal' },
  { name: 'celebration', label: 'Festa' },
  { name: 'trending_up', label: 'Investimento' },
  { name: 'work', label: 'Trabalho' },
];

export const GOAL_COLORS: string[] = ['#0071e3', '#248a3d', '#c25e00', '#d70015', '#8e44ad', '#00838f'];

export const defaultIcon = (g: Pick<Goal, 'type'>): string => (g.type === 'INVESTMENT' ? 'trending_up' : 'savings');
export const defaultColor = (g: Pick<Goal, 'type'>): string => (g.type === 'INVESTMENT' ? '#248a3d' : '#0071e3');

export const iconOf = (g: Goal): string => g.icon || defaultIcon(g);
export const colorOf = (g: Goal): string => g.color || defaultColor(g);

/** Cor com transparência, para fundos suaves (#RRGGBB -> rgba). */
export function soft(hex: string, alpha = 0.12): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// ---------- Datas ----------

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "2027-03-15" -> "mar/2027" */
export const fmtMonthYear = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1]}/${iso.slice(0, 4)}`;

/** "2026-12-13T10:00:00" -> "dez/26" */
export const fmtMonthShort = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1]}/${iso.slice(2, 4)}`;

export function addMonthsIso(iso: string, months: number): string {
  const d = toDate(iso);
  d.setMonth(d.getMonth() + months);
  return toIso(d);
}

/** Meses inteiros (mínimo 1) entre hoje e o prazo; null se o prazo já passou. */
export function monthsLeft(deadline: string, today: string): number | null {
  const days = Math.round((toDate(deadline).getTime() - toDate(today).getTime()) / 86_400_000);
  if (days < 0) return null;
  return Math.max(1, Math.ceil(days / 30.4375 - 0.25));
}

// ---------- Valores ----------

const n = (v: number | string | null | undefined): number => Number(v ?? 0);

export const remaining = (g: Goal): number => Math.max(0, n(g.targetValue) - n(g.savedValue));

export const isDone = (g: Goal): boolean => n(g.targetValue) > 0 && n(g.savedValue) >= n(g.targetValue);

export function progressPct(g: Goal): number {
  const t = n(g.targetValue);
  return t > 0 ? Math.min(100, Math.round((n(g.savedValue) / t) * 100)) : 0;
}

/** Quanto guardar por mês para chegar ao prazo; null quando não se aplica. */
export function perMonth(g: Goal, today: string): number | null {
  if (!g.deadline || !n(g.targetValue) || isDone(g)) return null;
  const m = monthsLeft(g.deadline, today);
  return m == null ? null : remaining(g) / m;
}

export function totalPerMonth(goals: Goal[], today: string): number {
  return goals.reduce((sum, g) => sum + (perMonth(g, today) ?? 0), 0);
}

/** Progresso geral: o que já foi guardado (limitado ao alvo) sobre a soma dos alvos. */
export function overallProgress(goals: Goal[]): { pct: number; saved: number; target: number; count: number } {
  const withTarget = goals.filter((g) => n(g.targetValue) > 0);
  const target = withTarget.reduce((s, g) => s + n(g.targetValue), 0);
  const saved = withTarget.reduce((s, g) => s + Math.min(n(g.savedValue), n(g.targetValue)), 0);
  return { pct: target > 0 ? Math.round((saved / target) * 100) : 0, saved, target, count: withTarget.length };
}

// ---------- Situação de cada meta ----------

export type GoalStatus = 'done' | 'late' | 'risk' | 'ontrack' | 'open';

export function statusOf(g: Goal, today: string, forecast?: GoalForecast): GoalStatus {
  if (isDone(g)) return 'done';
  if (!g.deadline) return 'open';
  const left = monthsLeft(g.deadline, today);
  if (left == null) return 'late';
  // Pelo ritmo de sobra dos últimos meses, só chega depois do prazo.
  if (forecast && (forecast.p50Months == null || forecast.p50Months > left)) return 'risk';
  return 'ontrack';
}

export const STATUS_LABEL: Record<GoalStatus, { label: string; tone: Tone }> = {
  done: { label: 'Concluída', tone: 'good' },
  late: { label: 'Atrasada', tone: 'bad' },
  risk: { label: 'Pode atrasar', tone: 'warn' },
  ontrack: { label: 'No prazo', tone: 'good' },
  open: { label: 'Sem prazo', tone: 'neutral' },
};

/** Frase principal do cartão: o que fazer para chegar lá. */
export function goalLine(g: Goal, today: string, forecast?: GoalForecast): string {
  if (isDone(g)) return 'Meta alcançada. Parabéns!';
  if (!n(g.targetValue)) return 'Sem valor alvo definido';
  if (g.deadline) {
    const pm = perMonth(g, today);
    if (pm == null) return `Faltam ${brl2(remaining(g))}. O prazo era ${fmtMonthYear(g.deadline)}.`;
    return `Guarde ${brl2(pm)}/mês para chegar em ${fmtMonthYear(g.deadline)}`;
  }
  if (forecast) {
    return forecast.p50Months == null
      ? 'Previsão de conclusão: daqui a mais de 5 anos'
      : `Previsão de conclusão: ${fmtMonthYear(addMonthsIso(today, forecast.p50Months))}`;
  }
  return 'Defina um prazo para ver quanto guardar por mês';
}

// ---------- Guardar ou resgatar ----------

export interface MoveCheck {
  /** Erro que impede a confirmação. */
  error: string | null;
  /** Aviso de que o mês pode fechar no vermelho (não impede). */
  warning: string | null;
  balanceAfter: number;
}

/** Menor saldo previsto daqui até o fim do mês; null sem previsão. */
export function lowestBalanceThisMonth(f: ForecastResult, today: string): number | null {
  if (!f.ready) return null;
  const monthEnd = `${today.slice(0, 7)}-31`;
  const vals = f.dates.map((d, i) => (d <= monthEnd ? f.mid[i] : null)).filter((v): v is number => v != null);
  return vals.length ? Math.min(...vals) : null;
}

export function checkMove(p: {
  mode: 'deposit' | 'withdraw';
  amount: number;
  balance: number;
  saved: number;
  forecast: ForecastResult;
  today: string;
}): MoveCheck {
  const { mode, amount, balance, saved } = p;
  if (!(amount > 0)) return { error: 'Digite um valor maior que zero.', warning: null, balanceAfter: balance };

  if (mode === 'withdraw') {
    return {
      error: amount > saved + 1e-9 ? `Você só tem ${brl2(saved)} guardados aqui.` : null,
      warning: null,
      balanceAfter: balance + amount,
    };
  }

  const after = balance - amount;
  if (amount > balance + 1e-9) {
    return { error: `Saldo insuficiente. Você tem ${brl2(balance)} disponíveis.`, warning: null, balanceAfter: after };
  }
  const low = lowestBalanceThisMonth(p.forecast, p.today);
  let warning: string | null = null;
  if (low != null && low - amount < 0) {
    const safe = Math.max(0, Math.floor(low));
    warning =
      low < 0
        ? `Pela previsão, o mês já deve fechar no vermelho (${brl2(low)}). Guardar esse valor piora isso.`
        : `Com esse valor, a previsão é fechar o mês com ${brl2(low - amount)} (negativo). Para ficar no positivo, guarde até ${brl2(safe)}.`;
  }
  return { error: null, warning, balanceAfter: after };
}

// ---------- Histórico ----------

export interface MovementSeries {
  labels: string[];
  /** Guardado (menos resgatado) em cada mês. */
  net: number[];
  /** Total acumulado ao fim de cada mês. */
  cumulative: number[];
}

export const signed = (m: GoalMovement): number => (m.type === 'WITHDRAW' ? -n(m.amount) : n(m.amount));

export function movementSeries(movements: GoalMovement[], today: string): MovementSeries {
  if (!movements.length) return { labels: [], net: [], cumulative: [] };
  const first = movements[0].createdAt.slice(0, 7);
  const byMonth = new Map<string, number>();
  for (const m of movements) {
    const k = m.createdAt.slice(0, 7);
    byMonth.set(k, (byMonth.get(k) ?? 0) + signed(m));
  }
  const keys: string[] = [];
  let [y, mo] = first.split('-').map(Number);
  const [ey, em] = today.slice(0, 7).split('-').map(Number);
  while (y < ey || (y === ey && mo <= em)) {
    keys.push(`${y}-${String(mo).padStart(2, '0')}`);
    mo++;
    if (mo > 12) {
      mo = 1;
      y++;
    }
  }
  let acc = 0;
  const net = keys.map((k) => byMonth.get(k) ?? 0);
  const cumulative = net.map((v) => (acc += v));
  return { labels: keys.map((k) => fmtMonthShort(`${k}-01`)), net, cumulative };
}

export const MOVEMENT_LABEL: Record<GoalMovement['type'], string> = {
  INITIAL: 'Saldo inicial',
  DEPOSIT: 'Guardou',
  WITHDRAW: 'Resgatou',
};

export const fmtMovementDate = (createdAt: string): string => fmtDate(createdAt.slice(0, 10));

export { brl };
