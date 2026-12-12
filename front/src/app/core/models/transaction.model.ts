export type TransactionType = 'INCOME' | 'EXPENSE';

export type PaymentMethod =
  | 'CASH'
  | 'PIX'
  | 'DEBIT_CARD'
  | 'CREDIT_CARD'
  | 'BOLETO'
  | 'TRANSFER'
  | 'OTHER';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  CASH: 'Dinheiro',
  PIX: 'Pix',
  DEBIT_CARD: 'Cartão de débito',
  CREDIT_CARD: 'Cartão de crédito',
  BOLETO: 'Boleto',
  TRANSFER: 'Transferência',
  OTHER: 'Outro',
};

export const PAYMENT_METHODS = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];

export interface Transaction {
  id: number;
  userId: number;
  categoryId: number;
  description: string;
  value: number;
  type: TransactionType;
  date: string; // ISO (yyyy-MM-dd)
  paymentMethod?: PaymentMethod | null;
  /** Compra parcelada: nº da parcela e total (ex.: 2 de 5). */
  installmentNumber?: number | null;
  installmentTotal?: number | null;
  /** Preenchido quando a transação veio de um pagamento recorrente. */
  recurringId?: number | null;
}

export interface TransactionRequest {
  categoryId: number;
  description: string;
  value: number; // em compra parcelada, é o valor TOTAL
  date?: string; // opcional (yyyy-MM-dd); sem data, o servidor usa hoje
  paymentMethod?: PaymentMethod;
  installments?: number; // 1 = à vista
  recurring?: boolean;
  recurrenceCount?: number; // sem valor = para sempre
}
