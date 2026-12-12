package com.tcc.monolito.dto;

import java.time.Instant;
import java.util.List;

/**
 * Exportação dos dados do titular (LGPD, art. 18, II e V: acesso e portabilidade).
 */
public record UserDataExportDto(
    Instant geradoEm,
    UserProfileDto usuario,
    List<CategoryResponseDto> categorias,
    List<TransactionResponseDto> lancamentos,
    List<ChatConversationDto> conversas
) {
}
