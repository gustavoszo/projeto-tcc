package com.tcc.monolito.ai;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PiiMaskerTest {

    private final PiiMasker masker = new PiiMasker();

    @Test
    void mascaraCpfEmailTelefoneECartao() {
        String texto = "CPF 123.456.789-09, email ana@ex.com, cel (11) 98765-4321, cartão 4111 1111 1111 1111";
        String r = masker.mask(texto);
        assertThat(r).doesNotContain("123.456.789-09", "ana@ex.com", "98765-4321", "4111 1111");
    }

    @Test
    void preservaValoresMonetariosEDatas() {
        String texto = "Gastei R$ 1.250,90 no mercado em 10/11/2026";
        assertThat(masker.mask(texto)).isEqualTo(texto);
    }

    @Test
    void aceitaNuloEVazio() {
        assertThat(masker.mask(null)).isNull();
        assertThat(masker.mask("")).isEmpty();
    }
}
