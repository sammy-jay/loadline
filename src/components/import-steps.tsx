import { APP_NAME } from "@/lib/app";
import { Icon } from "./icons";

const STEPS = [["Choose file", "Excel or CSV"], ["Match columns", `Yours to ${APP_NAME}`], ["Check rows", "Fix problems"], ["Done", "Records added"]];
export const ImportSteps = ({ at }: { at: 1 | 2 | 3 | 5 }) => (
  <section className="sec-table"><ol className="isteps">{STEPS.map(([name, about], n) => {
    const done = n + 1 < at, now = n + 1 === at;
    return <li key={name} aria-current={now ? "step" : undefined}><span className={`istep${done ? " done" : now ? " now" : ""}`}>{done ? <Icon name="check" size={13} /> : n + 1}</span><div><div className="b5">{name}</div><div className="s">{about}</div></div></li>;
  })}</ol></section>
);
