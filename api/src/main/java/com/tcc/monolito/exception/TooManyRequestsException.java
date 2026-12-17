package com.tcc.monolito.exception;

/** Limite de requisições excedido (HTTP 429). */
public class TooManyRequestsException extends RuntimeException {

    public TooManyRequestsException(String message) {
        super(message);
    }
}
