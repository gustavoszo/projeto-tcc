import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Budget } from '../../../../core/models/budget.model';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';
import { brl, brl2 } from '../../../analytics/insights.text';
import { monthLabel, shiftMonth } from '../../ledger.logic';

export interface BudgetDialogData {
  /** Sem orçamento = criar; com orçamento = editar o limite. */
  budget?: Budget;
}

@Component({
  selector: 'app-budget-dialog',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './budget-dialog.component.html',
  styleUrl: './budget-dialog.component.scss',
})
export class BudgetDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly ref = inject(MatDialogRef<BudgetDialogComponent>);
  readonly store = inject(FinanceStoreService);
  readonly data = inject<BudgetDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};
  readonly budget = this.data.budget;
  readonly editing = !!this.budget;

  readonly brl = brl;
  readonly brl2 = brl2;
  readonly saving = signal(false);

  private readonly nowKey = this.store.selectedMonth();
  readonly monthName = monthLabel(this.nowKey);

  /** Só categorias de despesa que ainda não têm orçamento neste mês. */
  readonly available = computed(() => {
    const used = new Set(this.store.budgets().map((b) => b.categoryId));
    return this.store.categories().filter((c) => c.type === 'EXPENSE' && !used.has(c.id));
  });

  readonly form = this.fb.nonNullable.group({
    categoryId: [this.budget?.categoryId ?? (null as number | null), Validators.required],
    limitValue: [this.budget ? Number(this.budget.limitValue) : (null as number | null), [Validators.required, Validators.min(0.01)]],
  });

  private readonly selected = signal<number | null>(this.budget?.categoryId ?? null);

  constructor() {
    this.form.controls.categoryId.valueChanges.subscribe((v) => this.selected.set(v));
  }

  /** O que a pessoa já gastou na categoria: este mês e a média dos 3 meses anteriores. */
  readonly history = computed(() => {
    const id = this.selected();
    if (id == null) return null;
    const today = this.store.refDate();
    const expenses = this.store.transactions().filter((t) => t.type === 'EXPENSE' && t.categoryId === id && t.date <= today);
    const sumMonth = (ym: string) =>
      expenses.filter((t) => t.date.startsWith(ym)).reduce((s, t) => s + Number(t.value), 0);
    const thisMonth = sumMonth(this.nowKey);
    const previous = [1, 2, 3].map((k) => sumMonth(shiftMonth(this.nowKey, -k))).filter((v) => v > 0);
    const average = previous.length ? previous.reduce((s, v) => s + v, 0) / previous.length : 0;
    return { thisMonth, average: Math.round(average) };
  });

  useAverage(): void {
    const h = this.history();
    if (h?.average) this.form.controls.limitValue.setValue(h.average);
  }

  fieldError(name: 'categoryId' | 'limitValue'): boolean {
    const c = this.form.controls[name];
    return c.invalid && c.touched;
  }

  submit(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }
    const { categoryId, limitValue } = this.form.getRawValue();
    this.saving.set(true);
    setTimeout(() => this.saving.set(false), 4000); // libera de novo se o servidor recusar
    if (this.budget) {
      this.store.updateBudget(this.budget.id, Number(limitValue), () => this.ref.close(true));
      return;
    }
    this.store.createBudget(
      {
        categoryId: categoryId!,
        limitValue: Number(limitValue),
        month: this.store.selectedMonthNumber(),
        year: this.store.selectedYear(),
      },
      () => this.ref.close(true)
    );
  }

  cancel(): void {
    this.ref.close(false);
  }
}
