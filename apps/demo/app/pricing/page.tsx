import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Pricing" };

const plans = [
  {
    id: "free",
    name: "Free",
    price: 0,
    description: "A simple planner for your own work.",
    features: ["Daily task list", "Time blocks", "One workspace"],
  },
  {
    id: "plus",
    name: "Plus",
    price: 9,
    description: "More room to plan across projects.",
    features: [
      "Everything in Free",
      "Unlimited workspaces",
      "Weekly planning view",
    ],
  },
];

export default function PricingPage() {
  return (
    <section className="content-page">
      <div className="page-heading">
        <h1>Choose your plan.</h1>
        <p>Start with a personal planner or make room for more projects.</p>
      </div>
      <div className="plan-grid">
        {plans.map((plan) => (
          <article
            className={`plan-card${plan.id === "plus" ? " plan-card-plus" : ""}`}
            key={plan.id}
          >
            <h2>{plan.name}</h2>
            <p>{plan.description}</p>
            <p className="plan-price">
              <strong>${plan.price}</strong> / month
            </p>
            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            <Link className="button" href={`/signup?plan=${plan.id}`}>
              Choose {plan.name}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
