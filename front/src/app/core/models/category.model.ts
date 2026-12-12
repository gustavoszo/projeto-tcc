export type CategoryType = 'INCOME' | 'EXPENSE';

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
  isDefault: boolean;
}

export interface CategoryRequest {
  name: string;
  type: CategoryType;
}
