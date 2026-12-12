import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ChartConfiguration } from 'chart.js/auto';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { InsightsService } from '../../core/services/insights.service';
import { InsightsResponse } from '../../core/models/insights.model';
import { PAYMENT_METHOD_LABEL } from '../../core/models/transaction.model';

const CATEGORY_COLORS = ['#1d1d1f', '#0071e3', '#34c759', '#ff9f0a', '#ff3b30', '#af52de', '#5ac8fa'];

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [CurrencyPipe, MatCardModule, MatIconModule, MatProgressBarModule, ChartComponent],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.scss',
})
export class AnalyticsComponent implements OnInit {
  readonly store = inject(FinanceStoreService);
  private readonly insightsService = inject(InsightsService);

  // Análise do módulo de IA (risco + despesas fora do padrão)
  readonly insights = signal<InsightsResponse | null>(null);
  readonly insightsLoading = signal(false);
  readonly insightsError = signal(false);

  readonly riskLabel: Record<string, string> = { BAIXO: 'Risco baixo', MEDIO: 'Risco médio', ALTO: 'Risco alto' };
  readonly riskColor: Record<string, string> = { BAIXO: '#34c759', MEDIO: '#ff9f0a', ALTO: '#ff3b30' };

  readonly overBudgetItems = computed(() =>
    this.store.budgets().filter((b) => b.currentSpent > b.limitValue)
  );

  readonly overviewChartData = computed<ChartConfiguration['data']>(() => ({
    labels: ['Receitas', 'Despesas'],
    datasets: [
      {
        label: 'Total (R$)',
        data: [this.store.totalIncome(), this.store.totalExpense()],
        backgroundColor: ['#34c759', '#1d1d1f'],
        borderRadius: 8,
        maxBarThickness: 64,
      },
    ],
  }));

  readonly overviewChartOptions: ChartConfiguration['options'] = {
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true } },
  };

  readonly expensesChartData = computed<ChartConfiguration['data']>(() => {
    const entries = this.store.expensesByCategory();
    return {
      labels: entries.map((e) => e.name),
      datasets: [
        {
          data: entries.map((e) => e.total),
          backgroundColor: entries.map((_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length]),
          borderColor: '#ffffff',
          borderWidth: 2,
        },
      ],
    };
  });

  readonly expensesChartOptions: ChartConfiguration['options'] = {
    plugins: { legend: { position: 'bottom' } },
  };

  // ---- Análises adicionais (calculadas no navegador, sem IA) ----

  private readonly monthNames = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  private monthKey(isoDate: string): number {
    const [y, m] = isoDate.split('-').map(Number);
    return y * 12 + (m - 1);
  }

  private monthLabel(key: number): string {
    return `${this.monthNames[key % 12]}/${String(Math.floor(key / 12)).slice(2)}`;
  }

  private readonly nowKey = this.store.currentYear * 12 + (this.store.currentMonth - 1);

  /** Receitas x despesas dos últimos 6 meses (só o que já aconteceu). */
  readonly monthlyChartData = computed<ChartConfiguration['data']>(() => {
    const keys = Array.from({ length: 6 }, (_, i) => this.nowKey - 5 + i);
    const income = new Map<number, number>();
    const expense = new Map<number, number>();
    for (const t of this.store.postedTransactions()) {
      const k = this.monthKey(t.date);
      const target = t.type === 'INCOME' ? income : expense;
      target.set(k, (target.get(k) ?? 0) + Number(t.value));
    }
    return {
      labels: keys.map((k) => this.monthLabel(k)),
      datasets: [
        { label: 'Receitas', data: keys.map((k) => income.get(k) ?? 0), backgroundColor: '#34c759', borderRadius: 6 },
        { label: 'Despesas', data: keys.map((k) => expense.get(k) ?? 0), backgroundColor: '#1d1d1f', borderRadius: 6 },
      ],
    };
  });

  readonly monthlyChartOptions: ChartConfiguration['options'] = {
    plugins: { legend: { position: 'bottom' } },
    scales: { y: { beginAtZero: true } },
  };

  /** Despesas já realizadas, por meio de pagamento. */
  readonly paymentChartData = computed<ChartConfiguration['data']>(() => {
    const map = new Map<string, number>();
    for (const t of this.store.postedTransactions()) {
      if (t.type !== 'EXPENSE') continue;
      const label = PAYMENT_METHOD_LABEL[t.paymentMethod ?? 'OTHER'];
      map.set(label, (map.get(label) ?? 0) + Number(t.value));
    }
    const entries = Array.from(map.entries());
    return {
      labels: entries.map(([name]) => name),
      datasets: [
        {
          data: entries.map(([, total]) => total),
          backgroundColor: entries.map((_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length]),
          borderColor: '#ffffff',
          borderWidth: 2,
        },
      ],
    };
  });

  readonly hasPaymentData = computed(() => this.store.postedTransactions().some((t) => t.type === 'EXPENSE'));

  /** Compromissos dos próximos 6 meses: parcelas já lançadas + recorrências ativas. */
  readonly commitmentsChartData = computed<ChartConfiguration['data']>(() => {
    const keys = Array.from({ length: 6 }, (_, i) => this.nowKey + 1 + i);
    const installments = new Map<number, number>();
    for (const t of this.store.upcomingTransactions()) {
      if (t.type !== 'EXPENSE') continue;
      const k = this.monthKey(t.date);
      installments.set(k, (installments.get(k) ?? 0) + Number(t.value));
    }

    const recurring = new Map<number, number>();
    for (const r of this.store.recurring()) {
      if (r.type !== 'EXPENSE') continue;
      const remaining = r.totalOccurrences == null ? 6 : r.totalOccurrences - r.generatedOccurrences;
      const firstKey = this.monthKey(r.nextDate);
      for (let i = 0; i < Math.min(remaining, 12); i++) {
        recurring.set(firstKey + i, (recurring.get(firstKey + i) ?? 0) + Number(r.value));
      }
    }

    return {
      labels: keys.map((k) => this.monthLabel(k)),
      datasets: [
        { label: 'Parcelas', data: keys.map((k) => installments.get(k) ?? 0), backgroundColor: '#0071e3', borderRadius: 6 },
        { label: 'Recorrentes', data: keys.map((k) => recurring.get(k) ?? 0), backgroundColor: '#ff9f0a', borderRadius: 6 },
      ],
    };
  });

  readonly commitmentsChartOptions: ChartConfiguration['options'] = {
    plugins: { legend: { position: 'bottom' } },
    scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
  };

  readonly hasCommitments = computed(() =>
    this.commitmentsChartData().datasets.some((d) => (d.data as number[]).some((v) => v > 0))
  );

  /** Despesas fixas (geradas por recorrência) x variáveis no mês atual. */
  readonly fixedVariableChartData = computed<ChartConfiguration['data']>(() => {
    let fixed = 0;
    let variable = 0;
    for (const t of this.store.postedTransactions()) {
      if (t.type !== 'EXPENSE' || this.monthKey(t.date) !== this.nowKey) continue;
      if (t.recurringId) fixed += Number(t.value);
      else variable += Number(t.value);
    }
    return {
      labels: ['Fixas (recorrentes)', 'Variáveis'],
      datasets: [{ data: [fixed, variable], backgroundColor: ['#ff9f0a', '#5ac8fa'], borderColor: '#ffffff', borderWidth: 2 }],
    };
  });

  readonly hasFixedVariable = computed(() =>
    (this.fixedVariableChartData().datasets[0].data as number[]).some((v) => v > 0)
  );

  /** Onde está o dinheiro: disponível, metas e investimentos. */
  readonly allocationChartData = computed<ChartConfiguration['data']>(() => {
    const goals = this.store.goals();
    const sum = (type: string) =>
      goals.filter((g) => g.type === type).reduce((acc, g) => acc + Number(g.savedValue), 0);
    return {
      labels: ['Disponível', 'Metas', 'Investimentos'],
      datasets: [
        {
          data: [Math.max(this.store.balance(), 0), sum('GOAL'), sum('INVESTMENT')],
          backgroundColor: ['#34c759', '#0071e3', '#af52de'],
          borderColor: '#ffffff',
          borderWidth: 2,
        },
      ],
    };
  });

  readonly hasAllocation = computed(() =>
    (this.allocationChartData().datasets[0].data as number[]).some((v) => v > 0)
  );

  /** Progresso (%) de cada meta com valor alvo. */
  readonly goalsChartData = computed<ChartConfiguration['data']>(() => {
    const goals = this.store.goals().filter((g) => g.targetValue && Number(g.targetValue) > 0);
    return {
      labels: goals.map((g) => g.name),
      datasets: [
        {
          label: '% da meta',
          data: goals.map((g) => Math.min(100, Math.round((Number(g.savedValue) / Number(g.targetValue)) * 100))),
          backgroundColor: '#34c759',
          borderRadius: 6,
        },
      ],
    };
  });

  readonly goalsChartOptions: ChartConfiguration['options'] = {
    indexAxis: 'y',
    plugins: { legend: { display: false } },
    scales: { x: { min: 0, max: 100 } },
  };

  readonly hasGoalsWithTarget = computed(() =>
    this.store.goals().some((g) => g.targetValue && Number(g.targetValue) > 0)
  );

  loadInsights(): void {
    this.insightsLoading.set(true);
    this.insightsError.set(false);
    this.insightsService.getInsights(this.store.currentMonth, this.store.currentYear).subscribe({
      next: (r) => {
        this.insights.set(r);
        this.insightsLoading.set(false);
      },
      error: () => {
        this.insightsError.set(true);
        this.insightsLoading.set(false);
      },
    });
  }

  ngOnInit(): void {
    this.loadInsights();
    if (this.store.categories().length === 0 && this.store.transactions().length === 0) {
      this.store.loadAll();
    }
  }

  budgetProgress(currentSpent: number, limitValue: number): number {
    if (limitValue <= 0) return 0;
    return Math.min(100, Math.round((currentSpent / limitValue) * 100));
  }
}
