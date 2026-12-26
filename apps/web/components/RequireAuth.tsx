"use client";

import { useAuth } from "./AuthProvider";

/** Renders children only when signed in; otherwise a loading state or a sign-in prompt. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading, login } = useAuth();
  if (loading) return <p className="p-8 text-center text-zinc-500">Loading…</p>;
  if (!user) {
    return (
      <div className="flex flex-col items-center gap-4 p-12 text-center">
        <h1 className="text-2xl font-semibold">Book appointments in plain English</h1>
        <p className="text-zinc-600 dark:text-zinc-400">Sign in to chat with the booking assistant.</p>
        <button onClick={login} className="rounded-lg bg-black px-5 py-2 text-white dark:bg-white dark:text-black">
          Sign in
        </button>
      </div>
    );
  }
  return <>{children}</>;
}
