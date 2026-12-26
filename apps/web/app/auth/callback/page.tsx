"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getUserManager } from "@/lib/auth";

export default function AuthCallback() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false); // the auth code is single-use; guard against StrictMode double-run

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    getUserManager()
      .signinCallback()
      .then(() => router.replace("/"))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Sign-in failed."));
  }, [router]);

  if (error) {
    return (
      <div className="p-8 text-center">
        <p role="alert" className="text-red-600">{error}</p>
        <Link href="/" className="underline">Back to start</Link>
      </div>
    );
  }
  return <p className="p-8 text-center text-zinc-500">Signing you in…</p>;
}
