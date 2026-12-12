package com.tcc.monolito.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.tcc.monolito.entity.Role;
import com.tcc.monolito.entity.User;
import com.tcc.monolito.enums.RoleEnum;
import com.tcc.monolito.exception.EmailUniqueValidationException;
import com.tcc.monolito.repository.RoleRepository;
import com.tcc.monolito.repository.UserRepository;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @InjectMocks
    private UserService userService;

    @Test
    void save_deveReaproveitarORoleUSER_quandoJaExiste() {
        Role role = Role.builder().id(1L).name(RoleEnum.USER.name()).build();
        User user = User.builder().name("Gustavo").email("gustavo@teste.com").password("senha123").build();

        when(roleRepository.findByName(RoleEnum.USER.name())).thenReturn(Optional.of(role));
        when(passwordEncoder.encode("senha123")).thenReturn("senha-encriptada");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User saved = userService.save(user);

        assertThat(saved.getRoles()).containsExactly(role);
        assertThat(saved.getPassword()).isEqualTo("senha-encriptada");
        verify(roleRepository, never()).save(any());
    }

    @Test
    void save_deveCriarORoleUSER_quandoAindaNaoExiste() {
        User user = User.builder().name("Gustavo").email("gustavo@teste.com").password("senha123").build();

        when(roleRepository.findByName(RoleEnum.USER.name())).thenReturn(Optional.empty());
        when(roleRepository.save(any(Role.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(passwordEncoder.encode(anyString())).thenReturn("senha-encriptada");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        User saved = userService.save(user);

        assertThat(saved.getRoles()).extracting("name").containsExactly(RoleEnum.USER.name());
        verify(roleRepository).save(any(Role.class));
    }

    @Test
    void save_deveLancarEmailUniqueValidationException_quandoEmailJaExiste() {
        User user = User.builder().name("Gustavo").email("gustavo@teste.com").password("senha123").build();

        when(roleRepository.findByName(RoleEnum.USER.name())).thenReturn(Optional.of(Role.builder().id(1L).build()));
        when(passwordEncoder.encode(anyString())).thenReturn("senha-encriptada");
        when(userRepository.save(any(User.class))).thenThrow(new DataIntegrityViolationException("duplicate"));

        assertThatThrownBy(() -> userService.save(user))
            .isInstanceOf(EmailUniqueValidationException.class)
            .hasMessageContaining("gustavo@teste.com");
    }
}
