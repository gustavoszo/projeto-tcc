import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { InsightsService } from '../../../../core/services/insights.service';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  Transaction,
  TransactionRequest,
  TransactionType,
} from '../../../../core/models/transaction.model';
import { brl2 } from '../../../analytics/insights.text';

export interface TransactionDialogData {
  /** Sem lançamento = criar; com lançamento = editar. */
  transaction?: Transaction;
}

type Mode = 'once' | 'installments' | 'monthly';

@Component({
  selector: 'app-transaction-dialog',
  standalone: true,
  imports: [ReactiveFormsModule, MatIconModule],
  templateUrl: './transaction-dialog.component.html',
  styleUrl: './transaction-dialog.component.scss',
})
export class TransactionDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly ref = inject(MatDialogRef<TransactionDialogComponent>);
  private readonly dialog = inject(MatDialog);
  private readonly store = inject(FinanceStoreService);
  private readonly insights = inject(InsightsService);
  readonly data = inject<TransactionDialogData>(MAT_DIALOG_DATA, { optional: true }) ?? {};

  readonly tx = this.data.transaction;
  readonly editing = !!this.tx;
  readonly today = this.store.today;
  readonly paymentMethods = PAYMENT_METHODS;
  readonly paymentLabel = PAYMENT_METHOD_LABEL;
  readonly saving = signal(false);

  readonly kind = signal<TransactionType>(
    this.tx ? this.tx.type : 'EXPENSE'
  );
  readonly mode = signal<Mode>('once');

  readonly form = this.fb.nonNullable.group({
    value: [this.tx ? Number(this.tx.value) : (null as number | null), [Validators.required, Validators.min(0.01)]],
    description: [this.tx?.description ?? '', [Validators.required, Validators.maxLength(120)]],
    categoryId: [this.tx?.categoryId ?? (null as number | null), Validators.required],
    date: [this.tx?.date ?? this.store.today, Validators.required],
    paymentMethod: [(this.tx?.paymentMethod ?? 'PIX') as PaymentMethod, Validators.required],
    installments: [2, [Validators.min(2), Validators.max(48)]],
    forever: [true],
    repeatCount: [12, [Validators.min(2), Validators.max(600)]],
  });

  /** Categorias do tipo escolhido (despesa ou receita). */
  readonly categories = computed(() => this.store.categories().filter((c) => c.type === this.kind()));

  private readonly valueSig = signal<number | null>(this.form.controls.value.value);
  private readonly dateSig = signal<string>(this.form.controls.date.value);
  private readonly installmentsSig = signal(2);
  private readonly foreverSig = signal(true);
  private readonly repeatSig = signal(12);

  /** Categoria sugerida pela IA a partir da descrição; some se a pessoa escolher outra. */
  readonly suggestedId = signal<number | null>(null);
  readonly suggestedName = signal('');
  readonly suggesting = signal(false);
  private lastSuggestedText = '';

  /** Ao sair do campo de descrição, sugere a categoria (só em lançamento novo e sem categoria escolhida). */
  onDescriptionBlur(): void {
    const text = this.form.controls.description.value.trim();
    if (this.editing || text.length < 3 || this.form.controls.categoryId.value != null || text === this.lastSuggestedText) {
      return;
    }
    this.lastSuggestedText = text;
    this.suggesting.set(true);
    this.insights.suggestCategory(text).subscribe({
      next: (s) => {
        this.suggesting.set(false);
        const found = s.categoryId != null ? this.categories().find((c) => c.id === s.categoryId) : undefined;
        // Só aplica se a pessoa ainda não escolheu nada e a categoria é do tipo (receita/despesa) escolhido.
        if (found && this.form.controls.categoryId.value == null) {
          this.form.controls.categoryId.setValue(found.id);
          this.suggestedId.set(found.id);
          this.suggestedName.set(found.name);
        }
      },
      error: () => this.suggesting.set(false),
    });
  }

  constructor() {
    const f = this.form.controls;
    f.categoryId.valueChanges.subscribe((id) => {
      if (id !== this.suggestedId()) this.suggestedId.set(null);
    });
    f.value.valueChanges.subscribe((v) => this.valueSig.set(v));
    f.date.valueChanges.subscribe((v) => this.dateSig.set(v));
    f.installments.valueChanges.subscribe((v) => this.installmentsSig.set(Number(v) || 0));
    f.forever.valueChanges.subscribe((v) => this.foreverSig.set(v));
    f.repeatCount.valueChanges.subscribe((v) => this.repeatSig.set(Number(v) || 0));
  }

  /** Texto que mostra, antes de salvar, o que vai acontecer. */
  readonly preview = computed<string | null>(() => {
    const value = this.valueSig();
    if (!value || value <= 0 || this.editing) return null;
    const date = this.dateSig();
    const day = date.slice(8, 10);
    if (this.mode() === 'installments') {
      const n = this.installmentsSig();
      if (n < 2) return null;
      const each = Math.round((value / n) * 100) / 100;
      return `${n}x de ${brl2(each)}, a primeira em ${this.monthName(date)}.`;
    }
    if (this.mode() === 'monthly') {
      const tail = this.foreverSig()
        ? 'sem data para acabar'
        : this.repeatSig() >= 2
          ? `por ${this.repeatSig()} meses`
          : '';
      return `Lança ${brl2(value)} todo dia ${day}${tail ? ', ' + tail : ''}.`;
    }
    return null;
  });

  private monthName(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { month: 'long' });
  }

  setKind(k: TransactionType): void {
    if (this.kind() === k) return;
    this.kind.set(k);
    this.form.controls.categoryId.setValue(null);
    this.lastSuggestedText = '';
    if (k === 'INCOME' && this.mode() === 'installments') this.mode.set('once');
  }

  setMode(m: Mode): void {
    this.mode.set(m);
  }

  fieldError(name: 'value' | 'description' | 'categoryId'): boolean {
    const c = this.form.controls[name];
    return c.invalid && c.touched;
  }

  submit(): void {
    const f = this.form.controls;
    const mode = this.mode();
    const extraInvalid =
      !this.editing &&
      ((mode === 'installments' && f.installments.invalid) ||
        (mode === 'monthly' && !f.forever.value && f.repeatCount.invalid));
    const baseInvalid = f.value.invalid || f.description.invalid || f.categoryId.invalid || f.date.invalid;
    if (baseInvalid || extraInvalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const v = this.form.getRawValue();
    const request: TransactionRequest = {
      categoryId: v.categoryId!,
      description: v.description.trim(),
      value: Number(v.value),
      date: v.date,
      paymentMethod: v.paymentMethod,
    };

    this.saving.set(true);
    setTimeout(() => this.saving.set(false), 4000); // libera de novo se o servidor recusar
    const done = () => this.ref.close(true);

    if (this.tx) {
      // O tipo não é enviado: a API deriva da categoria escolhida.
      this.store.updateTransaction(this.tx.id, request, done);
      return;
    }
    if (mode === 'installments') request.installments = v.installments;
    if (mode === 'monthly') {
      request.recurring = true;
      if (!v.forever) request.recurrenceCount = v.repeatCount;
    }
    this.store.createTransaction(request, done);
  }

  remove(): void {
    const t = this.tx;
    if (!t) return;
    const isInstallment = !!t.installmentTotal && t.installmentTotal > 1;
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir lançamento',
          message: isInstallment
            ? `Esta é a parcela ${t.installmentNumber}/${t.installmentTotal} de uma compra parcelada.`
            : 'Tem certeza que deseja excluir este lançamento?',
          confirmLabel: isInstallment ? 'Só esta parcela' : 'Excluir',
          extraLabel: isInstallment ? 'Todas as parcelas' : undefined,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === true) this.store.deleteTransaction(t.id);
        else if (result === 'extra') this.store.deleteTransaction(t.id, true);
        else return;
        this.ref.close(true);
      });
  }

  cancel(): void {
    this.ref.close(false);
  }
}
