import { Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Goal } from '../../core/models/goal.model';
import { ForecastResult } from '../analytics/insights.calc';
import { brl2 } from '../analytics/insights.text';
import { checkMove, colorOf, iconOf, soft } from './goals.logic';

export interface GoalMoveData {
  goal: Goal;
  mode: 'deposit' | 'withdraw';
  /** Valor já preenchido (atalhos +50, +100...); vazio no "Outro valor". */
  amount: number | null;
  balance: number;
  forecast: ForecastResult;
  today: string;
}

/** Confirmação de guardar/resgatar: mostra o saldo e avisa se o mês pode fechar no vermelho. */
@Component({
  selector: 'app-goal-move-dialog',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './goal-move-dialog.component.html',
  styleUrl: './goal-move-dialog.component.scss',
})
export class GoalMoveDialogComponent {
  private readonly ref = inject(MatDialogRef<GoalMoveDialogComponent, number>);
  readonly data = inject<GoalMoveData>(MAT_DIALOG_DATA);
  readonly brl2 = brl2;

  readonly deposit = this.data.mode === 'deposit';
  readonly amount = signal<number>(this.data.amount ?? 0);
  readonly bubbleBg = soft(colorOf(this.data.goal), 0.14);
  readonly color = colorOf(this.data.goal);
  readonly icon = iconOf(this.data.goal);

  readonly check = computed(() =>
    checkMove({
      mode: this.data.mode,
      amount: this.amount(),
      balance: this.data.balance,
      saved: Number(this.data.goal.savedValue),
      forecast: this.data.forecast,
      today: this.data.today,
    })
  );

  readonly title = computed(() => {
    const a = this.amount();
    const v = a > 0 ? brl2(a) : 'este valor';
    return this.deposit ? `Tem certeza que quer alocar ${v}?` : `Tem certeza que quer resgatar ${v}?`;
  });

  setAmount(event: Event): void {
    const v = (event.target as HTMLInputElement).valueAsNumber;
    this.amount.set(Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);
  }

  confirm(): void {
    if (this.check().error) return;
    this.ref.close(this.amount());
  }

  cancel(): void {
    this.ref.close();
  }
}
