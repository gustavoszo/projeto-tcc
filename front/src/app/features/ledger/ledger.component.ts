import { Component, OnInit, computed, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatDialog } from '@angular/material/dialog';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { TransactionHistoryDialogComponent } from './components/transaction-history-dialog/transaction-history-dialog.component';
import { CategoryDialogComponent } from './components/category-dialog/category-dialog.component';
import { BudgetDialogComponent } from './components/budget-dialog/budget-dialog.component';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { Budget } from '../../core/models/budget.model';
import { RecurringTransaction } from '../../core/models/recurring.model';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  TransactionRequest,
} from '../../core/models/transaction.model';

@Component({
  selector: 'app-ledger',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
  ],
  templateUrl: './ledger.component.html',
  styleUrl: './ledger.component.scss',
})
export class LedgerComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  readonly store = inject(FinanceStoreService);

  readonly upcomingTotal = computed(() =>
    this.store
      .upcomingTransactions()
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + Number(t.value), 0)
  );

  readonly paymentMethods = PAYMENT_METHODS;
  readonly paymentLabel = PAYMENT_METHOD_LABEL;

  readonly form = this.fb.nonNullable.group({
    categoryId: [null as number | null, Validators.required],
    description: ['', Validators.required],
    value: [null as number | null, [Validators.required, Validators.min(0.01)]],
    paymentMethod: ['PIX' as PaymentMethod, Validators.required],
    // A prazo (parcelado)
    installmentsEnabled: [false],
    installments: [2, [Validators.min(2), Validators.max(48)]],
    // Recorrente (mensal); sem "para sempre", repete N vezes
    recurring: [false],
    recurrenceForever: [true],
    recurrenceCount: [12, [Validators.min(2), Validators.max(600)]],
  });

  ngOnInit(): void {
    this.store.loadAll();
  }

  /** Tipo (receita/despesa) da categoria escolhida; parcelamento só vale para despesa. */
  get isExpense(): boolean {
    const id = this.form.controls.categoryId.value;
    return id != null && this.store.categoryById().get(id)?.type === 'EXPENSE';
  }

  get installmentsValue(): number {
    return Number(this.form.controls.installments.value) || 0;
  }

  /** Valor de cada parcela, só para exibir no formulário. */
  get installmentPreview(): number | null {
    const total = this.form.controls.value.value;
    const n = this.installmentsValue;
    return total && n >= 2 ? Math.round((total / n) * 100) / 100 : null;
  }

  // Parcelado e recorrente não combinam: marcar um desmarca o outro.
  onInstallmentsToggle(checked: boolean): void {
    if (checked) this.form.controls.recurring.setValue(false);
  }

  onRecurringToggle(checked: boolean): void {
    if (checked) this.form.controls.installmentsEnabled.setValue(false);
  }

  onCategoryChange(): void {
    if (!this.isExpense) this.form.controls.installmentsEnabled.setValue(false);
  }

  submitTransaction(): void {
    const f = this.form.controls;
    const installments = f.installmentsEnabled.value && this.isExpense;
    const recurring = f.recurring.value;

    // Só valida os campos extras quando estão em uso.
    if (this.form.invalid && (this.hasBaseErrors() || (installments && f.installments.invalid) ||
        (recurring && !f.recurrenceForever.value && f.recurrenceCount.invalid))) {
      this.form.markAllAsTouched();
      return;
    }

    const { categoryId, description, value, paymentMethod, installments: n, recurrenceForever, recurrenceCount } =
      this.form.getRawValue();

    const request: TransactionRequest = {
      categoryId: categoryId!,
      description,
      value: value!,
      paymentMethod,
    };
    if (installments) request.installments = n;
    if (recurring) {
      request.recurring = true;
      if (!recurrenceForever) request.recurrenceCount = recurrenceCount;
    }

    this.store.createTransaction(request, () =>
      this.form.reset({
        categoryId: null,
        description: '',
        value: null,
        paymentMethod,
        installmentsEnabled: false,
        installments: 2,
        recurring: false,
        recurrenceForever: true,
        recurrenceCount: 12,
      })
    );
  }

  private hasBaseErrors(): boolean {
    const f = this.form.controls;
    return f.categoryId.invalid || f.description.invalid || f.value.invalid || f.paymentMethod.invalid;
  }

  recurrenceLabel(r: RecurringTransaction): string {
    return r.totalOccurrences == null
      ? 'todo mês, para sempre'
      : `todo mês · ${r.generatedOccurrences} de ${r.totalOccurrences}`;
  }

  removeRecurring(r: RecurringTransaction): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Cancelar recorrência',
          message: `Parar de lançar "${r.description}" todo mês? O que já foi lançado permanece no histórico.`,
          confirmLabel: 'Cancelar recorrência',
          cancelLabel: 'Voltar',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.store.cancelRecurring(r.id);
      });
  }

  budgetProgress(currentSpent: number, limitValue: number): number {
    if (limitValue <= 0) return 0;
    return Math.min(100, Math.round((currentSpent / limitValue) * 100));
  }

  openHistory(): void {
    this.dialog.open(TransactionHistoryDialogComponent, { width: '560px', maxWidth: '95vw' });
  }

  openCategories(): void {
    this.dialog.open(CategoryDialogComponent, { width: '440px', maxWidth: '95vw' });
  }

  openNewBudget(): void {
    this.dialog.open(BudgetDialogComponent, { width: '420px', maxWidth: '95vw' });
  }

  removeBudget(budget: Budget): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir orçamento',
          message: `Tem certeza que deseja excluir o orçamento de "${budget.categoryName}"?`,
          confirmLabel: 'Excluir',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.store.deleteBudget(budget.id);
      });
  }
}
