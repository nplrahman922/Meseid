const TECHNICAL_PATTERN =
	/(\{[\s\S]*\}|\[[\s\S]*\]|"type"\s*:\s*"validation"|Expected union|anyOf|TypeBox|postgres|PostgreSQL|ECONNREFUSED|EINVAL|SQLSTATE|at\s+\/app\/|INVALID_ARGUMENT|SyntaxError|ReferenceError|TypeError|undefined is not)/i;

/**
 * Menjaga antarmuka pengguna tetap bersih dari JSON mentah, error validasi internal backend, atau stack trace.
 */
export function sanitizeUserErrorMessage(raw: unknown, fallback: string, httpStatus?: number): string {
	if (httpStatus === 401) {
		return 'Sesi Anda telah berakhir. Silakan masuk ulang untuk melanjutkan.';
	}
	if (httpStatus === 403) {
		if (typeof raw === 'string' && /Paket Pro|PRO_REQUIRED|CREDIT_EXHAUSTED/i.test(raw)) {
			return raw.trim();
		}
		return 'Akses belum diizinkan. Pastikan akun atau izin Google Drive Anda sudah terhubung.';
	}

	const msg =
		typeof raw === 'string'
			? raw.trim()
			: raw instanceof Error
				? raw.message.trim()
				: '';

	if (!msg) return fallback;

	if (/"type"\s*:\s*"validation"|Expected union|Property .* should be one of|anyOf/i.test(msg)) {
		return 'Data atau filter yang dikirimkan tidak sesuai. Silakan periksa kembali isian Anda.';
	}

	if (/drive\.file|DRIVE_SCOPE|insufficientPermissions|Unsupported locale/i.test(msg)) {
		return 'Koneksi Google Drive memerlukan penyegaran atau penyiapan ulang. Silakan coba lagi beberapa saat.';
	}

	if (TECHNICAL_PATTERN.test(msg)) {
		return fallback;
	}

	return msg;
}
