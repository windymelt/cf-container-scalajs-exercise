import { Container } from "@cloudflare/containers";

export class ScalaCompilerContainer extends Container {
  defaultPort = 8080;
  sleepAfter = "5m";

  // Scala CLI + JVM の起動には時間がかかるためタイムアウトを延長する
  override async fetch(request: Request): Promise<Response> {
    await this.startAndWaitForPorts(8080, { portReadyTimeoutMS: 60_000 });
    return super.fetch(request);
  }
}

interface Env {
  SCALA_COMPILER: DurableObjectNamespace;
  LOADER: WorkerLoader;
}

const SCALA_CODE = `//> using platform js

import scala.scalajs.js.annotation._

@JSExportTopLevel("handleRequest")
def handleRequest(input: String): String =
  val n = input.trim.toInt
  def factorial(n: Int): Long =
    if n <= 1 then 1L
    else n.toLong * factorial(n - 1)
  n.toString + "! = " + factorial(n).toString`;

const WRAPPER_JS = `
import { handleRequest } from './user.mjs';
export default {
  async fetch(request) {
    const input = await request.text();
    const result = handleRequest(input);
    return new Response(String(result));
  }
};
`;

function executeDynamic(env: Env, js: string, input: string): Promise<Response> {
  const worker = env.LOADER.load({
    compatibilityDate: "2025-06-19",
    mainModule: "wrapper.js",
    modules: {
      "wrapper.js": WRAPPER_JS,
      "user.mjs": { js },
    },
    globalOutbound: null,
  });
  return worker
    .getEntrypoint()
    .fetch(new Request("https://worker/", { method: "POST", body: input }));
}

function getHtml(): string {
  const escapedCode = SCALA_CODE.replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const jsCode = JSON.stringify(SCALA_CODE).replace(/<\//g, "<\\/");

  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scala.js on Cloudflare</title>
<style>
:root {
  --ground:   #0D1117;
  --surface:  #161B27;
  --border:   #252D3D;
  --text:     #CDD3DE;
  --dim:      #5A6478;
  --accent:   #E9A500;
  --success:  #3FB07A;
  --error:    #E05C5C;
  --mono: 'Cascadia Code','Fira Code','JetBrains Mono',ui-monospace,monospace;
  --sans: system-ui,-apple-system,'Segoe UI',sans-serif;
}
*,*::before,*::after { box-sizing: border-box; margin: 0; padding: 0; }
html { font-size: 15px; }
body {
  background: var(--ground);
  color: var(--text);
  font-family: var(--sans);
  min-height: 100vh;
  line-height: 1.6;
}

/* ── Header ── */
.hd {
  border-bottom: 1px solid var(--border);
  padding: 1.25rem 2rem;
  display: flex;
  align-items: center;
  gap: 1rem;
}
.hd-title {
  font-family: var(--mono);
  font-size: 1rem;
  font-weight: 500;
  color: var(--text);
  letter-spacing: .02em;
}
.hd-title em {
  color: var(--accent);
  font-style: normal;
}
.hd-sub {
  font-size: .75rem;
  color: var(--dim);
}
.hd-badge {
  margin-left: auto;
  font-family: var(--mono);
  font-size: .65rem;
  color: var(--accent);
  border: 1px solid rgba(233,165,0,.4);
  padding: .2em .65em;
  border-radius: 2px;
}

/* ── Layout ── */
.wrap {
  max-width: 980px;
  margin: 0 auto;
  padding: 2rem;
  display: grid;
  grid-template-columns: 1fr 360px;
  gap: 2rem;
  align-items: start;
}

/* ── Code panel (left) ── */
.code-panel { position: sticky; top: 2rem; }
.eyebrow {
  font-family: var(--mono);
  font-size: .65rem;
  color: var(--dim);
  letter-spacing: .12em;
  text-transform: uppercase;
  margin-bottom: .6rem;
}
.code-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
}
.code-bar {
  padding: .5rem 1rem;
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: .75rem;
}
.dots { display: flex; gap: 5px; }
.dots b {
  display: block; width: 10px; height: 10px;
  border-radius: 50%; background: var(--border);
}
.dots b:nth-child(1) { background: #E05C5C; }
.dots b:nth-child(2) { background: #E9A500; }
.dots b:nth-child(3) { background: #3FB07A; }
.code-filename {
  font-family: var(--mono);
  font-size: .7rem;
  color: var(--dim);
}
pre.src {
  padding: 1.2rem 1.5rem;
  font-family: var(--mono);
  font-size: .82rem;
  line-height: 1.8;
  overflow-x: auto;
  color: var(--text);
  tab-size: 2;
}

/* ── Sidebar (right) ── */
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 1.1rem 1.25rem;
  margin-bottom: .875rem;
}
.card-label {
  font-family: var(--mono);
  font-size: .65rem;
  color: var(--dim);
  letter-spacing: .12em;
  text-transform: uppercase;
  margin-bottom: .6rem;
}
.input-row { display: flex; align-items: center; gap: .75rem; }
input[type="number"] {
  background: var(--ground);
  border: 1px solid var(--border);
  color: var(--text);
  font-family: var(--mono);
  font-size: 1.5rem;
  width: 76px;
  padding: .3em .5em;
  border-radius: 4px;
  text-align: center;
  -moz-appearance: textfield;
}
input[type="number"]::-webkit-inner-spin-button,
input[type="number"]::-webkit-outer-spin-button { opacity: 0; }
input[type="number"]:focus { outline: none; border-color: var(--accent); }
.input-hint { font-size: .75rem; color: var(--dim); }

.run-btn {
  width: 100%;
  background: var(--accent);
  color: #0D1117;
  border: none;
  border-radius: 4px;
  font-family: var(--mono);
  font-size: .88rem;
  font-weight: 700;
  padding: .7em 1em;
  cursor: pointer;
  letter-spacing: .04em;
  margin-top: .875rem;
  transition: opacity .15s, transform .1s;
}
.run-btn:hover:not(:disabled) { opacity: .85; }
.run-btn:active:not(:disabled) { transform: scale(.98); }
.run-btn:disabled { opacity: .3; cursor: not-allowed; }

/* ── Pipeline ── */
.pipeline { padding: .75rem 1.25rem; }
.step {
  display: flex;
  align-items: center;
  gap: .75rem;
  padding: .55rem 0;
  font-family: var(--mono);
  font-size: .78rem;
  color: var(--dim);
  transition: color .2s;
}
.step + .step { border-top: 1px solid var(--border); }
.step-dot {
  width: 16px; height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--border);
  flex-shrink: 0;
  position: relative;
  display: flex; align-items: center; justify-content: center;
}
.step-lbl { flex: 1; }
.step-dur { color: var(--dim); font-size: .68rem; }

.step.running { color: var(--accent); }
.step.running .step-dot {
  border-color: var(--accent);
  border-top-color: transparent;
  animation: spin .7s linear infinite;
}
.step.done { color: var(--text); }
.step.done .step-dot {
  background: var(--success); border-color: var(--success);
}
.step.done .step-dot::after {
  content: '';
  display: block;
  width: 5px; height: 3px;
  border-left: 1.5px solid #0D1117;
  border-bottom: 1.5px solid #0D1117;
  transform: rotate(-45deg) translate(1px, -1px);
}
.step.err .step-dot {
  background: var(--error); border-color: var(--error);
}
.step.err .step-dot::after {
  content: '×';
  font-size: .65rem;
  color: white;
  line-height: 1;
}
.step.err { color: var(--error); }

@keyframes spin { to { transform: rotate(360deg); } }

/* ── Result ── */
.result-card { overflow: hidden; }
.result-card.ok { border-color: rgba(63,176,122,.3); }
.result-card.ng { border-color: rgba(224,92,92,.3); }
.result-hd {
  padding: .5rem 1.25rem;
  border-bottom: 1px solid var(--border);
  font-family: var(--mono);
  font-size: .65rem;
  color: var(--dim);
  letter-spacing: .1em;
  text-transform: uppercase;
}
.result-body {
  padding: 1.1rem 1.25rem;
  font-family: var(--mono);
  font-size: 1.2rem;
  font-weight: 600;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-all;
  line-height: 1.5;
}
.result-body.ng { color: var(--error); font-size: .78rem; font-weight: 400; }

.hidden { display: none !important; }

/* ── Footer ── */
.ft {
  margin-top: 3rem;
  padding: 1.5rem 2rem;
  border-top: 1px solid var(--border);
  font-size: .72rem;
  color: var(--dim);
  text-align: center;
}
.ft a { color: var(--dim); }

/* ── Responsive ── */
@media (max-width: 680px) {
  .wrap { grid-template-columns: 1fr; padding: 1rem; gap: 1rem; }
  .code-panel { position: static; }
  .hd { padding: 1rem; }
  .hd-badge, .hd-sub { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .step.running .step-dot { animation: none; }
  .run-btn { transition: none; }
}
</style>
</head>
<body>

<header class="hd">
  <span class="hd-title">scala<em>.</em>js → cloudflare</span>
  <span class="hd-sub">Container compile &middot; Dynamic Worker execute</span>
  <span class="hd-badge">BETA</span>
</header>

<main class="wrap">

  <section class="code-panel">
    <p class="eyebrow">Scala Source</p>
    <div class="code-card">
      <div class="code-bar">
        <div class="dots"><b></b><b></b><b></b></div>
        <span class="code-filename">Main.scala</span>
      </div>
      <pre class="src">${escapedCode}</pre>
    </div>
  </section>

  <aside>
    <div class="card">
      <p class="card-label">Input &mdash; n</p>
      <div class="input-row">
        <input type="number" id="n" value="10" min="1" max="20">
        <span class="input-hint">1 〜 20 の整数</span>
      </div>
      <button class="run-btn" id="run">Compile &amp; Run &#9654;</button>
    </div>

    <div class="card hidden" id="pipeline">
      <div class="step pending" id="s1">
        <div class="step-dot"></div>
        <span class="step-lbl">Container &middot; Scala.js compile</span>
        <span class="step-dur" id="d1"></span>
      </div>
      <div class="step pending" id="s2">
        <div class="step-dot"></div>
        <span class="step-lbl">Dynamic Worker &middot; execute</span>
        <span class="step-dur" id="d2"></span>
      </div>
    </div>

    <div class="card result-card hidden" id="rc">
      <div class="result-hd" id="rh">Result</div>
      <div class="result-body" id="rb"></div>
    </div>
  </aside>

</main>

<footer class="ft">
  Cloudflare Container (Scala CLI) + Dynamic Workers &mdash;
  <a href="https://developers.cloudflare.com/containers/" target="_blank" rel="noopener">containers</a> &middot;
  <a href="https://developers.cloudflare.com/dynamic-workers/" target="_blank" rel="noopener">dynamic-workers</a>
</footer>

<script>
(function () {
  var CODE = ${jsCode};
  var btn  = document.getElementById('run');
  var nEl  = document.getElementById('n');
  var pipe = document.getElementById('pipeline');
  var s1   = document.getElementById('s1');
  var s2   = document.getElementById('s2');
  var d1   = document.getElementById('d1');
  var d2   = document.getElementById('d2');
  var rc   = document.getElementById('rc');
  var rh   = document.getElementById('rh');
  var rb   = document.getElementById('rb');

  function setState(el, cls) { el.className = 'step ' + cls; }
  function ms(n) { return n >= 1000 ? (n / 1000).toFixed(1) + 's' : n + 'ms'; }

  function showResult(ok, text) {
    rc.className = 'card result-card ' + (ok ? 'ok' : 'ng');
    rh.textContent = ok ? 'Result' : 'Error';
    rb.className = 'result-body' + (ok ? '' : ' ng');
    rb.textContent = text;
    rc.classList.remove('hidden');
  }

  btn.addEventListener('click', function () {
    var n = nEl.value || '10';
    btn.disabled = true;
    rc.classList.add('hidden');
    pipe.classList.remove('hidden');
    setState(s1, 'running');
    setState(s2, 'pending');
    d1.textContent = '';
    d2.textContent = '';

    var t0 = Date.now();

    fetch('/compile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: CODE })
    })
    .then(function (r) {
      return r.json().then(function (data) { return { ok: r.ok, data: data }; });
    })
    .then(function (res) {
      var t1 = Date.now();
      d1.textContent = ms(t1 - t0);
      if (!res.ok || res.data.error) {
        setState(s1, 'err');
        showResult(false, res.data.error || JSON.stringify(res.data));
        btn.disabled = false;
        return;
      }
      setState(s1, 'done');
      setState(s2, 'running');

      return fetch('/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ js: res.data.js, input: n })
      })
      .then(function (r2) { return r2.text(); })
      .then(function (result) {
        var t2 = Date.now();
        d2.textContent = ms(t2 - t1);
        setState(s2, 'done');
        showResult(true, result);
        btn.disabled = false;
      });
    })
    .catch(function (err) {
      setState(s1, 'err');
      showResult(false, err.message || 'Network error');
      btn.disabled = false;
    });
  });
}());
</script>

</body>
</html>`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return new Response(getHtml(), {
        headers: { "Content-Type": "text/html; charset=UTF-8" },
      });
    }

    // フロントエンドからのステップ1: コンテナでコンパイル
    if (url.pathname === "/compile" && request.method === "POST") {
      const { code } = await request.json<{ code: string }>();
      const containerId = env.SCALA_COMPILER.idFromName("compiler-1");
      const container = env.SCALA_COMPILER.get(containerId);
      const resp = await container.fetch("http://container/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = await resp.text();
      return new Response(body, {
        status: resp.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    // フロントエンドからのステップ2: Dynamic Workerで実行
    if (url.pathname === "/execute" && request.method === "POST") {
      const { js, input } = await request.json<{ js: string; input: string }>();
      const result = await executeDynamic(env, js, input);
      return new Response(await result.text());
    }

    // 結合エンドポイント（後方互換）
    if (url.pathname === "/compile-and-run" && request.method === "POST") {
      const { code, input } = await request.json<{ code: string; input: string }>();
      const containerId = env.SCALA_COMPILER.idFromName("compiler-1");
      const container = env.SCALA_COMPILER.get(containerId);
      const compileResp = await container.fetch("http://container/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const compileBody = await compileResp.text();
      if (!compileResp.ok) {
        return new Response(
          `Compile error (HTTP ${compileResp.status}): ${compileBody}`,
          { status: 400 }
        );
      }
      const { js: userMjs } = JSON.parse(compileBody) as { js: string };
      const result = await executeDynamic(env, userMjs, input);
      return new Response(await result.text());
    }

    // コンテナをバイパスして LOADER 単体テスト用
    if (url.pathname === "/test-loader" && request.method === "POST") {
      const { js, input } = await request.json<{ js: string; input: string }>();
      const result = await executeDynamic(env, js, input);
      return new Response(await result.text());
    }

    return new Response("Not found", { status: 404 });
  },
};
