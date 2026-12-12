package com.tcc.monolito.dto;

import java.time.Instant;

import com.tcc.monolito.enums.ChatRole;

public record ChatMessageDto(Long id, ChatRole role, String content, Instant createdAt) {
}
