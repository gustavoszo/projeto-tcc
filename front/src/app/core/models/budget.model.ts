export interface Budget {
  id: number;
  categoryId: number;
  categoryName: string;
  limitValue: number;
  currentSpent: number;
  month: number;
  year: number;
}

export interface BudgetRequest {
  categoryId: number;
  limitValue: number;
  month: number;
  year: number;
}
