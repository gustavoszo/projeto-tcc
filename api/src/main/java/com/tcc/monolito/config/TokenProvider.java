package com.tcc.monolito.config;

import java.util.Date;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import com.auth0.jwt.JWT;
import com.auth0.jwt.algorithms.Algorithm;
import com.auth0.jwt.exceptions.JWTVerificationException;

import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
public class TokenProvider {
    
    @Value("${jwt.expiration}")
    private long expirationTime;

    @Value("${jwt.key}")
    private String key;

    public String generateToken(Authentication authentication){
        UserDetails userDetails = (UserDetails) authentication.getPrincipal();
        return buildToken(userDetails.getUsername());
    }

    private String buildToken(String username){
        Date now = new Date();
        Date limit = new Date(now.getTime() + expirationTime);

        String token = JWT.create()
            .withIssuer("tcc-api")
            .withSubject(username)
            .withExpiresAt(limit)
            .sign(getSigningKey());
        return token;
    }

    private Algorithm getSigningKey() {
        return Algorithm.HMAC256(key);
    }

    public boolean isTokenValid(String token) {
        try {
            JWT.require(getSigningKey())
                .withIssuer("tcc-api")
                .build()
                .verify(token);
            return true;
        } catch(JWTVerificationException e) {
            log.error("Token inválido " + e.getMessage());
        }
        return false;
    }

    public String getUsernameFromToken(String token) {
        try {
            return JWT.require(getSigningKey())
                .withIssuer("tcc-api")
                .build()
                .verify(token)
                .getSubject();
        } catch(JWTVerificationException e) {
            log.error("Token inválido " +  e.getMessage()); 
        }
        return null;
    }

}

