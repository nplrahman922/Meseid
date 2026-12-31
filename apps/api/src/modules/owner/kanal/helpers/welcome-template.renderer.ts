export const MAX_WELCOME_TEMPLATE_LENGTH = 1500;

export const DEFAULT_GROUP_WELCOME_TEMPLATE =
  "Halo {mention}, selamat datang di grup *{grup}* dari *{bisnis}*!\n" +
  "Kalau ada pertanyaan seputar info, layanan, atau jadwal, silakan langsung tag bot ini ya.";

export interface WelcomeMemberInfo {
  id: string;
  name?: string | null;
  username?: string | null;
  mentionToken?: string | null;
}

export interface RenderGroupWelcomeInput {
  channel: "whatsapp" | "telegram";
  template?: string | null;
  mentionMember: boolean;
  groupName: string;
  businessName: string;
  operatingHoursSummary?: string | null;
  members: WelcomeMemberInfo[];
}

export interface RenderedGroupWelcomeResult {
  message: string;
  mentionTokens: string[];
  memberNamesText: string;
}

export function formatOperatingHoursSummary(businessHours: any): string {
  if (!businessHours || typeof businessHours !== "object") {
    return "Setiap hari sesuai jadwal operasional";
  }
  if (businessHours.is24Hours) {
    return "Buka 24 Jam";
  }
  const weekly = Array.isArray(businessHours.weekly) ? businessHours.weekly : [];
  const openDays = weekly.filter((d: any) => d && d.isOpen);
  if (openDays.length === 0) {
    return "Sesuai jadwal toko";
  }
  const first = openDays[0];
  const last = openDays[openDays.length - 1];
  const sameHours = openDays.every(
    (d: any) => d.openTime === first.openTime && d.closeTime === first.closeTime
  );
  if (sameHours && first.openTime && first.closeTime) {
    if (openDays.length === 1) {
      return `${first.dayName} ${first.openTime}-${first.closeTime}`;
    }
    return `${first.dayName}-${last.dayName} ${first.openTime}-${first.closeTime}`;
  }
  return openDays
    .slice(0, 3)
    .map((d: any) => `${d.dayName} ${d.openTime || ""}-${d.closeTime || ""}`.trim())
    .join(", ");
}

function buildDisplayName(member: WelcomeMemberInfo): string {
  const cleanName = (member.name || "").trim();
  if (cleanName) return cleanName;
  const cleanUser = (member.username || "").replace(/^@/, "").trim();
  if (cleanUser) return cleanUser;
  const digits = member.id.split("@")[0].replace(/[^0-9]/g, "");
  return digits || "Kak";
}

function buildMentionToken(channel: "whatsapp" | "telegram", member: WelcomeMemberInfo): string {
  if (member.mentionToken && member.mentionToken.trim()) {
    return member.mentionToken.trim();
  }
  if (channel === "whatsapp") {
    const rawUser = member.id.split("@")[0].split(":")[0].trim();
    const digits = rawUser.replace(/[^0-9]/g, "");
    return `@${digits || rawUser}`;
  }
  const cleanUser = (member.username || "").replace(/^@/, "").trim();
  if (cleanUser) return `@${cleanUser}`;
  return buildDisplayName(member);
}

function joinListNatural(items: string[]): string {
  const unique = Array.from(new Set(items.filter(Boolean)));
  if (unique.length === 0) return "Kak";
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} dan ${unique[1]}`;
  return `${unique.slice(0, -1).join(", ")}, dan ${unique[unique.length - 1]}`;
}

export function renderGroupWelcomeTemplate(
  input: RenderGroupWelcomeInput
): RenderedGroupWelcomeResult {
  const rawTemplate = (input.template || "").trim() || DEFAULT_GROUP_WELCOME_TEMPLATE;
  const trimmedTemplate = rawTemplate.slice(0, MAX_WELCOME_TEMPLATE_LENGTH);

  const safeMembers = input.members.slice(0, 15);
  const displayNames = safeMembers.map((m) => buildDisplayName(m));
  const memberNamesText = joinListNatural(displayNames);

  const mentionTokens = input.mentionMember
    ? safeMembers.map((m) => buildMentionToken(input.channel, m))
    : [];
  const mentionText = input.mentionMember
    ? joinListNatural(mentionTokens)
    : memberNamesText;

  const hasMentionPlaceholder = /\{mention\}/i.test(trimmedTemplate);

  let rendered = trimmedTemplate
    .replace(/\{mention\}/gi, mentionText)
    .replace(/\{nama\}/gi, memberNamesText)
    .replace(/\{grup\}/gi, (input.groupName || "Grup").trim())
    .replace(/\{bisnis\}/gi, (input.businessName || "Bisnis Kami").trim())
    .replace(/\{jam_buka\}/gi, (input.operatingHoursSummary || "Sesuai jam operasional").trim());

  // Jika owner mengaktifkan @mention tetapi tidak menaruh {mention} di template, sisipkan rapi di awal
  if (input.mentionMember && !hasMentionPlaceholder && mentionTokens.length > 0) {
    rendered = `${mentionText} — ${rendered}`;
  }

  return {
    message: rendered.trim().slice(0, MAX_WELCOME_TEMPLATE_LENGTH + 200),
    mentionTokens,
    memberNamesText,
  };
}
