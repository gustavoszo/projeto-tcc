package com.tcc.monolito.controller;

import java.time.YearMonth;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.tcc.monolito.ai.AnalyticsService;
import com.tcc.monolito.ai.FinancialContext;
import com.tcc.monolito.ai.FinancialContextService;
import com.tcc.monolito.config.ApiRoutes;
import com.tcc.monolito.dto.CategorySuggestionDto;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.service.RecurringTransactionService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;

@Tag(name = "Analytics", description = "Resumo financeiro e análise de risco/anomalias via LLM")
@RequiredArgsConstructor
@RestController
@RequestMapping(ApiRoutes.V1 + "/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;
    private final FinancialContextService contextService;
    private final RecurringTransactionService recurringService;

    public record CategorizeRequest(@NotBlank @Size(max = 120) String description) {
    }

    @Operation(summary = "Resumo financeiro do mês, calculado no servidor (sem IA)")
    @GetMapping("/summary")
    public FinancialContext summary(@RequestParam(required = false) Integer month,
                                    @RequestParam(required = false) Integer year,
                                    @AuthenticationPrincipal User user) {
        recurringService.materializeDue(user.getId());
        return contextService.build(user, period(month, year));
    }

    @Operation(summary = "Classificação de risco e despesas fora do padrão do mês (LLM, com contingência por regras)")
    @GetMapping("/insights")
    public AnalyticsService.AnalysisResponse insights(@RequestParam(required = false) Integer month,
                                                      @RequestParam(required = false) Integer year,
                                                      @AuthenticationPrincipal User user) {
        recurringService.materializeDue(user.getId());
        return analyticsService.analyze(user, period(month, year));
    }

    @Operation(summary = "Sugere a categoria de um lançamento a partir da descrição")
    @PostMapping("/categorize")
    public CategorySuggestionDto categorize(@Valid @RequestBody CategorizeRequest request,
                                            @AuthenticationPrincipal User user) {
        return analyticsService.suggestCategory(user, request.description());
    }

    private static YearMonth period(Integer month, Integer year) {
        YearMonth now = YearMonth.now();
        if (month == null || year == null) {
            return now;
        }
        if (month < 1 || month > 12) {
            throw new IllegalArgumentException("Mês inválido.");
        }
        return YearMonth.of(year, month);
    }
}
