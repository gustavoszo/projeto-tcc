import { Injectable, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { Category, CategoryRequest } from '../models/category.model';
import { Transaction, TransactionRequest } from '../models/transaction.model';
import { Budget, BudgetRequest } from '../models/budget.model';
import { Goal, GoalRequest, GoalUpdate } from '../models/goal.model';
import { RecurringTransaction } from '../models/recurring.model';
import { CategoryService } from './category.service';
import { TransactionService } from './transaction.service';
import { BudgetService } from './budget.service';
import { GoalService } from './goal.service';
import { RecurringService } from './recurring.service';

/**
 * Estado compartilhado das telas de Ledger e Analytics: evita buscar as
 * mesmas listas (categorias, transações, orçamentos) mais de uma vez e
 * mantém tudo reativo via signals.
 */
@Injectable({ providedIn: 'root' })
export class FinanceStoreService {
  private readonly categoryService = inject(CategoryService);
  private readonly transactionService = inject(TransactionService);
  private readonly budgetService = inject(BudgetService);
  private readonly goalService = inject(GoalService);
  private readonly recurringService = inject(RecurringService);

  readonly categories = signal<Category[]>([]);
  readonly transactions = signal<Transaction[]>([]);
  readonly budgets = signal<Budget[]>([]);
  readonly goals = signal<Goal[]>([]);
  readonly recurring = signal<RecurringTransaction[]>([]);
  readonly loading = signal(false);

  readonly categoryById = computed(() => {
    const map = new Map<number, Category>();
    for (const category of this.categories()) map.set(category.id, category);
    return map;
  });

  /** Data de hoje (yyyy-MM-dd, fuso local) — separa o que já aconteceu do que ainda vai vencer. */
  readonly today = new Date().toLocaleDateString('sv-SE');

  /** Mês escolhido (yyyy-MM), compartilhado entre Lançamentos e Análises. */
  readonly selectedMonth = signal(this.today.slice(0, 7));
  readonly selectedMonthNumber = computed(() => Number(this.selectedMonth().slice(5, 7)));
  readonly selectedYear = computed(() => Number(this.selectedMonth().slice(0, 4)));
  readonly isCurrentMonth = computed(() => this.selectedMonth() === this.today.slice(0, 7));
  readonly isPastMonth = computed(() => this.selectedMonth() < this.today.slice(0, 7));
  readonly isFutureMonth = computed(() => this.selectedMonth() > this.today.slice(0, 7));

  /**
   * Data de referência dos cálculos do mês escolhido: hoje no mês atual, o último
   * dia nos meses passados e o dia 1 nos futuros.
   */
  readonly refDate = computed(() => {
    const ym = this.selectedMonth();
    if (ym === this.today.slice(0, 7)) return this.today;
    if (ym > this.today.slice(0, 7)) return `${ym}-01`;
    const last = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();
    return `${ym}-${String(last).padStart(2, '0')}`;
  });

  /** Limites do seletor: do lançamento mais antigo à última parcela (sempre inclui o mês atual). */
  readonly monthBounds = computed(() => {
    const now = this.today.slice(0, 7);
    let min = now;
    let max = now;
    for (const t of this.transactions()) {
      const ym = t.date.slice(0, 7);
      if (ym < min) min = ym;
      if (ym > max) max = ym;
    }
    return { min, max };
  });

  /** Lançamentos que já valem para o saldo (parcelas futuras ficam de fora). */
  readonly postedTransactions = computed(() =>
    this.transactions().filter((t) => t.date <= this.today)
  );

  /** Parcelas e lançamentos com data futura (compromissos assumidos). */
  readonly upcomingTransactions = computed(() =>
    this.transactions().filter((t) => t.date > this.today)
  );

  readonly totalIncome = computed(() =>
    this.postedTransactions()
      .filter((t) => t.type === 'INCOME')
      .reduce((sum, t) => sum + Number(t.value), 0)
  );

  readonly totalExpense = computed(() =>
    this.postedTransactions()
      .filter((t) => t.type === 'EXPENSE')
      .reduce((sum, t) => sum + Number(t.value), 0)
  );

  /** Total guardado em metas e investimentos (já abatido do saldo). */
  readonly totalSaved = computed(() =>
    this.goals().reduce((sum, g) => sum + Number(g.savedValue), 0)
  );

  /** Saldo disponível = receitas - despesas - valor guardado em metas/investimentos. */
  readonly balance = computed(() => this.totalIncome() - this.totalExpense() - this.totalSaved());

  readonly expensesByCategory = computed(() => {
    const map = new Map<string, number>();
    const categories = this.categoryById();

    for (const t of this.postedTransactions()) {
      if (t.type !== 'EXPENSE') continue;
      const name = categories.get(t.categoryId)?.name ?? 'Sem categoria';
      map.set(name, (map.get(name) ?? 0) + Number(t.value));
    }

    return Array.from(map.entries()).map(([name, total]) => ({ name, total }));
  });

  readonly sortedTransactions = computed(() =>
    [...this.transactions()].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.id - a.id
    )
  );

  loadAll(): void {
    this.loading.set(true);
    forkJoin({
      categories: this.categoryService.findVisible(),
      transactions: this.transactionService.findAll(),
      budgets: this.budgetService.findByPeriod(this.selectedMonthNumber(), this.selectedYear()),
      goals: this.goalService.findAll(),
      recurring: this.recurringService.findActive(),
    }).subscribe({
      next: ({ categories, transactions, budgets, goals, recurring }) => {
        this.categories.set(categories);
        this.transactions.set(transactions);
        this.budgets.set(budgets);
        this.goals.set(goals);
        this.recurring.set(recurring);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  refreshTransactions(): void {
    this.transactionService.findAll().subscribe((transactions) => this.transactions.set(transactions));
  }

  /** Troca o mês escolhido e recarrega os orçamentos desse mês. */
  selectMonth(ym: string): void {
    if (ym === this.selectedMonth()) return;
    this.selectedMonth.set(ym);
    this.refreshBudgets();
  }

  refreshBudgets(): void {
    this.budgetService
      .findByPeriod(this.selectedMonthNumber(), this.selectedYear())
      .subscribe((budgets) => this.budgets.set(budgets));
  }

  refreshGoals(): void {
    this.goalService.findAll().subscribe((goals) => this.goals.set(goals));
  }

  refreshRecurring(): void {
    this.recurringService.findActive().subscribe((recurring) => this.recurring.set(recurring));
  }

  refreshCategories(): void {
    this.categoryService.findVisible().subscribe((categories) => this.categories.set(categories));
  }

  createTransaction(dto: TransactionRequest, onSuccess: () => void): void {
    this.transactionService.create(dto).subscribe(() => {
      this.refreshTransactions();
      this.refreshBudgets();
      if (dto.recurring) this.refreshRecurring();
      onSuccess();
    });
  }

  updateTransaction(id: number, dto: TransactionRequest, onSuccess: () => void): void {
    this.transactionService.update(id, dto).subscribe(() => {
      this.refreshTransactions();
      this.refreshBudgets();
      onSuccess();
    });
  }

  deleteTransaction(id: number, allInstallments = false): void {
    this.transactionService.delete(id, allInstallments).subscribe(() => {
      this.refreshTransactions();
      this.refreshBudgets();
    });
  }

  createCategory(dto: CategoryRequest, onSuccess: () => void): void {
    this.categoryService.create(dto).subscribe(() => {
      this.refreshCategories();
      onSuccess();
    });
  }

  deleteCategory(id: number): void {
    this.categoryService.delete(id).subscribe(() => this.refreshCategories());
  }

  createBudget(dto: BudgetRequest, onSuccess: () => void): void {
    this.budgetService.create(dto).subscribe(() => {
      this.refreshBudgets();
      onSuccess();
    });
  }

  updateBudget(id: number, limitValue: number, onSuccess: () => void): void {
    this.budgetService.update(id, limitValue).subscribe(() => {
      this.refreshBudgets();
      onSuccess();
    });
  }

  deleteBudget(id: number): void {
    this.budgetService.delete(id).subscribe(() => this.refreshBudgets());
  }

  cancelRecurring(id: number): void {
    this.recurringService.cancel(id).subscribe(() => this.refreshRecurring());
  }

  createGoal(dto: GoalRequest, onSuccess: () => void): void {
    this.goalService.create(dto).subscribe(() => {
      this.refreshGoals();
      onSuccess();
    });
  }

  updateGoal(id: number, dto: GoalUpdate, onSuccess: () => void): void {
    this.goalService.update(id, dto).subscribe(() => {
      this.refreshGoals();
      onSuccess();
    });
  }

  depositGoal(id: number, amount: number, onSuccess: () => void): void {
    this.goalService.deposit(id, amount).subscribe(() => {
      this.refreshGoals();
      onSuccess();
    });
  }

  withdrawGoal(id: number, amount: number, onSuccess: () => void): void {
    this.goalService.withdraw(id, amount).subscribe(() => {
      this.refreshGoals();
      onSuccess();
    });
  }

  deleteGoal(id: number): void {
    this.goalService.delete(id).subscribe(() => this.refreshGoals());
  }
}
