import type { BillingSummaryData } from '../langganan/langganan.types';

export interface BerandaMetrics {
	transactionsCount: number;
	transactionsVerified: number;
	cashBalance: number;
	monthNetCashFlow: number;
	messagesTodayCount: number;
	whatsappTodayCount: number;
	telegramTodayCount: number;
	monthLabel: string;
	timezone: string;
}

export interface ChannelMiniStatus {
	channel: 'whatsapp' | 'telegram' | 'google';
	name: string;
	status: 'connected' | 'disconnected';
	detail: string;
	badgeText?: string;
}

export interface WeeklyCashFlowDay {
	date: string;
	dayCode: string;
	income: number;
	expense: number;
}

export interface WeeklyFinanceSummary {
	periodLabel: string;
	surplus: number;
	totalIncome: number;
	totalExpense: number;
	days: WeeklyCashFlowDay[];
}

export interface RecentActivityItem {
	id: string;
	category: 'keuangan' | 'chat' | 'jadwal' | 'dokumen' | 'moderasi';
	title: string;
	detail: string;
	timestamp: string;
	channelOrSource: string;
	targetTab: 'keuangan' | 'kanal' | 'jadwal' | 'dokumen';
}

export interface UpcomingScheduleItem {
	id: string;
	title: string;
	timeRange: string;
	statusOrType: string;
}

export interface ActionQueueSummary {
	pendingBookingsCount: number;
	collisionBookingsCount: number;
	unresolvedKbCount: number;
	todayModerationCount: number;
}

export interface BerandaSummaryResponse {
	timezone: string;
	period: {
		monthStart: string;
		todayDate: string;
		monthLabel: string;
		weekStart: string;
		weekEnd: string;
		weekLabel: string;
	};
	metrics: {
		transactionsCount: number;
		transactionsVerified: number;
		cashBalance: number;
		monthNetCashFlow: number;
		messagesTodayCount: number;
		whatsappTodayCount: number;
		telegramTodayCount: number;
	};
	weeklyFinance: WeeklyFinanceSummary;
	storeStatus: {
		isOpen: boolean;
		autoReplyEnabled: boolean;
		customerBookingEnabled: boolean;
		hoursLabel: string;
	};
	actionQueue: ActionQueueSummary;
	recentActivities: RecentActivityItem[];
}

export type BerandaBillingSnapshot = Pick<BillingSummaryData, 'subscription' | 'wallet' | 'fx'>;
