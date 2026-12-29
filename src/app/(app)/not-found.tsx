import { Top } from "@/components/top";
import { LinkBtn } from "@/components/ui";

export default function NotFound() {
  return <><Top title="Not found" /><div className="empty"><b>This record is not here any more</b>It may have been removed, or the link is wrong.<div><LinkBtn href="/overview" className="primary">Go to the overview</LinkBtn></div></div></>;
}
