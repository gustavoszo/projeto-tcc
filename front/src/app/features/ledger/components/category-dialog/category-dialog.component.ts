import { Component, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatDialog } from '@angular/material/dialog';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';
import {
  ConfirmDialogComponent,
} from '../../../../shared/components/confirm-dialog/confirm-dialog.component';

@Component({
  selector: 'app-category-dialog',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatListModule,
  ],
  templateUrl: './category-dialog.component.html',
  styleUrl: './category-dialog.component.scss',
})
export class CategoryDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef = inject(MatDialogRef<CategoryDialogComponent>);
  readonly store = inject(FinanceStoreService);

  readonly customCategories = computed(() =>
    this.store.categories().filter((c) => !c.isDefault)
  );

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    type: ['EXPENSE' as 'EXPENSE' | 'INCOME', Validators.required],
  });

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.store.createCategory(this.form.getRawValue(), () => this.form.reset({ type: 'EXPENSE', name: '' }));
  }

  remove(id: number): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir categoria',
          message: 'Tem certeza que deseja excluir esta categoria?',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.store.deleteCategory(id);
      });
  }

  close(): void {
    this.dialogRef.close();
  }
}
