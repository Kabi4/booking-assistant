"use client";

import Link from "next/link";
import { useAuth } from "./AuthProvider";

export function Header() {
  const { user, logout } = useAuth();
  return (
    <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
      <nav className="flex items-center gap-5 text-sm">
        <Link href="/" className="font-semibold">
          Booking Assistant
        </Link>
        {user && <Link href="/bookings">My bookings</Link>}
      </nav>
      {user && (
        <button onClick={logout} className="text-sm text-zinc-600 hover:underline dark:text-zinc-400">
          Sign out
        </button>
      )}
    </header>
  );
}
