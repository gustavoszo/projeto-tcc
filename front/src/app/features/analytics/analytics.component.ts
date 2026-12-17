import { AfterViewInit, Component, ElementRef, OnInit, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { Router } from '@angular/router';
import { Chart, ChartConfiguration, ChartType, Plugin } from 'chart.js/auto';
import { ChartComponent } from '../../shared/components/chart/chart.component';
import { MonthPickerComponent } from '../../shared/components/month-picker/month-picker.component';
import { FinanceStoreService } from '../../core/services/finance-store.service';
import { InsightsService } from '../../core/services/insights.service';
import { InsightsResponse } from '../../core/models/insights.model';
import { CountUpDirective } from './count-up.directive';
import {
  BudgetPace,
  BudgetSuggestion,
  budgetPace,
  detectRepeated,
  forecastBalance,
  goalForecast,
  healthIndex,
  monthVariance,
  robustAnomalies,
  spendingPatterns,
  suggestBudgets,
  toDate,
  toIso,
} from './insights.calc';
import {
  AttentionAlert,
  Tone,
  allocationAnswer,
  anomalyAnswer,
  brl,
  brl2,
  buildAlerts,
  categoryAnswer,
  chanceTone,
  commitmentAnswer,
  fixedAnswer,
  fmtDate,
  fmtDay,
  forecastAnswer,
  goalsAnswer,
  healthAnswer,
  healthStatus,
  monthsLabel,
  paceAnswer,
  paceDetail,
  paceStatus,
  repeatedAnswer,
  riskHint,
  ruleAnswer,
  salaryAnswer,
  suggestionAnswer,
  suggestionFoot,
  summarizePace,
  varianceAnswer,
  varianceFoot,
  weekdayAnswer,
  weekdayFoot,
} from './insights.text';

declare module 'chart.js' {
  interface PluginOptionsByType<TType extends ChartType> {
    valueLabels?: { on?: boolean; fmt?: (v: number, i: number) => string; only?: number } | undefined;
    _t?: TType;
  }
}

/** Escreve o valor na ponta das barras (substitui o eixo, que fica escondido). */
const valueLabels: Plugin = {
  id: 'valueLabels',
  afterDatasetsDraw(chart, _args, opts: { on?: boolean; fmt?: (v: number, i: number) => string; only?: number }) {
    if (!opts?.on) return;
    const { ctx } = chart;
    ctx.save();
    ctx.font = '600 11px Roboto, sans-serif';
    ctx.fillStyle = '#6e6e73';
    chart.data.datasets.forEach((ds, di) => {
      if (opts.only !== undefined && opts.only !== di) return;
      chart.getDatasetMeta(di).data.forEach((bar, i) => {
        const raw = ds.data[i] as number | [number, number] | null;
        if (raw == null) return;
        const v = Array.isArray(raw) ? raw[1] - raw[0] : raw;
        const txt = opts.fmt ? opts.fmt(v, i) : brl(v);
        const b = bar as unknown as { x: number; y: number; base: number };
        if (chart.options.indexAxis === 'y') {
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, b.x + 6, b.y);
        } else {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          const top = Array.isArray(raw) ? Math.min(b.y, b.base) : b.y;
          ctx.fillText(txt, b.x, top - 4);
        }
      });
    });
    ctx.restore();
  },
};
Chart.register(valueLabels);

const C = {
  text: '#1d1d1f',
  muted: '#6e6e73',
  faint: '#aeaeb2',
  grid: '#f0f0f3',
  primary: '#0071e3',
  primarySoft: 'rgba(0,113,227,0.12)',
  good: '#248a3d',
  warn: '#c25e00',
  bad: '#d70015',
  neutral: '#d1d1d6',
};

const TONE_COLOR: Record<Tone, string> = { good: C.good, warn: C.warn, bad: C.bad, neutral: C.muted };

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

type TabKey = 'mes' | 'futuro' | 'habitos' | 'planejar';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [ChartComponent, CountUpDirective, MonthPickerComponent],
  templateUrl: './analytics.component.html',
  styleUrl: './analytics.component.scss',
})
export class AnalyticsComponent implements OnInit, AfterViewInit {
  readonly store = inject(FinanceStoreService);
  private readonly insightsService = inject(InsightsService);
  private readonly router = inject(Router);

  @ViewChild('tabsNav') private tabsNav?: ElementRef<HTMLElement>;

  readonly tabs: { key: TabKey; label: string }[] = [
    { key: 'mes', label: 'Este mês' },
    { key: 'futuro', label: 'Futuro' },
    { key: 'habitos', label: 'Hábitos' },
    { key: 'planejar', label: 'Planejar' },
  ];
  readonly tab = signal<TabKey>('mes');

  setTab(t: TabKey): void {
    this.tab.set(t);
  }

  goto(t: TabKey): void {
    this.tab.set(t);
    this.tabsNav?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Anel do índice: começa vazio e enche depois do primeiro desenho
  readonly ringReady = signal(false);
  readonly ringLength = 2 * Math.PI * 36;

  ngAfterViewInit(): void {
    setTimeout(() => this.ringReady.set(true), 60);
  }

  // ---- Resumo do mês (único texto gerado por IA) ----
  readonly insights = signal<InsightsResponse | null>(null);
  readonly insightsLoading = signal(false);
  readonly insightsError = signal(false);

  readonly riskText: Record<string, string> = {
    BAIXO: 'Risco do mês: baixo',
    MEDIO: 'Risco do mês: médio',
    ALTO: 'Risco do mês: alto',
  };
  readonly riskTone: Record<string, Tone> = { BAIXO: 'good', MEDIO: 'warn', ALTO: 'bad' };

  readonly riskTitle = computed(() => {
    const r = this.insights();
    if (!r) return '';
    const c = r.contexto;
    const pct = c && c.receitasDoMes > 0 ? (c.despesasDoMes / c.receitasDoMes) * 100 : null;
    return riskHint(r.analise.risco, pct);
  });

  loadInsights(): void {
    this.insightsLoading.set(true);
    this.insightsError.set(false);
    this.insightsSub?.unsubscribe();
    this.insightsSub = this.insightsService.getInsights(this.store.selectedMonthNumber(), this.store.selectedYear()).subscribe({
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

  private insightsSub?: Subscription;

  constructor() {
    // Ao trocar de mês (aqui ou em Lançamentos) o resumo da IA é pedido de novo; meses futuros não têm o que resumir.
    effect(() => {
      const ym = this.store.selectedMonth();
      untracked(() => {
        this.insights.set(null);
        if (ym > this.store.today.slice(0, 7)) {
          this.insightsSub?.unsubscribe();
          this.insightsLoading.set(false);
          return;
        }
        this.loadInsights();
      });
    });
  }

  ngOnInit(): void {
    if (this.store.categories().length === 0 && this.store.transactions().length === 0) {
      this.store.loadAll();
    }
  }

  // ---- Cabeçalho ----
  readonly updatedLabel = computed(() =>
    this.store.isCurrentMonth()
      ? `Atualizado hoje, ${Number(this.store.today.slice(8, 10))} de ${MONTH_NAMES[Number(this.store.today.slice(5, 7)) - 1]}`
      : `Mês fechado em ${fmtDate(this.store.refDate())}`
  );

  /** Mês real de hoje (base das projeções) e mês escolhido no seletor (base das análises do mês). */
  private readonly nowKey = Number(this.store.today.slice(0, 4)) * 12 + (Number(this.store.today.slice(5, 7)) - 1);
  private readonly viewKey = computed(() => this.store.selectedYear() * 12 + (this.store.selectedMonthNumber() - 1));

  private monthKey(isoDate: string): number {
    const [y, m] = isoDate.split('-').map(Number);
    return y * 12 + (m - 1);
  }

  private monthLabel(key: number): string {
    return `${MONTH_SHORT[key % 12]}/${String(Math.floor(key / 12)).slice(2)}`;
  }

  // ---- Cálculos (insights.calc.ts) ----
  readonly forecast = computed(() =>
    forecastBalance({
      transactions: this.store.transactions(),
      recurring: this.store.recurring(),
      balance: this.store.balance(),
      today: this.store.today,
    })
  );

  readonly pace = computed(() =>
    budgetPace({ budgets: this.store.budgets(), transactions: this.store.transactions(), today: this.store.refDate() })
  );

  readonly anomaly = computed(() =>
    robustAnomalies({ transactions: this.store.transactions(), categories: this.store.categories(), today: this.store.refDate() })
  );

  readonly variance = computed(() =>
    monthVariance({ transactions: this.store.transactions(), categories: this.store.categories(), today: this.store.refDate() })
  );

  readonly repeated = computed(() =>
    detectRepeated({ transactions: this.store.transactions(), categories: this.store.categories(), today: this.store.refDate() })
  );

  readonly goalSim = computed(() =>
    goalForecast({ goals: this.store.goals(), transactions: this.store.transactions(), today: this.store.today })
  );

  readonly health = computed(() =>
    healthIndex({
      transactions: this.store.transactions(),
      recurring: this.store.recurring(),
      budgets: this.store.budgets(),
      goals: this.store.goals(),
      balance: this.store.balance(),
      today: this.store.today,
      monthRisk: this.store.isCurrentMonth() ? (this.insights()?.analise.risco ?? null) : null,
      monthIncome: this.store.isCurrentMonth() ? (this.insights()?.contexto?.receitasDoMes ?? null) : null,
    })
  );

  readonly patterns = computed(() => spendingPatterns({ transactions: this.store.transactions(), today: this.store.refDate() }));

  readonly suggestions = computed(() =>
    suggestBudgets({
      transactions: this.store.transactions(),
      categories: this.store.categories(),
      budgets: this.store.budgets(),
      today: this.store.refDate(),
    })
  );

  // ---- Faixa de resumo ----
  readonly healthScore = computed(() => Math.round(this.health().score));
  readonly healthTone = computed(() => healthStatus(this.health().score));
  readonly ringOffset = computed(() =>
    this.ringReady() ? this.ringLength * (1 - Math.max(0, Math.min(100, this.health().score)) / 100) : this.ringLength
  );
  readonly healthFoot = computed(() => {
    const h = this.health();
    return h.ready && h.weakest ? `Ponto fraco: ${h.weakest.label.toLowerCase()}` : '';
  });

  readonly balance30 = computed(() => {
    const f = this.forecast();
    if (!f.ready) return null;
    const d = toDate(this.store.today);
    d.setDate(d.getDate() + 30);
    const target = toIso(d);
    let idx = f.dates.findIndex((x) => x >= target);
    if (idx < 0) idx = f.dates.length - 1;
    return Math.round(f.mid[idx]);
  });

  readonly paceSummary = computed(() => summarizePace(this.pace()));
  readonly paceSummaryFoot = computed(() => {
    const s = this.paceSummary();
    if (s.total === 0) return 'Defina orçamentos para acompanhar';
    if (s.atRisk === 0) return 'Todos no ritmo';
    const w = this.pace().find((i) => i.categoryName === s.worst);
    return w && w.status === 'estourado' ? `${s.worst} já passou do limite` : `${s.worst} deve estourar`;
  });

  // ---- Alertas ----
  readonly alerts = computed(() =>
    buildAlerts({ pace: this.pace(), anomalies: this.anomaly(), repeated: this.repeated(), forecast: this.forecast() })
  );

  openAlert(_a: AttentionAlert): void {
    // Orçamentos, lançamentos e recorrências são geridos em Lançamentos.
    this.goLedger();
  }

  goLedger(): void {
    this.router.navigate(['/ledger']);
  }

  absPct(v: number): string {
    return Math.abs(v).toFixed(0);
  }

  // ---- Utilidades de apresentação ----
  readonly brl = brl;
  readonly brl2 = brl2;
  readonly fmtDate = fmtDate;
  readonly fmtDay = fmtDay;
  readonly monthsLabel = monthsLabel;
  readonly toneColor = TONE_COLOR;

  private base(extra: ChartConfiguration['options'] = {}): ChartConfiguration['options'] {
    return {
      animation: { duration: 700, easing: 'easeOutCubic' },
      ...extra,
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: C.text, padding: 10, cornerRadius: 8, displayColors: false },
        ...(extra?.plugins ?? {}),
      },
    };
  }

  private readonly yGrid = { grid: { color: C.grid }, border: { display: false } };
  private readonly noGrid = { grid: { display: false }, border: { display: false } };

  // ===== ABA: ESTE MÊS =====

  // Por que gastei mais? (cascata)
  readonly varianceText = computed(() => {
    const v = this.variance();
    return v.ready ? varianceAnswer(v) : (v.reason ?? '');
  });
  readonly varianceFoot = computed(() => (this.variance().ready ? varianceFoot(this.variance()) : ''));

  readonly varianceChartData = computed<ChartConfiguration['data']>(() => {
    const v = this.variance();
    const viewKey = this.viewKey();
    const prevKey = viewKey - 1;
    const labels: string[] = [MONTH_SHORT[prevKey % 12][0].toUpperCase() + MONTH_NAMES[prevKey % 12].slice(1)];
    const bars: [number, number][] = [[0, v.prevTotal]];
    const colors: string[] = [C.text];
    let running = v.prevTotal;
    const push = (name: string, delta: number) => {
      labels.push(name);
      bars.push([running, running + delta]);
      colors.push(delta > 0 ? C.bad : C.good);
      running += delta;
    };
    for (const i of v.items) push(i.name, i.delta);
    if (Math.abs(v.others) >= 0.5) push('Outras', v.others);
    labels.push(MONTH_NAMES[viewKey % 12][0].toUpperCase() + MONTH_NAMES[viewKey % 12].slice(1));
    bars.push([0, v.curTotal]);
    colors.push(C.text);
    return { labels, datasets: [{ data: bars, backgroundColor: colors, borderRadius: 4, maxBarThickness: 44 }] };
  });

  readonly varianceChartOptions = computed<ChartConfiguration['options']>(() => {
    const n = this.varianceChartData().labels?.length ?? 0;
    const min = Math.min(this.variance().prevTotal, this.variance().curTotal);
    return this.base({
      layout: { padding: { top: 18 } },
      plugins: {
        valueLabels: { on: true, fmt: (v, i) => (i === 0 || i === n - 1 ? brl(v) : (v > 0 ? '+' : '−') + brl(Math.abs(v))) },
        tooltip: { enabled: false },
      },
      scales: {
        x: { ...this.noGrid, ticks: { maxRotation: 0, autoSkip: false, font: { size: 11 } } },
        y: { ...this.yGrid, min: Math.max(0, Math.floor((min * 0.7) / 100) * 100), ticks: { callback: (v) => brl(Number(v)), maxTicksLimit: 5 } },
      },
    });
  });

  // Ritmo dos orçamentos (barras de progresso com projeção)
  readonly paceText = computed(() => paceAnswer(this.pace()));
  readonly paceRows = computed(() =>
    this.pace().map((i: BudgetPace) => {
      const st = paceStatus(i);
      const scale = Math.max(100, i.pctProjected, i.pctSpent);
      return {
        id: i.budgetId,
        name: i.categoryName,
        label: st.label,
        tone: st.tone,
        detail: paceDetail(i),
        spent: Math.min(100, (i.pctSpent / scale) * 100),
        proj: Math.min(100, (i.pctProjected / scale) * 100),
        limit: (100 / scale) * 100,
      };
    })
  );
  readonly paceLinear = computed(() => this.pace().length > 0 && this.pace()[0].baseline === 'linear');

  // Para onde foi o dinheiro este mês
  private readonly monthExpenses = computed(() =>
    this.store.postedTransactions().filter((t) => t.type === 'EXPENSE' && this.monthKey(t.date) === this.viewKey())
  );

  readonly categoryEntries = computed(() => {
    const names = this.store.categoryById();
    const map = new Map<string, number>();
    for (const t of this.monthExpenses()) {
      const n = names.get(t.categoryId)?.name ?? 'Sem categoria';
      map.set(n, (map.get(n) ?? 0) + Number(t.value));
    }
    return Array.from(map.entries())
      .map(([name, total]) => ({ name, total }))
      .filter((e) => e.total > 0)
      .sort((a, b) => b.total - a.total);
  });

  readonly categoryText = computed(() => categoryAnswer(this.categoryEntries()));

  readonly categoryChartData = computed<ChartConfiguration['data']>(() => {
    const e = this.categoryEntries();
    return {
      labels: e.map((x) => x.name),
      datasets: [
        {
          data: e.map((x) => x.total),
          backgroundColor: e.map((_, i) => (i === 0 ? C.primary : C.neutral)),
          borderRadius: 4,
          barThickness: 16,
        },
      ],
    };
  });

  readonly categoryChartOptions = this.base({
    indexAxis: 'y',
    layout: { padding: { right: 64 } },
    plugins: { valueLabels: { on: true } },
    scales: { x: { display: false }, y: this.noGrid },
  });

  // Quanto do gasto é fixo?
  readonly fixedSplit = computed(() => {
    let fixed = 0;
    let variable = 0;
    let recurringN = 0;
    let installmentN = 0;
    for (const t of this.monthExpenses()) {
      const isInst = (t.installmentTotal ?? 0) > 1;
      if (t.recurringId || isInst) {
        fixed += Number(t.value);
        if (t.recurringId) recurringN++;
        else installmentN++;
      } else variable += Number(t.value);
    }
    const total = fixed + variable;
    return { fixed, variable, recurringN, installmentN, pct: total > 0 ? Math.round((fixed / total) * 100) : 0, total };
  });
  readonly fixedText = computed(() => fixedAnswer(this.fixedSplit().fixed, this.fixedSplit().variable));
  readonly fixedDesc = computed(() => {
    const s = this.fixedSplit();
    const parts: string[] = [];
    if (s.recurringN) parts.push(`${s.recurringN} ${s.recurringN === 1 ? 'recorrência' : 'recorrências'}`);
    if (s.installmentN) parts.push(`${s.installmentN} ${s.installmentN === 1 ? 'parcela' : 'parcelas'}`);
    return parts.length ? `Fixas: ${parts.join(' e ')}` : 'Fixas: recorrências e parcelas';
  });

  // Gastos fora do padrão
  readonly anomalyText = computed(() => (this.anomaly().ready ? anomalyAnswer(this.anomaly()) : (this.anomaly().reason ?? '')));

  readonly anomalyChartData = computed<ChartConfiguration['data']>(() => {
    const a = this.anomaly();
    return {
      datasets: [
        {
          type: 'scatter',
          label: 'Normal',
          data: a.points.filter((p) => !p.anomaly).map((p) => ({ x: p.x, y: p.y })),
          backgroundColor: C.faint,
          pointRadius: 4,
          pointHoverRadius: 6,
        },
        {
          type: 'scatter',
          label: 'Fora do padrão',
          data: a.points.filter((p) => p.anomaly).map((p) => ({ x: p.x, y: p.y })),
          backgroundColor: C.bad,
          pointRadius: 8,
          pointHoverRadius: 10,
        },
      ],
    };
  });

  readonly anomalyChartOptions = computed<ChartConfiguration['options']>(() => {
    const cats = this.anomaly().categories;
    return this.base({
      plugins: {
        legend: { display: true, position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } },
        tooltip: { callbacks: { label: (ctx) => brl((ctx.raw as { y: number }).y) } },
      },
      scales: {
        x: { ...this.noGrid, min: -0.5, max: cats.length - 0.5, ticks: { stepSize: 1, callback: (v) => cats[Math.round(Number(v))] ?? '' } },
        y: { ...this.yGrid, beginAtZero: true, ticks: { callback: (v) => brl(Number(v)), maxTicksLimit: 5 } },
      },
    });
  });

  // ===== ABA: FUTURO =====
  readonly forecastView = computed(() => forecastAnswer(this.forecast()));

  readonly forecastChartData = computed<ChartConfiguration['data']>(() => {
    const f = this.forecast();
    return {
      labels: f.labels,
      datasets: [
        { label: '_low', data: f.low, borderWidth: 0, pointRadius: 0, fill: '+1', backgroundColor: C.primarySoft, order: 2 },
        { label: '_high', data: f.high, borderWidth: 0, pointRadius: 0, fill: false, order: 3 },
        { label: 'Saldo previsto', data: f.mid, borderColor: C.primary, backgroundColor: C.primary, borderWidth: 2.5, pointRadius: 0, tension: 0.25, order: 0 },
        { label: '_zero', data: f.labels.map(() => 0), borderColor: C.bad, borderDash: [6, 4], borderWidth: 1, pointRadius: 0, order: 1 },
      ],
    };
  });

  readonly forecastChartOptions = computed<ChartConfiguration['options']>(() => {
    const f = this.forecast();
    return this.base({
      interaction: { mode: 'index', intersect: false },
      plugins: {
        tooltip: {
          filter: (item) => item.dataset.label === 'Saldo previsto',
          callbacks: {
            label: (ctx) => `${brl(f.mid[ctx.dataIndex])} (entre ${brl(f.low[ctx.dataIndex])} e ${brl(f.high[ctx.dataIndex])})`,
          },
        },
      },
      scales: {
        x: { ...this.noGrid, ticks: { maxTicksLimit: 7 } },
        y: { ...this.yGrid, ticks: { callback: (v) => brl(Number(v)), maxTicksLimit: 5 } },
      },
    });
  });

  // Compromissos dos próximos meses
  private readonly commitmentKeys = Array.from({ length: 6 }, (_, i) => this.nowKey + 1 + i);

  readonly commitments = computed(() => {
    const keys = this.commitmentKeys;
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
      installments: keys.map((k) => installments.get(k) ?? 0),
      recurring: keys.map((k) => recurring.get(k) ?? 0),
    };
  });

  readonly hasCommitments = computed(() => {
    const c = this.commitments();
    return c.installments.some((v) => v > 0) || c.recurring.some((v) => v > 0);
  });

  readonly commitmentText = computed(() => {
    const c = this.commitments();
    const totals = c.labels.map((_, i) => c.installments[i] + c.recurring[i]);
    return commitmentAnswer(totals, c.labels[0], c.labels[c.labels.length - 1]);
  });

  readonly commitmentChartData = computed<ChartConfiguration['data']>(() => {
    const c = this.commitments();
    return {
      labels: c.labels,
      datasets: [
        { label: 'Recorrentes', data: c.recurring, backgroundColor: C.primary, barThickness: 28 },
        { label: 'Parcelas', data: c.installments, backgroundColor: C.neutral, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: false, barThickness: 28 },
      ],
    };
  });

  readonly commitmentChartOptions = this.base({
    plugins: {
      tooltip: { displayColors: true, callbacks: { label: (c) => `${c.dataset.label}: ${brl(Number(c.raw))}` } },
    },
    scales: {
      x: { ...this.noGrid, stacked: true },
      y: { ...this.yGrid, stacked: true, beginAtZero: true, ticks: { callback: (v) => brl(Number(v)), maxTicksLimit: 4 } },
    },
  });

  // Metas
  readonly goalsText = computed(() => goalsAnswer(this.goalSim()));
  readonly goalRows = computed(() => {
    const g = this.goalSim();
    return g.goals.map((x) => {
      const pct = Math.round(x.pWithin * 100);
      return {
        name: x.name,
        detail: `${brl(x.saved)} de ${brl(x.target)}, em cerca de ${monthsLabel(x.p50Months)}${x.hasDeadline ? ` (prazo: ${monthsLabel(x.horizonMonths)})` : ''}`,
        progress: x.target > 0 ? Math.min(100, (x.saved / x.target) * 100) : 0,
        pct,
        tone: chanceTone(pct),
        need: x.neededPerMonth,
      };
    });
  });

  // ===== ABA: HÁBITOS =====
  readonly weekdayText = computed(() => weekdayAnswer(this.patterns()));
  readonly weekdayFootText = computed(() => weekdayFoot(this.patterns()));

  readonly weekdayChartData = computed<ChartConfiguration['data']>(() => {
    const p = this.patterns();
    return {
      labels: p.weekdayLabels,
      datasets: [
        {
          data: p.weekdayMeans.map((m) => Math.round(m)),
          backgroundColor: p.weekdayLabels.map((d) => (p.significant && d === p.peakDay ? C.warn : C.neutral)),
          borderRadius: 4,
          maxBarThickness: 36,
        },
      ],
    };
  });

  readonly weekdayChartOptions = this.base({
    layout: { padding: { top: 18 } },
    plugins: { valueLabels: { on: true } },
    scales: { x: this.noGrid, y: { display: false, beginAtZero: true } },
  });

  readonly salaryText = computed(() => salaryAnswer(this.patterns()));
  readonly salaryChartData = computed<ChartConfiguration['data']>(() => {
    const s = this.patterns().salary;
    const hot = !!s && s.ratio >= 1.3;
    return {
      labels: ['7 dias após o salário', 'Demais dias'],
      datasets: [
        {
          data: s ? [Math.round(s.afterAvg), Math.round(s.otherAvg)] : [],
          backgroundColor: [hot ? C.warn : C.neutral, C.neutral],
          borderRadius: 4,
          barThickness: 22,
        },
      ],
    };
  });

  readonly salaryChartOptions = this.base({
    indexAxis: 'y',
    layout: { padding: { right: 72 } },
    plugins: { valueLabels: { on: true, fmt: (v) => `${brl(v)}/dia` } },
    scales: { x: { display: false, beginAtZero: true }, y: this.noGrid },
  });

  readonly repeatedText = computed(() => repeatedAnswer(this.repeated()));

  // ===== ABA: PLANEJAR =====
  readonly healthText = computed(() => healthAnswer(this.health()));
  readonly healthRows = computed(() =>
    this.health().components.map((c) => ({
      label: c.label,
      detail: c.detail,
      score: Math.round(c.score),
      color: c.score >= 75 ? C.good : c.score >= 50 ? C.warn : C.bad,
    }))
  );

  readonly missingBudgets = computed(() => this.suggestions().items.filter((i) => i.current === null));
  readonly suggestionText = computed(() => (this.suggestions().ready ? suggestionAnswer(this.suggestions()) : ''));
  readonly suggestionFootText = computed(() => suggestionFoot(this.missingBudgets()));

  readonly suggestionChartData = computed<ChartConfiguration['data']>(() => {
    const items = this.suggestions().items;
    return {
      labels: items.map((i) => i.name),
      datasets: [
        { label: 'Gasto típico', data: items.map((i) => Math.round(i.typical)), backgroundColor: C.neutral, borderRadius: 3, barThickness: 10 },
        { label: 'Sugerido', data: items.map((i) => i.suggested), backgroundColor: C.primary, borderRadius: 3, barThickness: 10 },
        { label: 'Limite atual', data: items.map((i) => i.current), backgroundColor: C.text, borderRadius: 3, barThickness: 10 },
      ],
    };
  });

  readonly suggestionChartOptions = this.base({
    indexAxis: 'y',
    plugins: { tooltip: { displayColors: true, callbacks: { label: (c) => `${c.dataset.label}: ${brl(Number(c.raw))}` } } },
    scales: { x: { ...this.yGrid, ticks: { callback: (v) => brl(Number(v)), maxTicksLimit: 5 } }, y: this.noGrid },
  });

  createSuggestedBudget(item: BudgetSuggestion): void {
    this.store.createBudget(
      { categoryId: item.categoryId, limitValue: item.suggested, month: this.store.selectedMonthNumber(), year: this.store.selectedYear() },
      () => undefined
    );
  }

  createAllSuggested(): void {
    for (const i of this.missingBudgets()) this.createSuggestedBudget(i);
  }

  // Onde está o meu dinheiro
  readonly allocation = computed(() => {
    const goals = this.store.goals();
    const sum = (type: string) => goals.filter((g) => g.type === type).reduce((a, g) => a + Number(g.savedValue), 0);
    const available = Math.max(this.store.balance(), 0);
    const inGoals = sum('GOAL');
    const invested = sum('INVESTMENT');
    const total = available + inGoals + invested;
    const pct = (v: number) => (total > 0 ? (v / total) * 100 : 0);
    return { available, inGoals, invested, total, pa: pct(available), pg: pct(inGoals), pi: pct(invested) };
  });
  readonly allocationText = computed(() => {
    const a = this.allocation();
    return allocationAnswer(a.available, a.inGoals, a.invested);
  });

  // Regra 50/30/20
  readonly rule = computed(() => this.suggestions().rule);
  readonly ruleText = computed(() => {
    const r = this.rule();
    return r ? ruleAnswer(r) : '';
  });
  readonly ruleRows = computed(() => {
    const r = this.rule();
    if (!r) return [];
    return [
      { label: 'Necessidades', value: r.needs, ref: 50, color: C.primary },
      { label: 'Desejos', value: r.wants, ref: 30, color: C.primary },
      { label: 'Poupança', value: r.savings, ref: 20, color: C.good },
    ];
  });

  clamp(v: number): number {
    return Math.max(0, Math.min(100, v));
  }
}
