import type { Metadata } from "next";
import { Split } from "../split";
import { ForgotForm } from "../forms";

export const metadata: Metadata = { title: "Forgot password" };
export default function Page() { return <Split line="Know what is on hire, what is in stock and what is on the boat."><ForgotForm /></Split>; }
