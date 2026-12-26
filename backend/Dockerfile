FROM eclipse-temurin:21.0.13.1_2-jdk-noble AS build
WORKDIR /build
ENV MAVEN_OPTS="-Xmx768m -XX:ActiveProcessorCount=2"
COPY mvnw pom.xml ./
COPY .mvn/wrapper/maven-wrapper.properties .mvn/wrapper/
RUN sed -i 's/\r$//' mvnw && chmod 0755 mvnw
COPY src/main/java/ src/main/java/
COPY src/main/resources/application.yml src/main/resources/
COPY src/main/resources/db/migration/V*.sql src/main/resources/db/migration/
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp -Dmaven.test.skip=true package \
    && cp target/backend-*.jar /build/app.jar

FROM eclipse-temurin:21.0.13.1_2-jre-alpine-3.24
RUN addgroup -S -g 10001 app && adduser -S -D -H -u 10001 -G app app
WORKDIR /app
COPY --from=build /build/app.jar ./app.jar
USER 10001:10001
ENTRYPOINT ["java","-XX:+UseContainerSupport","-XX:MaxRAMPercentage=55","-XX:InitialRAMPercentage=15","-XX:ActiveProcessorCount=2","-XX:+ExitOnOutOfMemoryError","-jar","/app/app.jar"]
