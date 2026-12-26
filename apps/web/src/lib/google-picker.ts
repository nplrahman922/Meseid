export interface PickedSpreadsheetFile {
	id: string;
	name: string;
	url: string;
}

export interface OpenGoogleSheetPickerParams {
	apiKey: string;
	appId: string;
	accessToken: string;
}

declare global {
	interface Window {
		gapi?: any;
		google?: any;
	}
}

let gapiScriptPromise: Promise<void> | null = null;

function loadGoogleApiScript(): Promise<void> {
	if (typeof window === 'undefined') {
		return Promise.reject(new Error('Google Picker hanya dapat dibuka di browser.'));
	}
	if (window.gapi && window.google?.picker) {
		return Promise.resolve();
	}
	if (gapiScriptPromise) return gapiScriptPromise;

	gapiScriptPromise = new Promise<void>((resolve, reject) => {
		const existing = document.querySelector<HTMLScriptElement>(
			'script[src="https://apis.google.com/js/api.js"]'
		);
		const onReady = () => {
			if (!window.gapi) {
				reject(new Error('Google API SDK gagal dimuat.'));
				return;
			}
			window.gapi.load('picker', {
				callback: () => resolve(),
				onerror: () => reject(new Error('Modul Google Picker gagal diinisialisasi.'))
			});
		};

		if (existing) {
			if (window.gapi) onReady();
			else existing.addEventListener('load', onReady, { once: true });
			return;
		}

		const script = document.createElement('script');
		script.src = 'https://apis.google.com/js/api.js';
		script.async = true;
		script.defer = true;
		script.onload = onReady;
		script.onerror = () => {
			gapiScriptPromise = null;
			reject(new Error('Gagal mengunduh Google Picker SDK. Periksa koneksi internet Anda.'));
		};
		document.head.appendChild(script);
	});

	return gapiScriptPromise;
}

/**
 * Membuka dialog resmi Google Picker untuk memilih 1 file Google Sheets dari Drive milik Owner.
 * Memilih file lewat Picker otomatis memberikan izin baca `drive.file` khusus untuk file tersebut.
 */
export async function openGoogleSpreadsheetPicker(
	params: OpenGoogleSheetPickerParams
): Promise<PickedSpreadsheetFile | null> {
	await loadGoogleApiScript();
	const pickerApi = window.google?.picker;
	if (!pickerApi) {
		throw new Error('Google Picker tidak tersedia pada browser ini.');
	}

	return await new Promise<PickedSpreadsheetFile | null>((resolve) => {
		const view = new pickerApi.DocsView(pickerApi.ViewId.SPREADSHEETS)
			.setIncludeFolders(true)
			.setMimeTypes('application/vnd.google-apps.spreadsheet');

		const picker = new pickerApi.PickerBuilder()
			.setDeveloperKey(params.apiKey)
			.setAppId(params.appId)
			.setOAuthToken(params.accessToken)
			.addView(view)
			.setTitle('Pilih Google Sheets untuk Knowledge Base')
			.setCallback((data: any) => {
				if (data.action === pickerApi.Action.PICKED && Array.isArray(data.docs) && data.docs[0]) {
					const doc = data.docs[0];
					const id = String(doc.id || '').trim();
					resolve({
						id,
						name: String(doc.name || 'Google Sheets'),
						url: String(doc.url || `https://docs.google.com/spreadsheets/d/${id}/edit`)
					});
				} else if (data.action === pickerApi.Action.CANCEL) {
					resolve(null);
				}
			})
			.build();

		picker.setVisible(true);
	});
}
