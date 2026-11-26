export interface BerandaWeeklyDay {
  date: string;
  dayCode: string;
  income: number;
  expense: number;
}

export interface BerandaActivityItem {
  id: string;
  category: "keuangan" | "chat" | "jadwal" | "dokumen" | "moderasi";
  title: string;
  detail: string;
  timestamp: string;
  channelOrSource: string;
  targetTab: "keuangan" | "kanal" | "jadwal" | "dokumen";
}

export interface BerandaSummaryData {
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
  weeklyFinance: {
    periodLabel: string;
    surplus: number;
    totalIncome: number;
    totalExpense: number;
    days: BerandaWeeklyDay[];
  };
  storeStatus: {
    isOpen: boolean;
    autoReplyEnabled: boolean;
    customerBookingEnabled: boolean;
    hoursLabel: string;
  };
  actionQueue: {
    pendingBookingsCount: number;
    collisionBookingsCount: number;
    unresolvedKbCount: number;
    todayModerationCount: number;
  };
  recentActivities: BerandaActivityItem[];
}
