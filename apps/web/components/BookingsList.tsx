"use client";

import { useEffect, useState } from "react";
import { fetchBookings, type Booking } from "@/lib/api";

export function BookingsList() {
  const [data, setData] = useState<{ timezone: string; bookings: Booking[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchBookings()
      .then((d) => !cancelled && setData(d))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "Could not load bookings."));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const load = () => {
    setError(null);
    setData(null);
    setAttempt((n) => n + 1);
  };

  if (error) {
    return (
      <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-700 dark:bg-red-950 dark:text-red-300">
        {error}{" "}
        <button onClick={load} className="font-medium underline">
          Retry
        </button>
      </div>
    );
  }
  if (!data) return <p className="animate-pulse text-zinc-500">Loading your bookings…</p>;
  if (data.bookings.length === 0) return <p className="text-zinc-500">No bookings yet. Ask the assistant to book one.</p>;

  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeStyle: "short", timeZone: data.timezone });
  return (
    <ul className="space-y-3">
      {data.bookings.map((b) => (
        <li key={b.id} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <span className="font-medium">{b.provider}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                b.status === "confirmed"
                  ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                  : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              {b.status}
            </span>
          </div>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{b.specialty}</p>
          <p className="mt-1">{fmt.format(new Date(b.starts_at))}</p>
        </li>
      ))}
    </ul>
  );
}
