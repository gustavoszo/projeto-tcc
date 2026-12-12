package com.tcc.monolito.dto;

import java.time.Instant;

public record ChatConversationDto(String id, String title, Instant createdAt, Instant updatedAt) {
}
