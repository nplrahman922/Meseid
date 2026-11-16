import type { BusinessContext } from '../types';
import type { ModelProfile } from '../eval/eval.types';

export interface PromptTemplateVariables {
  businessName: string;
  businessType: string;
  botName: string;
  ownerSalutation: string;
  defaultReminderLabel: string;
  customPersonaPrompt: string;
  knowledgeBaseContext: string;
  memoryDigest: string;
  languageDirective: string;
  nowWib: string;
  nowLocal: string;
  timezoneIana: string;
  timezoneLabel: string;
  timezoneOffset: string;
  upcomingCalendarGuide: string;
}

export type PromptTemplateKey = 'admin-store' | 'assistant-owner' | 'compact-free';

export interface PromptEngineInput {
  persona: 'assistant' | 'admin';
  businessContext?: BusinessContext;
  modelProfile?: ModelProfile;
}
