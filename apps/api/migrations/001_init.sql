-- Providers, their bookable time slots, and bookings.

CREATE TABLE providers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  specialty  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE slots (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  starts_at   timestamptz NOT NULL,
  ends_at     timestamptz NOT NULL,
  CONSTRAINT slots_ends_after_start CHECK (ends_at > starts_at),
  CONSTRAINT slots_provider_start_unique UNIQUE (provider_id, starts_at)
);
CREATE INDEX slots_starts_at_idx ON slots (starts_at);

CREATE TABLE bookings (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id        uuid NOT NULL REFERENCES slots(id),
  customer_name  text NOT NULL,
  customer_email text NOT NULL,
  status         text NOT NULL DEFAULT 'confirmed'
                 CHECK (status IN ('confirmed', 'cancelled')),
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- The double-booking guard: at most one confirmed booking per slot.
-- Cancelled bookings don't count, so a cancelled slot can be booked again.
CREATE UNIQUE INDEX bookings_one_confirmed_per_slot
  ON bookings (slot_id) WHERE status = 'confirmed';
