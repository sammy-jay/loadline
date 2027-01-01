import type { Metadata } from "next";
import { Split } from "../../split";
import { ConfirmForm } from "../../forms";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <Split line="One more step, and you can invite people and share hires."><ConfirmForm token={(await params).token} /></Split>;
}
