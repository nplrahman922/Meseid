## Ringkasan Perubahan
- Jelaskan fitur/perbaikan yang dikerjakan secara singkat.

## Checklist Kepatuhan (`AGENTS.md`)
- [ ] Perubahan dibuat lewat branch terpisah (`feat/...`, `fix/...`, atau `chore/...`) dan ditargetkan ke `main` via PR.
- [ ] Semua file baru/diubah mematuhi prinsip 1 berkas = 1 operasi dan panjang **< 400 baris**.
- [ ] Tidak ada emoji atau simbol unicode mentah pada UI (`apps/web`); semua ikon menggunakan inline SVG `stroke-width="2"`.
- [ ] Semua query data tenant terisolasi `owner_id` (RLS) tanpa sesi `"default"`.
- [ ] Jika ada migrasi SQL baru, perubahan bersifat **backward-compatible** agar rollback aman.

## Verifikasi
- [ ] CI Verification (`API Unit Tests`, `Web Tests & Production Build`, `Bot Tests & TypeScript Build`) lulus.
