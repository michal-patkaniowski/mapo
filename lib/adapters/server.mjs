// The sockets of `mapo serve`: listens on 127.0.0.1 only, hands each request to the rules of lib/services/serve.mjs as plain data, and sends
// what they answer. Server-sent events tell the page when a thread file has changed (it looks at a snapshot once a second, only while a page is listening).
import http from "node:http";

/**
 * @param {import("../../types/index.js").ServeApi} api
 * @param {{ port?: number, maxBody?: number, pollMs?: number, log?: (line: string) => void }} [options]
 * @returns {Promise<{ port: number, close: () => Promise<void> }>}
 */
export function listen(api, { port = 0, maxBody = 256 * 1024, pollMs = 1000, log = () => {} } = {}) {
  /** @type {Set<http.ServerResponse>} */
  const clients = new Set();
  let last = "";
  /** @type {NodeJS.Timeout | null} */
  let timer = null;
  const poll = () => {
    let now = "";
    try { now = api.snapshot(); } catch (_) { return; }
    if (now === last) return;
    last = now;
    for (const c of clients) c.write("event: threads\ndata: {}\n\n");
  };

  const server = http.createServer((req, res) => {
    /** @type {Buffer[]} */
    const chunks = [];
    let size = 0, tooBig = false;
    req.on("data", (c) => { size += c.length; if (size > maxBody) tooBig = true; else chunks.push(c); });
    req.on("end", () => {
      const address = server.address();
      const at = typeof address === "object" && address ? address.port : 0;
      if (tooBig) { res.writeHead(413, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "too large" })); return; }
      /** @type {import("../../types/index.js").ServeResponse} */
      let out;
      try {
        out = api.handle({ method: req.method ?? "GET", url: req.url ?? "/", headers: /** @type {Record<string, string | undefined>} */ (req.headers), body: Buffer.concat(chunks).toString("utf8") }, at);
      } catch (e) {
        log(`error: ${/** @type {Error} */ (e).message}`);
        out = { status: 500, type: "application/json", body: JSON.stringify({ error: "the process failed; see its terminal" }) };
      }
      if (out.note) log(out.note);
      if (out.events) {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
        res.write("retry: 3000\n\n");
        if (!clients.size) { try { last = api.snapshot(); } catch (_) { last = ""; } }
        clients.add(res);
        if (!timer) timer = setInterval(poll, pollMs);
        // what the rules announce (a run's text as it arrives, its end) goes to every page that listens
        const off = api.subscribe((name, data) => res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
        res.on("close", () => { off(); clients.delete(res); if (!clients.size && timer) { clearInterval(timer); timer = null; } });
        return;
      }
      res.writeHead(out.status, { "Content-Type": out.type ?? "text/plain", ...(out.headers ?? {}) }).end(out.body ?? "");
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const address = /** @type {import("node:net").AddressInfo} */ (server.address());
      resolve({
        port: address.port,
        close: () => new Promise((done) => { if (timer) clearInterval(timer); for (const c of clients) c.end(); server.close(() => done()); server.closeAllConnections?.(); }),
      });
    });
  });
}
