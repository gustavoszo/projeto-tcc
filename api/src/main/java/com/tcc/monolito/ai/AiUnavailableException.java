package com.tcc.monolito.ai;

/** O modelo de linguagem não respondeu a tempo ou devolveu erro. */
public class AiUnavailableException extends RuntimeException {
    public AiUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
