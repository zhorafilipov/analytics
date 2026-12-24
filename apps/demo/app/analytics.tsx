"use client";

import { init, page, track } from "@repo/sdk";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { ComponentProps } from "react";

export function PageAnalytics() {
  const pathname = usePathname();
  const previous = useRef<string | null>(null);

  useEffect(() => {
    if (previous.current === pathname) return;
    const firstPage = previous.current === null;
    previous.current = pathname;
    if (firstPage) {
      init({
        apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002",
        projectKey: process.env.NEXT_PUBLIC_DEMO_PROJECT_KEY ?? "",
      });
    } else {
      void page(pathname);
    }
  }, [pathname]);

  return null;
}

type PricingLinkProps = Omit<
  ComponentProps<typeof Link>,
  "href" | "onClick"
> & {
  placement: "navigation" | "home";
};

export function PricingLink({ placement, ...props }: PricingLinkProps) {
  return (
    <Link
      {...props}
      href="/pricing"
      onClick={() => void track("pricing_click", { placement })}
    />
  );
}
