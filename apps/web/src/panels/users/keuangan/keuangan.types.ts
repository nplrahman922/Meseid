export type FinancialReportTab =
	| 'jurnal'
	| 'laporan'
	| 'buku-kas'
	| 'utang-piutang'
	| 'aset'
	| 'pajak'
	| 'buku-besar'
	| 'neraca';

export interface AccountOption {
	id: string;
	code: string;
	name: string;
	type: string;
	is_cash: boolean;
	is_active: boolean;
}

export interface JournalLineRecord {
	id: string;
	journal_id: string;
	account_id: string;
	account_code: string;
	account_name: string;
	is_cash: boolean;
	debit: number;
	credit: number;
	memo?: string | null;
	subledger_id?: string | null;
}

export interface JournalRecord {
	id: string;
	journal_number: string;
	tx_date: string;
	description: string;
	source: string;
	kind: 'normal' | 'reversal';
	channel: string;
	reverses_journal_id?: string | null;
	total_amount: number;
	is_reversed: boolean;
	evidence_id?: string | null;
	evidence_status: string;
	lines: JournalLineRecord[];
}

export interface SubledgerRecord {
	subledger_id: string;
	party_id: string;
	party_name: string;
	party_type: 'customer' | 'supplier';
	direction: 'payable' | 'receivable';
	journal_id: string;
	journal_number: string;
	tx_date: string;
	description: string;
	account_code: string;
	account_name: string;
	due_date: string | null;
	amount: number;
	settled_amount: number;
	outstanding_amount: number;
	status: string;
	aging_bucket: string;
}

export interface FixedAssetRecord {
	asset_id: string;
	asset_code: string;
	asset_name: string;
	category: string;
	account_code: string;
	acquisition_date: string;
	acquisition_cost: number;
	residual_value: number;
	useful_life_months: number;
	depreciation_method: 'straight_line' | 'none';
	monthly_depreciation: number;
	elapsed_months: number;
	accumulated_depreciation: number;
	book_value: number;
	status: 'active' | 'sold' | 'disposed';
	notes?: string | null;
}

export interface FinanceReportsData {
	period: { from: string; to: string };
	incomeStatement?: {
		items: Array<{ account_code: string; account_name: string; account_type: string; amount: number }>;
		totalRevenue: number;
		totalExpense: number;
		netProfit: number;
	};
	balanceSheet?: {
		asOf: string;
		items: Array<{ account_code: string; account_name: string; account_type: string; amount: number }>;
		totalAssets: number;
		totalLiabilities: number;
		totalEquity: number;
		liabilitiesAndEquity: number;
		isBalanced: boolean;
	};
	trialBalance?: Array<{
		account_code: string;
		account_name: string;
		account_type: string;
		opening_balance: number;
		period_debit: number;
		period_credit: number;
		ending_balance: number;
	}>;
	ratios?: {
		total_assets: number;
		cash_and_bank: number;
		total_liabilities: number;
		total_equity: number;
		debt_to_equity_ratio: number | null;
		debt_to_asset_ratio: number | null;
	};
}

export interface TaxSummaryData {
	taxYear: number;
	taxProfile: {
		businessName: string;
		npwp: string | null;
		taxpayerType: string;
	};
	totals: {
		totalGrossRevenue: number;
		totalTaxableRevenue: number;
		totalEstimatedPph: number;
		totalPaidPph: number;
	};
	months: Array<{
		month_no: number;
		month_start: string;
		gross_revenue: number;
		cumulative_gross_revenue: number;
		taxable_revenue: number;
		estimated_pph_final: number;
		payment_status: 'unpaid' | 'paid' | 'exempt_under_500m';
		ntpn_code: string | null;
		paid_amount: number | null;
		paid_at: string | null;
		notes: string | null;
	}>;
}

export interface CashBookItem {
	id: string;
	date: string;
	refCode?: string;
	description: string;
	type: 'masuk' | 'keluar';
	amount: number;
	isSelected: boolean;
}

export interface JournalEntryItem {
	id: string;
	date: string;
	refCode: string;
	debitAccount: string;
	creditAccount: string;
	debitAmount: number;
	creditAmount: number;
}
export interface GeneralLedgerItem {
	id: string;
	refCode: string;
	changeAmount: number;
	runningBalance: number;
}
export interface TrialBalanceItem {
	id: string;
	accountName: string;
	debit: number | null;
	credit: number | null;
}
export interface SubledgerItem {
	id: string;
	type: 'Utang' | 'Piutang';
	unpaidAmount: number;
	note: string;
}
