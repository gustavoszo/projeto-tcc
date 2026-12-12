export type GoalType = 'GOAL' | 'INVESTMENT';

export interface Goal {
  id: number;
  name: string;
  type: GoalType;
  targetValue: number | null;
  savedValue: number;
}

export interface GoalRequest {
  name: string;
  type: GoalType;
  targetValue?: number | null;
}
