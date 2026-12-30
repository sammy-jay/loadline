import type { Metadata } from "next";
import { OwnerServe } from "@/owner/ui/serve";
import { Company } from "./view";

export const metadata: Metadata = { title: "Company" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <OwnerServe name="company" q={{ id: (await params).id }} show={Company} />; }
