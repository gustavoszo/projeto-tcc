import { PaymentMethod, TransactionType } from './transaction.model';

export interface RecurringTransaction {
  id: number;
  categoryId: number;
  description: string;
  value: number;
  type: TransactionType;
  paymentMethod?: PaymentMethod | null;
  startDate: string;
  nextDate: string;
  /** null = para sempre */
  totalOccurrences: number | null;
  generatedOccurrences: number;
}
