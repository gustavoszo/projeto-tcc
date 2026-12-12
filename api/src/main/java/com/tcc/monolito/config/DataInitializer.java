package com.tcc.monolito.config;

import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.tcc.monolito.entity.Category;
import com.tcc.monolito.entity.Role;
import com.tcc.monolito.enums.CategoryType;
import com.tcc.monolito.enums.RoleEnum;
import com.tcc.monolito.repository.CategoryRepository;
import com.tcc.monolito.repository.RoleRepository;

import lombok.RequiredArgsConstructor;

/**
 * Cria, na primeira execução, o papel USER e as categorias padrão do sistema
 * (user = null), visíveis a todos os usuários. Sem isso, um usuário recém
 * cadastrado não tinha nenhuma categoria para registrar lançamentos.
 */
@Component
@Order(1)
@RequiredArgsConstructor
public class DataInitializer implements ApplicationRunner {

    private final RoleRepository roleRepository;
    private final CategoryRepository categoryRepository;

    private static final List<Object[]> PADRAO = List.of(
        new Object[] {"Salário", CategoryType.INCOME},
        new Object[] {"Outras receitas", CategoryType.INCOME},
        new Object[] {"Moradia", CategoryType.EXPENSE},
        new Object[] {"Alimentação", CategoryType.EXPENSE},
        new Object[] {"Transporte", CategoryType.EXPENSE},
        new Object[] {"Saúde", CategoryType.EXPENSE},
        new Object[] {"Educação", CategoryType.EXPENSE},
        new Object[] {"Lazer", CategoryType.EXPENSE},
        new Object[] {"Contas e serviços", CategoryType.EXPENSE},
        new Object[] {"Outras despesas", CategoryType.EXPENSE}
    );

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (roleRepository.findByName(RoleEnum.USER.name()).isEmpty()) {
            roleRepository.save(Role.builder().name(RoleEnum.USER.name()).build());
        }
        if (categoryRepository.findByUserIsNull().isEmpty()) {
            for (Object[] c : PADRAO) {
                categoryRepository.save(Category.builder().name((String) c[0]).type((CategoryType) c[1]).build());
            }
        }
    }
}
