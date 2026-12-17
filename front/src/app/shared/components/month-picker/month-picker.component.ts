import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FinanceStoreService } from '../../../core/services/finance-store.service';
import { monthLabel, shiftMonth } from '../../../features/ledger/ledger.logic';

/** Seletor de mês compartilhado: o mês escolhido vale para Lançamentos e Análises. */
@Component({
  selector: 'app-month-picker',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './month-picker.component.html',
  styleUrl: './month-picker.component.scss',
})
export class MonthPickerComponent {
  private readonly store = inject(FinanceStoreService);

  readonly month = this.store.selectedMonth;
  readonly label = computed(() => monthLabel(this.month()));
  readonly canPrev = computed(() => this.month() > this.store.monthBounds().min);
  readonly canNext = computed(() => this.month() < this.store.monthBounds().max);
  readonly isCurrentMonth = this.store.isCurrentMonth;

  prev(): void {
    if (this.canPrev()) this.store.selectMonth(shiftMonth(this.month(), -1));
  }
  next(): void {
    if (this.canNext()) this.store.selectMonth(shiftMonth(this.month(), 1));
  }
  today(): void {
    this.store.selectMonth(this.store.today.slice(0, 7));
  }
}
