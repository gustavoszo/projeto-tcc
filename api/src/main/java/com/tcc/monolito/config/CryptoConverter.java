package com.tcc.monolito.config;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/**
 * Criptografia em nível de coluna (AES-256-GCM) para campos de texto livre
 * que podem conter dados pessoais: descrição dos lançamentos e conteúdo das
 * mensagens do chat (LGPD, art. 46).
 *
 * Formato gravado no banco: "enc:" + Base64(IV de 12 bytes + texto cifrado).
 * Valores antigos sem o prefixo "enc:" são lidos como texto puro, o que
 * permite migrar uma base existente sem quebrar a leitura.
 *
 * Valor, data e categoria NÃO são cifrados: o cálculo do "gasto atual" dos
 * orçamentos usa SUM no banco, que deixaria de funcionar sobre dados cifrados.
 */
@Converter
@Component
public class CryptoConverter implements AttributeConverter<String, String> {

    private static final String PREFIX = "enc:";
    private static final int IV_LENGTH = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    // O Hibernate pode instanciar o converter fora do Spring; por isso a chave
    // fica num campo estático preenchido quando o bean é criado.
    private static volatile SecretKeySpec key;

    public CryptoConverter() {
    }

    @Value("${app.crypto.key}")
    public void setKey(String base64Key) {
        configureKey(base64Key);
    }

    public static void configureKey(String base64Key) {
        byte[] raw = Base64.getDecoder().decode(base64Key.trim());
        if (raw.length != 32) {
            throw new IllegalStateException("CRYPTO_KEY deve ter 32 bytes em Base64 (AES-256).");
        }
        key = new SecretKeySpec(raw, "AES");
    }

    @Override
    public String convertToDatabaseColumn(String plain) {
        if (plain == null) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_LENGTH];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, requireKey(), new GCMParameterSpec(TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            ByteBuffer buffer = ByteBuffer.allocate(iv.length + encrypted.length).put(iv).put(encrypted);
            return PREFIX + Base64.getEncoder().encodeToString(buffer.array());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Falha ao criptografar o campo.", e);
        }
    }

    @Override
    public String convertToEntityAttribute(String stored) {
        if (stored == null || !stored.startsWith(PREFIX)) {
            return stored; // dado legado, gravado antes da criptografia
        }
        try {
            byte[] data = Base64.getDecoder().decode(stored.substring(PREFIX.length()));
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, requireKey(), new GCMParameterSpec(TAG_BITS, data, 0, IV_LENGTH));
            byte[] plain = cipher.doFinal(data, IV_LENGTH, data.length - IV_LENGTH);
            return new String(plain, StandardCharsets.UTF_8);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Falha ao descriptografar o campo.", e);
        }
    }

    private static SecretKeySpec requireKey() {
        if (key == null) {
            throw new IllegalStateException("Chave de criptografia não configurada (CRYPTO_KEY).");
        }
        return key;
    }
}
