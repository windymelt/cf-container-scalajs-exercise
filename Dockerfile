FROM virtuslab/scala-cli:latest

COPY server.scala /app/server.scala
WORKDIR /app

EXPOSE 8080
ENTRYPOINT []
CMD ["scala-cli", "run", "/app/server.scala"]
