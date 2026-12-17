package com.tcc.monolito;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class MonolitoApplication {

	/** Fuso de referência das datas do sistema ("hoje", fechamento do mês, recorrências). */
	static final String FUSO = "America/Sao_Paulo";

	public static void main(String[] args) {
		// O contêiner roda em UTC; sem isto, depois das 21h em Brasília o "hoje"
		// da API já seria o dia seguinte e lançamentos cairiam no mês errado.
		TimeZone.setDefault(TimeZone.getTimeZone(FUSO));
		SpringApplication.run(MonolitoApplication.class, args);
	}

}
