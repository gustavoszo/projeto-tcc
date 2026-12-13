import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { Goal } from '../../core/models/goal.model';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { NotificationService } from '../../core/services/notification.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { CountUpDirective } from '../analytics/count-up.directive';
import { GoalForecast, forecastBalance, goalForecast } from '../analytics/insights.calc';
import { brl, brl2 } from '../analytics/insights.text';
import { GoalDetailDialogComponent } from './goal-detail-dialog.component';
import { GoalFormDialogComponent } from './goal-form-dialog.component';
import { GoalMoveDialogComponent } from './goal-move-dialog.component';
import {
  STATUS_LABEL,
  colorOf,
  goalLine,
  iconOf,
  overallProgress,
  progressPct,
  soft,
  statusOf,
  totalPerMonth,
} from './goals.logic';

type TabKey = 'metas' | 'investimentos';

@Component({
  selector: 'app-goals',
  standalone: true,
  imports: [MatIconModule, MatMenuModule, CountUpDirective],
  templateUrl: './goals.component.html',
  styleUrl: './goals.component.scss',
})
export class GoalsComponent implements OnInit {
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotificationService);
  readonly store = inject(FinanceStoreService);

  readonly brl = brl;
  readonly brl2 = brl2;
  readonly quick = [50, 100, 500];
  readonly tab = signal<TabKey>('metas');

  readonly goals = computed(() => this.store.goals().filter((g) => g.type === 'GOAL'));
  readonly investments = computed(() => this.store.goals().filter((g) => g.type === 'INVESTMENT'));
  readonly shown = computed(() => (this.tab() === 'metas' ? this.goals() : this.investments()));

  // ---- Resumo do topo ----
  readonly progress = computed(() => overallProgress(this.goals()));
  readonly monthly = computed(() => totalPerMonth(this.goals(), this.store.today));
  readonly monthlyCount = computed(
    () => this.goals().filter((g) => g.deadline && g.targetValue && Number(g.savedValue) < Number(g.targetValue)).length
  );
  readonly ringLength = 2 * Math.PI * 36;
  readonly ringOffset = computed(() => this.ringLength * (1 - Math.min(100, this.progress().pct) / 100));

  // ---- Previsões (reaproveitam os cálculos da tela de Análises) ----
  private readonly sim = computed(() =>
    goalForecast({ goals: this.store.goals(), transactions: this.store.transactions(), today: this.store.today })
  );
  private readonly forecast = computed(() =>
    forecastBalance({
      transactions: this.store.transactions(),
      recurring: this.store.recurring(),
      balance: this.store.balance(),
      today: this.store.today,
    })
  );

  /** Tudo o que o cartão mostra, já calculado. */
  readonly cards = computed(() => {
    const today = this.store.today;
    const byName = new Map(this.sim().goals.map((x) => [x.name, x]));
    return this.shown().map((g) => {
      const f = byName.get(g.name);
      const status = statusOf(g, today, f);
      return {
        goal: g,
        icon: iconOf(g),
        color: colorOf(g),
        bubbleBg: soft(colorOf(g), 0.14),
        pct: progressPct(g),
        status: STATUS_LABEL[status],
        line: goalLine(g, today, f),
        forecast: f,
      };
    });
  });

  ngOnInit(): void {
    this.store.loadAll();
  }

  select(t: TabKey): void {
    this.tab.set(t);
  }

  create(): void {
    this.dialog.open(GoalFormDialogComponent, {
      data: { type: this.tab() === 'investimentos' ? 'INVESTMENT' : 'GOAL' },
      autoFocus: 'first-tabbable',
    });
  }

  edit(goal: Goal): void {
    this.dialog.open(GoalFormDialogComponent, { data: { goal }, autoFocus: 'first-tabbable' });
  }

  details(card: { goal: Goal; forecast?: GoalForecast }): void {
    this.dialog.open(GoalDetailDialogComponent, {
      data: { goal: card.goal, today: this.store.today, forecast: card.forecast },
      autoFocus: false,
    });
  }

  move(goal: Goal, mode: 'deposit' | 'withdraw', amount: number | null): void {
    this.dialog
      .open<GoalMoveDialogComponent, unknown, number>(GoalMoveDialogComponent, {
        data: {
          goal,
          mode,
          amount,
          balance: this.store.balance(),
          forecast: this.forecast(),
          today: this.store.today,
        },
        autoFocus: amount == null ? 'first-tabbable' : 'dialog',
      })
      .afterClosed()
      .subscribe((value) => {
        if (!value) return;
        const done = () =>
          this.notify.success(
            mode === 'deposit' ? `${brl2(value)} guardados em ${goal.name}` : `${brl2(value)} resgatados de ${goal.name}`
          );
        if (mode === 'deposit') this.store.depositGoal(goal.id, value, done);
        else this.store.withdrawGoal(goal.id, value, done);
      });
  }

  remove(goal: Goal): void {
    const what = goal.type === 'GOAL' ? 'meta' : 'investimento';
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Excluir ${what}`,
          message: `Excluir "${goal.name}"? Os ${brl2(Number(goal.savedValue))} guardados voltam para o seu saldo.`,
          confirmLabel: 'Excluir',
        },
      })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) this.store.deleteGoal(goal.id);
      });
  }
}
