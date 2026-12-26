import { BookingsList } from "@/components/BookingsList";
import { RequireAuth } from "@/components/RequireAuth";

export default function BookingsPage() {
  return (
    <RequireAuth>
      <main className="mx-auto w-full max-w-2xl px-4 py-8">
        <h1 className="mb-4 text-2xl font-semibold">My bookings</h1>
        <BookingsList />
      </main>
    </RequireAuth>
  );
}
