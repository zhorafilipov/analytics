import type { Metadata } from "next";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const plan = (await searchParams).plan === "plus" ? "plus" : "free";
  return (
    <section className="content-page signup-page">
      <div className="page-heading">
        <h1>Set up your workspace.</h1>
        <p>
          Try signup locally with the {plan === "plus" ? "Plus" : "Free"} plan.
        </p>
      </div>
      <SignupForm plan={plan} />
    </section>
  );
}
