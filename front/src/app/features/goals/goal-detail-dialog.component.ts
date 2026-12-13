import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { ChartConfiguration } from 'chart.js';
import { Goal, GoalMovement } from '../../core/models/goal.model';
import { GoalService } from '../../core/services/goal.service';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { brl, brl2, fmtDate } from '../analytics/insights.text';
import {
  MOVEMENT_LABEL,
  STATUS_LABEL,
  colorOf,
  fmtMonthYear,
  fmtMovementDate,
  goalLine,
  iconOf,
  isDone,
  movementSeries,
  progressPct,
  remaining,
  signed,
  soft,
  statusOf,
} from './goals.logic';
import { GoalForecast } from '../analytics/insights.calc';

export interface GoalDetailData {
  goal: Goal;
  today: string;
  forecast?: GoalForecast;
}

@Component({
  selector: 'app-goal-detail-dialog',
  standalone: true,
  imports: [MatIconModule, ChartComponent],
  templateUrl: './goal-detail-dialog.component.html',
  styleUrl: './goal-detail-dialog.component.scss',
})
export class GoalDetailDialogComponent implements OnInit {
  private readonly goalService = inject(GoalService);
  private readonly ref = inject(MatDialogRef<GoalDetailDialogComponent>);
  readonly data = inject<GoalDetailData>(MAT_DIALOG_DATA);

  readonly brl2 = brl2;
  readonly fmtDate = fmtDate;
  readonly fmtMovementDate = fmtMovementDate;
  readonly label = MOVEMENT_LABEL;
  readonly signed = signed;

  readonly goal = this.data.goal;
  readonly color = colorOf(this.goal);
  readonly icon = iconOf(this.goal);
  readonly bubbleBg = soft(this.color, 0.14);
  readonly status = STATUS_LABEL[statusOf(this.goal, this.data.today, this.data.forecast)];
  readonly line = goalLine(this.goal, this.data.today, this.data.forecast);
  readonly pct = progressPct(this.goal);
  readonly missing = remaining(this.goal);
  readonly done = isDone(this.goal);
  readonly deadlineText = this.goal.deadline ? fmtMonthYear(this.goal.deadline) : null;

  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly movements = signal<GoalMovement[]>([]);
  readonly latestFirst = computed(() => [...this.movements()].reverse());
  readonly series = computed(() => movementSeries(this.movements(), this.data.today));

  readonly chartData = computed<ChartConfiguration['data']>(() => {
    const s = this.series();
    return {
      labels: s.labels,
      datasets: [
        {
          type: 'bar',
          label: 'Guardado no mês',
          data: s.net,
          backgroundColor: soft(this.color, 0.35),
          borderRadius: 6,
          maxBarThickness: 36,
        },
        {
          type: 'line',
          label: 'Total acumulado',
          data: s.cumulative,
          borderColor: this.color,
          backgroundColor: this.color,
          pointRadius: 3,
          tension: 0.25,
          borderWidth: 2,
        },
      ],
    } as ChartConfiguration['data'];
  });

  readonly chartOptions: ChartConfiguration['options'] = {
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, font: { size: 12 } } },
      tooltip: {
        callbacks: { label: (c) => ` ${c.dataset.label}: ${brl2(Number(c.parsed.y))}` },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      y: { grid: { color: '#f0f0f3' }, border: { display: false }, ticks: { callback: (v) => brl(Number(v)), maxTicksLimit: 5, font: { size: 11 } } },
    },
  };

  ngOnInit(): void {
    this.goalService.movements(this.goal.id).subscribe({
      next: (m) => {
        this.movements.set(m);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }

  close(): void {
    this.ref.close();
  }
}
