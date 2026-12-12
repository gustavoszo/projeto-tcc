package com.tcc.monolito.exception;

public class EmailUniqueValidationException extends RuntimeException {

    public EmailUniqueValidationException(String message) {
        super(message);
    }

}
