import { Category } from '../../core/models/category.model';
import { Transaction, TransactionType } from '../../core/models/transaction.model';
import { toDate, toIso } from './insights.calc';

/** Utilitários só para os testes: montam lançamentos e datas sem depender da API. */
let nextId = 1;

export function tx(
  date: string,
  value: number,
  o: Partial<Transaction> & { type?: TransactionType } = {}
): Transaction {
  return {
    id: nextId++,
    userId: 1,
    categoryId: 1,
    description: 'Compra',
    value,
    type: 'EXPENSE',
    date,
    ...o,
  };
}

export const CATS: Category[] = [
  { id: 1, name: 'Mercado', type: 'EXPENSE', isDefault: true },
  { id: 2, name: 'Lazer', type: 'EXPENSE', isDefault: true },
  { id: 3, name: 'Salário', type: 'INCOME', isDefault: true },
];

export function addDaysIso(iso: string, n: number): string {
  const d = toDate(iso);
  d.setDate(d.getDate() + n);
  return toIso(d);
}

/** Primeiro dia do mês (yyyy-MM-01) deslocado em `months` a partir de uma data. */
export function monthStart(iso: string, months: number): string {
  const d = toDate(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth() + months, 1));
}

/** Gasto diário (com ruído reproduzível) nos `days` dias anteriores a `today`. */
export function dailySpending(today: string, days: number, base: number, noise: () => number, o: Partial<Transaction> = {}): Transaction[] {
  const list: Transaction[] = [];
  for (let i = days; i >= 1; i--) {
    list.push(tx(addDaysIso(today, -i), Math.max(1, base * (1 + (noise() - 0.5) * 0.8)), o));
  }
  return list;
}
