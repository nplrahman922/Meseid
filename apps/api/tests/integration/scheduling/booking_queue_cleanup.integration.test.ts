import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withOwnerContext, withSystemContext } from "../../../src/db/client";
import { deleteBookingAction } from "../../../src/modules/owner/jadwal/actions/delete-booking.action";
import { cleanupBookingsAction } from "../../../src/modules/owner/jadwal/actions/cleanup-bookings.action";
import { listBookingsAction } from "../../../src/modules/owner/jadwal/actions/list-bookings.action";

describe("Booking Queue Delete & Cleanup Actions", () => {
  test("1. Berkas baru & modifikasi mematuhi batas baris AGENTS.md (< 400 baris)", () => {
    const files = [
      join(process.cwd(), "src/modules/owner/jadwal/actions/delete-booking.action.ts"),
      join(process.cwd(), "src/modules/owner/jadwal/actions/cleanup-bookings.action.ts"),
      join(process.cwd(), "src/modules/owner/jadwal/controllers/delete-booking.controller.ts"),
      join(process.cwd(), "src/modules/owner/jadwal/controllers/cleanup-bookings.controller.ts"),
      join(process.cwd(), "src/modules/owner/jadwal/actions/list-bookings.action.ts"),
      join(process.cwd(), "src/modules/owner/jadwal/jadwal.routes.ts"),
    ];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split(/\r?\n/).length;
      expect(lines).toBeLessThanOrEqual(400);
    }
  });

  test("2. deleteBookingAction menolak pending mendatang, mengizinkan approved/lewat, & cleanupBookingsAction membersihkan tanpa menghapus schedule", async () => {
    const owner = await withSystemContext(async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        SELECT id FROM owners WHERE status = 'active' LIMIT 1;
      `;
      return row || null;
    });
    expect(owner?.id).toBeTruthy();
    const ownerId = owner!.id;

    const now = Date.now();
    const futureStart = new Date(now + 48 * 3600 * 1000).toISOString();
    const futureEnd = new Date(now + 49 * 3600 * 1000).toISOString();
    const pastStart = new Date(now - 48 * 3600 * 1000).toISOString();
    const pastEnd = new Date(now - 47 * 3600 * 1000).toISOString();

    const createdIds: string[] = [];
    let createdScheduleId: string | null = null;

    try {
      await withOwnerContext(ownerId, null, async (tx) => {
        const [sched] = await tx<{ id: string }[]>`
          INSERT INTO schedules (owner_id, title, start_at, end_at, status, source)
          VALUES (${ownerId}::uuid, 'Test Approved Schedule Keep', ${futureStart}, ${futureEnd}, 'confirmed', 'booking')
          RETURNING id;
        `;
        createdScheduleId = sched!.id;

        const [bPending] = await tx<{ id: string }[]>`
          INSERT INTO bookings (owner_id, customer_name, customer_phone, service_name, requested_start_at, requested_end_at, status)
          VALUES (${ownerId}::uuid, 'Test Pending', '628111111111', 'Cukur', ${futureStart}, ${futureEnd}, 'pending')
          RETURNING id;
        `;
        const [bApproved] = await tx<{ id: string }[]>`
          INSERT INTO bookings (owner_id, customer_name, customer_phone, service_name, requested_start_at, requested_end_at, status, schedule_id)
          VALUES (${ownerId}::uuid, 'Test Approved', '628222222222', 'Cukur', ${futureStart}, ${futureEnd}, 'approved', ${createdScheduleId}::uuid)
          RETURNING id;
        `;
        const [bPast] = await tx<{ id: string }[]>`
          INSERT INTO bookings (owner_id, customer_name, customer_phone, service_name, requested_start_at, requested_end_at, status)
          VALUES (${ownerId}::uuid, 'Test Past Pending', '628333333333', 'Cukur', ${pastStart}, ${pastEnd}, 'pending')
          RETURNING id;
        `;

        createdIds.push(bPending!.id, bApproved!.id, bPast!.id);

        // 1. Pending mendatang tidak boleh langsung dihapus
        let blocked = false;
        try {
          await deleteBookingAction(tx, ownerId, bPending!.id);
        } catch {
          blocked = true;
        }
        expect(blocked).toBe(true);

        // 2. Approved boleh dihapus dari antrean
        const delApproved = await deleteBookingAction(tx, ownerId, bApproved!.id);
        expect(delApproved.deleted).toBe(true);

        // 3. Schedule yang sudah terkonfirmasi HARUS tetap ada
        const [stillThere] = await tx<{ id: string }[]>`
          SELECT id FROM schedules WHERE id = ${createdScheduleId}::uuid;
        `;
        expect(stillThere?.id).toBe(createdScheduleId);

        // 4. Cleanup membersihkan bPast (lewat tanggal), sementara bPending mendatang tetap utuh
        const cleaned = await cleanupBookingsAction(tx, ownerId);
        expect(cleaned.deletedCount).toBeGreaterThanOrEqual(1);

        const remaining = await listBookingsAction(tx, ownerId);
        expect(remaining.some((r) => r.id === bPending!.id)).toBe(true);
        expect(remaining.some((r) => r.id === bPast!.id)).toBe(false);
      });
    } finally {
      await withOwnerContext(ownerId, null, async (tx) => {
        for (const id of createdIds) {
          await tx`DELETE FROM bookings WHERE id = ${id}::uuid AND owner_id = ${ownerId}::uuid;`;
        }
        if (createdScheduleId) {
          await tx`DELETE FROM schedules WHERE id = ${createdScheduleId}::uuid AND owner_id = ${ownerId}::uuid;`;
        }
      });
    }
  });
});
