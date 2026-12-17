package com.tcc.monolito.exception;

/** Pedido válido, mas que conflita com um dado já existente (HTTP 409). */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
