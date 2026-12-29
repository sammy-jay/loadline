import type { IconName } from "@/components/icons";

export type Entry = { group: string; icon: IconName; title: string; sub: string; pill?: string; tone?: "red" | "yellow" | "green" | "blue" | "grey"; href: string; name: string; serial: string; waybill: string };
export type SearchIn = "all" | "name" | "serial" | "waybill";

/** The same search runs on the server and on the copy kept for working offline. */
export function searchEntries(entries: Entry[], typed: string, where: SearchIn, most = 40): Entry[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries.filter((e) => {
    const text = (where === "all" ? `${e.name} ${e.serial} ${e.waybill}` : e[where]).toLowerCase();
    return words.every((w) => text.includes(w));
  }).slice(0, most);
}
