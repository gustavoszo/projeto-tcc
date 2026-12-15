package com.tcc.monolito.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.tcc.monolito.entity.Role;

public interface RoleRepository extends JpaRepository<Role, Long> {

    // Tolerante a duplicatas: se por algum motivo existir mais de um papel com o
    // mesmo nome (ex.: duas instâncias subindo ao mesmo tempo num banco vazio),
    // usa o mais antigo em vez de derrubar a aplicação.
    Optional<Role> findFirstByNameOrderByIdAsc(String name);

    default Optional<Role> findByName(String name) {
        return findFirstByNameOrderByIdAsc(name);
    }

}
