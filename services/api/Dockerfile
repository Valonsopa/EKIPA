# EKIPA API image (T08). Multi-stage: Maven builds the jar, a JRE-only image runs it as a non-root user.
# Build:  docker build -t ekipa-api:latest services/api
# Run:    see infra/docker-compose.prod.yml and docs/runbooks/deploy.md. Flyway migrates the database on start-up.
# The image holds no secrets: every secret comes from the environment at run time (infra/.env.example).
# Plain Dockerfile syntax only (no BuildKit-only features), so the classic builder and Testcontainers can build it.

# ---- Build --------------------------------------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
# Dependencies first: this layer stays cached until pom.xml changes.
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src/main src/main
# The tests run outside the image (npm test / CI); here only the application is compiled and packaged.
RUN mvn -B -q -Dmaven.test.skip=true package \
    && cp target/ekipa-api-*.jar /build/ekipa-api.jar

# ---- Run ----------------------------------------------------------------------------------------------------
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/ekipa-api.jar /app/ekipa-api.jar
# A fixed unprivileged user id (the base image has no useradd); the server writes nothing but /tmp.
USER 10001:10001
ENV PORT=8080 \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
# /actuator/health is public and answers only UP or DOWN (it includes the database connection).
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=4 \
    CMD curl -fsS "http://127.0.0.1:${PORT}/actuator/health" > /dev/null || exit 1
ENTRYPOINT ["java", "-jar", "/app/ekipa-api.jar"]
