package com.tcc.monolito.ai;

import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

/**
 * Minimização de dados (LGPD, art. 6º, III): remove identificadores pessoais
 * que o usuário possa digitar antes que o texto seja salvo ou enviado à LLM.
 * Não precisa ser perfeito; o objetivo é evitar que CPF, cartão, e-mail e
 * telefone saiam do servidor por descuido.
 */
@Component
public class PiiMasker {

    public static final String MASK = "[REMOVIDO]";

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");
    private static final Pattern CPF = Pattern.compile("\\b\\d{3}\\.?\\d{3}\\.?\\d{3}-?\\d{2}\\b");
    private static final Pattern CNPJ = Pattern.compile("\\b\\d{2}\\.?\\d{3}\\.?\\d{3}/?\\d{4}-?\\d{2}\\b");
    private static final Pattern CARD = Pattern.compile("\\b(?:\\d[ -]?){13,19}\\b");
    private static final Pattern PHONE = Pattern.compile("(?:\\+?55\\s?)?\\(?\\b\\d{2}\\)?\\s?9?\\d{4}[- ]?\\d{4}\\b");

    public String mask(String text) {
        if (text == null || text.isBlank()) {
            return text;
        }
        String result = EMAIL.matcher(text).replaceAll(MASK);
        result = CNPJ.matcher(result).replaceAll(MASK);
        result = CPF.matcher(result).replaceAll(MASK);
        result = CARD.matcher(result).replaceAll(MASK);
        result = PHONE.matcher(result).replaceAll(MASK);
        return result;
    }
}
