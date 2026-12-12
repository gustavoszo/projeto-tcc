import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';

@Component({
  selector: 'app-budget-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
  ],
  templateUrl: './budget-dialog.component.html',
})
export class BudgetDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialogRef = inject(MatDialogRef<BudgetDialogComponent>);
  readonly store = inject(FinanceStoreService);

  readonly expenseCategories = this.store.categories;

  readonly form = this.fb.nonNullable.group({
    categoryId: [null as number | null, Validators.required],
    limitValue: [null as number | null, [Validators.required, Validators.min(0.01)]],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { categoryId, limitValue } = this.form.getRawValue();

    this.store.createBudget(
      {
        categoryId: categoryId!,
        limitValue: limitValue!,
        month: this.store.currentMonth,
        year: this.store.currentYear,
      },
      () => this.dialogRef.close()
    );
  }

  close(): void {
    this.dialogRef.close();
  }
}
