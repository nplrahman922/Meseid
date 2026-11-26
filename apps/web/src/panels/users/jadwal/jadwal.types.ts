export type CalendarViewMode = 'bulan' | 'minggu';

export type CalendarFilterMode = 'all' | 'confirmed' | 'pending';

export type EventCategory = 'order' | 'reminder' | 'holiday';

export interface UnifiedCalendarItem {
	id: string;
	dateKey: string;
	startTime: string;
	endTime: string;
	timeRange: string;
	title: string;
	kind: 'confirmed' | 'pending';
	category: 'order' | 'reminder' | 'pending';
	sourceLabel: string;
	hasCollision?: boolean;
	rawEvent?: ConfirmedEvent;
	rawInquiry?: OrderInquiry;
}

export type ReminderPreferredChannel = 'auto' | 'whatsapp' | 'telegram' | 'both';

export interface BookingSettingsState {
	enabled: boolean;
	notify_owner: boolean;
	notify_channel: ReminderPreferredChannel;
	notify_customer_on_decision: boolean;
	custom_recipient: string | null;
	channels?: {
		whatsappConnected: boolean;
		ownerPhone: string | null;
		telegramConnected: boolean;
		telegramRecipient: string | null;
	};
}

export interface ReminderSettingsState {
	enabled: boolean;
	lead_minutes: number[];
	notify_on_start: boolean;
	preferred_channel: ReminderPreferredChannel;
	custom_recipient: string | null;
	channels?: {
		whatsappConnected: boolean;
		ownerPhone: string | null;
		telegramConnected: boolean;
		telegramRecipient: string | null;
	};
}

export interface ConfirmedEvent {
	id: string;
	title: string;
	dateText: string;
	dateKey: string; // YYYY-MM-DD in owner/local timezone
	startAt: string; // ISO 8601
	endAt: string;   // ISO 8601
	timeRange: string;
	customerName?: string;
	note: string;
	type: EventCategory;
	actionLabel?: string;
	googleEventId?: string | null;
	source?: string;
	status?: string;
	reminderMinutesOverride?: number[] | null;
	notifyOnStartOverride?: boolean | null;
}

export interface WeeklyDaySchedule {
	dayKey: string;
	dayName: string;
	dateNumber: number;
	dateKey: string;
	eventText: string;
	isOff?: boolean;
}

export interface OrderInquiry {
	id: string;
	customerName: string;
	customerPhone?: string;
	orderSummary: string;
	slotDate: string;
	slotTime: string;
	requestedStartAt: string;
	requestedEndAt: string;
	channel: 'whatsapp' | 'telegram';
	receivedAt: string;
	hasCollision: boolean;
	collisionDetail?: string;
	notes?: string | null;
	status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'negotiating';
}

export interface GoogleCalendarState {
	connected: boolean;
	calendarId: string;
	accountEmail?: string | null;
	timezone?: string;
	scopes: string[];
	hasCalendarScope: boolean;
	lastSyncedAt: string | null;
}

export interface GoogleCalendarOption {
	id: string;
	summary: string;
	primary?: boolean;
	accessRole?: string;
}
