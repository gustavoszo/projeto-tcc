package com.tcc.monolito.dto;

import com.tcc.monolito.enums.CategoryType;

public record CategoryResponseDto(
    Long id,
    String name,
    CategoryType type,
    boolean isDefault
) {
}
