import { Chat } from "@/components/Chat";
import { RequireAuth } from "@/components/RequireAuth";

export default function Home() {
  return (
    <RequireAuth>
      <Chat />
    </RequireAuth>
  );
}
