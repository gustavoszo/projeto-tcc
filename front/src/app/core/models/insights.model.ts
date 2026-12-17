export type NivelRisco = 'BAIXO' | 'MEDIO' | 'ALTO';

export interface Anomalia {
  lancamentoId: number;
  categoria: string;
  valor: number;
  motivo: string;
}

export interface AnalysisResult {
  risco: NivelRisco;
  justificativa: string;
  anomalias: Anomalia[];
  recomendacoes: string[];
}

export interface InsightsResponse {
  mes: string;
  /** "IA" quando gerado pela LLM; "REGRAS" quando foi usada a contingência. */
  origem: 'IA' | 'REGRAS';
  tentativas: number;
  geradoEm: string;
  analise: AnalysisResult;
  /** Contexto usado na análise (a API já devolve; usado aqui só o que importa). */
  contexto?: { receitasDoMes: number; despesasDoMes: number; comprometimentoPercentual: number | null };
}

/** Resposta de /analytics/categorize; categoryId nulo quando não houve sugestão. */
export interface CategorySuggestion {
  categoryId: number | null;
  categoryName: string | null;
  origem: 'IA' | 'REGRAS';
}
