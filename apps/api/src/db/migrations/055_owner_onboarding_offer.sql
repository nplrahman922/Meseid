-- Migration 055: Flag onboarding_offer_pending pada owners agar tawaran onboarding di Beranda hanya muncul saat registrasi Gmail pertama kali
-- Akun existing otomatis bernilai false sehingga login ulang atau akun lama tidak diarahkan ke onboarding.

ALTER TABLE owners
ADD COLUMN IF NOT EXISTS onboarding_offer_pending boolean NOT NULL DEFAULT false;
