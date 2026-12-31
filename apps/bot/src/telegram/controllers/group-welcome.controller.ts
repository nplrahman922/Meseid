import type { Context } from 'grammy';
import {
  filterMembersByWelcomeCooldown,
  resolveGroupWelcomeFromApi,
  type GroupWelcomeMemberPayload,
} from '../../common/group-welcome.client';
import { telegramLogger } from '../../logs';

/**
 * Controller khusus sapaan member baru di grup/supergroup Telegram (message:new_chat_members).
 */
export class GroupWelcomeController {
  async handleNewChatMembers(ctx: Context): Promise<void> {
    const chat = ctx.chat;
    const msg = ctx.message;
    if (!chat || !msg) return;
    if (chat.type !== 'group' && chat.type !== 'supergroup') return;

    const rawMembers = (msg as any).new_chat_members;
    if (!Array.isArray(rawMembers) || rawMembers.length === 0) return;

    const selfBotId = ctx.me?.id;
    const candidates: GroupWelcomeMemberPayload[] = [];

    for (const member of rawMembers) {
      if (!member || member.id === selfBotId) continue;
      if (member.is_bot) continue;

      const fullName = [member.first_name, member.last_name].filter(Boolean).join(' ').trim();
      const username = typeof member.username === 'string' ? member.username.trim() : '';

      candidates.push({
        id: String(member.id),
        name: fullName || username || 'Member Baru',
        username: username || null,
        mentionToken: username ? `@${username}` : fullName || 'Kak',
      });
    }

    if (candidates.length === 0) return;

    const botId = String(ctx.me.id);
    const groupId = String(chat.id);
    const groupName = (chat as any).title ? String((chat as any).title).trim() : groupId;

    try {
      const freshMembers = await filterMembersByWelcomeCooldown(
        'telegram',
        botId,
        groupId,
        candidates
      );
      if (freshMembers.length === 0) return;

      const resolved = await resolveGroupWelcomeFromApi({
        channel: 'telegram',
        bot_id: botId,
        group_id: groupId,
        group_name: groupName,
        new_members: freshMembers,
      });

      if (!resolved.should_send || !resolved.message) return;

      const delayMs = Math.max(0, Math.min(30, Number(resolved.delay_seconds ?? 3))) * 1000;
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }

      await ctx.api.sendMessage(chat.id, resolved.message, {
        reply_parameters: { message_id: msg.message_id },
      });

      telegramLogger.info(
        `Sapaan grup Telegram terkirim ke '${groupName}' (${freshMembers.length} member baru).`,
        { action: 'telegram_group_welcome_sent', botId, groupId }
      );
    } catch (err: any) {
      telegramLogger.warn(
        `Gagal mengirim sapaan grup Telegram (${groupId}): ${err.message}`,
        { action: 'telegram_group_welcome_warn', botId, groupId }
      );
    }
  }
}

export const groupWelcomeController = new GroupWelcomeController();
