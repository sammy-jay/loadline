import { APP_NAME } from "@/lib/app";
import type { ReactNode } from "react";
import Link from "next/link";
import "./site.css";
import { Mark } from "@/components/icons";
import { getSession } from "@/lib/auth";
import { AREAS } from "@/lib/areas";
import { SiteHeader } from "./header";

/** The header and footer around every public page except the sign-in ones. */
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const inside = !!(await getSession());
  const col = (title: string, links: [string, string][]) => <div><h2>{title}</h2><ul>{links.map(([href, text]) => <li key={href}><Link href={href}>{text}</Link></li>)}</ul></div>;
  return (
    <div className="land">
      <a className="skip" href="#content">Skip to the page</a>
      <SiteHeader inside={inside} />
      <main id="content">{children}</main>
      <footer className="land-foot">
        <div className="foot-in">
          <div className="foot-say"><Link href="/" className="door-brand"><Mark size={20} />{APP_NAME}</Link><p>Hires, stock, AGO, backload and bills for oil and gas companies, in one place.</p></div>
          <nav aria-label="Footer">
            {col("Product", [...AREAS.map((a): [string, string] => [`/product/${a.slug}`, a.name]), ["/pricing", "Pricing"]])}
            {col("Help", [["/help", "Help and questions"], ["/security", "Access and security"], ["/contact", "Contact"]])}
            {col("Account", inside ? [["/overview", `Open ${APP_NAME}`]] : [["/set-up", "Set up your company"], ["/sign-in", "Sign in"], ["/forgot", "Forgot password"]])}
            {col("Legal", [["/privacy", "Privacy"], ["/terms", "Terms of use"]])}
          </nav>
          <p className="foot-last">The companies, people and figures shown on this site are samples.</p>
        </div>
      </footer>
    </div>
  );
}
