export type AiProviderDriverType =
	| 'vercel_gateway'
	| 'openrouter'
	| 'huggingface_router'
	| 'gemini_openai'
	| 'groq'
	| 'qwen_dashscope'
	| 'openai_compatible';

export interface ProviderTemplateOption {
	key: string;
	label: string;
	recommended?: boolean;
	providerCode: string;
	displayName: string;
	driverType: AiProviderDriverType;
	baseUrl: string;
	defaultHeaders: Record<string, string>;
	exampleModels: string;
	note: string;
}

export const PROVIDER_TEMPLATES: ProviderTemplateOption[] = [
	{
		key: 'openrouter',
		label: 'OpenRouter',
		recommended: true,
		providerCode: 'openrouter',
		displayName: 'OpenRouter Multi-Model',
		driverType: 'openrouter',
		baseUrl: 'https://openrouter.ai/api/v1',
		defaultHeaders: { 'HTTP-Referer': 'https://meseid.id', 'X-Title': 'Meseid AI' },
		exampleModels: 'qwen/qwen3-32b:free, google/gemini-2.5-flash, openai/gpt-4o',
		note: '1 API Key untuk ratusan model Gratis (:free) & Pro (Claude, GPT, Gemini, Qwen).'
	},
	{
		key: 'gemini_openai',
		label: 'Google Gemini Direct',
		recommended: true,
		providerCode: 'gemini-direct',
		displayName: 'Google Gemini (AI Studio)',
		driverType: 'gemini_openai',
		baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
		defaultHeaders: {},
		exampleModels: 'gemini-2.5-flash, gemini-2.5-pro',
		note: 'Multimodal VLM/LMM langsung dari Google AI Studio (punya Free Tier).'
	},
	{
		key: 'groq',
		label: 'Groq',
		recommended: true,
		providerCode: 'groq',
		displayName: 'Groq Cloud (Ultra-Fast)',
		driverType: 'groq',
		baseUrl: 'https://api.groq.com/openai/v1',
		defaultHeaders: {},
		exampleModels: 'llama-3.3-70b-versatile, meta-llama/llama-4-scout-17b-16e-instruct, qwen/qwen3-32b',
		note: 'Inferensi super cepat (< 1 detik) & Free Tier harian untuk Llama/Qwen.'
	},
	{
		key: 'qwen_dashscope',
		label: 'Qwen Direct (Alibaba)',
		recommended: true,
		providerCode: 'qwen-dashscope',
		displayName: 'Alibaba DashScope (Qwen)',
		driverType: 'qwen_dashscope',
		baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
		defaultHeaders: {},
		exampleModels: 'qwen-flash, qwen-plus, qwen-max, qwen-vl-max',
		note: 'Akses langsung keluarga Qwen teks & vision (qwen-vl-max) dengan tarif hemat.'
	},
	{
		key: 'huggingface_router',
		label: 'Hugging Face',
		providerCode: 'huggingface',
		displayName: 'Hugging Face Inference Router',
		driverType: 'huggingface_router',
		baseUrl: 'https://router.huggingface.co/v1',
		defaultHeaders: {},
		exampleModels: 'Qwen/Qwen2.5-72B-Instruct, Qwen/Qwen2.5-VL-72B-Instruct',
		note: 'Router resmi model open-source teks & vision dari Hugging Face.'
	},
	{
		key: 'vercel_gateway',
		label: 'Vercel AI Gateway',
		providerCode: 'vercel-gateway',
		displayName: 'Vercel AI Gateway',
		driverType: 'vercel_gateway',
		baseUrl: 'https://ai-gateway.vercel.sh/v1',
		defaultHeaders: {},
		exampleModels: 'google/gemini-2.5-flash, alibaba/qwen3.8-omni-flash',
		note: 'Mendukung server-tool pencarian web vercel:perplexity_search.'
	},
	{
		key: 'openai',
		label: 'OpenAI Direct',
		providerCode: 'openai-direct',
		displayName: 'OpenAI Direct',
		driverType: 'openai_compatible',
		baseUrl: 'https://api.openai.com/v1',
		defaultHeaders: {},
		exampleModels: 'gpt-4o, gpt-4o-mini, gpt-4.1-mini',
		note: 'Akses langsung GPT-4o / GPT-4.1 multimodal.'
	},
	{
		key: 'deepseek',
		label: 'DeepSeek Direct',
		providerCode: 'deepseek-direct',
		displayName: 'DeepSeek Direct',
		driverType: 'openai_compatible',
		baseUrl: 'https://api.deepseek.com/v1',
		defaultHeaders: {},
		exampleModels: 'deepseek-chat, deepseek-reasoner',
		note: 'Model reasoning & chat ekonomis (otomatis bersih <think>).'
	},
	{
		key: 'cerebras',
		label: 'Cerebras',
		providerCode: 'cerebras',
		displayName: 'Cerebras Inference',
		driverType: 'openai_compatible',
		baseUrl: 'https://api.cerebras.ai/v1',
		defaultHeaders: {},
		exampleModels: 'llama-3.3-70b, qwen-3-32b',
		note: 'Inferensi sangat cepat dengan free tier.'
	},
	{
		key: 'custom',
		label: 'Custom OpenAI-Compat',
		providerCode: 'custom-llm',
		displayName: 'Custom Gateway / Ollama / vLLM',
		driverType: 'openai_compatible',
		baseUrl: 'http://127.0.0.1:11434/v1',
		defaultHeaders: {},
		exampleModels: 'qwen2.5vl:7b, llama3.2-vision',
		note: 'Untuk Ollama, vLLM, LiteLLM, Mistral, Together, atau server lokal.'
	}
];

export interface AdminAiProviderItem {
	id: string;
	providerCode: string;
	displayName: string;
	driverType: AiProviderDriverType;
	baseUrl: string;
	hasApiKey: boolean;
	apiKeyHint: string | null;
	extraHeaders: Record<string, string>;
	isActive: boolean;
	presetCount: number;
	lastTestedAt: string | null;
	lastTestStatus: 'healthy' | 'error' | null;
	lastTestLatencyMs: number | null;
	lastTestError: string | null;
	createdAt: string;
	updatedAt: string;
}

export interface ListAiProvidersResponse {
	providers: AdminAiProviderItem[];
	defaultEnvGateway: {
		baseUrl: string;
		hasApiKey: boolean;
		apiKeyHint: string | null;
	};
}

export interface UpsertAiProviderPayload {
	id?: string;
	providerCode: string;
	displayName: string;
	driverType: AiProviderDriverType;
	baseUrl: string;
	apiKey?: string | null;
	clearApiKey?: boolean;
	extraHeaders?: Record<string, string>;
	isActive?: boolean;
}

export interface ProviderTokenGuide {
	freeTierLimitSummary: string;
	safeFreeMaxTokens: number;
	safeProMaxTokens: number;
	tip: string;
}

export const PROVIDER_TOKEN_GUIDES: Record<AiProviderDriverType, ProviderTokenGuide> = {
	groq: {
		freeTierLimitSummary: 'Free Tier Groq membatasi TPM (~6.000–12.000/menit) & OTPM sangat ketat di beberapa model (mis. Qwen3: 1.000 OTPM).',
		safeFreeMaxTokens: 800,
		safeProMaxTokens: 3000,
		tip: 'Gunakan Max Output Token ≤ 800 untuk model Qwen di Groq Free, atau ≤ 2.000 untuk Llama 3.3 / Llama 4, lalu klik Uji Sandbox untuk cek header kuota asli.'
	},
	openrouter: {
		freeTierLimitSummary: 'Model :free OpenRouter dibatasi ~20 RPM & kuota harian; batas output per panggilan umumnya lebih lega.',
		safeFreeMaxTokens: 2500,
		safeProMaxTokens: 4000,
		tip: 'Untuk model :free di OpenRouter, Max Output Token 2.000–3.000 aman. Klik Uji untuk memastikan model tidak sedang antre/rate-limit.'
	},
	gemini_openai: {
		freeTierLimitSummary: 'Google AI Studio Free Tier dibatasi ~5–15 RPM & ~250.000 TPM (jauh lebih lega untuk output panjang & Vision).',
		safeFreeMaxTokens: 3000,
		safeProMaxTokens: 4000,
		tip: 'Max Output Token 2.048–4.000 aman untuk Gemini 2.5 Flash Free & Pro.'
	},
	qwen_dashscope: {
		freeTierLimitSummary: 'Alibaba DashScope memberi kuota gratis awal per model (berlaku 90 hari) dengan RPM/TPM lega.',
		safeFreeMaxTokens: 3000,
		safeProMaxTokens: 4000,
		tip: 'Centang "Bersihkan <think>" bila memakai lini Qwen 3 / QwQ agar output JSON tetap bersih.'
	},
	huggingface_router: {
		freeTierLimitSummary: 'Free Tier Hugging Face memakai kredit inferensi bulanan kecil (bisa kena HTTP 402 bila kuota bulanan habis).',
		safeFreeMaxTokens: 1500,
		safeProMaxTokens: 3000,
		tip: 'Disarankan Max Output Token 1.024–1.500 agar kuota kredit gratis bulanan lebih awet.'
	},
	vercel_gateway: {
		freeTierLimitSummary: 'Vercel AI Gateway mendukung server-tool web search & model :free/-free sesuai kuota gateway.',
		safeFreeMaxTokens: 4000,
		safeProMaxTokens: 4000,
		tip: 'Preset bawaan (Nemotron, Gemini, Qwen Omni) sudah dioptimalkan pada jalur ini.'
	},
	openai_compatible: {
		freeTierLimitSummary: 'Batas token mengikuti konfigurasi server / provider OpenAI-compatible (Ollama/vLLM/OpenAI/DeepSeek/Cerebras).',
		safeFreeMaxTokens: 2048,
		safeProMaxTokens: 4000,
		tip: 'Setelah simpan, klik tombol Uji (Sandbox) untuk memastikan parameter max_tokens diterima server.'
	}
};

export interface DiscoveredProviderModel {
	id: string;
	name: string;
	ownedBy?: string;
	contextWindow?: number;
	maxOutputTokens?: number;
	supportsVisionHint?: boolean;
	supportsAudioHint?: boolean;
	supportsReasoningHint?: boolean;
	isFreeHint?: boolean;
	priceInputPer1mHint?: number;
	priceOutputPer1mHint?: number;
}

export interface AdminAiPresetItem {
	id: string;
	presetCode: string;
	displayName: string;
	badge: string;
	description: string;
	tierRequired: 'free' | 'pro';
	providerId: string | null;
	providerCode: string | null;
	providerDisplayName: string;
	providerDriverType: AiProviderDriverType;
	providerIsActive: boolean;
	modelId: string;
	fallbackModelId: string | null;
	allowedPersonas: 'both' | 'assistant' | 'admin';
	temperature: number;
	maxTokens: number;
	maxInputTokens: number;
	timeoutMs: number;
	confidenceThreshold: number;
	systemPromptStyle: 'strict_json' | 'plain_text_regex' | 'few_shot_markdown';
	stripThinkingTags: boolean;
	supportsVision: boolean;
	supportsAudio: boolean;
	supportsWebSearch: boolean;
	supportsReasoning: boolean;
	modalityType: 'LLM' | 'VLM' | 'LMM';
	score: number;
	priorityOrder: number;
	isActive: boolean;
	extraParams: Record<string, any>;
	priceInputPer1m: number;
	priceOutputPer1m: number;
	activeOwnerCount: number;
	updatedAt: string;
}

export interface UpsertAdminPresetPayload {
	id?: string;
	presetCode: string;
	displayName: string;
	badge?: string;
	description?: string;
	tierRequired: 'free' | 'pro';
	providerId?: string | null;
	modelId: string;
	fallbackModelId?: string | null;
	allowedPersonas?: 'both' | 'assistant' | 'admin';
	temperature?: number;
	maxTokens?: number;
	maxInputTokens?: number;
	timeoutMs?: number;
	confidenceThreshold?: number;
	systemPromptStyle?: 'strict_json' | 'plain_text_regex' | 'few_shot_markdown';
	stripThinkingTags?: boolean;
	supportsVision?: boolean;
	supportsAudio?: boolean;
	supportsWebSearch?: boolean;
	supportsReasoning?: boolean;
	score?: number;
	priorityOrder?: number;
	isActive?: boolean;
	extraParams?: Record<string, any>;
	priceInputPer1m?: number;
	priceOutputPer1m?: number;
}

export interface ProviderRateLimitInfo {
	limitRequests?: string;
	remainingRequests?: string;
	resetRequests?: string;
	limitTokens?: string;
	remainingTokens?: string;
	resetTokens?: string;
	retryAfter?: string;
}

export interface ProviderRateLimitHint {
	limitKind: 'otpm' | 'tpm' | 'quota' | 'max_tokens' | 'rate_limit';
	detectedLimitTokens?: number;
	suggestedMaxTokens?: number;
	friendlyAdvice: string;
}

export interface PresetSandboxTestResult {
	ok: boolean;
	presetId?: string;
	presetCode: string;
	displayName: string;
	modelId: string;
	providerCode: string;
	testedMaxTokens?: number;
	latencyMs: number;
	reply: string;
	error?: string | null;
	rateLimits?: ProviderRateLimitInfo | null;
	rateLimitHint?: ProviderRateLimitHint | null;
	usage?: {
		prompt_tokens: number;
		completion_tokens: number;
		total_tokens: number;
		cost: number;
	};
	modalities: {
		vision: boolean;
		audio: boolean;
		webSearch: boolean;
	};
}
