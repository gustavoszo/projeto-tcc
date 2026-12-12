package com.tcc.monolito.controller;

import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.GetMapping;


@RestController 
@RequestMapping("/")
public class CheckController {

    @GetMapping("/check")
    public String check() {
        return "API is running! Received param";
    }
    
    @GetMapping("/")
    public String ok() {
        return "Ok";
    }

}
