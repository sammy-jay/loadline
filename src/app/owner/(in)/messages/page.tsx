import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Messages } from "./view";

export const metadata: Metadata = { title: "Messages" };
export default function Page() { return <OwnerServe name="messages" show={Messages} />; }
