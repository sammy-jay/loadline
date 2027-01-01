import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./owner.css";

export const metadata: Metadata = { title: { default: `Owner, ${APP_NAME}`, template: `%s, ${APP_NAME} owner` }, robots: { index: false, follow: false }, referrer: "same-origin" };
export default function OwnerLayout({ children }: { children: ReactNode }) { return children; }
