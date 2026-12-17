package com.tcc.monolito.ai;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Resumo financeiro minimizado enviado à LLM. Não contém nome, e-mail nem
 * descrições livres dos lançamentos: apenas valores agregados, categorias e
 * datas (LGPD, art. 6º, III — princípio da necessidade).
 */
public record FinancialContext(
    String mesReferencia,
    BigDecimal receitasDoMes,
    BigDecimal despesasDoMes,
    BigDecimal saldoDoMes,
    /** Saldo disponível hoje: receitas − despesas até hoje − valor guardado em metas (mesma regra da tela). */
    BigDecimal saldoDisponivel,
    /** Total guardado em metas e investimentos. */
    BigDecimal guardadoEmMetas,
    Integer comprometimentoPercentual,
    List<CategoriaResumo> despesasPorCategoria,
    List<OrcamentoResumo> orcamentos,
    List<LancamentoResumo> lancamentosDoMes
) {

    /** Total da categoria no mês e média por lançamento nos 3 meses anteriores. */
    public record CategoriaResumo(String categoria, BigDecimal totalNoMes,
                                  BigDecimal mediaHistoricaPorLancamento, Integer lancamentosNoHistorico) {
    }

    public record OrcamentoResumo(String categoria, BigDecimal limite, BigDecimal gastoAtual, boolean estourado) {
    }

    /** Lançamento sem descrição: só id, data, categoria, tipo e valor. */
    public record LancamentoResumo(Long id, LocalDate data, String categoria, String tipo, BigDecimal valor) {
    }
}
