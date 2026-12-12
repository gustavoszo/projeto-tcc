package com.tcc.monolito.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import com.tcc.monolito.entity.User;
import com.tcc.monolito.repository.UserRepository;

@ExtendWith(MockitoExtension.class)
class UserDetailsServiceImplTest {

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private UserDetailsServiceImpl userDetailsService;

    @Test
    void loadUserByUsername_deveRetornarOUsuario_quandoEmailExiste() {
        User user = User.builder().id(1L).name("Gustavo").email("gustavo@teste.com").password("hash").build();
        when(userRepository.findByEmail("gustavo@teste.com")).thenReturn(Optional.of(user));

        UserDetails result = userDetailsService.loadUserByUsername("gustavo@teste.com");

        assertThat(result).isEqualTo(user);
    }

    @Test
    void loadUserByUsername_deveLancarExcecao_quandoEmailNaoExiste() {
        when(userRepository.findByEmail("naoexiste@teste.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userDetailsService.loadUserByUsername("naoexiste@teste.com"))
            .isInstanceOf(UsernameNotFoundException.class);
    }
}
