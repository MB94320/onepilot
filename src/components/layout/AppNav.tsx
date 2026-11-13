"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { APP_NAV_ROUTES, getShellCopy, useShellLanguage } from "@/lib/p6-ui/shellCopy";

export default function AppNav() {
  const pathname = usePathname();
  const { user, isAuthenticated, logout } = useAuth();
  const language = useShellLanguage();
  const copy = getShellCopy(language);

  const handleLogout = async () => {
    await logout();
  };

  return (
    <nav className="border-b bg-white">
      <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex gap-3 flex-wrap">
          {APP_NAV_ROUTES.map((href) => {
            const isActive = pathname === href;

            return (
              <Link
                key={href}
                href={href}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? "bg-sky-600 text-white"
                    : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                }`}
              >
                {copy.appNav.routeLabels[href]}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm text-slate-600">
            {isAuthenticated
              ? `${copy.appNav.connected} : ${user?.full_name || copy.appNav.unknownUser}`
              : copy.appNav.disconnected}
          </span>

          {isAuthenticated ? (
            <button
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700"
            >
              {copy.appNav.logout}
            </button>
          ) : <Link href="/login" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700">{copy.appNav.login}</Link>}
        </div>
      </div>
    </nav>
  );
}
