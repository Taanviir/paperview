// The Model Context Protocol, as a server an agent starts and talks to over stdin and stdout, a
// JSON message on each line. Each request says which version it's in and who asks; there is no
// handshake, and clients that only know the versions with one are told so.
// https://modelcontextprotocol.io/specification. test/agents.test.js checks it.
const VERSION = '2026-07-28';
const KEY = 'io.modelcontextprotocol/';

// tools: as the protocol lists them. call(name, args, { client, signal, progress }) resolves with
// text, and rejects with what the agent should know went wrong. send(message): writes one.
function protocol({ info, instructions, tools, call, send }) {
  const running = new Map();  // request id -> its AbortController

  async function answer({ id, method, params = {} }) {
    const meta = params._meta || {};
    const version = meta[KEY + 'protocolVersion'];
    if (version !== VERSION) {
      const requested = version || params.protocolVersion || 'none';
      throw { code: -32022, message: `Unsupported protocol version: Paperview needs MCP ${VERSION} or newer clients, and got ${requested}`, data: { supported: [VERSION], requested } };
    }
    const complete = (result) => ({ resultType: 'complete', ...result, _meta: { [KEY + 'serverInfo']: info } });
    switch (method) {
      case 'server/discover': return complete({ supportedVersions: [VERSION], capabilities: { tools: {} }, instructions, ttlMs: 3600000, cacheScope: 'public' });
      case 'tools/list': return complete({ tools, ttlMs: 3600000, cacheScope: 'public' });
      case 'tools/call': {
        if (!tools.some((t) => t.name === params.name)) throw { code: -32602, message: `Unknown tool: ${params.name}` };
        const stop = new AbortController();
        running.set(id, stop);
        let n = 0;
        const progress = (message) => meta.progressToken !== undefined && !stop.signal.aborted
          && send({ jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken: meta.progressToken, progress: ++n, message } });
        try {
          const text = await call(params.name, params.arguments || {}, { client: meta[KEY + 'clientInfo'], signal: stop.signal, progress });
          return complete({ content: [{ type: 'text', text }], isError: false });
        } catch (e) {
          return complete({ content: [{ type: 'text', text: String(e?.message || e) }], isError: true });
        } finally {
          running.delete(id);
        }
      }
      default: throw { code: -32601, message: `Method not found: ${method}` };
    }
  }

  // Takes one line of input.
  return async (line) => {
    if (!line.trim()) return;
    let message;
    try { message = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    const { id, method } = message || {};
    if (method === 'notifications/cancelled') return running.get(message.params?.requestId)?.abort();
    if (id === undefined || id === null || typeof method !== 'string') return;  // the other notifications ask for nothing
    let reply;
    try { reply = { result: await answer(message) }; } catch (e) { reply = { error: e.code ? e : { code: -32603, message: String(e?.message || e) } }; }
    send({ jsonrpc: '2.0', id, ...reply });
  };
}

module.exports = { protocol };
