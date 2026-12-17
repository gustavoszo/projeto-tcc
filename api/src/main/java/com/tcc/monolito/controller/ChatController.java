package com.tcc.monolito.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;

import com.tcc.monolito.config.ApiRoutes;
import com.tcc.monolito.config.RateLimiter;
import com.tcc.monolito.dto.ChatConversationDto;
import com.tcc.monolito.dto.ChatMessageDto;
import com.tcc.monolito.dto.ChatRequestDto;
import com.tcc.monolito.dto.ChatResponseDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.ChatService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Chat", description = "Assistente conversacional (Spring AI + Gemini) com histórico de conversas")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/chat")
public class ChatController {

    private final ChatService chatService;
    private final RateLimiter rateLimiter;

    @Operation(summary = "Envia uma mensagem ao assistente. Sem conversationId, inicia uma nova conversa")
    @PostMapping
    public ChatResponseDto chat(@Valid @RequestBody ChatRequestDto request, @AuthenticationPrincipal User user) {
        rateLimiter.check("chat:" + user.getId(), 20, Duration.ofMinutes(1),
            "Você enviou muitas mensagens em pouco tempo. Aguarde um instante e tente de novo.");
        return chatService.sendMessage(user, request.conversationId(), request.message());
    }

    @Operation(summary = "Lista as conversas do usuário, da mais recente para a mais antiga")
    @GetMapping("/conversations")
    public List<ChatConversationDto> conversations(@AuthenticationPrincipal User user) {
        return chatService.listConversations(user);
    }

    @Operation(summary = "Lista as mensagens de uma conversa do usuário")
    @GetMapping("/conversations/{id}/messages")
    public List<ChatMessageDto> messages(@PathVariable String id, @AuthenticationPrincipal User user) {
        return chatService.listMessages(user, id);
    }

    @Operation(summary = "Exclui uma conversa e suas mensagens")
    @DeleteMapping("/conversations/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id, @AuthenticationPrincipal User user) {
        chatService.deleteConversation(user, id);
        return ResponseEntity.noContent().build();
    }
}
