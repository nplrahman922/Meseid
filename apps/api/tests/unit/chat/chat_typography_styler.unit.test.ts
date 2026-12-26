import { describe, it, expect } from "bun:test";
import { ChatStylerFormatter } from "../../../src/adapters/ai/formatter/chat-styler.formatter";
import { JsonParser } from "../../../src/adapters/ai/parser/json-parser";

describe("Chat Typography & Code Styler Unit Suite", () => {
  it("mengonversi **bold** ke *bold* tanpa merusak operator di dalam inline code", () => {
    const raw =
      "Untuk paket **Website Company Profile** kami sediakan diskon, gunakan rumus `a ** b` untuk eksponen.";
    const formatted = ChatStylerFormatter.format(raw, "whatsapp");

    expect(formatted).toContain("*Website Company Profile*");
    expect(formatted).not.toContain("**Website Company Profile**");
    expect(formatted).toContain("`a ** b`");
  });

  it("memisahkan bullet points (•) dan penomoran yang menempel pada kalimat", () => {
    const wallOfText =
      "Ini fondasi yang solid. • Website Company Profile: Rp 500rb • Paket Web: Rp 1,5jt. 1. Mulai dari web profile. 2. Lanjut ke aplikasi.";
    const formatted = ChatStylerFormatter.format(wallOfText, "whatsapp");

    expect(formatted).toContain("Ini fondasi yang solid.\n\n• Website Company Profile");
    expect(formatted).toContain("\n• Paket Web: Rp 1,5jt.");
    expect(formatted).toContain("\n\n1. Mulai dari web profile.");
    expect(formatted).toContain("\n2. Lanjut ke aplikasi.");
  });

  it("menjaga keutuhan blok kode program & menormalisasi literal slash-n", () => {
    const rawWithCode =
      'Berikut contoh kode Rust:\n```rust\nfn main() {\n    let result = 2 + 3;\n    println!("Hasil: {}", result);\n}\n```\nSelesai.';
    const clean = JsonParser.sanitizeRawAiReply(rawWithCode);
    const styled = ChatStylerFormatter.format(clean, "whatsapp");

    expect(styled).toContain("```rust");
    expect(styled).toContain("fn main()");
    expect(styled).toContain('println!("Hasil: {}", result);');
    expect(styled).toContain("```");

    const rawLiteralEscaped = 'fn main() {\\n    println!("Halo");\\n}';
    const styledEscaped = ChatStylerFormatter.format(rawLiteralEscaped, "whatsapp");
    expect(styledEscaped).toContain("\n");
  });

  it("tidak memotong rentang harga bertanda minus dan merapatkan jeda antar-bullet", () => {
    const raw = `Berikut daftar harga layanan kami:
• Website Company Profile: Rp 500.000 (non-negotiable)
• Pembuatan Sistem Informasi Berbasis Web: Rp 1.500.000 - Rp 10.000.000 (negotiable)
• Pembuatan Layanan Aplikasi Android: Rp 3.000.000 - Rp 50.000.000 (negotiable)

Jika berminat silakan hubungi kami!`;

    const formatted = ChatStylerFormatter.format(raw, "whatsapp");

    expect(formatted).toContain("Rp 1.500.000 - Rp 10.000.000 (negotiable)");
    expect(formatted).toContain("Rp 3.000.000 - Rp 50.000.000 (negotiable)");
    expect(formatted).not.toContain("• Rp 10.000.000");
    expect(formatted).not.toContain("• Rp 50.000.000");
    expect(formatted).toContain("Profile: Rp 500.000 (non-negotiable)\n• Pembuatan Sistem");
  });

  it("merapatkan baris pada Numbered List (1., 2., 3.)", () => {
    const rawNumbered = `Cara pemesanan:
1. Konsultasi kebutuhan proyek dengan admin.

2. Pembayaran DP 50% untuk mulai pengerjaan.

3. Uji coba dan serah terima aplikasi.`;

    const formatted = ChatStylerFormatter.format(rawNumbered, "whatsapp");
    expect(formatted).toContain("1. Konsultasi kebutuhan proyek dengan admin.\n2. Pembayaran DP 50%");
    expect(formatted).toContain("2. Pembayaran DP 50% untuk mulai pengerjaan.\n3. Uji coba");
  });
});
