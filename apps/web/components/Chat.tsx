"use client";

import { useEffect, useRef, useState } from "react";
import { streamChat, type ChatTurn } from "@/lib/api";

export function Chat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [turns, busy]);

  async function send(message: string, history: ChatTurn[]) {
    setBusy(true);
    setError(null);
    setLastMessage(message);
    setTurns([...history, { role: "user", content: message }, { role: "assistant", content: "" }]);
    try {
      await streamChat(message, history, (chunk) =>
        setTurns((t) => {
          const copy = [...t];
          const last = copy[copy.length - 1];
          copy[copy.length - 1] = { ...last, content: last.content + chunk };
          return copy;
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      // Drop the empty assistant bubble so a retry doesn't leave a hole.
      setTurns((t) => (t[t.length - 1]?.content === "" ? t.slice(0, -1) : t));
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const message = input.trim();
    if (!message || busy) return;
    setInput("");
    void send(message, turns.filter((t) => t.content));
  }

  function retry() {
    if (!lastMessage || busy) return;
    // The failed user turn is the last one left in `turns`; resend it with the history before it.
    const history = turns.slice(0, -1).filter((t) => t.content);
    void send(lastMessage, history);
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4">
      <div className="flex-1 space-y-3 overflow-y-auto py-6">
        {turns.length === 0 && (
          <p className="text-center text-zinc-500">Try: “Book me with Dr. Rao next Tuesday afternoon.”</p>
        )}
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 ${
                t.role === "user"
                  ? "bg-black text-white dark:bg-white dark:text-black"
                  : "bg-zinc-100 dark:bg-zinc-800"
              }`}
            >
              {t.content || (busy && i === turns.length - 1 ? <span className="animate-pulse">Thinking…</span> : null)}
            </div>
          </div>
        ))}
        {error && (
          <div role="alert" className="flex items-center gap-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
            <span className="flex-1">{error}</span>
            <button onClick={retry} className="font-medium underline">
              Retry
            </button>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form onSubmit={onSubmit} className="flex gap-2 border-t border-zinc-200 py-4 dark:border-zinc-800">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={2000}
          placeholder="Describe the appointment you want…"
          className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <button
          disabled={busy || !input.trim()}
          className="rounded-lg bg-black px-4 py-2 text-white disabled:opacity-40 dark:bg-white dark:text-black"
        >
          Send
        </button>
      </form>
    </div>
  );
}
