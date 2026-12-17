# Imagem da API (Spring Boot). Usada no docker-compose local e no AWS ECS Fargate.
# Nenhum segredo entra na imagem: banco, CORS, Gemini, JWT e criptografia
# chegam por variáveis de ambiente (no ECS, definidas na task definition,
# com as senhas vindas do Secrets Manager).

# ---------- Etapa 1: build (Maven + JDK 21) ----------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
# Baixa as dependências primeiro para aproveitar o cache de camadas do Docker
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q package -DskipTests

# ---------- Etapa 2: execução (apenas JRE) ----------
FROM eclipse-temurin:21-jre
WORKDIR /app
# Usuário sem privilégios de administrador dentro do contêiner
RUN useradd --system --uid 1001 appuser
COPY --from=build /app/target/monolito-*.jar app.jar
USER appuser

# Porta da API (mesma do docker-compose e do target group do Load Balancer)
ENV SERVER_PORT=8080
ENV TZ=America/Sao_Paulo
# A JVM usa até 75% da memória do contêiner (ex.: ~768 MB numa task de 1 GB)
ENV JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
