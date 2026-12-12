package com.tcc.monolito.repository;

import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.ChatMessage;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {

    List<ChatMessage> findByConversationIdOrderByCreatedAtAscIdAsc(String conversationId);

    // Últimas N mensagens (ordem decrescente); o serviço inverte a lista.
    List<ChatMessage> findByConversationIdOrderByCreatedAtDescIdDesc(String conversationId, Pageable pageable);

    @Modifying
    @Query("delete from ChatMessage m where m.conversation.id = :conversationId")
    void deleteAllByConversationId(@Param("conversationId") String conversationId);

    @Modifying
    @Query("delete from ChatMessage m where m.conversation.id in (select c.id from ChatConversation c where c.user.id = :userId)")
    void deleteAllByUserId(@Param("userId") Long userId);
}
