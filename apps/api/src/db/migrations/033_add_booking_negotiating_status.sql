-- Migration: 033_add_booking_negotiating_status.sql
-- Description: Izinkan status 'negotiating' pada tabel bookings untuk alur usulan waktu alternatif.

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_check;
ALTER TABLE bookings
  ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'negotiating'));
