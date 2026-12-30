import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Emails } from "./view";

export const metadata: Metadata = { title: "Emails" };
export default function Page() { return <OwnerServe name="emails" show={Emails} />; }
