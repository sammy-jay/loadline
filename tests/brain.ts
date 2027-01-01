import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** Stands in for the AI service on this computer. `say` decides what it answers. */
export async function startBrain() {
  const asked: { system: string; text: string; files: number; headers: Record<string, unknown>; body: any }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
  const now = { say: (() => ({})) as (q: { system: string; text: string }) => unknown, stop: "end_turn", status: 200, usage: { input_tokens: 1000, output_tokens: 200 } };
  const server = createServer(async (q, r) => {
    let raw = ""; for await (const x of q) raw += x;
    const body = JSON.parse(raw), parts = body.messages[0].content, text = parts.at(-1).text;
    asked.push({ system: body.system, text, files: parts.length - 1, headers: q.headers, body });
    const out = now.say({ system: body.system, text });
    r.writeHead(now.status, { "content-type": "application/json" });
    r.end(JSON.stringify({ stop_reason: now.stop, usage: now.usage, content: [{ type: "thinking", thinking: "" }, { type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }] }));
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return { asked, now, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }) };
}
