package com.tcc.monolito.ai;

import java.math.BigDecimal;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

/**
 * Esquema da saída estruturada do módulo analítico. O Spring AI gera o JSON
 * Schema desta classe e o envia ao modelo; a resposta é convertida de volta
 * para este tipo e validada pelo AnalyticsService.
 */
public record AnalysisResult(
    @JsonPropertyDescription("Classificação do risco de comprometimento do orçamento: BAIXO, MEDIO ou ALTO")
    NivelRisco risco,
    @JsonPropertyDescription("Justificativa curta e em linguagem simples para o nível de risco")
    String justificativa,
    @JsonPropertyDescription("Despesas fora do padrão do mês; lista vazia se não houver")
    List<Anomalia> anomalias,
    @JsonPropertyDescription("Até 3 recomendações práticas e curtas")
    List<String> recomendacoes
) {

    public enum NivelRisco { BAIXO, MEDIO, ALTO }

    public record Anomalia(
        @JsonPropertyDescription("id do lançamento, copiado de lancamentosDoMes")
        Long lancamentoId,
        String categoria,
        BigDecimal valor,
        @JsonPropertyDescription("Motivo em uma frase")
        String motivo
    ) {
    }
}
