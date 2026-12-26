import type { Tx } from "../../../../db/client";
import { getOwnerProfileAndBotConfig } from "./get-profile.action";
import { buildZipArchive } from "../helpers/zip-archive.builder";

function safeJson(data: unknown): string {
  return JSON.stringify(data, null, 2);
}

function sanitizeFileSlug(text: string): string {
  return (text || "meseid-usaha")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "meseid-usaha";
}

/**
 * Mengekspor seluruh data tenant milik Owner (kepatuhan hak portabilitas data UU PDP Pasal 13)
 * ke dalam berkas arsip `.zip` tanpa menyertakan kredensial rahasia internal.
 */
export async function exportOwnerDataAction(params: {
  tx: Tx;
  ownerId: string;
  user: { id: string; email: string; role: string };
}): Promise<{ zipBuffer: Buffer; filename: string }> {
  const { tx, ownerId, user } = params;

  const [
    profile,
    kbEntries,
    kbMedia,
    kbSheets,
    channels,
    accessRules,
    conversations,
    chatLogs,
    schedules,
    bookings,
    reminders,
    accounts,
    parties,
    journals,
    journalLines,
    fixedAssets,
    evidences,
    documents,
  ] = await Promise.all([
    getOwnerProfileAndBotConfig(tx, ownerId),
    tx`
      SELECT id, category, title, content, is_internal, created_at, updated_at
      FROM knowledge_base WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, kb_id, file_name, mime_type, byte_size, alt_description, sort_order, created_at
      FROM knowledge_base_media WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, category, title, source_mode, spreadsheet_id, spreadsheet_url, sheet_name,
             header_row_index, selected_columns, is_internal, is_active, ai_instructions,
             sync_ttl_seconds, row_count, sync_status, last_synced_at, created_at, updated_at
      FROM kb_sheet_sources WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `.catch(() => []),
    tx`
      SELECT id, channel, external_account_id, status, session_ref, created_at, updated_at
      FROM channel_connections WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, channel, target_type, target_id, target_name, custom_label, status,
             persona_mode, trigger_mode, behavior_summary, last_interaction_at, created_at
      FROM channel_access_rules WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, seq, channel, sender_id, is_owner, persona, role, content, created_at
      FROM conversation_messages WHERE owner_id = ${ownerId}::uuid ORDER BY seq ASC;
    `,
    tx`
      SELECT id, channel, external_sender_id, summary, intent, sentiment, created_at
      FROM chat_logs WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, title, start_at, end_at, status, source, origin_channel, origin_chat_type, created_at
      FROM schedules WHERE owner_id = ${ownerId}::uuid ORDER BY start_at ASC;
    `,
    tx`
      SELECT id, customer_name, customer_phone, service_name, requested_start_at,
             requested_end_at, status, schedule_id, notes, created_at
      FROM bookings WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, schedule_id, channel, recipient, remind_at, status, lead_minutes, sent_at, created_at
      FROM reminders WHERE owner_id = ${ownerId}::uuid ORDER BY remind_at ASC;
    `,
    tx`
      SELECT id, code, name, type, normal_balance, is_cash, active, created_at
      FROM accounts WHERE owner_id = ${ownerId}::uuid ORDER BY code ASC;
    `,
    tx`
      SELECT id, type, name, phone, notes, active, created_at
      FROM parties WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, journal_number, tx_date, description, source, source_ref, kind,
             reverses_journal_id, channel, created_at
      FROM jurnal_umum WHERE owner_id = ${ownerId}::uuid ORDER BY tx_date ASC, created_at ASC;
    `,
    tx`
      SELECT id, journal_id, account_id, debit, credit, memo, created_at
      FROM jurnal_baris WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, asset_code, asset_name, category, acquisition_date, acquisition_cost,
             residual_value, useful_life_months, depreciation_method, status, notes, created_at
      FROM fixed_assets WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, journal_id, document_id, evidence_type, channel, merchant_name,
             receipt_no, receipt_date, receipt_amount, verification_status, notes, created_at
      FROM transaction_evidences WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
    tx`
      SELECT id, kind, title, mime, period_start, period_end, sync_status, template_key, created_at
      FROM documents WHERE owner_id = ${ownerId}::uuid ORDER BY created_at ASC;
    `,
  ]);

  const now = new Date();
  const dateTag = now.toISOString().slice(0, 10);
  const slug = sanitizeFileSlug(profile.owner?.business_name || "usaha");
  const filename = `meseid-ekspor-${slug}-${dateTag}.zip`;

  const manifest = {
    exported_at: now.toISOString(),
    regulation_basis: "UU PDP No. 27 Tahun 2022 — Hak Portabilitas Data (Pasal 13)",
    owner_id: ownerId,
    business_name: profile.owner?.business_name || "",
    counts: {
      knowledge_base: kbEntries.length,
      knowledge_base_media: kbMedia.length,
      knowledge_base_sheets: kbSheets.length,
      channels: channels.length,
      contacts: accessRules.length,
      conversation_messages: conversations.length,
      chat_logs: chatLogs.length,
      schedules: schedules.length,
      bookings: bookings.length,
      journals: journals.length,
      documents: documents.length,
    },
  };

  const zipBuffer = buildZipArchive(
    [
      { name: "manifest.json", content: safeJson(manifest) },
      { name: "profile.json", content: safeJson({ user, owner: profile.owner, bot_config: profile.botConfig }) },
      { name: "knowledge_base.json", content: safeJson({ entries: kbEntries, media: kbMedia, live_sheets: kbSheets }) },
      { name: "channels_and_contacts.json", content: safeJson({ connections: channels, contacts: accessRules }) },
      { name: "conversations.json", content: safeJson({ messages: conversations, chat_logs: chatLogs }) },
      { name: "schedules_and_bookings.json", content: safeJson({ schedules, bookings, reminders }) },
      {
        name: "finance.json",
        content: safeJson({
          accounts,
          parties,
          journals,
          journal_lines: journalLines,
          fixed_assets: fixedAssets,
          evidences,
        }),
      },
      { name: "documents.json", content: safeJson({ documents }) },
    ],
    now
  );

  return { zipBuffer, filename };
}
