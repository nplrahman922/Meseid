import type {
	CopilotAvailabilityStatus,
	CopilotMessageRecord,
	CopilotProposalRecord,
	CopilotThreadSummary,
	CopilotUploadAttachment
} from './copilot.types';

async function parseError(res: Response, fallback: string): Promise<string> {
	try {
		const json = await res.json();
		if (typeof json?.message === 'string' && json.message.trim()) return json.message;
	} catch {
		// ignore
	}
	return fallback;
}

export async function fetchCopilotStatus(): Promise<CopilotAvailabilityStatus> {
	const res = await fetch('/api/owner/copilot/status', {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal memuat status Asisten AI.'));
	const json = await res.json();
	return (json?.copilot ?? json?.data?.copilot) as CopilotAvailabilityStatus;
}

export async function fetchCopilotThreads(query?: string): Promise<CopilotThreadSummary[]> {
	const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
	const res = await fetch(`/api/owner/copilot/threads${qs}`, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal memuat riwayat percakapan.'));
	const json = await res.json();
	return (json?.data?.threads ?? json?.threads ?? []) as CopilotThreadSummary[];
}

export async function createCopilotThread(activeTabHint?: string): Promise<CopilotThreadSummary> {
	const res = await fetch('/api/owner/copilot/threads', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({ activeTabHint: activeTabHint || null })
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal membuat obrolan baru.'));
	const json = await res.json();
	return (json?.data?.thread ?? json?.thread) as CopilotThreadSummary;
}

export async function fetchCopilotThreadDetail(
	threadId: string
): Promise<{ thread: CopilotThreadSummary; messages: CopilotMessageRecord[] }> {
	const res = await fetch(`/api/owner/copilot/threads/${encodeURIComponent(threadId)}`, {
		method: 'GET',
		headers: { Accept: 'application/json' },
		credentials: 'include',
		cache: 'no-store'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal memuat pesan percakapan.'));
	const json = await res.json();
	const data = json?.data ?? json;
	return {
		thread: data.thread as CopilotThreadSummary,
		messages: (data.messages || []) as CopilotMessageRecord[]
	};
}

export async function deleteCopilotThread(threadId: string): Promise<void> {
	const res = await fetch(`/api/owner/copilot/threads/${encodeURIComponent(threadId)}`, {
		method: 'DELETE',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal menghapus percakapan.'));
}

export async function sendCopilotMessage(
	threadId: string,
	content: string,
	activeTab?: string,
	attachment?: CopilotUploadAttachment | null
): Promise<{
	userMessage: CopilotMessageRecord;
	assistantMessage: CopilotMessageRecord;
	proposals: CopilotProposalRecord[];
	dailyRemaining: number;
}> {
	const res = await fetch(`/api/owner/copilot/threads/${encodeURIComponent(threadId)}/messages`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		credentials: 'include',
		body: JSON.stringify({
			content,
			activeTab: activeTab || null,
			attachment: attachment
				? {
						fileName: attachment.fileName,
						mimeType: attachment.mimeType,
						dataBase64: attachment.dataBase64
					}
				: null
		})
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal mengirim pesan ke Asisten AI.'));
	const json = await res.json();
	return (json?.data ?? json) as {
		userMessage: CopilotMessageRecord;
		assistantMessage: CopilotMessageRecord;
		proposals: CopilotProposalRecord[];
		dailyRemaining: number;
	};
}

export async function approveCopilotProposal(
	proposalId: string
): Promise<{ proposal: CopilotProposalRecord; detailMessage: string }> {
	const res = await fetch(`/api/owner/copilot/proposals/${encodeURIComponent(proposalId)}/approve`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal menerapkan perubahan.'));
	const json = await res.json();
	const data = json?.data ?? json;
	return {
		proposal: data.proposal as CopilotProposalRecord,
		detailMessage: data.detailMessage || json?.message || 'Perubahan diterapkan.'
	};
}

export async function rejectCopilotProposal(proposalId: string): Promise<CopilotProposalRecord> {
	const res = await fetch(`/api/owner/copilot/proposals/${encodeURIComponent(proposalId)}/reject`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal membatalkan usulan.'));
	const json = await res.json();
	return (json?.data?.proposal ?? json?.proposal) as CopilotProposalRecord;
}

export async function revertCopilotProposal(
	proposalId: string
): Promise<{ proposal: CopilotProposalRecord; detailMessage: string }> {
	const res = await fetch(`/api/owner/copilot/proposals/${encodeURIComponent(proposalId)}/revert`, {
		method: 'POST',
		headers: { Accept: 'application/json' },
		credentials: 'include'
	});
	if (!res.ok) throw new Error(await parseError(res, 'Gagal mengurungkan perubahan.'));
	const json = await res.json();
	const data = json?.data ?? json;
	return {
		proposal: data.proposal as CopilotProposalRecord,
		detailMessage: data.detailMessage || json?.message || 'Perubahan diurungkan.'
	};
}
