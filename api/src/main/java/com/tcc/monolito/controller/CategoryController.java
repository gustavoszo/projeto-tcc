package com.tcc.monolito.controller;

import com.tcc.monolito.config.ApiRoutes;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.tcc.monolito.dto.CategoryRequestDto;
import com.tcc.monolito.dto.CategoryResponseDto;
import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.CategoryService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Categories", description = "Categorias de receita/despesa do usuário")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/categories")
public class CategoryController {

    private final CategoryService categoryService;

    @Operation(summary = "Cria uma categoria para o usuário autenticado")
    @PostMapping
    public ResponseEntity<CategoryResponseDto> save(@Valid @RequestBody CategoryRequestDto dto,
                                                      @AuthenticationPrincipal User user) {
        Category category = categoryService.save(Category.builder()
            .user(user)
            .name(dto.name())
            .type(dto.type())
            .build());

        return ResponseEntity.status(HttpStatus.CREATED).body(toResponseDto(category));
    }

    @Operation(summary = "Lista as categorias visíveis para o usuário (próprias + padrão do sistema)")
    @GetMapping
    public ResponseEntity<List<CategoryResponseDto>> findVisible(@AuthenticationPrincipal User user) {
        List<CategoryResponseDto> categories = categoryService.findVisibleForUser(user).stream()
            .map(this::toResponseDto)
            .toList();

        return ResponseEntity.ok(categories);
    }

    @Operation(summary = "Remove uma categoria do usuário")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id, @AuthenticationPrincipal User user) {
        categoryService.delete(id, user);
        return ResponseEntity.noContent().build();
    }

    private CategoryResponseDto toResponseDto(Category category) {
        return new CategoryResponseDto(category.getId(), category.getName(), category.getType(), category.getUser() == null);
    }

}
