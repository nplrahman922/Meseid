import { getOverviewDraft } from '../overview/overview-storage.service';
import type { BotPersonaData } from './persona-bot.types';

/**
 * Mengisi fallback nilai persona dari localStorage Overview Draft bila DB belum lengkap.
 */
export function applyOverviewDraftFallback(
	assistantData: BotPersonaData,
	adminData: BotPersonaData
) {
	const draft = getOverviewDraft();
	if (!draft) return;

	if (draft.assistantBotName && assistantData.botName === 'Asisten Bisnis') {
		assistantData.botName = draft.assistantBotName;
	}
	if (draft.assistantLanguage && !assistantData.language) {
		assistantData.language = draft.assistantLanguage;
	}
	if (draft.assistantSpeakingStyles?.length && assistantData.speakingStyles.length === 0) {
		assistantData.speakingStyles = [...draft.assistantSpeakingStyles];
	}
	if (draft.assistantCustomRules?.length && assistantData.customRules.length === 0) {
		assistantData.customRules = [...draft.assistantCustomRules];
	}

	if (draft.storeBotName && adminData.botName === 'Admin Toko') {
		adminData.botName = draft.storeBotName;
	}
	if (draft.storeLanguage && !adminData.language) {
		adminData.language = draft.storeLanguage;
	}
	if (draft.storeSpeakingStyles?.length && adminData.speakingStyles.length === 0) {
		adminData.speakingStyles = [...draft.storeSpeakingStyles];
	}
	if (draft.storeCustomRules?.length && adminData.customRules.length === 0) {
		adminData.customRules = [...draft.storeCustomRules];
	}
}
