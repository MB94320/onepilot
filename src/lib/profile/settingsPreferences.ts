import { validTimezone } from "./preferences.ts";
import type { TenantOption } from '../p6-ui/contracts.ts';

const organizationIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

type NotificationDestination={id:string;name:string;href:string};
type NotificationDestinationState=
 | {state:'loading'|'unavailable'|'empty';destinations:[]}
 | {state:'ready';destinations:NotificationDestination[]};

/** Presentation of the authenticated shell context. The destination enforces its own access check. */
export function profileNotificationDestinations(
 context:{tenants:readonly Pick<TenantOption,'id'|'name'>[];loading:boolean;error:boolean},
 session:{authenticated:boolean;loading:boolean},
):NotificationDestinationState {
 if(session.loading)return {state:'loading',destinations:[]};
 if(!session.authenticated||context.error)return {state:'unavailable',destinations:[]};
 if(context.loading)return {state:'loading',destinations:[]};
 const destinations=context.tenants.filter(({id})=>organizationIdPattern.test(id)).map(({id,name})=>({
  id,name,href:`/${encodeURIComponent(id)}/preferences?preferencesOrigin=profile#notification-preferences`,
 }));
 return destinations.length ? {state:'ready',destinations} : {state:'empty',destinations:[]};
}

export function notificationPreferencesReturnHref(origins:readonly string[]) {
 return origins.length===1&&origins[0]==='profile'?'/profile?profile_section=preferences':null;
}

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
