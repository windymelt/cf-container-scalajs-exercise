//> using scala 3.8.3

import com.sun.net.httpserver.{HttpExchange, HttpHandler, HttpServer}
import java.net.InetSocketAddress
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.util.concurrent.Executors
import scala.sys.process.*

def jsonStr(s: String): String =
  "\"" + s
    .replace("\\", "\\\\")
    .replace("\"", "\\\"")
    .replace("\n", "\\n")
    .replace("\r", "\\r")
    .replace("\t", "\\t") + "\""

// "code" キーの文字列値を JSON から抽出（バックスラッシュエスケープに対応）
def extractCode(json: String): Option[String] =
  val start = json.indexOf("\"code\"")
  if start < 0 then return None
  val colon = json.indexOf(':', start)
  if colon < 0 then return None
  val quote = json.indexOf('"', colon + 1)
  if quote < 0 then return None
  var i = quote + 1
  val sb = new StringBuilder
  var done = false
  while i < json.length && !done do
    json.charAt(i) match
      case '"' => done = true
      case '\\' if i + 1 < json.length =>
        json.charAt(i + 1) match
          case '"'  => sb.append('"');  i += 2
          case '\\' => sb.append('\\'); i += 2
          case 'n'  => sb.append('\n'); i += 2
          case 'r'  => sb.append('\r'); i += 2
          case 't'  => sb.append('\t'); i += 2
          case c    => sb.append('\\'); sb.append(c); i += 2
      case c => sb.append(c); i += 1
  if done then Some(sb.toString) else None

def send(ex: HttpExchange, status: Int, body: String): Unit =
  val bytes = body.getBytes(StandardCharsets.UTF_8)
  ex.getResponseHeaders.set("Content-Type", "application/json; charset=UTF-8")
  ex.sendResponseHeaders(status, bytes.length)
  ex.getResponseBody.write(bytes)
  ex.getResponseBody.close()

@main def main(): Unit =
  val server = HttpServer.create(new InetSocketAddress("0.0.0.0", 8080), 0)
  server.createContext("/compile", new HttpHandler {
    def handle(ex: HttpExchange): Unit =
      if ex.getRequestMethod == "POST" then
        val body = String(ex.getRequestBody.readAllBytes(), StandardCharsets.UTF_8)
        extractCode(body) match
          case None =>
            send(ex, 400, """{"error":"missing field: code"}""")
          case Some(code) =>
            val dir = Files.createTempDirectory("scala-compile")
            try
              val src = dir.resolve("Main.scala")
              val out = dir.resolve("user.mjs")
              Files.writeString(src, code)
              val stderr = new StringBuilder
              val rc = Process(
                Seq("scala-cli", "--power", "package", "--js",
                    "--js-module-kind", "esmodule",
                    src.toString, "-o", out.toString, "--force"),
                dir.toFile
              ).!(ProcessLogger(_ => (), e => { stderr.append(e).append('\n') }))
              if rc != 0 then
                send(ex, 400, s"""{"error":${jsonStr(stderr.toString)}}""")
              else
                send(ex, 200, s"""{"js":${jsonStr(Files.readString(out))}}""")
            finally
              Option(dir.toFile.listFiles()).foreach(_.foreach(_.delete()))
              dir.toFile.delete()
      else
        send(ex, 405, """{"error":"method not allowed"}""")
  })
  server.setExecutor(Executors.newFixedThreadPool(4))
  server.start()
  System.out.println("Server started on port 8080")
