/** JSON that keeps dates as dates, so a page gets the same records however it asks for them. */
export const pack = (x: unknown) => JSON.stringify(x, function (this: Record<string, unknown>, k, v) { const raw = this[k]; return raw instanceof Date ? { $date: +raw } : v; });
export const unpack = (text: string) => JSON.parse(text, (_, v) => (v && typeof v === "object" && "$date" in v ? new Date(v.$date as number) : v));
