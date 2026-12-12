import { Component, OnInit, computed, inject } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatDialog } from '@angular/material/dialog';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { Goal, GoalType } from '../../core/models/goal.model';

@Component({
  selector: 'app-goals',
  standalone: true,
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
  ],
  templateUrl: './goals.component.html',
  styleUrl: './goals.component.scss',
})
export class GoalsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  readonly store = inject(FinanceStoreService);

  readonly typeLabel: Record<GoalType, string> = { GOAL: 'Meta', INVESTMENT: 'Investimento' };

  readonly goals = computed(() => this.store.goals().filter((g) => g.type === 'GOAL'));
  readonly investments = computed(() => this.store.goals().filter((g) => g.type === 'INVESTMENT'));

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(80)]],
    type: ['GOAL' as GoalType, Validators.required],
    targetValue: [null as number | null, Validators.min(0.01)],
  });

  /** Valor digitado em cada cartão (guardar/resgatar), por id. */
  readonly amounts: Record<number, number | null> = {};

  ngOnInit(): void {
    this.store.loadAll();
  }

  create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, type, targetValue } = this.form.getRawValue();
    this.store.createGoal(
      { name: name.trim(), type, targetValue: targetValue ?? null },
      () => this.form.reset({ name: '', type, targetValue: null })
    );
  }

  progress(goal: Goal): number {
    if (!goal.targetValue || goal.targetValue <= 0) return 0;
    return Math.min(100, Math.round((Number(goal.savedValue) / Number(goal.targetValue)) * 100));
  }

  setAmount(goal: Goal, event: Event): void {
    const value = (event.target as HTMLInputElement).valueAsNumber;
    this.amounts[goal.id] = Number.isFinite(value) ? value : null;
  }

  validAmount(goal: Goal): number | null {
    const v = this.amounts[goal.id];
    return v != null && v > 0 ? v : null;
  }

  deposit(goal: Goal, input: HTMLInputElement): void {
    const amount = this.validAmount(goal);
    if (amount == null) return;
    this.store.depositGoal(goal.id, amount, () => this.clear(goal, input));
  }

  withdraw(goal: Goal, input: HTMLInputElement): void {
    const amount = this.validAmount(goal);
    if (amount == null) return;
    this.store.withdrawGoal(goal.id, amount, () => this.clear(goal, input));
  }

  private clear(goal: Goal, input: HTMLInputElement): void {
    this.amounts[goal.id] = null;
    input.value = '';
  }

  remove(goal: Goal): void {
    const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Excluir ${this.typeLabel[goal.type].toLowerCase()}`,
          message: `Excluir "${goal.name}"? Os ${brl.format(Number(goal.savedValue))} guardados voltam para o seu saldo.`,
          confirmLabel: 'Excluir',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.store.deleteGoal(goal.id);
      });
  }
}
