"use client";
import LanguageFlag from "@/components/branding/LanguageFlag";
import { getAuthEntryCopy } from "@/components/auth/authEntryCopy";
import TopbarPopup from "@/components/layout/TopbarPopup";
import {goldenSecondaryButtonClassName} from "@/components/golden/GoldenPage";
import { P6TenantSwitcher, useP6Tenant } from "@/components/p6/P6TenantContext";
import { businessNavigationRouteVisible, contextualNavigationForPath, localNavigationForPath, navigationEntryForPath, navigationModuleAliases, navigationModules, scopedBusinessDestinations } from "@/lib/business/navigation";
import { adminNavigationTarget, type AdminMembership } from "@/lib/admin/adminContext";
import { normalizeSearch } from '@/lib/p6-ui/search';

import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  CircleUserRound,
  Command,
  CreditCard,
  Globe2,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import AccountAvatar from "@/components/profile/AccountAvatar";
import {
  useParams,
  usePathname,
  useSearchParams,
  useRouter,
} from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  navigationSections,
  type NavigationChapter,
} from "@/config/navigation";
import {
  getTranslations,
  LANGUAGE_CHANGE_EVENT,
  LANGUAGE_STORAGE_KEY,
  type LanguageCode,
} from "@/config/translations";
import {
  getShellCopy,
  getShellModuleLabel,
  getShellRouteLabel,
  useShellLanguage,
} from "@/lib/p6-ui/shellCopy";
import { useAuth } from "@/lib/AuthContext";
import { useAccountAvatar } from "@/lib/auth/useAccountAvatar";
import {
  canonicalSubscriptionQueryKey,
  fetchCanonicalSubscription,
} from "@/lib/subscription/canonicalSubscription";
import { createClient } from "@/lib/supabase/client";
import { useThemePreference } from "@/lib/useThemePreference";

const supabase = createClient();

type TopbarProps = {
  inRoleSimulation: boolean;
  toggleSidebar: () => void;
};

type Organization = {
  id: string;
  name: string;
  slug: string;
};

type AuditNotification = {
  id: string;

  entity_type:
    | "employee"
    | "contract";

  action:
    | "created"
    | "updated"
    | "archived"
    | "reactivated"
    | "deleted";

  performed_at: string;
  performed_by_name: string | null;
};

type CurrentUserLike = {
  id?: string;
  email?: string | null;
  full_name?: string | null;
  role?: string | null;

  app_metadata?: {
    role?: string | null;
    subscription_organization_id?: string | null;
    plan?: string | null;
  };

  user_metadata?: {
    full_name?: string | null;
    role?: string | null;
    plan?: string | null;
  };
};

type SearchResult = {
  id: string;
  label: string;
  sectionLabel: string;
  href: string;

  icon?: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
  }>;
};

const subscribeMounted = () => () => undefined;

const supportedLanguages: {
  code: LanguageCode;
  label: string;
  locale: string;
}[] = [
  {
    code: "FR",
    label: "Français",
    locale: "fr-FR",
  },
  {
    code: "EN",
    label: "English",
    locale: "en-GB",
  },
  {
    code: "ES",
    label: "Español",
    locale: "es-ES",
  },
];

function resolveOrgId(
  value: unknown,
) {
  if (typeof value === "string") {
    return value.trim();
  }

  if (
    Array.isArray(value) &&
    typeof value[0] === "string"
  ) {
    return value[0].trim();
  }

  return "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function normalizeRole(
  role: unknown,
) {
  return String(role ?? "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_")
    .replaceAll(" ", "_");
}

function getRoleLabel(
  role: unknown,
  language: LanguageCode,
  fallback: string,
) {
  const normalizedRole =
    normalizeRole(role);

  const labels = {
    FR: {
      super_admin:
        "Super administrateur",
      superadmin:
        "Super administrateur",
      platform_admin:
        "Administrateur plateforme",
      owner: "Propriétaire",
      admin: "Administrateur",
      direction: "Direction",
      rh: "Ressources humaines",
      hr: "Ressources humaines",
      manager: "Manager",
      member: "Collaborateur",
    },

    EN: {
      super_admin:
        "Super administrator",
      superadmin:
        "Super administrator",
      platform_admin:
        "Platform administrator",
      owner: "Owner",
      admin: "Administrator",
      direction: "Executive",
      rh: "Human resources",
      hr: "Human resources",
      manager: "Manager",
      member: "Employee",
    },

    ES: {
      super_admin:
        "Superadministrador",
      superadmin:
        "Superadministrador",
      platform_admin:
        "Administrador de plataforma",
      owner: "Propietario",
      admin: "Administrador",
      direction: "Dirección",
      rh: "Recursos humanos",
      hr: "Recursos humanos",
      manager: "Responsable",
      member: "Colaborador",
    },
  };

  return (
    labels[language][
      normalizedRole as keyof typeof labels.FR
    ] ||
    String(role || fallback)
  );
}

function isChapterActive(
  pathname: string,
  fullHref: string,
  chapter: NavigationChapter,
) {
  if (chapter.exact) {
    return pathname === fullHref;
  }

  return (
    pathname === fullHref ||
    pathname.startsWith(
      `${fullHref}/`,
    )
  );
}

function formatDate(
  language: LanguageCode,
) {
  const locale =
    supportedLanguages.find(
      (item) =>
        item.code === language,
    )?.locale ?? "fr-FR";

  return new Intl.DateTimeFormat(
    locale,
    {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    },
  ).format(new Date());
}

function formatNotificationDate(
  value: string,
  language: LanguageCode,
) {
  const locale =
    supportedLanguages.find(
      (item) =>
        item.code === language,
    )?.locale ?? "fr-FR";

  return new Intl.DateTimeFormat(
    locale,
    {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(new Date(value));
}

export default function Topbar(props: TopbarProps) {
  const pathname = usePathname();
  const navigationSearch = useSearchParams();
  const params = useParams();
  const router = useRouter();
  const auth = useAuth();
  const tenantContext = useP6Tenant();
  const accountAvatar = useAccountAvatar(auth.rawUser);

  const currentUser =
    (auth?.user ??
      null) as CurrentUserLike | null;

  const orgId = resolveOrgId(
    params?.orgId,
  );

  const [
    organization,
    setOrganization,
  ] = useState<Organization | null>(
    null,
  );

  const language = useShellLanguage();
  const shellCopy = getShellCopy(language);
  const [theme, setTheme] = useThemePreference();
  const isMounted = useSyncExternalStore(subscribeMounted, () => true, () => false);

  const [
    searchValue,
    setSearchValue,
  ] = useState("");

  const [
    searchOpen,
    setSearchOpen,
  ] = useState(false);

  const [activeSearchResult,setActiveSearchResult]=useState<string|null>(null);
  const searchListId=useId();
  const searchInput=useRef<HTMLInputElement>(null);
  const searchTrigger=useRef<HTMLButtonElement>(null);
  const searchPanelId=useId();
  const [compactSearchOpen,setCompactSearchOpen]=useState(false);

  const [
    languageOpen,
    setLanguageOpen,
  ] = useState(false);

  const [
    profileOpen,
    setProfileOpen,
  ] = useState(false);

  const [
    notificationsOpen,
    setNotificationsOpen,
  ] = useState(false);

  const [
    notifications,
    setNotifications,
  ] = useState<
    AuditNotification[]
  >([]);

  const [
    notificationsLoading,
    setNotificationsLoading,
  ] = useState(false);

  const [
    unreadNotificationCount,
    setUnreadNotificationCount,
  ] = useState(0);

  const searchRef =
    useRef<HTMLDivElement>(null);

  const languageRef = useRef<HTMLButtonElement>(null);
  const profileRef = useRef<HTMLButtonElement>(null);
  const notificationRef = useRef<HTMLButtonElement>(null);
  const languagePopupId = useId();
  const profilePopupId = useId();
  const notificationPopupId = useId();

  const t =
    getTranslations(language);

  
function normalizeNavigationPath(path: string) {
  const normalized = path
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if ([
    "/rh/temps-activites",
    "/rh/temps-et-activites",
    "/rh/temps-activite",
    "/rh/temps-et-activite",
    "/rh/temps-activites-rh",
    "/rh/pointages",
    "/rh/pointage",
    "/rh/temps",
    "/rh/activites",
    "/rh/activite",
    "/rh/temps-activités",
    "/rh/temps-et-activités",
  ].includes(normalized)) {
    return "/rh/temps-activites";
  }

  return path;
}

function getHref(path: string) {
    if (!orgId) {
      return path === "/admin" ? "/platform/admin" : "/platform";
    }

    return `/${encodeURIComponent(
      orgId,
    )}${normalizeNavigationPath(path)}`;
  }

  function getSectionLabel(
    sectionId: string,
    fallback: string,
  ) {
    return (
      t.sections[sectionId] ||
      fallback
    );
  }

  function getChapterLabel(
    chapterId: string,
    fallback: string,
  ) {
    return (
      t.chapters[chapterId] ||
      fallback
    );
  }

  useEffect(() => {
    document.documentElement.setAttribute("lang", language.toLowerCase());
  }, [language]);
  useEffect(() => {
    const shortcut=(event:KeyboardEvent)=>{
      const input=searchInput.current;
      if(!orgId||event.defaultPrevented||!(event.metaKey||event.ctrlKey)||event.altKey||event.key.toLowerCase()!=='k')return;
      if(input?.getClientRects().length){
        event.preventDefault();
        input.focus();
        setSearchOpen(true);
      }else if(searchTrigger.current?.getClientRects().length){
        event.preventDefault();
        setCompactSearchOpen(true);
        requestAnimationFrame(()=>searchInput.current?.focus());
      }
    };
    document.addEventListener('keydown',shortcut);
    return()=>document.removeEventListener('keydown',shortcut);
  },[orgId]);

  useEffect(() => {
    function handleClickOutside(
      event: MouseEvent,
    ) {
      const target =
        event.target as Node;

      if (
        searchRef.current &&
        !searchRef.current.contains(
          target,
        )
      ) {
        setSearchOpen(false);
        setCompactSearchOpen(false);
        setActiveSearchResult(null);
      }
    }

    document.addEventListener(
      "mousedown",
      handleClickOutside,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutside,
      );
    };
  }, []);

  useEffect(() => {
    let isActive = true;

    async function loadOrganization() {
      if (!orgId) {
        setOrganization(null);
        return;
      }

      try {
        const query = supabase.from("organizations").select("id, name, slug");

        const response = isUuid(orgId)
          ? await query
              .eq("id", orgId)
              .limit(1)
              .maybeSingle()
          : await query
              .eq("slug", orgId)
              .limit(1)
              .maybeSingle();

        if (!isActive) {
          return;
        }

        if (response.error) {
          console.error(
            "Impossible de charger l’organisation :",
            response.error,
          );

          setOrganization(null);
          return;
        }

        setOrganization(
          response.data as Organization | null,
        );
      } catch (error) {
        console.error(
          "Erreur de chargement de l’organisation :",
          error,
        );

        if (isActive) {
          setOrganization(null);
        }
      }
    }

    void loadOrganization();

    return () => {
      isActive = false;
    };
  }, [orgId]);

  const canonicalSubscription = useQuery({
    queryKey: canonicalSubscriptionQueryKey(organization?.id),
    enabled: Boolean(organization?.id),
    queryFn: () => fetchCanonicalSubscription(supabase, organization!.id),
  });

  useEffect(() => {
    let isActive = true;

    async function loadNotifications() {
      if (!organization?.id) {
        setNotifications([]);
        setUnreadNotificationCount(
          0,
        );

        return;
      }

      try {
        setNotificationsLoading(true);

        const { data, error } = await supabase.from("hr_employee_audit_history")
          .select(
            "id, entity_type, action, performed_at, performed_by_name",
          )
          .eq(
            "organization_id",
            organization.id,
          )
          .order("performed_at", {
            ascending: false,
          })
          .limit(8);

        if (!isActive) {
          return;
        }

        if (error) {
          console.error(
            "Impossible de charger les notifications :",
            error,
          );

          setNotifications([]);
          setUnreadNotificationCount(
            0,
          );

          return;
        }

        const loadedNotifications =
          (data ??
            []) as AuditNotification[];

        setNotifications(
          loadedNotifications,
        );

        const readStorageKey =
          `onepilot.notifications.readAt.${organization.id}`;

        const lastReadAt =
          window.localStorage.getItem(
            readStorageKey,
          );

        const unreadCount =
          loadedNotifications.filter(
            (notification) => {
              if (!lastReadAt) {
                return true;
              }

              return (
                new Date(
                  notification.performed_at,
                ).getTime() >
                new Date(
                  lastReadAt,
                ).getTime()
              );
            },
          ).length;

        setUnreadNotificationCount(
          unreadCount,
        );
      } catch (error) {
        console.error(
          "Erreur de chargement des notifications :",
          error,
        );

        if (isActive) {
          setNotifications([]);
          setUnreadNotificationCount(
            0,
          );
        }
      } finally {
        if (isActive) {
          setNotificationsLoading(false);
        }
      }
    }

    void loadNotifications();

    return () => {
      isActive = false;
    };
  }, [organization?.id]);

  const activeNavigation =
    (() => {
      if (!orgId) {
        return {
          sectionLabel: shellCopy.topbar.platformView,
          chapterLabel: pathname.startsWith('/internal/p6-golden')
            ? shellCopy.topbar.goldenCatalogue
            : pathname.startsWith('/platform/admin')
              ? shellCopy.topbar.platformAdministration
              : pathname === '/profile'
                ? shellCopy.topbar.profile
                : pathname === '/help'
                  ? shellCopy.topbar.help
                  : shellCopy.topbar.home,
        };
      }

      const relative = pathname.slice(`/${encodeURIComponent(orgId)}`.length);
      const primary = navigationEntryForPath(relative);
      if (primary?.key === 'home') {
        return {
          sectionLabel: shellCopy.topbar.home,
          chapterLabel: shellCopy.topbar.personalView,
        };
      }
      if (primary?.key === 'commerce' || primary?.key === 'projects') {
        const local = localNavigationForPath(relative,primary.key,navigationSearch.get('type'));
        if(local) {
          return {
            sectionLabel: getShellModuleLabel(shellCopy, primary.key, primary.label),
            chapterLabel: getShellRouteLabel(shellCopy, local.href, local.label),
          };
        }
      }

      for (const section of navigationSections) {
        for (const chapter of section.chapters) {
          const href = getHref(
            chapter.href,
          );

          if (
            isChapterActive(
              pathname,
              href,
              chapter,
            )
          ) {
            return {
              sectionLabel:
                primary
                  ? getShellModuleLabel(shellCopy, primary.key, primary.label)
                  : getSectionLabel(section.id, section.label),

              chapterLabel:
                getShellRouteLabel(shellCopy, chapter.href, getChapterLabel(chapter.id, chapter.label)),
            };
          }
        }
      }

      if (
        pathname === getHref("/admin") ||
        pathname.startsWith(
          `${getHref("/admin")}/`,
        )
      ) {
        return {
          sectionLabel: shellCopy.topbar.organizationAdministration,

          chapterLabel:
            t.topbar.workspace,
        };
      }

      return null;
    })();

  const searchResults =
    (() => {
      const normalizedSearch = normalizeSearch(searchValue);

      if (!normalizedSearch) {
        return [];
      }

      const results: SearchResult[] =
        [];

      const canAccessPilotageRegistry = !props.inRoleSimulation && tenantContext.canAccessPilotageRegistry;
      const scoped=props.inRoleSimulation?null:tenantContext.scopedProjectNavigation;
      const modules=navigationModules(tenantContext.allowedModules,scoped);
      navigationSections.filter(section => modules.includes(navigationModuleAliases[section.id as keyof typeof navigationModuleAliases])
        || (section.id === "pilotage" && canAccessPilotageRegistry)).forEach(
        (section) => {
          const translatedSection =
            getSectionLabel(
              section.id,
              section.label,
            );

          section.chapters.forEach(
            (chapter) => {
              if (!businessNavigationRouteVisible(chapter.href, navigationModuleAliases[section.id as keyof typeof navigationModuleAliases],
                modules, canAccessPilotageRegistry)) return;
              const translatedChapter =
                getShellRouteLabel(shellCopy, chapter.href, getChapterLabel(chapter.id, chapter.label));

              const searchableText = normalizeSearch([
                translatedSection,
                translatedChapter,
                section.label,
                chapter.label,
                ...(chapter.keywords ??
                  []),
              ]
                .join(" "));

              if (
                searchableText.includes(
                  normalizedSearch,
                )
              ) {
                results.push({
                  id: chapter.id,

                  label:
                    translatedChapter,

                  sectionLabel:
                    translatedSection,

                  href: getHref(
                    chapter.href,
                  ),

                  icon:
                    chapter.icon,
                });
              }
            },
          );
        },
      );

      for(const link of scopedBusinessDestinations(false,scoped,{
        canRead:!props.inRoleSimulation&&tenantContext.canReadDelegatedAdminAudit,english:language==="EN",
      })){
        const sectionLabel=link.module==="admin"?shellCopy.sidebar.administration:getShellModuleLabel(shellCopy,link.module,link.module);
        if(normalizeSearch(sectionLabel+" "+link.label).includes(normalizedSearch)){
          results.push({id:link.href,label:link.label,sectionLabel,href:getHref(link.href)});
        }
      }
      return results.slice(0, 10);
    })();
  const searchVisible=Boolean(searchOpen&&searchValue.trim());
  const activeSearchIndex=searchVisible?searchResults.findIndex(result=>result.id===activeSearchResult):-1;
  const searchOptionId=(index:number)=>`${searchListId}-${index}`;
  function closeSearch(clear=false){
    if(clear)setSearchValue('');
    setActiveSearchResult(null);
    if(searchTrigger.current?.getClientRects().length){
      searchTrigger.current.focus();
    }else{
      searchInput.current?.focus();
    }
    setCompactSearchOpen(false);
    setSearchOpen(false);
  }
  useEffect(()=>{
    if(activeSearchIndex>=0)document.getElementById(`${searchListId}-${activeSearchIndex}`)?.scrollIntoView({block:'nearest'});
  },[activeSearchIndex,searchListId]);

  const userFullName =
    currentUser?.full_name ||
    currentUser?.user_metadata
      ?.full_name ||
    currentUser?.email ||
    shellCopy.topbar.unknownUser;

  const userEmail =
    currentUser?.email ||
    shellCopy.topbar.missingEmail;

  const activeMembership = auth.memberships.find(
    (membership) => membership.organization_id === organization?.id,
  );
  const userRole = tenantContext.isFounder ? "superadmin" : activeMembership?.role || t.topbar.user;

  const subscriptionPlan = canonicalSubscription.data?.planName || t.topbar.configureSubscription;

  const adminTarget = adminNavigationTarget({ reference: orgId, canAdmin: tenantContext.canAdmin, founder: tenantContext.isFounder, inSimulation: props.inRoleSimulation, membership: (activeMembership as AdminMembership | undefined) ?? null });

  function handleThemeChange() {
    const nextTheme =
      document.documentElement.classList.contains("dark") === false
        ? "dark"
        : "light";

    setTheme(nextTheme);

  }

  function handleLanguageChange(
    nextLanguage: LanguageCode,
  ) {
    if (nextLanguage === "ES") return;
    setLanguageOpen(false);
    languageRef.current?.focus({ preventScroll: true });

    window.localStorage.setItem(
      LANGUAGE_STORAGE_KEY,
      nextLanguage,
    );

    document.documentElement.setAttribute("lang", nextLanguage.toLowerCase());

    window.dispatchEvent(
      new CustomEvent(
        LANGUAGE_CHANGE_EVENT,
        {
          detail: nextLanguage,
        },
      ),
    );
  }

  function selectSearchResult(
    result: SearchResult,
  ) {
    if (
      !orgId ||
      result.href === "#"
    ) {
      return;
    }

    setSearchValue("");
    setActiveSearchResult(null);
    if(searchTrigger.current?.getClientRects().length)searchTrigger.current.focus();
    setCompactSearchOpen(false);
    setSearchOpen(false);
    router.push(result.href);
  }

  function getNotificationDefinition(
    notification: AuditNotification,
  ) {
    const entityLabel =
      t.entities[
        notification.entity_type
      ];

    return {
      title: `${entityLabel} ${
        t.notificationActions[
          notification.action
        ]
      }`,

      description:
        t.notificationDescriptions[
          notification.action
        ],

      accent:
        notification.action ===
        "created"
          ? "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
          : notification.action ===
              "updated"
            ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
            : notification.action ===
                "archived"
              ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
              : notification.action ===
                  "reactivated"
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
    };
  }

  async function handleLogout() {
    setProfileOpen(false);

    try {
      await auth?.logout?.();
    } catch (error) {
      console.error(
        "Erreur de déconnexion :",
        error,
      );
    }

    router.replace("/login");
    router.refresh();
  }

  function openNotifications() {
    const nextOpen =
      !notificationsOpen;

    setNotificationsOpen(
      nextOpen,
    );

    setLanguageOpen(false);
    setProfileOpen(false);

    if (
      nextOpen &&
      organization?.id
    ) {
      window.localStorage.setItem(
        `onepilot.notifications.readAt.${organization.id}`,
        new Date().toISOString(),
      );

      setUnreadNotificationCount(
        0,
      );
    }
  }

  if (!isMounted) {
    return (
      <header className="p6-topbar-size shrink-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950" />
    );
  }

  const contextualAction = orgId ? contextualNavigationForPath(pathname.slice(`/${encodeURIComponent(orgId)}`.length),tenantContext.allowedModules) : null;
  const sectionLabel = activeNavigation?.sectionLabel || "P6ONE SaaS";
  const chapterLabel = activeNavigation?.chapterLabel || t.topbar.workspace;
  return (
    <header data-p6-sticky-topbar className="@container/p6-topbar p6-topbar-size flex shrink-0 items-center border-b border-slate-200 bg-white px-3 shadow-sm sm:px-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
        <button type="button" onClick={props.toggleSidebar} aria-label={shellCopy.topbar.openNavigation} aria-haspopup="dialog" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-indigo-950/40"><Menu className="h-5 w-5" /></button>
        <nav aria-label={shellCopy.topbar.breadcrumb} className="hidden min-w-0 max-w-[15rem] items-center gap-1.5 whitespace-nowrap text-[10px] font-bold tracking-wide text-slate-500 @min-[960px]/p6-topbar:flex dark:text-slate-400">
          <span title={sectionLabel} className="max-w-[48%] shrink-0 truncate">{sectionLabel}</span>
          <span aria-hidden className="shrink-0">/</span>
          <span aria-current="page" title={chapterLabel} className="min-w-0 truncate text-slate-700 dark:text-slate-300">{chapterLabel}</span>
        </nav>

        <div data-p6-topbar-context className="flex min-w-0 max-w-[14rem] flex-1 items-center gap-2 @min-[760px]/p6-topbar:flex-initial">
          <Building2 aria-hidden className="hidden h-3.5 w-3.5 shrink-0 text-indigo-500 @min-[960px]/p6-topbar:block" />
          <P6TenantSwitcher />
        </div>

        {contextualAction && <Link href={getHref(contextualAction.href)} aria-label={`${shellCopy.topbar.openDestination} ${getShellRouteLabel(shellCopy, contextualAction.href, contextualAction.label)}`} title={getShellRouteLabel(shellCopy, contextualAction.href, contextualAction.label)} className="hidden shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 xl:inline-flex dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{getShellRouteLabel(shellCopy, contextualAction.href, contextualAction.label)}</Link>}
        <div
          ref={searchRef}
          onBlur={event=>{
            if(event.currentTarget.contains(event.relatedTarget))return;
            setSearchOpen(false);
            setCompactSearchOpen(false);
            setActiveSearchResult(null);
          }}
          onKeyDown={event=>{
            if(event.key==='Escape'&&(searchVisible||compactSearchOpen)&&!event.nativeEvent.isComposing){
              event.preventDefault();
              closeSearch();
            }
          }}
          className={`relative min-w-0 @min-[760px]/p6-topbar:flex-1 ${!orgId ? "hidden" : ""}`}
        >
          <button
            ref={searchTrigger}
            type="button"
            aria-label={shellCopy.topbar.authorizedSearch}
            title={shellCopy.topbar.authorizedSearch}
            aria-expanded={compactSearchOpen}
            aria-controls={searchPanelId}
            className={`${goldenSecondaryButtonClassName} h-9 w-9 p-0 @min-[760px]/p6-topbar:hidden`}
            onClick={()=>{
              if(compactSearchOpen){closeSearch();return;}
              setCompactSearchOpen(true);
              requestAnimationFrame(()=>searchInput.current?.focus());
            }}
          ><Search aria-hidden="true" className="h-4 w-4"/></button>
          <div id={searchPanelId} className={`${compactSearchOpen ? "fixed inset-x-3 top-[var(--p6-topbar-height)] z-10" : "hidden"} @min-[760px]/p6-topbar:relative @min-[760px]/p6-topbar:inset-auto @min-[760px]/p6-topbar:z-auto @min-[760px]/p6-topbar:block`}>
          <div className="relative mx-auto max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <input
              ref={searchInput}
              value={searchValue}
              onChange={(event) => {
                setSearchValue(
                  event.target.value,
                );

                setSearchOpen(true);
                setActiveSearchResult(null);
              }}
              onFocus={() =>
                setSearchOpen(true)
              }
              placeholder={
                t.topbar
                  .globalSearchPlaceholder
              }
              aria-label={shellCopy.topbar.authorizedSearch}
              role="combobox" aria-autocomplete="list" aria-expanded={searchVisible}
              aria-controls={searchVisible?searchListId:undefined}
              aria-activedescendant={activeSearchIndex>=0?searchOptionId(activeSearchIndex):undefined}
              onKeyDown={event=>{
                if(event.nativeEvent.isComposing)return;
                if(event.key==='Enter'&&searchVisible&&searchResults.length){event.preventDefault();selectSearchResult(searchResults[activeSearchIndex]??searchResults[0]);return;}
                if((event.key==='ArrowDown'||event.key==='ArrowUp')&&searchResults.length){
                  event.preventDefault();
                  const direction=event.key==='ArrowDown'?1:-1;
                  const next=activeSearchIndex<0?(direction===1?0:searchResults.length-1):(activeSearchIndex+direction+searchResults.length)%searchResults.length;
                  setSearchOpen(true);
                  setActiveSearchResult(searchResults[next].id);
                }
              }}
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-12 text-xs font-semibold text-slate-700 outline-none transition placeholder:font-medium placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-100/60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-indigo-800 dark:focus:bg-slate-950 dark:focus:ring-indigo-950/50"
            />

            <div className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[9px] font-bold text-slate-400 md:flex dark:border-slate-700 dark:bg-slate-950">
              <Command className="h-2.5 w-2.5" />
              K
            </div>
          </div>

          {searchVisible && (
              <div className="absolute left-1/2 top-full mt-2 w-full max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-black text-slate-950 dark:text-white">
                      {
                        t.topbar
                          .globalSearch
                      }
                    </p>

                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {
                        t.topbar
                          .availableModules
                      }
                    </p>
                  </div>

                  <button
                    type="button"
                    aria-label={shellCopy.topbar.closeSearch}
                    onClick={() => closeSearch(true)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-900 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {searchResults.length >
                0 ? (
                  <div id={searchListId} role="listbox" aria-label={shellCopy.topbar.searchResults} className="max-h-[360px] overflow-y-auto p-2">
                    {searchResults.map(
                      (result,index) => {
                        const ResultIcon =
                          result.icon ||
                          Search;

                        return (
                          <button
                            key={result.id}
                            id={searchOptionId(index)} role="option" aria-selected={activeSearchIndex===index} tabIndex={-1}
                            type="button"
                            onMouseDown={event=>event.preventDefault()}
                            onClick={() =>
                              selectSearchResult(
                                result,
                              )
                            }
                            className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-indigo-50 dark:hover:bg-indigo-950/30 ${activeSearchIndex===index?'bg-indigo-50 dark:bg-indigo-950/30':''}`}
                          >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                              <ResultIcon
                                className="h-4 w-4"
                                strokeWidth={
                                  1.9
                                }
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-black text-slate-900 dark:text-white">
                                {result.label}
                              </p>

                              <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                {
                                  result.sectionLabel
                                }
                              </p>
                            </div>
                          </button>
                        );
                      },
                    )}
                  </div>
                ) : (
                  <><div id={searchListId} role="listbox" aria-label={shellCopy.topbar.searchResults}/><div className="px-5 py-10 text-center" role="status">
                    <Search className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-700" />

                    <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
                      {
                        t.topbar
                          .noResult
                      }
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {
                        t.topbar
                          .noResultDescription
                      }
                    </p>
                  </div></>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="ml-2 flex shrink-0 items-center gap-1 sm:ml-3 sm:gap-2">
        <div className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white px-3 @min-[880px]/p6-topbar:flex dark:border-slate-800 dark:from-slate-900 dark:to-slate-950">
          <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />

          <span className="max-w-[220px] truncate text-[10px] font-bold capitalize text-slate-500 dark:text-slate-400">
            {formatDate(language)}
          </span>
        </div>

        <div className="relative">
          <button
            ref={notificationRef}
            type="button"
            onClick={openNotifications}
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
            aria-controls={notificationsOpen ? notificationPopupId : undefined}
            aria-label={
              t.topbar.notifications
            }
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:border-indigo-900 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
          >
            <Bell className="h-4 w-4" />

            {unreadNotificationCount >
              0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-black text-white dark:border-slate-950">
                {Math.min(
                  unreadNotificationCount,
                  9,
                )}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <TopbarPopup id={notificationPopupId} label={t.topbar.notifications} anchor={notificationRef} preferredWidth={360} setOpen={setNotificationsOpen}>
              <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-violet-50/60 px-4 py-4 dark:border-slate-800 dark:from-indigo-950/30 dark:via-slate-950 dark:to-violet-950/20">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-indigo-100 p-2 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    <Bell className="h-4 w-4" />
                  </div>

                  <div>
                    <p className="text-sm font-black text-slate-950 dark:text-white">
                      {
                        t.topbar
                          .notifications
                      }
                    </p>

                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      {
                        t.topbar
                          .recentActivity
                      }
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={shellCopy.topbar.closeNotifications}
                  onClick={() => {
                    setNotificationsOpen(false);
                    notificationRef.current?.focus({ preventScroll: true });
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-900 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {notificationsLoading ? (
                <div className="px-5 py-10 text-center">
                  <Sparkles className="mx-auto h-6 w-6 animate-pulse text-indigo-500" />

                  <p className="mt-3 text-xs font-semibold text-slate-500">
                    {
                      t.topbar
                        .loadingNotifications
                    }
                  </p>
                </div>
              ) : notifications.length >
                0 ? (
                <div className="max-h-[420px] overflow-y-auto p-2">
                  {notifications.map(
                    (notification) => {
                      const definition =
                        getNotificationDefinition(
                          notification,
                        );

                      return (
                        <Link
                          key={
                            notification.id
                          }
                          href={getHref(
                            "/rh/ressources",
                          )}
                          onClick={() =>
                            setNotificationsOpen(
                              false,
                            )
                          }
                          className="flex gap-3 rounded-xl px-3 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-900"
                        >
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${definition.accent}`}
                          >
                            <Bell className="h-4 w-4" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <p className="text-xs font-black text-slate-900 dark:text-white">
                                {
                                  definition.title
                                }
                              </p>

                              <span className="shrink-0 text-[9px] font-semibold text-slate-400">
                                {formatNotificationDate(
                                  notification.performed_at,
                                  language,
                                )}
                              </span>
                            </div>

                            <p className="mt-1 text-[10px] leading-4 text-slate-500 dark:text-slate-400">
                              {
                                definition.description
                              }
                            </p>

                            <p className="mt-1 text-[9px] font-semibold text-slate-400">
                              {
                                t.topbar.user
                              }{" "}
                              :{" "}
                              {notification.performed_by_name ||
                                t.topbar.user}
                            </p>
                          </div>
                        </Link>
                      );
                    },
                  )}
                </div>
              ) : (
                <div className="px-5 py-10 text-center">
                  <Check className="mx-auto h-6 w-6 text-emerald-500" />

                  <p className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-300">
                    {
                      t.topbar
                        .noNotification
                    }
                  </p>

                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    {
                      t.topbar
                        .noNotificationDescription
                    }
                  </p>
                </div>
              )}

              <div className="border-t border-slate-100 p-3 dark:border-slate-800">
                <Link
                  href={getHref(
                    "/automatisations",
                  )}
                  onClick={() =>
                    setNotificationsOpen(
                      false,
                    )
                  }
                  className="flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 text-xs font-bold text-white transition hover:shadow-lg"
                >
                  <Sparkles className="h-4 w-4" />

                  {
                    t.topbar
                      .manageAutomations
                  }
                </Link>
              </div>
            </TopbarPopup>
          )}
        </div>

        <div className="relative">
          <button
            ref={languageRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={languageOpen}
            aria-controls={languageOpen ? languagePopupId : undefined}
            onClick={() => {
              setLanguageOpen(
                (currentValue) =>
                  !currentValue,
              );

              setNotificationsOpen(
                false,
              );

              setProfileOpen(false);
            }}
            aria-label={
              t.topbar.language
            }
            className="inline-flex h-10 w-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-black text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500 sm:w-auto sm:px-3 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-indigo-900 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
          >
            <LanguageFlag
              language={language}
            />

            <span className="hidden sm:inline">
              {language}
            </span>

            <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
          </button>

          {languageOpen && (
            <TopbarPopup id={languagePopupId} label={t.topbar.language} anchor={languageRef} preferredWidth={224} setOpen={setLanguageOpen}>
              <div className="p-2">
              <div className="px-2 pb-2 pt-1">
                <div className="flex items-center gap-2">
                  <Globe2 className="h-4 w-4 text-indigo-500" />

                  <p className="text-xs font-black text-slate-900 dark:text-white">
                    {
                      t.topbar.language
                    }
                  </p>
                </div>
              </div>

              {supportedLanguages.map(
                (item) => (
                  <button
                    key={item.code}
                    type="button"
                    disabled={item.code === "ES"}
                    aria-pressed={item.code === "ES" ? undefined : language === item.code}
                    onClick={() =>
                      handleLanguageChange(
                        item.code,
                      )
                    }
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                      item.code === "ES" ? "cursor-not-allowed text-slate-500 dark:text-slate-400" : language ===
                      item.code
                        ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300"
                        : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <LanguageFlag
                        language={
                          item.code
                        }
                      />

                      <div>
                        <p lang={item.code.toLowerCase()} className="text-xs font-bold">
                          {item.label}
                        </p>

                        <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide opacity-60">
                          {item.code}
                        </p>
                      </div>
                    </div>

                    {item.code === "ES" ? (
                      <span className="text-[10px]">{getAuthEntryCopy(language).frame.languageComingSoon}</span>
                    ) : language === item.code && (
                      <Check aria-hidden className="h-4 w-4" />
                    )}
                  </button>
                ),
              )}
              </div>
            </TopbarPopup>
          )}
        </div>

        <button
          type="button"
          onClick={handleThemeChange}
          aria-label={theme === "light" ? shellCopy.topbar.enableDarkTheme : shellCopy.topbar.enableLightTheme}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:border-indigo-900 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
        >
          {theme === "light" ? (
            <Moon className="h-4 w-4" />
          ) : (
            <Sun className="h-4 w-4" />
          )}
        </button>

        <div className="relative">
          <button
            ref={profileRef}
            type="button"
            aria-label={shellCopy.topbar.openUserMenu}
            aria-haspopup="dialog"
            aria-expanded={profileOpen}
            aria-controls={profileOpen ? profilePopupId : undefined}
            onClick={() => {
              setProfileOpen(
                (currentValue) =>
                  !currentValue,
              );

              setNotificationsOpen(
                false,
              );

              setLanguageOpen(false);
            }}
            className="flex h-10 w-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white p-1.5 transition hover:border-indigo-200 focus-visible:outline-2 focus-visible:outline-indigo-500 sm:w-auto sm:pr-2 dark:border-slate-800 dark:from-slate-900 dark:to-slate-950 dark:hover:border-indigo-900"
          >
            <AccountAvatar avatarUrl={accountAvatar.avatarUrl} fullName={userFullName} size={28} className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-[10px] font-black text-white" />

            <div className="hidden max-w-[130px] text-left md:block">
              <p className="truncate text-[10px] font-black text-slate-900 dark:text-white">
                {userFullName}
              </p>

              <p className="truncate text-[8px] font-bold uppercase tracking-wide text-slate-400">
                {getRoleLabel(
                  userRole,
                  language,
                    t.topbar.user,
                )}
              </p>
            </div>

            <ChevronDown className="hidden h-3.5 w-3.5 text-slate-400 sm:block" />
          </button>

          {profileOpen && (
            <TopbarPopup id={profilePopupId} label={shellCopy.topbar.openUserMenu} anchor={profileRef} preferredWidth={288} setOpen={setProfileOpen}>
              <div className="border-b border-slate-100 bg-gradient-to-br from-indigo-50/80 via-white to-violet-50/60 p-4 dark:border-slate-800 dark:from-indigo-950/30 dark:via-slate-950 dark:to-violet-950/20">
                <div className="flex items-center gap-3">
                  <AccountAvatar avatarUrl={accountAvatar.avatarUrl} fullName={userFullName} size={48} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-black text-white shadow-lg shadow-indigo-200 dark:shadow-none" />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-slate-950 dark:text-white">
                      {userFullName}
                    </p>

                    <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {userEmail}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-indigo-100 bg-white/80 p-3 dark:border-indigo-900/60 dark:bg-slate-950/70">
                    <div className="flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-indigo-600" />

                      <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                        {
                          t.topbar.profile
                        }
                      </p>
                    </div>

                    <p className="mt-1 truncate text-[10px] font-black text-slate-700 dark:text-slate-300">
                      {getRoleLabel(
                        userRole,
                        language,
                        t.topbar.user,
                      )}
                    </p>
                  </div>

                  <Link
                    href={getHref("/account")}
                    onClick={() => setProfileOpen(false)}
                    className="rounded-xl border border-violet-100 bg-white/80 p-3 transition hover:border-violet-300 hover:bg-violet-50 dark:border-violet-900/60 dark:bg-slate-950/70 dark:hover:border-violet-700 dark:hover:bg-violet-950/30"
                  >
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-3.5 w-3.5 text-violet-600" />

                      <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                        {
                          t.topbar
                            .subscription
                        }
                      </p>
                    </div>

                    <p className="mt-1 truncate text-[10px] font-black text-slate-700 dark:text-slate-300">
                      {subscriptionPlan}
                    </p>
                  </Link>
                </div>
              </div>

              <div className="p-2">
                <Link href="/profile" onClick={()=>setProfileOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-indigo-950"><User className="h-4 w-4"/>{shellCopy.topbar.profile}</Link>
                {orgId && <><Link
                  href={getHref("/account")}
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 transition hover:bg-violet-50 hover:text-violet-700 dark:text-slate-300 dark:hover:bg-violet-950/30 dark:hover:text-violet-300"
                >
                  <CreditCard className="h-4 w-4" />
                  {shellCopy.topbar.subscriptionAccess}
                </Link>

                <Link
                  href={getHref("/preferences")}
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
                >
                  <Settings className="h-4 w-4" />
                  {shellCopy.topbar.preferences}
                </Link>

                <Link
                  href={getHref("/security")}
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-indigo-950/30 dark:hover:text-indigo-300"
                >
                  <Shield className="h-4 w-4" />
                  {shellCopy.topbar.security}
                </Link>

                <Link href={getHref("/account/privacy")} onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-indigo-950">{shellCopy.topbar.privacy}</Link>
                <Link href={getHref("/security")} onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-indigo-950">{shellCopy.topbar.sessions}</Link>
                <Link href="/select-organization" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-indigo-950">{shellCopy.topbar.organization}</Link></>}
                {adminTarget && (
                  <Link
                    href={adminTarget === "tenant" ? getHref("/admin") : "/platform/admin"}
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold text-slate-600 transition hover:bg-amber-50 hover:text-amber-700 dark:text-slate-300 dark:hover:bg-amber-950/30 dark:hover:text-amber-300"
                  >
                    <Settings className="h-4 w-4" />
                    {adminTarget === "tenant" ? shellCopy.topbar.organizationAdministration : shellCopy.topbar.platformAdministration}
                  </Link>
                )}

                <div className="my-2 border-t border-slate-100 dark:border-slate-800" />

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                >
                  <LogOut className="h-4 w-4" />
                  {t.topbar.logout}
                </button>
              </div>

              <div className="border-t border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
                <div className="flex items-center gap-2">
                  <CircleUserRound className="h-3.5 w-3.5 text-slate-400" />

                  <p className="truncate text-[9px] font-semibold text-slate-400">
                    {organization?.name ||
                      t.topbar.organization}
                  </p>
                </div>
              </div>
            </TopbarPopup>
          )}
        </div>
      </div>
    </header>
  );
}
