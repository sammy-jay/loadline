import type { ReactNode } from "react";
import { Icon } from "@/components/icons";

export type Question = { q: string; a: ReactNode };
export const Questions = ({ list }: { list: Question[] }) => <div className="questions">{list.map((x) => <details key={x.q}><summary>{x.q}<Icon name="down" size={20} /></summary><div>{x.a}</div></details>)}</div>;
