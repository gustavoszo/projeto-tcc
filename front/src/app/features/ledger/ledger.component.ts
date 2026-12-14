import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { Budget } from '../../core/models/budget.model';
import { RecurringTransaction } from '../../core/models/recurring.model';
import { PAYMENT_METHOD_LABEL, Transaction, TransactionType } from '../../core/models/transaction.model';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { CountUpDirective } from '../analytics/count-up.directive';
import { BudgetPace, budgetPace } from '../analytics/insights.calc';
import { Tone, brl, brl2, fmtDate, paceStatus } from '../analytics/insights.text';
import { soft } from '../goals/goals.logic';
import { BudgetDialogComponent } from './components/budget-dialog/budget-dialog.component';
import { CategoryDialogComponent } from './components/category-dialog/category-dialog.component';
import { TransactionDialogComponent } from './components/transaction-dialog/transaction-dialog.component';
import {
  categoryColor,
  categoryIcon,
  dailyBars,
  groupByDay,
  monthLabel,
  shiftMonth,
  sumOf,
} from './ledger.logic';

type KindFilter = 'ALL' | TransactionType;

@Component({
  selector: 'app-ledger',
  standalone: true,
  imports: [DecimalPipe, NgTemplateOutlet, MatIconModule, MatMenuModule, CountUpDirective],
  templateUrl: './ledger.component.html',
  styleUrl: './ledger.component.scss',
})
export class LedgerComponent implements OnInit {
  private readonly dialog = inject(MatDialog);
  readonly store = inject(FinanceStoreService);

  readonly brl = brl;
  readonly brl2 = brl2;
  readonly fmtDate = fmtDate;
  readonly monthLabel = monthLabel;
  readonly paymentLabel = PAYMENT_METHOD_LABEL;
  readonly soft = soft;

  readonly month = signal(this.store.today.slice(0, 7));
  readonly kind = signal<KindFilter>('ALL');
  readonly categoryId = signal<number | null>(null);
  readonly query = signal('');

  // ---- Limites do seletor de mês: do lançamento mais antigo à última parcela ----
  readonly bounds = computed(() => {
    const now = this.store.today.slice(0, 7);
    let min = now;
    let max = now;
    for (const t of this.store.transactions()) {
      const ym = t.date.slice(0, 7);
      if (ym < min) min = ym;
      if (ym > max) max = ym;
    }
    return { min, max };
  });
  readonly canPrev = computed(() => this.month() > this.bounds().min);
  readonly canNext = computed(() => this.month() < this.bounds().max);
  readonly isCurrentMonth = computed(() => this.month() === this.store.today.slice(0, 7));

  // ---- Lançamentos do mês escolhido ----
  readonly monthTx = computed(() => this.store.transactions().filter((t) => t.date.startsWith(this.month())));
  private readonly posted = computed(() => this.monthTx().filter((t) => t.date <= this.store.today));
  private readonly upcoming = computed(() => this.monthTx().filter((t) => t.date > this.store.today));

  // ---- Resumo (4 números) ----
  readonly incomeList = computed(() => this.posted().filter((t) => t.type === 'INCOME'));
  readonly income = computed(() => sumOf(this.incomeList()));
  readonly expense = computed(() => sumOf(this.posted().filter((t) => t.type === 'EXPENSE')));
  readonly upcomingExpense = computed(() => sumOf(this.upcoming().filter((t) => t.type === 'EXPENSE')));
  readonly leftover = computed(() => this.income() - this.expense());
  readonly bars = computed(() =>
    dailyBars(
      this.monthTx().filter((t) => t.type === 'EXPENSE'),
      this.month(),
      this.store.today
    )
  );
  readonly hasBars = computed(() => this.bars().some((b) => b.value > 0));

  // ---- Lista com filtros ----
  private readonly filtered = computed(() => {
    const kind = this.kind();
    const cat = this.categoryId();
    const q = this.query().trim().toLowerCase();
    const cats = this.store.categoryById();
    return this.monthTx().filter((t) => {
      if (kind !== 'ALL' && t.type !== kind) return false;
      if (cat != null && t.categoryId !== cat) return false;
      if (q) {
        const hay = `${t.description} ${cats.get(t.categoryId)?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });
  readonly upcomingList = computed(() =>
    this.filtered()
      .filter((t) => t.date > this.store.today)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  );
  readonly upcomingTotal = computed(() =>
    this.upcomingList().reduce((s, t) => s + (t.type === 'INCOME' ? Number(t.value) : -Number(t.value)), 0) * -1
  );
  readonly groups = computed(() =>
    groupByDay(
      this.filtered().filter((t) => t.date <= this.store.today),
      this.store.today
    )
  );
  readonly isEmpty = computed(() => this.upcomingList().length === 0 && this.groups().length === 0);
  readonly hasFilter = computed(() => this.kind() !== 'ALL' || this.categoryId() != null || this.query().trim() !== '');

  // ---- Orçamentos (só existem para o mês atual) ----
  readonly paces = computed<BudgetPace[]>(() =>
    budgetPace({ budgets: this.store.budgets(), transactions: this.store.transactions(), today: this.store.today })
  );
  readonly dayFraction = computed(() => {
    const [y, m, d] = this.store.today.split('-').map(Number);
    return d / new Date(y, m, 0).getDate();
  });

  // ---- Recorrentes ----
  readonly recurringMonthly = computed(() =>
    this.store
      .recurring()
      .filter((r) => r.type === 'EXPENSE')
      .reduce((s, r) => s + Number(r.value), 0)
  );

  ngOnInit(): void {
    this.store.loadAll();
  }

  // ---------- Mês ----------
  prevMonth(): void {
    if (this.canPrev()) this.month.set(shiftMonth(this.month(), -1));
  }
  nextMonth(): void {
    if (this.canNext()) this.month.set(shiftMonth(this.month(), 1));
  }
  goToday(): void {
    this.month.set(this.store.today.slice(0, 7));
  }

  // ---------- Filtros ----------
  setKind(k: KindFilter): void {
    this.kind.set(k);
    this.categoryId.set(null);
  }
  onCategory(value: string): void {
    this.categoryId.set(value ? Number(value) : null);
  }
  onSearch(value: string): void {
    this.query.set(value);
  }
  clearFilters(): void {
    this.kind.set('ALL');
    this.categoryId.set(null);
    this.query.set('');
  }

  /** Categorias oferecidas no filtro: as do tipo escolhido ou todas. */
  readonly filterCategories = computed(() =>
    this.store.categories().filter((c) => this.kind() === 'ALL' || c.type === this.kind())
  );

  // ---------- Aparência de cada linha ----------
  icon(t: Transaction): string {
    return categoryIcon(this.store.categoryById().get(t.categoryId));
  }
  color(t: Transaction): string {
    return t.type === 'INCOME' ? '#248a3d' : categoryColor(this.store.categoryById().get(t.categoryId));
  }
  categoryName(t: Transaction): string {
    return this.store.categoryById().get(t.categoryId)?.name ?? 'Sem categoria';
  }
  meta(t: Transaction): string {
    const parts = [this.categoryName(t)];
    if (t.paymentMethod) parts.push(this.paymentLabel[t.paymentMethod]);
    return parts.join(' · ');
  }
  isInstallment(t: Transaction): boolean {
    return !!t.installmentTotal && t.installmentTotal > 1;
  }
  isFuture(t: Transaction): boolean {
    return t.date > this.store.today;
  }
  futureDay(t: Transaction): string {
    return `${t.date.slice(8, 10)}/${t.date.slice(5, 7)}`;
  }

  // ---------- Ações ----------
  newTransaction(): void {
    this.dialog.open(TransactionDialogComponent, { data: {}, width: '500px', maxWidth: '95vw' });
  }

  /** Parcelas futuras não podem ser editadas (a API não aceita data futura): só excluir. */
  edit(t: Transaction): void {
    if (this.isFuture(t)) return;
    this.dialog.open(TransactionDialogComponent, { data: { transaction: t }, width: '500px', maxWidth: '95vw' });
  }

  remove(t: Transaction): void {
    const installment = this.isInstallment(t);
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir lançamento',
          message: installment
            ? `Esta é a parcela ${t.installmentNumber}/${t.installmentTotal} de uma compra parcelada.`
            : `Tem certeza que deseja excluir "${t.description}"?`,
          confirmLabel: installment ? 'Só esta parcela' : 'Excluir',
          extraLabel: installment ? 'Todas as parcelas' : undefined,
        },
      })
      .afterClosed()
      .subscribe((result) => {
        if (result === true) this.store.deleteTransaction(t.id);
        else if (result === 'extra') this.store.deleteTransaction(t.id, true);
      });
  }

  // ---------- Orçamentos ----------
  tone(p: BudgetPace): Tone {
    return paceStatus(p).tone;
  }
  paceLabel(p: BudgetPace): string {
    return paceStatus(p).label;
  }
  budgetFill(p: BudgetPace): number {
    return Math.min(100, p.pctSpent);
  }
  budgetLine(p: BudgetPace): string {
    if (p.status === 'estourado') return `Passou ${brl(p.spent - p.limit)} do limite.`;
    if (p.status === 'ok') return `Previsão de fechar em ${brl(p.projected)}.`;
    if (p.overrunDay) return `Previsão de passar do limite por volta do dia ${p.overrunDay}.`;
    return `Previsão de fechar em ${brl(p.projected)}.`;
  }

  openNewBudget(): void {
    this.dialog.open(BudgetDialogComponent, { width: '480px', maxWidth: '95vw', autoFocus: 'first-tabbable' });
  }

  editBudget(id: number): void {
    const budget = this.store.budgets().find((b) => b.id === id);
    if (!budget) return;
    this.dialog.open(BudgetDialogComponent, {
      data: { budget },
      width: '480px',
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
    });
  }

  removeBudget(id: number, name: string): void {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: 'Excluir orçamento',
          message: `Tem certeza que deseja excluir o orçamento de "${name}"?`,
          confirmLabel: 'Excluir',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.store.deleteBudget(id);
      });
  }

  // ---------- Recorrentes ----------
  recurrenceLabel(r: RecurringTransaction): string {
    return r.totalOccurrences == null ? 'sem fim' : `${r.generatedOccurrences} de ${r.totalOccurrences}`;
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

  openCategories(): void {
    this.dialog.open(CategoryDialogComponent, { width: '440px', maxWidth: '95vw' });
  }

  trackBudget(_: number, b: BudgetPace): number {
    return b.budgetId;
  }
}
