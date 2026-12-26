function escapeHtml(raw: string): string {
	return raw
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function formatInlineMarkdown(escapedLine: string): string {
	const codeTokens: string[] = [];
	const withCodePlaceholders = escapedLine.replace(/`([^`\n]+)`/g, (_match, code: string) => {
		const idx = codeTokens.length;
		codeTokens.push(
			`<code class="px-1.5 py-0.5 rounded bg-[#F0FDF4] border border-[#DCFCE7] text-[#0E6B2B] font-mono text-[11px]">${code}</code>`
		);
		return `@@CODE_${idx}@@`;
	});

	const withBold = withCodePlaceholders.replace(
		/\*\*([^*\n]+?)\*\*/g,
		'<strong class="font-semibold text-[#111111]">$1</strong>'
	);

	const withItalic = withBold.replace(
		/(^|[^\w*])\*([^*\n]+?)\*(?=[^\w*]|$)/g,
		'$1<em class="italic">$2</em>'
	);

	return withItalic.replace(/@@CODE_(\d+)@@/g, (_match, idxStr: string) => {
		return codeTokens[Number(idxStr)] ?? '';
	});
}

export function renderCopilotMarkdown(rawText: string): string {
	if (!rawText) return '';

	const lines = escapeHtml(rawText).replace(/\r\n?/g, '\n').split('\n');
	const blocks: string[] = [];
	let listType: 'ul' | 'ol' | null = null;
	let listItems: string[] = [];
	let paragraphLines: string[] = [];

	function flushParagraph() {
		if (paragraphLines.length === 0) return;
		blocks.push(
			`<p class="leading-relaxed">${paragraphLines.map(formatInlineMarkdown).join('<br />')}</p>`
		);
		paragraphLines = [];
	}

	function flushList() {
		if (!listType || listItems.length === 0) return;
		const tag = listType;
		const cls =
			tag === 'ul'
				? 'list-disc pl-4 space-y-1 my-1 marker:text-[#0E6B2B]'
				: 'list-decimal pl-4 space-y-1 my-1 marker:text-[#0E6B2B] marker:font-semibold';
		blocks.push(
			`<${tag} class="${cls}">${listItems.map((item) => `<li class="leading-relaxed">${formatInlineMarkdown(item)}</li>`).join('')}</${tag}>`
		);
		listType = null;
		listItems = [];
	}

	for (const line of lines) {
		const trimmed = line.trim();

		if (!trimmed) {
			flushParagraph();
			flushList();
			continue;
		}

		const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
		if (headingMatch) {
			flushParagraph();
			flushList();
			blocks.push(
				`<div class="font-semibold text-[#111111] pt-1">${formatInlineMarkdown(headingMatch[1])}</div>`
			);
			continue;
		}

		const ulMatch = line.match(/^\s*[-*]\s+(.+)$/);
		if (ulMatch) {
			flushParagraph();
			if (listType && listType !== 'ul') flushList();
			listType = 'ul';
			listItems.push(ulMatch[1]);
			continue;
		}

		const olMatch = line.match(/^\s*\d+\.\s+(.+)$/);
		if (olMatch) {
			flushParagraph();
			if (listType && listType !== 'ol') flushList();
			listType = 'ol';
			listItems.push(olMatch[1]);
			continue;
		}

		flushList();
		paragraphLines.push(trimmed);
	}

	flushParagraph();
	flushList();

	return blocks.join('');
}
