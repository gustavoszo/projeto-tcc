package com.tcc.monolito.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.ChatConversation;

public interface ChatConversationRepository extends JpaRepository<ChatConversation, String> {

    List<ChatConversation> findByUserIdOrderByUpdatedAtDesc(Long userId);

    Optional<ChatConversation> findByIdAndUserId(String id, Long userId);

    @Modifying
    @Query("delete from ChatConversation c where c.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);
}
