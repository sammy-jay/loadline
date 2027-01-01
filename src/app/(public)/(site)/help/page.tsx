import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Link from "next/link";
import { LastWord, PageHead } from "../parts";
import { Questions } from "../questions";
import { TOPICS } from "./questions";

export const metadata: Metadata = { title: "Help", description: `How to set up ${APP_NAME}, record a day, work offline and manage access.`, alternates: { canonical: "/help" } };
export default function Page() {
  return <>
    <PageHead title="Help and questions" lead="Short answers about setting up, the daily work and what happens when the connection drops." />
    <div className="band help"><nav aria-label="Topics">{TOPICS.map((t) => <a key={t.id} href={`#${t.id}`}>{t.title}</a>)}<Link href="/contact">Ask us something else</Link></nav>
      <div>{TOPICS.map((t) => <section key={t.id} id={t.id}><h2>{t.title}</h2><Questions list={t.list} /></section>)}</div></div>
    <LastWord title="Still not sure? Look around first" text="Set up your company in a few minutes, or write to us with a question." />
  </>;
}
