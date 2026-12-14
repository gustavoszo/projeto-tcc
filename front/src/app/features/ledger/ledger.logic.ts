import { Category } from '../../core/models/category.model';
import { Transaction } from '../../core/models/transaction.model';
import { toDate } from '../analytics/insights.calc';

// ---------- Aparência das categorias (derivada do nome; a API não guarda ícone/cor) ----------

const PALETTE = ['#0071e3', '#248a3d', '#c25e00', '#d70015', '#00838f', '#b8860b', '#455a64', '#2e7d6b'];

const ICON_RULES: [RegExp, string][] = [
  [/morad|alug|casa|condom/i, 'home'],
  [/aliment|mercad|restaur|comida/i, 'restaurant'],
  [/transp|carro|combust|uber|ônibus|onibus/i, 'directions_car'],
  [/laz|diver|cinema|jogo/i, 'sports_esports'],
  [/saúde|saude|farm|médic|medic/i, 'favorite'],
  [/educa|curso|escola|faculd/i, 'school'],
  [/viag|férias|ferias/i, 'flight'],
  [/assin|stream|internet|telefon/i, 'subscriptions'],
  [/sal[aá]rio|renda|freela|receita/i, 'payments'],
  [/invest|rend/i, 'trending_up'],
];

export function categoryIcon(c: Category | undefined): string {
  if (!c) return 'sell';
  for (const [re, icon] of ICON_RULES) if (re.test(c.name)) return icon;
  return c.type === 'INCOME' ? 'south_west' : 'sell';
}

export const categoryColor = (c: Category | undefined): string => (c ? PALETTE[c.id % PALETTE.length] : '#6e6e73');

// ---------- Meses ----------

const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** "2026-12" -> "dezembro 2026" */
export const monthLabel = (ym: string): string => `${MONTH_NAMES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const daysInMonth = (ym: string): number => new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();

// ---------- Dias ----------

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "Hoje", "Ontem" ou "sex, 11/12". */
export function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Hoje';
  const d = toDate(iso);
  const t = toDate(today);
  const diff = Math.round((t.getTime() - d.getTime()) / 86_400_000);
  if (diff === 1) return 'Ontem';
  return `${WEEKDAYS[d.getDay()]}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export interface DayGroup {
  date: string;
  label: string;
  /** Receitas − despesas do dia. */
  net: number;
  items: Transaction[];
}

const val = (t: Transaction): number => Number(t.value);
const signed = (t: Transaction): number => (t.type === 'INCOME' ? val(t) : -val(t));

/** Agrupa por dia, do mais recente para o mais antigo. */
export function groupByDay(list: Transaction[], today: string): DayGroup[] {
  const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const groups: DayGroup[] = [];
  for (const t of sorted) {
    let g = groups[groups.length - 1];
    if (!g || g.date !== t.date) {
      g = { date: t.date, label: dayLabel(t.date, today), net: 0, items: [] };
      groups.push(g);
    }
    g.items.push(t);
    g.net += signed(t);
  }
  return groups;
}

export interface DayBar {
  day: number;
  value: number;
  future: boolean;
  today: boolean;
  /** Altura relativa (0–100). */
  pct: number;
}

/** Gasto por dia do mês, para as barrinhas do resumo. */
export function dailyBars(expenses: Transaction[], ym: string, today: string): DayBar[] {
  const dim = daysInMonth(ym);
  const totals = new Array<number>(dim).fill(0);
  for (const t of expenses) totals[Number(t.date.slice(8, 10)) - 1] += val(t);
  const max = Math.max(...totals, 1);
  return totals.map((value, i) => {
    const iso = `${ym}-${String(i + 1).padStart(2, '0')}`;
    return { day: i + 1, value, future: iso > today, today: iso === today, pct: value > 0 ? Math.max(6, (value / max) * 100) : 0 };
  });
}

export const sumOf = (list: Transaction[]): number => list.reduce((s, t) => s + val(t), 0);
