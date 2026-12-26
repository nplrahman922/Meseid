-- =============================================================================
-- 07_seeds/01_coa_templates.sql
-- Master reference seed data: SAK EMKM Chart of Accounts templates per business
-- type (including fixed asset & depreciation accounts).
-- =============================================================================

INSERT INTO default_accounts_template (business_type, code, name, type, normal_balance, is_cash)
VALUES
  -- Kuliner
  ('kuliner', '1101', 'Kas Utama', 'asset', 'debit', true),
  ('kuliner', '1102', 'Bank Rekening Operasional', 'asset', 'debit', true),
  ('kuliner', '1103', 'Piutang Usaha', 'asset', 'debit', false),
  ('kuliner', '1104', 'Persediaan Bahan Makanan & Minuman', 'asset', 'debit', false),
  ('kuliner', '1201', 'Peralatan Dapur & Kafe', 'asset', 'debit', false),
  ('kuliner', '1291', 'Akumulasi Penyusutan Peralatan', 'asset', 'credit', false),
  ('kuliner', '2101', 'Utang Usaha / Supplier', 'liability', 'credit', false),
  ('kuliner', '2102', 'Utang Gaji Karyawan', 'liability', 'credit', false),
  ('kuliner', '3101', 'Modal Pemilik', 'equity', 'credit', false),
  ('kuliner', '3201', 'Prive Pemilik', 'equity', 'debit', false),
  ('kuliner', '4101', 'Pendapatan Makanan & Minuman', 'revenue', 'credit', false),
  ('kuliner', '4201', 'Pendapatan Lain-lain', 'revenue', 'credit', false),
  ('kuliner', '5101', 'Beban Pokok Penjualan (Bahan Baku)', 'expense', 'debit', false),
  ('kuliner', '6101', 'Beban Gaji & Upah', 'expense', 'debit', false),
  ('kuliner', '6102', 'Beban Sewa Tempat', 'expense', 'debit', false),
  ('kuliner', '6103', 'Beban Listrik, Air & Gas', 'expense', 'debit', false),
  ('kuliner', '6104', 'Beban Operasional & Kebersihan', 'expense', 'debit', false),
  ('kuliner', '6105', 'Beban Penyusutan Peralatan', 'expense', 'debit', false),

  -- Toko
  ('toko', '1101', 'Kas Kasir Toko', 'asset', 'debit', true),
  ('toko', '1102', 'Bank Rekening Toko', 'asset', 'debit', true),
  ('toko', '1103', 'Piutang Usaha / Pelanggan', 'asset', 'debit', false),
  ('toko', '1104', 'Persediaan Barang Dagangan', 'asset', 'debit', false),
  ('toko', '1201', 'Rak & Perlengkapan Toko', 'asset', 'debit', false),
  ('toko', '1291', 'Akumulasi Penyusutan Perlengkapan', 'asset', 'credit', false),
  ('toko', '2101', 'Utang Dagang / Supplier', 'liability', 'credit', false),
  ('toko', '3101', 'Modal Pemilik Toko', 'equity', 'credit', false),
  ('toko', '3201', 'Prive Pemilik', 'equity', 'debit', false),
  ('toko', '4101', 'Penjualan Barang Dagangan', 'revenue', 'credit', false),
  ('toko', '4201', 'Pendapatan Lain-lain', 'revenue', 'credit', false),
  ('toko', '5101', 'Harga Pokok Penjualan (HPP)', 'expense', 'debit', false),
  ('toko', '6101', 'Beban Gaji Karyawan Toko', 'expense', 'debit', false),
  ('toko', '6102', 'Beban Sewa Ruko', 'expense', 'debit', false),
  ('toko', '6103', 'Beban Listrik & Internet', 'expense', 'debit', false),
  ('toko', '6104', 'Beban Plastik & Kemasan', 'expense', 'debit', false),
  ('toko', '6105', 'Beban Penyusutan Perlengkapan', 'expense', 'debit', false),

  -- Jasa
  ('jasa', '1101', 'Kas Operasional Jasa', 'asset', 'debit', true),
  ('jasa', '1102', 'Bank Operasional Jasa', 'asset', 'debit', true),
  ('jasa', '1103', 'Piutang Jasa', 'asset', 'debit', false),
  ('jasa', '1104', 'Perlengkapan Habis Pakai', 'asset', 'debit', false),
  ('jasa', '1201', 'Peralatan Jasa', 'asset', 'debit', false),
  ('jasa', '1291', 'Akumulasi Penyusutan Peralatan Jasa', 'asset', 'credit', false),
  ('jasa', '2101', 'Utang Usaha', 'liability', 'credit', false),
  ('jasa', '3101', 'Modal Usaha Jasa', 'equity', 'credit', false),
  ('jasa', '3201', 'Prive Pemilik', 'equity', 'debit', false),
  ('jasa', '4101', 'Pendapatan Jasa Layanan', 'revenue', 'credit', false),
  ('jasa', '6101', 'Beban Gaji & Komisi', 'expense', 'debit', false),
  ('jasa', '6102', 'Beban Sewa Tempat', 'expense', 'debit', false),
  ('jasa', '6103', 'Beban Listrik & Komunikasi', 'expense', 'debit', false),
  ('jasa', '6104', 'Beban Operasional Lainnya', 'expense', 'debit', false),
  ('jasa', '6105', 'Beban Penyusutan Peralatan Jasa', 'expense', 'debit', false),

  -- Lainnya
  ('lainnya', '1101', 'Kas Utama', 'asset', 'debit', true),
  ('lainnya', '1102', 'Bank Utama', 'asset', 'debit', true),
  ('lainnya', '1103', 'Piutang Usaha', 'asset', 'debit', false),
  ('lainnya', '1104', 'Persediaan / Perlengkapan', 'asset', 'debit', false),
  ('lainnya', '1201', 'Peralatan & Aset Tetap', 'asset', 'debit', false),
  ('lainnya', '1291', 'Akumulasi Penyusutan Aset Tetap', 'asset', 'credit', false),
  ('lainnya', '2101', 'Utang Usaha', 'liability', 'credit', false),
  ('lainnya', '3101', 'Modal Pemilik', 'equity', 'credit', false),
  ('lainnya', '3201', 'Prive Pemilik', 'equity', 'debit', false),
  ('lainnya', '4101', 'Pendapatan Usaha', 'revenue', 'credit', false),
  ('lainnya', '5101', 'Beban Pokok Pendapatan', 'expense', 'debit', false),
  ('lainnya', '6101', 'Beban Gaji', 'expense', 'debit', false),
  ('lainnya', '6102', 'Beban Operasional Umum', 'expense', 'debit', false),
  ('lainnya', '6105', 'Beban Penyusutan Aset Tetap', 'expense', 'debit', false)
ON CONFLICT (business_type, code) DO NOTHING;
