export type GoalType = 'GOAL' | 'INVESTMENT';

export interface Goal {
  id: number;
  name: string;
  type: GoalType;
  targetValue: number | null;
  savedValue: number;
  /** Prazo opcional, no formato AAAA-MM-DD. */
  deadline: string | null;
  /** Nome do ícone do Material (ex.: "savings"). */
  icon: string | null;
  /** Cor do cartão, no formato #RRGGBB. */
  color: string | null;
}

export interface GoalRequest {
  name: string;
  type: GoalType;
  targetValue?: number | null;
  deadline?: string | null;
  icon?: string | null;
  color?: string | null;
}

/** Edição: o tipo (meta ou investimento) não muda. */
export interface GoalUpdate {
  name: string;
  targetValue?: number | null;
  deadline?: string | null;
  icon?: string | null;
  color?: string | null;
}

export type GoalMovementType = 'INITIAL' | 'DEPOSIT' | 'WITHDRAW';

export interface GoalMovement {
  id: number;
  type: GoalMovementType;
  amount: number;
  /** Data e hora no formato AAAA-MM-DDTHH:mm:ss. */
  createdAt: string;
}
