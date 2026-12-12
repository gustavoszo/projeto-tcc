import { Component, inject } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { FinanceStoreService } from '../../../../core/services/finance-store.service';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { PAYMENT_METHOD_LABEL, Transaction } from '../../../../core/models/transaction.model';
import { TransactionEditDialogComponent } from '../transaction-edit-dialog/transaction-edit-dialog.component';

@Component({
  selector: 'app-transaction-history-dialog',
  standalone: true,
  imports: [CurrencyPipe, DatePipe, MatDialogModule, MatIconModule, MatButtonModule],
  templateUrl: './transaction-history-dialog.component.html',
  styleUrl: './transaction-history-dialog.component.scss',
})
export class TransactionHistoryDialogComponent {
  private readonly dialog = inject(MatDialog);
  private readonly dialogRef = inject(MatDialogRef<TransactionHistoryDialogComponent>);
  readonly store = inject(FinanceStoreService);

  categoryName(categoryId: number): string {
    return this.store.categoryById().get(categoryId)?.name ?? 'Sem categoria';
  }

  edit(transaction: Transaction): void {
    this.dialog.open(TransactionEditDialogComponent, {
      data: transaction,
      width: '440px',
      maxWidth: '95vw',
    });
  }

  meta(t: Transaction): string {
    const parts = [this.categoryName(t.categoryId)];
    if (t.paymentMethod) parts.push(PAYMENT_METHOD_LABEL[t.paymentMethod]);
    if (t.installmentTotal && t.installmentTotal > 1) {
      parts.push(`parcela ${t.installmentNumber}/${t.installmentTotal}`);
    }
    if (t.recurringId) parts.push('recorrente');
    return parts.join(' · ');
  }

  isFuture(t: Transaction): boolean {
    return t.date > this.store.today;
  }

  remove(t: Transaction): void {
    const isInstallment = !!t.installmentTotal && t.installmentTotal > 1;
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir transação',
          message: isInstallment
            ? `Esta é a parcela ${t.installmentNumber}/${t.installmentTotal} de uma compra parcelada.`
            : 'Tem certeza que deseja excluir esta transação?',
          confirmLabel: isInstallment ? 'Só esta parcela' : 'Excluir',
          extraLabel: isInstallment ? 'Todas as parcelas' : undefined,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === true) this.store.deleteTransaction(t.id);
        else if (result === 'extra') this.store.deleteTransaction(t.id, true);
      });
  }

  close(): void {
    this.dialogRef.close();
  }
}
