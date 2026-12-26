import type { Tx } from "../client";
import { SEED_IDS } from "./seed-ids";

export async function cleanupExistingDemoSeeds(tx: Tx): Promise<void> {
  await tx`
    DELETE FROM owners WHERE id IN (
      ${SEED_IDS.OWNER_A_ID},
      ${SEED_IDS.OWNER_B_ID},
      ${SEED_IDS.OWNER_C_ID}
    ) OR user_id IN (
      SELECT id FROM users WHERE google_sub IN (
        'admin-google-sub-001', 'owner-a-sub-001', 'owner1-google-sub-001',
        'owner-b-sub-002', 'owner2-google-sub-002', 'owner-c-sub-003'
      ) OR email IN (
        'budi@warkopnusantara.id', 'siti@tokoberkahjaya.id',
        'agus@bengkelcepat.id', 'admin@meseid.id'
      )
    );
  `;

  await tx`
    DELETE FROM users WHERE google_sub IN (
      'admin-google-sub-001', 'owner-a-sub-001', 'owner1-google-sub-001',
      'owner-b-sub-002', 'owner2-google-sub-002', 'owner-c-sub-003'
    ) OR email IN (
      'budi@warkopnusantara.id', 'siti@tokoberkahjaya.id',
      'agus@bengkelcepat.id', 'admin@meseid.id'
    ) OR id IN (
      ${SEED_IDS.ADMIN_USER}, ${SEED_IDS.OWNER_A_USER},
      ${SEED_IDS.OWNER_B_USER}, ${SEED_IDS.OWNER_C_USER}
    );
  `;
}

export async function seedDemoUsersAndBilling(
  tx: Tx,
  gratisPlanId: string,
  proPlanId: string
): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL || "admin@meseid.id";
  await tx`
    INSERT INTO users (id, google_sub, email, role, status)
    VALUES (${SEED_IDS.ADMIN_USER}, 'admin-google-sub-001', ${adminEmail}, 'admin', 'active')
    ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email, role = EXCLUDED.role, status = EXCLUDED.status;
  `;

  // Owner A (Pro, Kuliner)
  await tx`
    INSERT INTO users (id, google_sub, email, role, status)
    VALUES (${SEED_IDS.OWNER_A_USER}, 'owner-a-sub-001', 'budi@warkopnusantara.id', 'owner', 'active');
  `;
  await tx`
    INSERT INTO owners (id, user_id, business_name, business_type, timezone, status)
    VALUES (${SEED_IDS.OWNER_A_ID}, ${SEED_IDS.OWNER_A_USER}, 'Warkop Nusantara', 'kuliner', 'Asia/Jakarta', 'active');
  `;
  await tx`
    INSERT INTO channel_connections (owner_id, channel, external_account_id, status, session_ref, credentials_enc)
    VALUES
      (${SEED_IDS.OWNER_A_ID}, 'whatsapp', '6281234567890', 'connected', 'session_wa_warkop_001', decode('aabbccddeeff00112233445566778899', 'hex')),
      (${SEED_IDS.OWNER_A_ID}, 'telegram', '123456789', 'connected', 'session_tg_warkop_001', decode('11223344556677889900aabbccddeeff', 'hex'));
  `;
  await tx`
    INSERT INTO channel_link_codes (owner_id, channel, target_external_id, code_hash, expires_at)
    VALUES (${SEED_IDS.OWNER_A_ID}, 'whatsapp', '6281234567890', 'hash_otp_123456', now() + interval '10 minutes');
  `;
  await tx`
    INSERT INTO google_connections (
      owner_id, scopes, refresh_token_enc, access_token_enc, token_expires_at, calendar_id, drive_root_folder_id, status
    )
    VALUES (
      ${SEED_IDS.OWNER_A_ID},
      ARRAY['https://www.googleapis.com/auth/calendar', 'https://www.googleapis.com/auth/drive'],
      decode('0102030405060708090a0b0c0d0e0f10', 'hex'),
      decode('1112131415161718191a1b1c1d1e1f20', 'hex'),
      now() + interval '1 hour',
      'warkop_cal_001@group.calendar.google.com',
      'drive_folder_warkop_root_001',
      'connected'
    );
  `;
  await tx`
    INSERT INTO bot_configs (
      owner_id, assistant_bot_name, assistant_persona_prompt, admin_bot_name, admin_persona_prompt,
      persona_prompt, selected_model_id, assistant_model_id, admin_model_id,
      customer_access_mode, auto_reply_enabled, business_hours
    )
    VALUES (
      ${SEED_IDS.OWNER_A_ID},
      'Asisten Bisnis Warkop',
      'Kamu adalah asisten internal pemilik bisnis Warkop Nusantara untuk pembukuan dan stok.',
      'Admin Toko Warkop',
      'Kamu adalah asisten ramah Warkop Nusantara yang melayani pesanan pelanggan.',
      'Kamu adalah asisten ramah Warkop Nusantara yang melayani pesanan kopi dan makanan ringan.',
      'nvidia/nemotron-3.5-lightning-free',
      'nvidia/nemotron-3.5-lightning-free',
      'nvidia/nemotron-3.5-lightning-free',
      'open',
      true,
      '{"monday": {"open": "08:00", "close": "22:00"}, "sunday": {"open": "09:00", "close": "23:00"}}'::jsonb
    );
  `;
  await tx`
    INSERT INTO subscriptions (owner_id, plan_id, status, current_period_start, current_period_end)
    VALUES (${SEED_IDS.OWNER_A_ID}, ${proPlanId}, 'active', now(), now() + interval '30 days');
  `;
  await tx`
    INSERT INTO payment_history (owner_id, order_id, product_type, gross_amount, status, signature_verified, metadata)
    VALUES (
      ${SEED_IDS.OWNER_A_ID}, 'ORDER-PRO-SEED-001', 'subscription', 93500.00,
      'settlement', true, '{"plan": "pro", "billing_period": "monthly", "activated": true}'::jsonb
    )
    ON CONFLICT (order_id) DO NOTHING;
  `;
  await tx`
    INSERT INTO credit_wallets (
      owner_id, included_balance_usd, included_allowance_usd, included_cycle_start, included_resets_at
    )
    VALUES (${SEED_IDS.OWNER_A_ID}, 2.000000, 2.000000, now(), now() + interval '30 days')
    ON CONFLICT (owner_id) DO NOTHING;
  `;
  await tx`
    INSERT INTO credit_topup_lots (owner_id, package_code, source, purchased_usd, remaining_usd, expires_at, status)
    VALUES (${SEED_IDS.OWNER_A_ID}, 'credit_standard', 'topup', 5.000000, 5.000000, now() + interval '90 days', 'active');
  `;

  // Owner B (Gratis, Toko)
  await tx`
    INSERT INTO users (id, google_sub, email, role, status)
    VALUES (${SEED_IDS.OWNER_B_USER}, 'owner-b-sub-002', 'siti@tokoberkahjaya.id', 'owner', 'active');
  `;
  await tx`
    INSERT INTO owners (id, user_id, business_name, business_type, timezone, status)
    VALUES (${SEED_IDS.OWNER_B_ID}, ${SEED_IDS.OWNER_B_USER}, 'Toko Berkah Jaya', 'toko', 'Asia/Jakarta', 'active');
  `;
  await tx`
    INSERT INTO channel_connections (owner_id, channel, external_account_id, status, session_ref, credentials_enc)
    VALUES
      (${SEED_IDS.OWNER_B_ID}, 'whatsapp', '6289876543210', 'connected', 'session_wa_berkah_002', decode('1234567890abcdef1234567890abcdef', 'hex')),
      (${SEED_IDS.OWNER_B_ID}, 'telegram', '987654321', 'connected', 'session_tg_berkah_002', decode('abcdef1234567890abcdef1234567890', 'hex'));
  `;
  await tx`
    INSERT INTO bot_configs (
      owner_id, assistant_bot_name, assistant_persona_prompt, admin_bot_name, admin_persona_prompt,
      persona_prompt, selected_model_id, assistant_model_id, admin_model_id,
      customer_access_mode, auto_reply_enabled, business_hours
    )
    VALUES (
      ${SEED_IDS.OWNER_B_ID},
      'Asisten Toko Berkah',
      'Kamu adalah asisten internal pemilik Toko Berkah Jaya.',
      'Admin Toko Berkah',
      'Kamu adalah asisten Toko Berkah Jaya yang siap membantu pelanggan mengecek ketersediaan sembako.',
      'Kamu adalah asisten Toko Berkah Jaya yang siap membantu pengecekan ketersediaan dan harga sembako.',
      'nvidia/nemotron-3.5-lightning-free',
      'nvidia/nemotron-3.5-lightning-free',
      'nvidia/nemotron-3.5-lightning-free',
      'open',
      true,
      '{"monday": {"open": "07:00", "close": "21:00"}}'::jsonb
    );
  `;
  await tx`
    INSERT INTO subscriptions (owner_id, plan_id, status, current_period_start, current_period_end)
    VALUES (${SEED_IDS.OWNER_B_ID}, ${gratisPlanId}, 'active', now(), NULL);
  `;

  // Owner C (Gratis, Jasa, with exhausted free weekly credit for quota tests)
  await tx`
    INSERT INTO users (id, google_sub, email, role, status)
    VALUES (${SEED_IDS.OWNER_C_USER}, 'owner-c-sub-003', 'agus@bengkelcepat.id', 'owner', 'active');
  `;
  await tx`
    INSERT INTO owners (id, user_id, business_name, business_type, timezone, status)
    VALUES (${SEED_IDS.OWNER_C_ID}, ${SEED_IDS.OWNER_C_USER}, 'Bengkel Cepat Abadi', 'jasa', 'Asia/Jakarta', 'active');
  `;
  await tx`
    INSERT INTO subscriptions (owner_id, plan_id, status, current_period_start, current_period_end)
    VALUES (${SEED_IDS.OWNER_C_ID}, ${gratisPlanId}, 'active', now(), NULL);
  `;
  await tx`
    INSERT INTO credit_wallets (
      owner_id, included_balance_usd, included_allowance_usd,
      free_weekly_spent_usd, free_weekly_resets_at, daily_spent_usd, daily_resets_at
    )
    VALUES (
      ${SEED_IDS.OWNER_C_ID}, 0.000000, 0.000000,
      0.050000, now() + interval '5 days', 0.050000, now() + interval '1 day'
    )
    ON CONFLICT (owner_id) DO NOTHING;
  `;
}
