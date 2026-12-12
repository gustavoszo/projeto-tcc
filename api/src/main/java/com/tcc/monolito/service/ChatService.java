package com.tcc.monolito.service;

import java.time.Instant;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.ai.AiClient;
import com.tcc.monolito.ai.AiUnavailableException;
import com.tcc.monolito.ai.ChatGuardrails;
import com.tcc.monolito.ai.FinanceTools;
import com.tcc.monolito.ai.FinancialContextService;
import com.tcc.monolito.ai.PiiMasker;
import com.tcc.monolito.dto.ChatConversationDto;
import com.tcc.monolito.dto.ChatMessageDto;
import com.tcc.monolito.dto.ChatResponseDto;
import com.tcc.monolito.entity.ChatConversation;
import com.tcc.monolito.entity.ChatMessage;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.ChatRole;
import com.tcc.monolito.repository.ChatConversationRepository;
import com.tcc.monolito.repository.ChatMessageRepository;

import jakarta.persistence.EntityNotFoundException;
import lombok.extern.slf4j.Slf4j;
import tools.jackson.databind.ObjectMapper;

/**
 * Orquestra o assistente conversacional:
 * guardrails de entrada → mascaramento de dados pessoais → contexto
 * financeiro minimizado → histórico recente da conversa → LLM com
 * ferramentas → persistência da pergunta e da resposta.
 */
@Slf4j
@Service
public class ChatService {

    private final AiClient aiClient;
    private final ChatGuardrails guardrails;
    private final PiiMasker piiMasker;
    private final FinancialContextService contextService;
    private final FinanceTools financeTools;
    private final ChatConversationRepository conversationRepository;
    private final ChatMessageRepository messageRepository;
    private final ObjectMapper objectMapper;
    private final int historyWindow;

    public ChatService(AiClient aiClient, ChatGuardrails guardrails, PiiMasker piiMasker,
                       FinancialContextService contextService, FinanceTools financeTools,
                       ChatConversationRepository conversationRepository, ChatMessageRepository messageRepository,
                       ObjectMapper objectMapper, @Value("${app.ai.history-window:10}") int historyWindow) {
        this.aiClient = aiClient;
        this.guardrails = guardrails;
        this.piiMasker = piiMasker;
        this.contextService = contextService;
        this.financeTools = financeTools;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.objectMapper = objectMapper;
        this.historyWindow = historyWindow;
    }

    // Sem @Transactional de propósito: a chamada ao modelo pode levar segundos
    // e não deve manter uma conexão de banco presa durante a espera.
    public ChatResponseDto sendMessage(User user, String conversationId, String rawMessage) {
        String message = piiMasker.mask(rawMessage.trim());
        ChatConversation conversation = conversationId == null || conversationId.isBlank()
            ? newConversation(user, message)
            : findOwned(conversationId, user);

        // Histórico lido ANTES de gravar a nova pergunta.
        List<Message> history = recentHistory(conversation.getId());
        save(conversation, ChatRole.USER, message);

        List<String> actions = Collections.synchronizedList(new ArrayList<>());
        String answer;
        boolean fallback = false;

        String refusal = guardrails.checkInjection(message);
        if (refusal != null) {
            answer = refusal;
        } else {
            try {
                Map<String, Object> toolContext = new HashMap<>();
                toolContext.put(FinanceTools.CTX_USER_ID, user.getId());
                toolContext.put(FinanceTools.CTX_ACTIONS, actions);
                String system = guardrails.systemPrompt(contextJson(user));
                answer = piiMasker.mask(aiClient.converse(system, history, message, financeTools, toolContext));
            } catch (AiUnavailableException e) {
                answer = ChatGuardrails.CONTINGENCIA;
                fallback = true;
            }
        }

        save(conversation, ChatRole.ASSISTANT, answer);
        conversation.setUpdatedAt(Instant.now());
        conversationRepository.save(conversation);

        return new ChatResponseDto(conversation.getId(), answer, fallback, List.copyOf(actions));
    }

    @Transactional(readOnly = true)
    public List<ChatConversationDto> listConversations(User user) {
        return conversationRepository.findByUserIdOrderByUpdatedAtDesc(user.getId()).stream()
            .map(c -> new ChatConversationDto(c.getId(), c.getTitle(), c.getCreatedAt(), c.getUpdatedAt()))
            .toList();
    }

    @Transactional(readOnly = true)
    public List<ChatMessageDto> listMessages(User user, String conversationId) {
        ChatConversation conversation = findOwned(conversationId, user);
        return messageRepository.findByConversationIdOrderByCreatedAtAscIdAsc(conversation.getId()).stream()
            .map(m -> new ChatMessageDto(m.getId(), m.getRole(), m.getContent(), m.getCreatedAt()))
            .toList();
    }

    @Transactional
    public void deleteConversation(User user, String conversationId) {
        ChatConversation conversation = findOwned(conversationId, user);
        messageRepository.deleteAllByConversationId(conversation.getId());
        conversationRepository.delete(conversation);
    }

    private ChatConversation newConversation(User user, String firstMessage) {
        Instant now = Instant.now();
        String title = firstMessage.length() > 60 ? firstMessage.substring(0, 60) + "…" : firstMessage;
        return conversationRepository.save(ChatConversation.builder()
            .id(UUID.randomUUID().toString())
            .user(user)
            .title(title)
            .createdAt(now)
            .updatedAt(now)
            .build());
    }

    private ChatConversation findOwned(String conversationId, User user) {
        return conversationRepository.findByIdAndUserId(conversationId, user.getId())
            .orElseThrow(() -> new EntityNotFoundException("Conversa não encontrada"));
    }

    private List<Message> recentHistory(String conversationId) {
        List<ChatMessage> recent = new ArrayList<>(messageRepository
            .findByConversationIdOrderByCreatedAtDescIdDesc(conversationId, PageRequest.of(0, historyWindow)));
        Collections.reverse(recent);
        List<Message> messages = new ArrayList<>();
        for (ChatMessage m : recent) {
            messages.add(m.getRole() == ChatRole.USER ? new UserMessage(m.getContent()) : new AssistantMessage(m.getContent()));
        }
        return messages;
    }

    private void save(ChatConversation conversation, ChatRole role, String content) {
        messageRepository.save(ChatMessage.builder()
            .conversation(conversation)
            .role(role)
            .content(content)
            .createdAt(Instant.now())
            .build());
    }

    private String contextJson(User user) {
        try {
            return objectMapper.writeValueAsString(contextService.build(user, YearMonth.now()));
        } catch (RuntimeException e) {
            log.warn("Não foi possível montar o contexto financeiro: {}", e.getMessage());
            return "{}";
        }
    }
}
