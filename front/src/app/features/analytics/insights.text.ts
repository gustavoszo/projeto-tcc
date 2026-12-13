import {
  AnomalyResult,
  BudgetPace,
  BudgetSuggestion,
  ForecastResult,
  GoalForecastResult,
  HealthResult,
  PatternResult,
  RepeatedExpense,
  SuggestionResult,
  VarianceResult,
} from './insights.calc';

/**
 * Textos das análises, gerados por modelos de frase (sem IA).
 * São funções puras: mesmos números, mesma frase. Só o "Resumo do mês"
 * vem do assistente de IA; quando ele falha, a API devolve o resumo por regras.
 */

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export const brl = (v: number): string =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

export const brl2 = (v: number): string => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const num1 = (v: number): string => v.toFixed(1).replace('.', ',');

export const fmtDay = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export const fmtDate = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

// ---------- Alertas ("Precisa da sua atenção") ----------

export type AlertAction = 'orcamento' | 'lancamento' | 'recorrente';

export interface AttentionAlert {
  key: string;
  kind: string;
  tone: 'bad' | 'warn' | 'info';
  title: string;
  text: string;
  actionLabel: string;
  action: AlertAction;
}

export function buildAlerts(p: {
  pace: BudgetPace[];
  anomalies: AnomalyResult;
  repeated: RepeatedExpense[];
  forecast: ForecastResult;
}): AttentionAlert[] {
  const out: AttentionAlert[] = [];

  if (p.forecast.ready && p.forecast.firstNegativeMid) {
    out.push({
      key: 'saldo',
      kind: 'Saldo',
      tone: 'bad',
      title: `O saldo deve ficar negativo em ${fmtDay(p.forecast.firstNegativeMid)}`,
      text: `No ritmo atual, o saldo previsto cruza o zero nessa data. O ponto mais baixo previsto é ${brl(p.forecast.minMid)}.`,
      actionLabel: 'Ver lançamentos',
      action: 'lancamento',
    });
  }

  for (const i of p.pace) {
    if (i.status === 'estourado') {
      out.push({
        key: `b${i.budgetId}`,
        kind: 'Orçamento',
        tone: 'bad',
        title: `${i.categoryName} passou do limite`,
        text: `Você gastou ${brl(i.spent)} de um limite de ${brl(i.limit)}.`,
        actionLabel: 'Ajustar orçamento',
        action: 'orcamento',
      });
    } else if (i.status === 'estoura') {
      out.push({
        key: `b${i.budgetId}`,
        kind: 'Orçamento',
        tone: 'bad',
        title: i.overrunDay
          ? `${i.categoryName} deve estourar por volta do dia ${i.overrunDay}`
          : `${i.categoryName} deve estourar o limite`,
        text: `Projeção de ${brl(i.projected)} para um limite de ${brl(i.limit)}. Você já gastou ${brl(i.spent)}.`,
        actionLabel: 'Ajustar orçamento',
        action: 'orcamento',
      });
    }
  }

  for (const a of p.anomalies.anomalies.slice(0, 2)) {
    out.push({
      key: `a${a.id}`,
      kind: 'Gasto incomum',
      tone: 'warn',
      title: `${a.categoryName} de ${brl(a.value)} está ${num1(a.ratio)}× acima do seu normal`,
      text: `Seu gasto típico em ${a.categoryName.toLowerCase()} é ${brl(a.median)}. Lançado em ${fmtDate(a.date)}.`,
      actionLabel: 'Ver lançamento',
      action: 'lancamento',
    });
  }

  const top = p.repeated[0];
  if (top) {
    out.push({
      key: 'rep',
      kind: 'Gasto fixo',
      tone: 'info',
      title: `${top.name} se repete todo mês e não é recorrente`,
      text: `${brl2(top.monthly)} por mês, ${brl(top.annual)} por ano. Cadastrar melhora a previsão de saldo.`,
      actionLabel: 'Tornar recorrente',
      action: 'recorrente',
    });
  }

  const rank = { bad: 0, warn: 1, info: 2 } as const;
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]).slice(0, 5);
}

// ---------- Faixa de resumo ----------

export interface PaceSummary {
  atRisk: number;
  total: number;
  worst: string | null;
}

export function summarizePace(items: BudgetPace[]): PaceSummary {
  const risky = items.filter((i) => i.status !== 'ok');
  const worst = [...risky].sort((a, b) => b.pctProjected - a.pctProjected)[0];
  return { atRisk: risky.length, total: items.length, worst: worst?.categoryName ?? null };
}

export function healthStatus(score: number): { label: string; tone: Tone } {
  if (score >= 75) return { label: 'Saudável', tone: 'good' };
  if (score >= 50) return { label: 'Atenção', tone: 'warn' };
  return { label: 'Frágil', tone: 'bad' };
}

// ---------- Cards: resposta em uma frase ----------

export function forecastAnswer(f: ForecastResult): { tone: Tone; text: string } {
  if (!f.ready) return { tone: 'neutral', text: f.reason ?? 'Ainda não há dados suficientes.' };
  if (f.firstNegativeMid) {
    return { tone: 'bad', text: `Não. O saldo fica negativo em ${fmtDate(f.firstNegativeMid)}` };
  }
  if (f.firstNegativeLow) {
    return {
      tone: 'warn',
      text: `Provavelmente, mas há cerca de 10% de chance de saldo negativo a partir de ${fmtDate(f.firstNegativeLow)}`,
    };
  }
  const idx = f.mid.indexOf(Math.min(...f.mid));
  const when = idx >= 0 ? ` em ${fmtDay(f.dates[idx])}` : '';
  return { tone: 'good', text: `Sim. O ponto mais baixo previsto é ${brl(f.minMid)}${when}` };
}

export function paceAnswer(items: BudgetPace[]): string {
  const s = summarizePace(items);
  if (s.total === 0) return 'Você ainda não definiu orçamentos para este mês';
  if (s.atRisk === 0) return `Os ${s.total} orçamentos estão no ritmo certo`;
  const ok = s.total - s.atRisk;
  return `${ok} de ${s.total} no ritmo certo`;
}

export function paceStatus(i: BudgetPace): { label: string; tone: Tone } {
  switch (i.status) {
    case 'estourado':
      return { label: 'Estourou', tone: 'bad' };
    case 'estoura':
      return { label: 'Vai estourar', tone: 'bad' };
    case 'atencao':
      return { label: 'Perto do limite', tone: 'warn' };
    default:
      return { label: 'No ritmo', tone: 'good' };
  }
}

export function paceDetail(i: BudgetPace): string {
  return `${brl(i.spent)} de ${brl(i.limit)}, projeção de ${brl(i.projected)}`;
}

export function varianceAnswer(v: VarianceResult): string {
  const delta = v.curTotal - v.prevTotal;
  if (Math.abs(delta) < 1) return `Até o dia ${v.upToDay}, seus gastos estão iguais aos do mês passado`;
  const top = v.items[0];
  const more = delta > 0;
  const head = `Até o dia ${v.upToDay}, você gastou ${brl(Math.abs(delta))} ${more ? 'a mais' : 'a menos'}`;
  if (!top || Math.sign(top.delta) !== Math.sign(delta)) return head;
  const share = top.delta / delta;
  if (share >= 0.8) return `${head}, quase tudo em ${top.name}`;
  if (share >= 0.5) return `${head}, principalmente em ${top.name}`;
  return `${head}; o maior movimento foi em ${top.name}`;
}

export function varianceFoot(v: VarianceResult): string {
  const top = v.items[0];
  if (!top || Math.abs(top.delta) < 1) return '';
  if (Math.abs(top.volumeEffect) >= Math.abs(top.priceEffect)) {
    return `${top.name}: ${top.prevCount} → ${top.curCount} ${plural(top.curCount, 'lançamento', 'lançamentos')} (frequência, não preço).`;
  }
  return `${top.name}: valor médio de ${brl(top.prevTicket)} para ${brl(top.curTicket)} por lançamento (preço, não frequência).`;
}

export function anomalyAnswer(a: AnomalyResult): string {
  const n = a.anomalies.length;
  if (n === 0) return 'Nenhum gasto fora do padrão nos últimos 45 dias';
  return `${n} ${plural(n, 'gasto fora do padrão', 'gastos fora do padrão')} em 45 dias`;
}

export function categoryAnswer(entries: { name: string; total: number }[]): string {
  const total = entries.reduce((s, e) => s + e.total, 0);
  if (total <= 0 || entries.length === 0) return 'Ainda não há despesas neste mês';
  const top = entries[0];
  const share = top.total / total;
  if (share >= 0.5) return `${top.name} leva mais da metade dos gastos`;
  if (share >= 0.4) return `${top.name} leva quase metade dos gastos`;
  return `${top.name} é a maior despesa, com ${Math.round(share * 100)}% do total`;
}

export function fixedAnswer(fixed: number, variable: number): string {
  const total = fixed + variable;
  if (total <= 0) return 'Ainda não há despesas neste mês';
  const pct = Math.round((fixed / total) * 100);
  if (pct === 0) return 'Nenhum gasto fixo neste mês';
  return `${pct}% do que você gasta já está comprometido`;
}

export function commitmentAnswer(monthly: number[], firstLabel: string, lastLabel: string): string {
  const max = Math.max(...monthly, 0);
  if (max <= 0) return 'Sem parcelas ou recorrências a vencer';
  const first = monthly[0];
  const last = monthly[monthly.length - 1];
  if (last < first * 0.9) return `${brl(first)} em ${firstLabel}, caindo para ${brl(last)} em ${lastLabel}`;
  if (last > first * 1.1) return `${brl(first)} em ${firstLabel}, subindo para ${brl(last)} em ${lastLabel}`;
  return `Cerca de ${brl(first)} por mês até ${lastLabel}`;
}

export function goalsAnswer(g: GoalForecastResult): string {
  if (!g.ready || g.goals.length === 0) return 'Crie metas com valor alvo para ver as chances';
  const parts = g.goals.slice(0, 2).map((x) => `${x.name}: ${monthsLabel(x.p50Months)}`);
  return parts.join('; ');
}

export function monthsLabel(m: number | null): string {
  if (m == null) return 'mais de 5 anos';
  if (m === 1) return '1 mês';
  if (m < 24) return `${m} meses`;
  const y = Math.floor(m / 12);
  return `${y} ${plural(y, 'ano', 'anos')}`;
}

export function chanceTone(pct: number): Tone {
  return pct >= 75 ? 'good' : pct >= 50 ? 'warn' : 'bad';
}

export function weekdayAnswer(p: PatternResult): string {
  if (!p.ready) return p.reason ?? 'Ainda não há dados suficientes';
  if (p.significant && p.peakDay && p.peakRatio) {
    return `${p.peakDay}: ${num1(p.peakRatio)}× a média diária`;
  }
  return 'Seu gasto é bem distribuído ao longo da semana';
}

export function weekdayFoot(p: PatternResult): string {
  if (!p.ready || p.pValue == null) return '';
  const pv = p.pValue < 0.01 ? '< 0,01' : p.pValue.toFixed(2).replace('.', ',');
  return p.significant
    ? `Diferença estatisticamente significativa (p = ${pv}).`
    : `Diferença pequena demais para ser considerada hábito (p = ${pv}).`;
}

export function salaryAnswer(p: PatternResult): string {
  if (!p.ready || !p.salary) return 'Ainda não há meses suficientes para comparar';
  if (p.salary.ratio >= 1.3) return `Sim: você gasta ${num1(p.salary.ratio)}× mais na semana do salário`;
  return 'Não: o gasto diário após o recebimento é parecido com o dos outros dias';
}

export function repeatedAnswer(items: RepeatedExpense[]): string {
  if (items.length === 0) return 'Nenhum gasto mensal repetido fora das recorrências';
  const monthly = items.reduce((s, r) => s + r.monthly, 0);
  return `${items.length} ${plural(items.length, 'gasto soma', 'gastos somam')} ${brl(monthly)} por mês (${brl(monthly * 12)} por ano)`;
}

export function healthAnswer(h: HealthResult): string {
  if (!h.ready) return h.reason ?? 'Ainda não há dados suficientes';
  const w = h.weakest;
  return `${Math.round(h.score)} pontos${w ? `. Ponto fraco: ${w.label.toLowerCase()}` : ''}`;
}

export function suggestionAnswer(s: SuggestionResult): string {
  const missing = s.items.filter((i) => i.current === null);
  if (missing.length === 0) return 'Todas as categorias já têm orçamento';
  return `${missing.length} ${plural(missing.length, 'categoria ainda sem orçamento', 'categorias ainda sem orçamento')}`;
}

export function suggestionFoot(missing: BudgetSuggestion[]): string {
  if (missing.length === 0) return '';
  const names = missing.slice(0, 3).map((m) => m.name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0];
  return `${list} ainda sem limite.`;
}

export function allocationAnswer(avail: number, goals: number, invested: number): string {
  const total = avail + goals + invested;
  if (total <= 0) return 'Sem saldo ou valores guardados';
  const saved = Math.round(((goals + invested) / total) * 100);
  return `Você tem ${brl(total)}; ${saved}% está guardado`;
}

export function ruleAnswer(r: { needs: number; wants: number; savings: number }): string {
  if (r.savings >= 30) return 'Sim. Você poupa bem acima da referência';
  if (r.savings >= 20 && r.needs <= 55) return 'Sim. Sua renda está bem dividida';
  if (r.savings >= 20) return 'Você poupa o suficiente, mas as necessidades pesam';
  if (r.savings >= 10) return 'Quase. Falta pouco para poupar 20%';
  return 'Ainda não. A poupança está abaixo de 10% da renda';
}

export function riskHint(risk: string, spendPct: number | null): string {
  const base = spendPct != null ? `: despesas usam ${Math.round(spendPct)}% das receitas do mês` : '';
  return `Risco de comprometimento do orçamento${base}`;
}
