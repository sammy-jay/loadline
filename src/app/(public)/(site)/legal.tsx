import { APP_NAME } from "@/lib/app";
import type { ReactNode } from "react";
import { PageHead } from "./parts";

/** A page of plain text with a list of its headings. */
export function Legal({ title, lead, updated, parts }: { title: string; lead: string; updated: string; parts: [id: string, title: string, body: ReactNode][] }) {
  return <>
    <PageHead title={title} lead={lead} />
    <div className="band help"><nav aria-label="On this page">{parts.map(([id, t]) => <a key={id} href={`#${id}`}>{t}</a>)}</nav>
      <div className="prose legal"><p className="fine">Last updated {updated}.{process.env.LEGAL_NAME ? ` ${APP_NAME} is run by ${process.env.LEGAL_NAME}.` : ""}</p>{parts.map(([id, t, body]) => <section key={id} id={id}><h2>{t}</h2>{body}</section>)}</div></div>
  </>;
}
