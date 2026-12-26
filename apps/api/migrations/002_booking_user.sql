-- Bookings belong to a Cognito user (the token's `sub` claim).
ALTER TABLE bookings ADD COLUMN user_id text;
CREATE INDEX bookings_user_id_idx ON bookings (user_id);
