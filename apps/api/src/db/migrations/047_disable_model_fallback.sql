-- Migration: 047_disable_model_fallback.sql
-- Keterangan: Menghapus seluruh fallback_model_id dari tabel ai_model_presets.
--             Setiap model wajib berjalan jujur sesuai pilihan pengguna; jika model
--             utama gangguan/error, sistem mengembalikan pesan error ke pengguna alih-alih
--             diam-diam berpindah ke model lain.

UPDATE ai_model_presets
SET fallback_model_id = NULL,
    updated_at = now()
WHERE fallback_model_id IS NOT NULL;
