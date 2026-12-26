import { getUserManager } from "./auth";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** fetch() against the API with the Cognito access token attached. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const user = await getUserManager().getUser();
  if (!user || user.expired) {
    await getUserManager().signinRedirect();
    throw new ApiError("Signing in…", 401);
  }
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${user.access_token}` },
  });
  if (res.status === 401) {
    await getUserManager().removeUser();
    await getUserManager().signinRedirect();
    throw new ApiError("Session expired", 401);
  }
  if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status);
  return res;
}

export interface Booking {
  id: string;
  status: "confirmed" | "cancelled";
  provider: string;
  specialty: string;
  starts_at: string;
  ends_at: string;
  customer_name: string;
}

export async function fetchBookings(): Promise<{ timezone: string; bookings: Booking[] }> {
  return (await apiFetch("/bookings")).json();
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Streams the assistant reply; calls onText for each chunk. Throws on an `error` event. */
export async function streamChat(
  message: string,
  history: ChatTurn[],
  onText: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await apiFetch("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
    signal,
  });
  if (!res.body) throw new ApiError("No response stream", 500);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const raw of events) {
      const event = /^event: (.*)$/m.exec(raw)?.[1];
      const data = JSON.parse(/^data: (.*)$/m.exec(raw)?.[1] ?? "{}");
      if (event === "text") onText(data.text);
      else if (event === "error") throw new ApiError(data.message, 500);
      else if (event === "done") return;
    }
  }
}
