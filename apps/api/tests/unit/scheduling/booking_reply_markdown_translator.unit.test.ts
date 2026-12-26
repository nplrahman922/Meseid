import { describe, expect, it } from "bun:test";
import { existsSync } from "fs";
import { join } from "path";
import {
  BOOKING_LANGUAGE_REGISTRY,
  type SupportedBookingLang,
} from "../../../src/modules/chat/pipeline/booking-language.registry";
import {
  formatBookingConflictReply,
  formatBookingGuardReply,
  formatBookingPendingReply,
  localizeBookingReplyText,
  resolveBookingLocalizationPlan,
  resolveTargetBookingLanguage,
} from "../../../src/modules/chat/pipeline/booking-reply-formatter.util";
import { renderBookingMarkdownTemplate } from "../../../src/modules/chat/pipeline/booking-template.loader";
import { translateBookingReplyAction } from "../../../src/modules/chat/pipeline/booking-reply-translator.action";
import { validateTranslatedBookingReply } from "../../../src/modules/chat/pipeline/booking-reply-validator.util";
import { guardFakeCustomerBookingReplyLocalized } from "../../../src/modules/chat/pipeline/customer-booking-intent.helper";
import { ScheduleCustomerBookingHandler } from "../../../src/modules/chat/pipeline/schedule-customer-booking.handler";

describe("Booking Reply Markdown Packs (12 World Languages) & Hybrid LLM Translator", () => {
  it("TC-MD-01: Provides >= 10 (12) built-in top world languages in dedicated booking-templates directory and renders all 5 sections", () => {
    expect(BOOKING_LANGUAGE_REGISTRY.length).toBeGreaterThanOrEqual(10);
    expect(BOOKING_LANGUAGE_REGISTRY.length).toBe(12);

    const templatesDir = join(
      import.meta.dir,
      "../../../src/adapters/ai/prompts/booking-templates"
    );
    const translatorPromptPath = join(
      import.meta.dir,
      "../../../src/adapters/ai/prompts/templates/booking-reply-translator.system.md"
    );
    expect(existsSync(translatorPromptPath)).toBe(true);

    for (const entry of BOOKING_LANGUAGE_REGISTRY) {
      expect(existsSync(join(templatesDir, `${entry.code}.md`))).toBe(true);

      const pending = formatBookingPendingReply({
        lang: entry.code,
        customerName: "Fathur",
        serviceName: "Tax Advisory",
        startAt: "2026-11-17T05:00:00Z",
        endAt: "2026-11-17T06:00:00Z",
        timeZone: "Asia/Singapore",
      });
      expect(pending).toContain("Fathur");
      expect(pending).toContain("Tax Advisory");
      expect(pending).not.toContain("{{");

      const conflict = formatBookingConflictReply({
        lang: entry.code,
        slots: [
          {
            startAt: "2026-11-17T07:00:00Z",
            endAt: "2026-11-17T08:00:00Z",
            label: "Selasa, 17 Nov, 15:00 - 16:00 WITA",
          },
        ],
        timeZone: "Asia/Singapore",
      });
      expect(conflict).toContain("•");
      expect(conflict).not.toContain("{{");

      expect(renderBookingMarkdownTemplate(entry.code, "conflict_empty").length).toBeGreaterThan(15);
      expect(formatBookingGuardReply(entry.code, false).length).toBeGreaterThan(15);
      expect(formatBookingGuardReply(entry.code, true).length).toBeGreaterThan(15);
    }
  });

  it("TC-MD-02: Auto-detects all 12 fast-path languages cleanly (0 LLM calls)", async () => {
    const samples: Array<[SupportedBookingLang, string]> = [
      ["id", "Halo kak mau booking konsultasi besok jam 1 siang"],
      ["en", "Hello, I would like to book a consultation tomorrow at 1 PM"],
      ["zh", "我想预约明天下午一点的咨询"],
      ["ja", "明日の午後1時に相談を予約したいです"],
      ["ar", "مرحبا، أريد حجز موعد استشارة غداً الساعة الواحدة"],
      ["ko", "내일 오후 1시에 상담 예약하고 싶어요"],
      ["es", "Hola, quiero reservar una cita mañana por favor"],
      ["fr", "Bonjour, je voudrais réserver un rendez-vous demain"],
      ["de", "Hallo, ich möchte morgen einen Termin buchen bitte"],
      ["pt", "Olá, quero agendar uma consulta amanhã"],
      ["ru", "Здравствуйте, я хочу записаться на консультацию завтра"],
      ["hi", "नमस्ते, मैं कल दोपहर 1 बजे परामर्श बुक करना चाहता हूँ"],
    ];

    for (const [expectedLang, text] of samples) {
      const plan = resolveBookingLocalizationPlan({
        responseLanguage: "auto",
        userMessage: text,
      });
      expect(plan.mode).toBe("fast_path");
      expect(plan.fastLang).toBe(expectedLang);
      expect(resolveTargetBookingLanguage({ responseLanguage: "auto", userMessage: text })).toBe(
        expectedLang
      );

      let translatorCalled = false;
      const out = await localizeBookingReplyText({
        baseReply: formatBookingGuardReply(plan.fastLang, false),
        fastLang: plan.fastLang,
        responseLanguage: "auto",
        userMessage: text,
        translatorFn: async () => {
          translatorCalled = true;
          return "should-not-run";
        },
      });
      expect(translatorCalled).toBe(false);
      expect(out.length).toBeGreaterThan(15);
    }
  });

  it("TC-MD-03: Routes dialects, Jaksel style, and unlisted languages to LLM translator while preserving facts or safely falling back", async () => {
    const planJawa = resolveBookingLocalizationPlan({
      responseLanguage: "Bahasa Jawa Krama alus",
      userMessage: "Nuwun sewu badhe pesen jadwal",
    });
    expect(planJawa.mode).toBe("llm_translate");

    const planItalian = resolveBookingLocalizationPlan({
      responseLanguage: "auto",
      userMessage: "Ciao, vorrei prenotare un appuntamento per domani alle 13:00",
    });
    expect(planItalian.mode).toBe("llm_translate");

    // Success case via mocked translator
    const translated = await translateBookingReplyAction({
      baseReply: formatBookingPendingReply({
        lang: "id",
        customerName: "Fathur",
        serviceName: "Pajak",
        startAt: "2026-11-17T05:00:00Z",
        endAt: "2026-11-17T06:00:00Z",
        timeZone: "Asia/Singapore",
      }),
      targetDirective: "Bahasa Italia",
      userMessage: "Ciao vorrei prenotare",
      modelId: "openai/gpt-4o",
      requiredNumericTokens: ["17", "2026", "13", "14"],
      completionFn: async () => ({
        content: JSON.stringify({
          reply: "Ciao Fathur! La tua richiesta per Pajak il 17 nov 2026 alle 13:00–14:00 è registrata.",
        }),
        model: "openai/gpt-4o",
      }),
    });
    expect(translated).toContain("Ciao Fathur");
    expect(translated).toContain("13:00–14:00");

    // Fallback case when LLM drops hour numbers or returns CoT leak
    const base = "Permintaan dicatat untuk 17 Nov 2026 pukul 13:00–14:00.";
    const fallbackOnMissingHour = await translateBookingReplyAction({
      baseReply: base,
      targetDirective: "Bahasa Italia",
      modelId: "openai/gpt-4o",
      requiredNumericTokens: ["17", "2026", "13", "14"],
      completionFn: async () => ({
        content: JSON.stringify({ reply: "Ciao Fathur! La tua richiesta è registrata." }),
        model: "openai/gpt-4o",
      }),
    });
    expect(fallbackOnMissingHour).toBe(base);

    const fallbackOnTimeout = await translateBookingReplyAction({
      baseReply: base,
      targetDirective: "Bahasa Italia",
      modelId: "openai/gpt-4o",
      completionFn: async () => {
        throw new Error("The operation was aborted.");
      },
    });
    expect(fallbackOnTimeout).toBe(base);
  });

  it("TC-MD-04: Validates CoT leaks and supports localized async guard helper", async () => {
    const cotCheck = validateTranslatedBookingReply({
      rawOutput: "- User message (Italian): Ciao -> We need to translate...",
      expectJson: false,
      requiredNumericTokens: [],
    });
    expect(cotCheck.ok).toBe(false);

    const guardRes = await guardFakeCustomerBookingReplyLocalized(
      "Your appointment has been confirmed for tomorrow!",
      false,
      {
        responseLanguage: "Bahasa Jawa Krama alus",
        userMessage: "Reservasi",
        translatorFn: async () => "Nyuwun pangapunten, fitur reservasi otomatis nembe boten aktif.",
      }
    );
    expect(guardRes.blocked).toBe(true);
    expect(guardRes.replyText).toContain("Nyuwun pangapunten");
  });

  it("TC-MD-05 & TC-MD-06: Respects Owner typed priority order and blocks unlisted customer languages", () => {
    // Owner sets "English dan Bahasa Indonesia", Russian customer asks in Russian -> replies in English (first listed)
    const enFirst = resolveBookingLocalizationPlan({
      responseLanguage: "English dan Bahasa Indonesia",
      userMessage: "Здравствуйте, я хочу записаться на консультацию завтра",
    });
    expect(enFirst.mode).toBe("fast_path");
    expect(enFirst.fastLang).toBe("en");

    // Owner sets "Bahasa Indonesia dan English", Russian customer asks -> replies in Indonesian (first listed)
    const idFirst = resolveBookingLocalizationPlan({
      responseLanguage: "Bahasa Indonesia dan English",
      userMessage: "Здравствуйте, я хочу записаться на консультацию завтра",
    });
    expect(idFirst.mode).toBe("fast_path");
    expect(idFirst.fastLang).toBe("id");

    // Multi-language list including Arab & Japanese: matches Arab for Arab user, falls back to first for Korean user
    const multiCfg = '"Bahasa Indonesia" , "Bahasa Jepang" , "Bahasa Inggris" , "Bahasa Arab"';
    const arabCustomer = resolveBookingLocalizationPlan({
      responseLanguage: multiCfg,
      userMessage: "مرحبا أريد حجز موعد",
    });
    expect(arabCustomer.mode).toBe("fast_path");
    expect(arabCustomer.fastLang).toBe("ar");

    const koreanCustomerBlocked = resolveBookingLocalizationPlan({
      responseLanguage: multiCfg,
      userMessage: "안녕하세요 내일 예약하고 싶어요",
    });
    expect(koreanCustomerBlocked.mode).toBe("fast_path");
    expect(koreanCustomerBlocked.fastLang).toBe("id");
  });

  it("TC-MD-07 & TC-MD-08: Handles arbitrary empty/numeric/mixed inputs, fenced JSON, Arabic numerals, and E2E booking handler", async () => {
    // Empty, whitespace, uppercase AUTO, numeric/emoji-only, mixed Indo+EN loanwords
    expect(resolveBookingLocalizationPlan({ responseLanguage: "", userMessage: "" }).fastLang).toBe("id");
    expect(resolveBookingLocalizationPlan({ responseLanguage: "   ", userMessage: "13:00 👍" })).toEqual({
      mode: "fast_path",
      fastLang: "id",
      targetDirective: "auto",
    });
    expect(
      resolveBookingLocalizationPlan({
        responseLanguage: "AUTO",
        userMessage: "Kak mau booking meeting besok jam 10 pagi ya",
      }).fastLang
    ).toBe("id");

    // Empty conflict slots renders conflict_empty cleanly
    expect(formatBookingConflictReply({ lang: "es", slots: [], timeZone: "Asia/Singapore" })).toContain(
      "horarios cercanos"
    );

    // Fenced JSON + Arabic-Indic numerals validation succeeds; <think> leak fails
    const fencedCheck = validateTranslatedBookingReply({
      rawOutput: '```json\n{"reply":"مرحباً! تم تسجيل طلبك ليوم ١٧ نوفمبر ٢٠٢٦ الساعة ١٣:٠٠–١٤:٠٠."}\n```',
      expectJson: true,
      requiredNumericTokens: ["17", "2026", "13", "14"],
    });
    expect(fencedCheck.ok).toBe(true);

    const thinkLeakCheck = validateTranslatedBookingReply({
      rawOutput: "<think>Wait let me analyze</think>",
      expectJson: false,
      requiredNumericTokens: [],
    });
    expect(thinkLeakCheck.ok).toBe(false);

    // Full ScheduleCustomerBookingHandler flow with custom Javanese Krama responseLanguage & injected translator
    let translatedModelSeen = "";
    const handlerRes = await ScheduleCustomerBookingHandler.handleAiScheduleFallback(
      {
        owner_id: "11111111-2222-3333-4444-555555555555",
        user_id: "99999999-8888-7777-6666-555555555555",
        business_name: "Klinik EnBee",
        business_type: "jasa",
        owner_status: "active",
        owner_timezone: "Asia/Singapore",
        customer_booking_config: { enabled: true, notify_owner: false },
      },
      {
        channel: "whatsapp",
        bot_id: "owner_11111111_2222_3333_4444_555555555555",
        sender_id: "628777888999",
        sender_name: "Fathur",
        message_type: "text",
        text: "Nuwun sewu badhe pesen jadwal",
        external_message_id: "msg-jawa-1",
        is_from_me: false,
      },
      "Nuwun sewu badhe pesen jadwal",
      {
        action: "create",
        title: "Konsultasi",
        start_at: "2026-11-17T05:00:00Z",
        end_at: "2026-11-17T06:00:00Z",
      },
      {
        responseLanguage: "Bahasa Jawa Krama alus",
        effectiveModel: "google/gemini-3.8-flash",
        txRunner: async (fn) => await fn((async () => []) as any),
        availabilityChecker: async () => ({ available: true }),
        notifyOwner: async () => ({ sentCount: 0 }),
        replyTranslator: async (p) => {
          translatedModelSeen = p.modelId || "";
          return `Halo Fathur! Panyuwunan jadwal sampun kacathet (17 Nov 2026, 13:00-14:00).`;
        },
      }
    );
    expect(handlerRes.handled).toBe(true);
    expect(translatedModelSeen).toBe("google/gemini-3.8-flash");
    expect(handlerRes.replyText).toContain("Panyuwunan jadwal");
  });
});
