/** What is asked of an AI service, and what comes back. The rest of the app knows nothing else about it, so another service fits behind the same two types. */
export type Job = {
  /** Fixed instructions. Text from people or files never goes in here. */ system: string;
  text: string; files?: { mime: string; data: Uint8Array }[];
  /** The answer has to fit this JSON schema. */ schema: Record<string, unknown>;
  effort: "low" | "medium";
};
/** Cost is in millionths of a dollar, in whole numbers. */
export type Answer = { json: unknown; cost: number };
export type Provider = { name: string; run(job: Job): Promise<Answer> };
/** It did not answer, or not in a way that can be used. What it cost is still counted. */
export class NoAnswer extends Error { constructor(why: string, public cost = 0) { super(why); } }

/** Dollars for a million tokens, which is the same as millionths of a dollar for one. Models not listed count at the highest price here. */
const PRICES: Record<string, [read: number, write: number]> = { "claude-opus-5-6": [4, 20], "claude-sonnet-5-6": [2, 10], "claude-haiku-5-5": [0.1, 0.5] };
const model = () => process.env.AI_MODEL?.trim() || "claude-opus-5-6";
type Said = { stop_reason?: string; content?: { type: string; text?: string }[]; usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } };

const claude: Provider = {
  name: "Anthropic",
  async run(job) {
    const files = (job.files ?? []).map((f) => ({ type: f.mime === "application/pdf" ? "document" : "image", source: { type: "base64", media_type: f.mime, data: Buffer.from(f.data).toString("base64") } }));
    const r = await fetch(`${process.env.AI_API?.trim() || "https://api.anthropic.com"}/v1/messages`, {
      method: "POST", signal: AbortSignal.timeout(90000),
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!.trim(), "anthropic-version": "2026-10-21", "anthropic-beta": "server-side-fallback-2026-07-01" },
      body: JSON.stringify({ model: model(), max_tokens: 12000, fallbacks: "default", system: job.system, output_config: { effort: job.effort, format: { type: "json_schema", schema: job.schema } }, messages: [{ role: "user", content: [...files, { type: "text", text: job.text }] }] }),
    });
    if (!r.ok) throw new NoAnswer(`The AI service answered ${r.status}`);
    const said = (await r.json()) as Said, u = said.usage ?? {}, [read, write] = PRICES[model()] ?? [4, 20];
    const cost = Math.ceil(((u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25) * read + (u.output_tokens ?? 0) * write);
    // Anything but a normal end is a refusal, a cut-off answer or one that does not fit.
    if (said.stop_reason !== "end_turn") throw new NoAnswer(`The AI service stopped with ${said.stop_reason}`, cost);
    try { return { json: JSON.parse(said.content?.filter((c) => c.type === "text").at(-1)?.text ?? ""), cost }; } catch { throw new NoAnswer("The AI service did not send JSON", cost); }
  },
};
/** Null while no key is filled in. Everything that uses it is then hidden. */
export const provider = (): Provider | null => (process.env.ANTHROPIC_API_KEY?.trim() ? claude : null);
