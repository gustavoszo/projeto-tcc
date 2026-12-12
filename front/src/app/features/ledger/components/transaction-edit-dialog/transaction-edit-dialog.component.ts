import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABEL,
  PaymentMethod,
  Transaction,
} from '../../../../core/models/transaction.model';

@Component({
  selector: 'app-transaction-edit-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  templateUrl: './transaction-edit-dialog.component.html',
})
export class TransactionEditDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<TransactionEditDialogComponent>);
  readonly data = inject<Transaction>(MAT_DIALOG_DATA);
  readonly store = inject(FinanceStoreService);

  // A API rejeita datas futuras (@PastOrPresent), então limitamos o campo a hoje.
  readonly today = new Date().toLocaleDateString('sv-SE'); // yyyy-MM-dd no fuso local

  readonly paymentMethods = PAYMENT_METHODS;
  readonly paymentLabel = PAYMENT_METHOD_LABEL;

  readonly form = this.fb.nonNullable.group({
    categoryId: [this.data.categoryId as number | null, Validators.required],
    description: [this.data.description, [Validators.required, Validators.maxLength(120)]],
    value: [Number(this.data.value) as number | null, [Validators.required, Validators.min(0.01)]],
    date: [this.data.date, Validators.required],
    paymentMethod: [(this.data.paymentMethod ?? 'OTHER') as PaymentMethod, Validators.required],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { categoryId, description, value, date, paymentMethod } = this.form.getRawValue();

    // O type não é enviado: a API deriva da categoria escolhida.
    this.store.updateTransaction(
      this.data.id,
      { categoryId: categoryId!, description, value: value!, date, paymentMethod },
      () => this.dialogRef.close(true)
    );
  }

  close(): void {
    this.dialogRef.close(false);
  }
}
