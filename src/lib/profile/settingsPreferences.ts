import { validTimezone } from "./preferences.ts";

export type SettingsLanguage = "fr-FR" | "en-US" | "es";
export type SettingsTheme = "light" | "dark" | "system";
type DateFormat = "dd/MM/yyyy" | "MM/dd/yyyy" | "yyyy-MM-dd";
type NumberFormat = "fr-FR" | "en-US";
export type SettingsPreferences = {
  language: SettingsLanguage;
  timezone: string;
  dateFormat: DateFormat;
  numberFormat: NumberFormat;
  notificationsApp: boolean;
  notificationsEmail: boolean;
  theme: SettingsTheme;
};

export function readSettingsPreferences(metadata: Record<string, unknown>, theme: string): SettingsPreferences {
  const language = typeof metadata.language === "string" ? metadata.language.toLowerCase().split("-")[0] : "";
  return {
    language: language === "en" ? "en-US" : language === "es" ? "es" : "fr-FR",
    timezone: typeof metadata.timezone === "string" && metadata.timezone.trim() ? metadata.timezone : "Europe/Paris",
    dateFormat: metadata.date_format === "MM/dd/yyyy" || metadata.date_format === "yyyy-MM-dd" ? metadata.date_format : "dd/MM/yyyy",
    numberFormat: metadata.number_format === "en-US" ? "en-US" : "fr-FR",
    notificationsApp: typeof metadata.notifications_app === "boolean" ? metadata.notifications_app : true,
    notificationsEmail: typeof metadata.notifications_email === "boolean" ? metadata.notifications_email : false,
    theme: theme === "dark" || theme === "light" ? theme : "system",
  };
}

export function settingsPreferencesChange(saved: SettingsPreferences, draft: SettingsPreferences) {
  const timezone = draft.timezone.trim();
  const valid = timezone.length <= 80 && validTimezone(timezone);
  const language = draft.language === "es" || draft.language === saved.language ? undefined : draft.language;
  const changedOnAccount = language !== undefined || timezone !== saved.timezone ||
    draft.dateFormat !== saved.dateFormat || draft.numberFormat !== saved.numberFormat ||
    draft.notificationsApp !== saved.notificationsApp || draft.notificationsEmail !== saved.notificationsEmail;

  return {
    valid,
    dirty: changedOnAccount || draft.theme !== saved.theme,
    account: changedOnAccount ? {
      kind: "preferences" as const,
      language,
      timezone,
      dateFormat: draft.dateFormat,
      numberFormat: draft.numberFormat,
      notificationsApp: draft.notificationsApp,
      notificationsEmail: draft.notificationsEmail,
    } : null,
  };
}
