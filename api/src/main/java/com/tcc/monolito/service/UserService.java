package com.tcc.monolito.service;

import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.tcc.monolito.entity.Role;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.RoleEnum;
import com.tcc.monolito.exception.EmailUniqueValidationException;
import com.tcc.monolito.repository.RoleRepository;
import com.tcc.monolito.repository.UserRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class UserService {
    
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    public User save(User user) {
        try {
            Role role = roleRepository.findByName(RoleEnum.USER.name())
                .orElseGet(() -> roleRepository.save(Role.builder()
                    .name(RoleEnum.USER.name())
                    .build()));

            user.setRoles(Set.of(role));
            user.setPassword(passwordEncoder.encode(user.getPassword()));
            return userRepository.save(user);
        } catch (DataIntegrityViolationException e) {
            throw new EmailUniqueValidationException(String.format("O email %s já existe", user.getEmail()));
        }
    }

}
