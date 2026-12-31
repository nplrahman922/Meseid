import type { AccessRuleItem } from './kanal.types';

export interface UpdateGroupWelcomePayload {
	welcome_enabled: boolean;
	welcome_template: string | null;
	welcome_mention_member: boolean;
	welcome_delay_seconds: number;
	welcome_ai_enhance: boolean;
}

export interface GroupWelcomePreset {
	id: string;
	label: string;
	template: string;
}

export const WELCOME_TEMPLATE_VARIABLES: Array<{ token: string; hint: string }> = [
	{ token: '{mention}', hint: 'Tag @member baru' },
	{ token: '{nama}', hint: 'Nama member' },
	{ token: '{grup}', hint: 'Nama grup' },
	{ token: '{bisnis}', hint: 'Nama usaha Anda' },
	{ token: '{jam_buka}', hint: 'Ringkasan jam buka' }
];

export const GROUP_WELCOME_PRESETS: GroupWelcomePreset[] = [
	{
		id: 'pelanggan',
		label: 'Grup Pelanggan',
		template:
			'Halo {mention}, selamat datang di grup *{grup}* dari *{bisnis}*!\nSilakan tanyakan info produk, harga, atau jadwal kapan saja dengan me-mention bot ini ya.'
	},
	{
		id: 'komunitas',
		label: 'Komunitas / Kelas',
		template:
			'Selamat bergabung {mention} di *{grup}*!\nSemoga betah dan saling berbagi manfaat. Jika butuh bantuan panduan grup, cukup tag bot ini.'
	},
	{
		id: 'internal',
		label: 'Tim Internal',
		template:
			'Halo {mention}, selamat datang di grup internal *{grup}* (*{bisnis}*).\nBot asisten siap membantu pencatatan operasional, jadwal, dan ringkasan harian tim.'
	}
];

export function renderWelcomePreview(params: {
	template: string;
	mentionMember: boolean;
	groupName: string;
	businessName: string;
	channel: 'whatsapp' | 'telegram';
}): string {
	const base = (params.template || '').trim() || GROUP_WELCOME_PRESETS[0].template;
	const sampleMention = params.channel === 'telegram' ? '@budi_santoso' : '@6281234567890';
	const sampleName = 'Budi Santoso';
	const mentionText = params.mentionMember ? sampleMention : sampleName;
	const hasMentionPlaceholder = /\{mention\}/i.test(base);

	let out = base
		.replace(/\{mention\}/gi, mentionText)
		.replace(/\{nama\}/gi, sampleName)
		.replace(/\{grup\}/gi, params.groupName || 'Grup Usaha')
		.replace(/\{bisnis\}/gi, params.businessName || 'Bisnis Anda')
		.replace(/\{jam_buka\}/gi, 'Senin-Sabtu 08:00-17:00');

	if (params.mentionMember && !hasMentionPlaceholder) {
		out = `${sampleMention} — ${out}`;
	}
	return out;
}

export async function saveGroupWelcomeConfig(
	ruleId: string,
	payload: UpdateGroupWelcomePayload
): Promise<{ success: boolean; rule?: AccessRuleItem; message: string }> {
	try {
		const res = await fetch(`/api/owner/kanal/groups/${encodeURIComponent(ruleId)}/welcome`, {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
			credentials: 'include',
			body: JSON.stringify(payload)
		});
		const json = await res.json().catch(() => ({}));
		if (!res.ok) {
			return {
				success: false,
				message: json?.message || json?.error || 'Gagal menyimpan pengaturan sapaan grup.'
			};
		}
		return {
			success: true,
			rule: json?.data?.rule,
			message: json?.message || 'Pengaturan sapaan grup berhasil disimpan.'
		};
	} catch {
		return {
			success: false,
			message: 'Gagal terhubung ke server saat menyimpan sapaan grup.'
		};
	}
}
