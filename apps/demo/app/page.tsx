import { PricingLink } from "./analytics";

const schedule = [
  {
    time: "09:00",
    title: "Weekly planning",
    duration: "30 min",
    color: "green",
  },
  { time: "10:00", title: "Design review", duration: "1 hour", color: "sand" },
  { time: "13:30", title: "Focus block", duration: "90 min", color: "lilac" },
];

export default function HomePage() {
  return (
    <section className="hero">
      <div className="hero-copy">
        <h1>Make room for focused work.</h1>
        <p>
          Plan your tasks, protect your time, and see what matters today in one
          workspace.
        </p>
        <PricingLink className="button" placement="home">
          View pricing <span aria-hidden="true">↗</span>
        </PricingLink>
      </div>
      <section className="preview" aria-label="Workspace preview">
        <div className="preview-panel">
          <div className="preview-heading">
            <h2>Today’s plan</h2>
            <span>Monday</span>
          </div>
          <ol className="schedule">
            {schedule.map(({ time, title, duration, color }) => (
              <li key={time}>
                <time dateTime={time}>{time}</time>
                <div className={`schedule-block ${color}`}>
                  <strong>{title}</strong>
                  <span>{duration}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </section>
  );
}
