package com.tcc.monolito.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.tcc.monolito.entity.Category;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    // Categorias visíveis para o usuário: as dele + as padrão do sistema (user = null)
    List<Category> findByUserIdOrUserIsNull(Long userId);

    List<Category> findByUserIsNull();

    @Modifying
    @Query("delete from Category c where c.user.id = :userId")
    void deleteAllByUserId(@Param("userId") Long userId);

}
