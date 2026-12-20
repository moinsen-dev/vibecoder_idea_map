// Ollama-API -> llama-server (OpenAI-kompatibel) Übersetzer, nur für Messungen (Idea-Map-Code bleibt unverändert).
// Aufruf: node shim.mjs <listenPort> <llamaServerBase> <modelName>   z. B. node shim.mjs 11435 http://127.0.0.1:18090 qwen3.5-4b
import http from 'node:http';
import { appendFileSync } from 'node:fs';
const [port, base, model] = [Number(process.argv[2]), process.argv[3], process.argv[4]];
const log = process.env.SHIM_LOG;
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  if (req.url === '/api/tags') return send(200, { models: [{ name: model }] });
  if (req.url !== '/api/chat') return send(404, { error: 'nope' });
  const o = body.options ?? {};
  if (process.env.IDEAS_MAX) body.format.properties.ideas.maxItems = Number(process.env.IDEAS_MAX); // Experiment: weniger Ideen je Seite
  if (process.env.MAXTOK) o.num_predict = Number(process.env.MAXTOK); // Experiment: größere Ausgabegrenze
  if (process.env.PASS === 'ollama') { // Ollama-Durchleitung: nur Experiment-Änderungen (IDEAS_MAX, MAXTOK) anwenden
    try {
      const r = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, options: o }) });
      const j = await r.json();
      if (log) appendFileSync(log, JSON.stringify({ t: new Date().toISOString(), ollama: { total_duration: j.total_duration, load_duration: j.load_duration, prompt_eval_count: j.prompt_eval_count, prompt_eval_duration: j.prompt_eval_duration, eval_count: j.eval_count, eval_duration: j.eval_duration }, finish: j.done_reason, content: j.message?.content }) + '\n');
      return send(r.status, j);
    } catch (e) { return send(502, { error: String(e) }); }
  }
  const payload = {
    model, messages: body.messages, stream: false, temperature: o.temperature ?? 0, max_tokens: o.num_predict ?? 420,
    response_format: { type: 'json_schema', json_schema: { name: 'idea_map', strict: true, schema: body.format } },
    chat_template_kwargs: { enable_thinking: body.think !== false },
    ...(process.env.EXTRA ? JSON.parse(process.env.EXTRA) : {}),
  };
  try {
    const r = await fetch(`${base}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(process.env.LLAMA_KEY ? { authorization: `Bearer ${process.env.LLAMA_KEY}` } : {}) }, body: JSON.stringify(payload) });
    const j = await r.json();
    if (!r.ok) return send(500, { error: j });
    if (log) appendFileSync(log, JSON.stringify({ t: new Date().toISOString(), usage: j.usage, timings: j.timings, finish: j.choices?.[0]?.finish_reason, content: j.choices?.[0]?.message?.content }) + '\n');
    send(200, { message: { role: 'assistant', content: j.choices[0].message.content ?? '' }, done: true });
  } catch (e) { send(502, { error: String(e) }); }
}).listen(port, '127.0.0.1', () => console.log('shim on', port, '->', base));
