"use client";
/** Agenda of hearings, meetings, deadlines and expected completion dates across cases. */
import { useState } from "react";
import Link from "next/link";
import { api, title as titleCase, type CalendarItem } from "@/lib/platform";
import { Badge, Card, DataState, EmptyState, PageHeader, useAction, useData, type Tone } from "./ui";

const KIND_TONE: Record<string, Tone> = {
  hearing: "primary",
  meeting: "info",
  deadline: "warning",
  filing: "warning",
  completion: "success",
};
const localDay = (value = new Date()) => value.toLocaleDateString("en-CA");
const parse = (value: string) => new Date(value + "T00:00:00");

function Entry({ item, today, onToggle, busy }: { item: CalendarItem; today: string; onToggle?: () => void; busy: boolean }) {
  const when = parse(item.date);
  const overdue = !item.done && item.date < today;
  return (
    <li className="lm-agenda-item" data-done={item.done || undefined}>
      <time className="lm-agenda-date" dateTime={item.date} data-today={item.date === today || undefined}>
        <span>{when.toLocaleDateString(undefined, { weekday: "short" })}</span>
        <strong>{when.getDate()}</strong>
        <span>{when.toLocaleDateString(undefined, { month: "short" })}</span>
      </time>
      <div className="lm-agenda-main">
        <span className="lm-agenda-title">{item.title}</span>
        <Link className="lm-small" href={"/cases/" + item.case_id}>
          {item.case_title}
        </Link>
      </div>
      <div className="lm-agenda-tags">
        {overdue && <Badge tone="danger">Overdue</Badge>}
        {item.date === today && !item.done && <Badge tone="primary">Today</Badge>}
        <Badge tone={KIND_TONE[item.kind] || "neutral"} plain>
          {item.kind === "completion" ? "Expected completion" : titleCase(item.kind)}
        </Badge>
        {onToggle && (
          <label className="lm-check lm-small lm-agenda-done">
            <input type="checkbox" checked={item.done} disabled={busy} onChange={onToggle} />
            Done
          </label>
        )}
      </div>
    </li>
  );
}

export function CalendarPage() {
  const result = useData<CalendarItem[]>("/calendar");
  const [view, setView] = useState<"upcoming" | "all">("upcoming");
  const { busy, run } = useAction();
  const today = localDay();
  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle="Hearings, meetings and deadlines from all your cases, in date order."
        actions={
          <div className="lm-segmented" role="group" aria-label="Calendar range">
            <button type="button" aria-pressed={view === "upcoming"} onClick={() => setView("upcoming")}>
              Upcoming
            </button>
            <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>
              All
            </button>
          </div>
        }
      />
      <DataState
        result={result}
        empty={
          <Card>
            <EmptyState icon="calendar" title="Nothing scheduled">
              Dates added to a case — hearings, meetings, filings and deadlines — appear here for both the client and the Wakeel.
            </EmptyState>
          </Card>
        }
      >
        {(rows) => {
          // Dated case fields (ids with ":") are informational; only real deadlines can be ticked off.
          const overdue = rows.filter((item) => !item.done && item.date < today && !item.id.includes(":"));
          const rest = rows.filter((item) =>
            view === "all" ? !overdue.includes(item) : item.date >= today && !item.done,
          );
          const months = new Map<string, CalendarItem[]>();
          for (const item of rest) {
            const key = item.date.slice(0, 7);
            months.set(key, [...(months.get(key) || []), item]);
          }
          const toggle = (item: CalendarItem) =>
            item.id.includes(":")
              ? undefined
              : () =>
                  void run(item.id, async () => {
                    await api("/cases/" + item.case_id + "/deadlines/" + item.id, { done: !item.done });
                    await result.reload();
                  });
          if (!overdue.length && !rest.length)
            return (
              <Card>
                <EmptyState icon="checkCircle" title="No upcoming dates">
                  You are all caught up. Switch to “All” to see past and completed items.
                </EmptyState>
              </Card>
            );
          return (
            <div className="lm-stack loose">
              {overdue.length > 0 && (
                <Card title={<h2 className="lm-agenda-overdue">Overdue · {overdue.length}</h2>} flush>
                  <ul className="lm-agenda">
                    {overdue.map((item) => (
                      <Entry key={item.id} item={item} today={today} busy={busy === item.id} onToggle={toggle(item)} />
                    ))}
                  </ul>
                </Card>
              )}
              {[...months].map(([month, items]) => (
                <Card
                  key={month}
                  title={parse(month + "-01").toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                  actions={<span className="lm-tiny lm-subtle">{items.length} item{items.length === 1 ? "" : "s"}</span>}
                  flush
                >
                  <ul className="lm-agenda">
                    {items.map((item) => (
                      <Entry key={item.id} item={item} today={today} busy={busy === item.id} onToggle={toggle(item)} />
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          );
        }}
      </DataState>
    </>
  );
}
