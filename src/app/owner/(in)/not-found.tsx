import { Empty, LinkBtn } from "@/components/ui";
import { OwnerTop } from "@/owner/ui/shell";

export default function NotFound() { return <><OwnerTop title="Not found" /><Empty icon="search" title="This page does not exist">The company may have been deleted.<div><LinkBtn href="/owner/companies" className="primary">See all companies</LinkBtn></div></Empty></>; }
