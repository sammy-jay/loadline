import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { getSession } from "@/lib/auth";
import { allow } from "@/lib/limits";
import { dMonthYear } from "@/lib/dates";
import { money, plural } from "@/lib/format";
import { costUntil } from "@/lib/hire";
import { tokenId } from "@/lib/passwords";
import { can } from "@/lib/roles";
import { other, sidesOf } from "@/lib/sides";
import { stepText } from "@/lib/steps";
import { readKey } from "@/share/company";
import { Split } from "../../split";
import { AnswerForm, ConnectForm, DeclineForm } from "./form";

export const metadata: Metadata = { title: "A hire to confirm", robots: { index: false }, referrer: "no-referrer" };
/** What someone at the other company sees, with or without an account. Only the one hire the link is for. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, db = await getDb(), found = await readKey(db, token);
  if (found) await allow(db, `look:${tokenId(token)}`, 300, 60);
  if (!found || found.share?.status === "stopped") return <Split line="One record of each hire, the same for both companies."><div><h1 className="door-h">This link no longer works</h1><p className="m">The sharing was stopped, or the link is too old. Ask for a new one.</p></div><p><Link href="/">Go to the front page</Link></p></Split>;
  const { link, key, share: sh } = found, s = await getSession(), steps = sh ? await db.shareSteps.find({ shareId: sh.id }, { sort: { id: -1 } }) : [], open = steps.find((x) => x.status === "open" && x.side !== key.side), waits = steps.find((x) => x.status === "open" && x.side === key.side);
  const side = other(link.fromSide), mine = s && link.status === "invited" && s.company.id !== link.fromId, fits = mine && can(s.user.role, "People and roles", "Full") && sidesOf(s.company.kind).includes(side);
  const parties = fits ? (await db.contractors.find({ companyId: s.company.id })).filter((c) => (c.side === "out" ? "out" : "in") === side && !c.linkId).map((c): [number, string] => [c.id, c.name]) : [], cost = sh ? costUntil({ ...sh, returnedOn: null }, sh.offOn ?? sh.endOn) : null;
  return (
    <Split line="One record of each hire, the same for both companies." width={460}>
      <div><h1 className="door-h">{sh ? sh.item : `${link.fromName} invites you`}</h1><p className="m">{sh ? `${link.fromName} shares this hire with ${link.toName}.` : `${link.who ? `${link.who}, ` : ""}${link.toName} can work from the same hire records as ${link.fromName}.`}</p></div>
      {sh && <div className="facts">
        {([["Serial number", sh.serial], ["Site", sh.site], ["On hire from", dMonthYear(sh.startOn)], [sh.offOn ? "Last day" : "Planned off-hire", dMonthYear(sh.offOn ?? sh.endOn)], ["Day rate", money(sh.dayRate, sh.currency)], ["Standby rate", sh.standbyRate === null ? "" : money(sh.standbyRate, sh.currency)], [sh.offOn ? "In all" : "Planned in all", cost ? `${money(cost.cost, sh.currency)} for ${plural(cost.days, "day")}` : ""]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}
      </div>}
      {sh && link.status === "invited" && (open ? <AnswerForm key={open.id} token={token} step={{ id: open.id, text: stepText(open, sh.currency), note: open.note, who: open.who, company: open.company, from: dMonthYear(open.from), name: link.who ?? "" }} /> : <p className="note" role="status">{waits ? `${link.fromName} has to answer now: ${stepText(waits, sh.currency)}` : "Both companies agree on everything above. Nothing is waiting for you."}</p>)}
      {steps.length > 0 && sh && <details className="past"><summary>What was said so far</summary>{steps.map((x) => <p key={x.id}><b>{stepText(x, sh.currency)}</b><span className="s">{x.who}, {x.company}, {dMonthYear(x.at.toISOString().slice(0, 10))}. {x.status === "open" ? "Waiting" : x.status === "agreed" ? `Agreed by ${x.answerWho}` : x.status === "disagreed" ? `${x.answerWho} disagreed` : x.status === "answered" ? "Another date was named" : "Taken back"}{x.reason ? `: ${x.reason}` : ""}</span></p>)}</details>}
      {link.status === "open" ? <p className="note green">{s && s.company.id === link.toId ? <>This is in your own account now. <Link href="/rentals">Open your hires</Link></> : <>{link.toName} is connected. <Link href="/sign-in">Sign in</Link> to see it there.</>}</p>
        : fits ? <ConnectForm token={token} from={link.fromName} me={s.company.name} parties={parties} /> : mine ? <p className="note yellow">{sidesOf(s.company.kind).includes(side) ? "Ask a super admin of your company to open this link and connect the two accounts." : `${link.fromName} wants to connect as your ${side === "in" ? "contractor" : "client"}. A super admin has to choose "We do both" in Settings first.`}</p>
          : !s && <div className="join"><b>Keep this in your own account</b><p className="m">See all hires you share with {link.fromName} in one place, with what each one costs so far.</p><div className="acts"><Link className="btn primary" href={`/set-up?from=${token}`}>Set up your company</Link><Link className="btn" href={`/sign-in?next=/hire/${token}`}>Sign in</Link></div></div>}
      {link.status === "invited" && !mine && <DeclineForm token={token} from={link.fromName} />}
    </Split>
  );
}
