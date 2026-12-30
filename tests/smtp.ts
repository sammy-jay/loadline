import { createServer, type Socket } from "node:net";

export type Caught = { from: string; to: string[]; text: string };
/** A mail server that keeps what it gets. `say` can turn an address down, or a whole connection. */
export async function catchMail(say: { rcpt?(to: string): string | null; auth?(): string | null } = {}, port = 0) {
  const got: Caught[] = [];
  const open = new Set<Socket>();
  const server = createServer((s) => {
    open.add(s); s.once("close", () => open.delete(s));
    let buffer = "", data = false, m: Caught = { from: "", to: [], text: "" };
    const reply = (x: string) => s.write(`${x}\r\n`);
    reply("220 catcher");
    s.on("error", () => {});
    s.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (data) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end < 0) return;
          got.push({ ...m, text: buffer.slice(0, end).replace(/^\.\./gm, ".") }); buffer = buffer.slice(end + 5); data = false; m = { from: "", to: [], text: "" };
          reply("250 kept"); continue;
        }
        const n = buffer.indexOf("\r\n");
        if (n < 0) return;
        const line = buffer.slice(0, n), word = line.slice(0, 4).toUpperCase(), address = line.match(/<(.*?)>/)?.[1] ?? "";
        buffer = buffer.slice(n + 2);
        if (word === "EHLO") { reply("250-catcher"); reply("250 AUTH PLAIN LOGIN"); }
        else if (word === "AUTH") reply(say.auth?.() ?? "235 welcome");
        else if (word === "MAIL") { m.from = address; reply("250 ok"); }
        else if (word === "RCPT") { const no = say.rcpt?.(address); if (!no) m.to.push(address); reply(no ?? "250 ok"); }
        else if (word === "DATA") { data = true; reply("354 go on"); }
        else if (word === "QUIT") { reply("221 bye"); s.end(); }
        else reply("250 ok");
      }
    });
  });
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  return { got, port: (server.address() as { port: number }).port, stop: () => new Promise<void>((ok) => { server.close(() => ok()); open.forEach((s) => s.destroy()); }) };
}
