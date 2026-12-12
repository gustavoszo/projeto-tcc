package com.tcc.monolito.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Base64;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class CryptoConverterTest {

    private final CryptoConverter converter = new CryptoConverter();

    @BeforeAll
    static void configurarChave() {
        CryptoConverter.configureKey(Base64.getEncoder().encodeToString(new byte[32]));
    }

    @Test
    void cifraEDecifra() {
        String cifrado = converter.convertToDatabaseColumn("Consulta médica");
        assertThat(cifrado).startsWith("enc:").doesNotContain("Consulta");
        assertThat(converter.convertToEntityAttribute(cifrado)).isEqualTo("Consulta médica");
    }

    @Test
    void ivAleatorio_geraTextosCifradosDiferentes() {
        assertThat(converter.convertToDatabaseColumn("igual")).isNotEqualTo(converter.convertToDatabaseColumn("igual"));
    }

    @Test
    void dadoLegadoSemPrefixo_ehLidoComoTextoPuro() {
        assertThat(converter.convertToEntityAttribute("texto antigo")).isEqualTo("texto antigo");
    }

    @Test
    void chaveComTamanhoErrado_ehRejeitada() {
        assertThatThrownBy(() -> CryptoConverter.configureKey(Base64.getEncoder().encodeToString(new byte[10])))
            .isInstanceOf(IllegalStateException.class);
    }
}
