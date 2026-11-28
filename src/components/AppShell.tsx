import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  MapPin,
  Sprout,
  Calculator,
  UserCheck,
  FileSpreadsheet,
  CheckSquare,
  Banknote,
  RefreshCw,
  BarChart3,
  History,
  UserCog,
  Settings,
  DatabaseBackup,
  Search,
  LogOut,
  Menu,
  X,
  Map,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useLanguage } from '../context/LanguageContext';
import { GlobalSearchModal } from './GlobalSearchModal';
import { LanguageSelector } from './LanguageSelector';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_GROUPS: { groupKey: string; items: NavItem[] }[] = [
  {
    groupKey: 'nav.group.overview',
    items: [{ to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard }],
  },
  {
    groupKey: 'nav.group.masterData',
    items: [
      { to: '/members', labelKey: 'nav.members', icon: Users },
      { to: '/land-records', labelKey: 'nav.landRecords', icon: MapPin },
      { to: '/cultivation', labelKey: 'nav.cultivation', icon: Sprout },
      { to: '/scale-of-finance', labelKey: 'nav.scaleOfFinance', icon: Calculator },
      { to: '/guarantors', labelKey: 'nav.guarantors', icon: UserCheck },
    ],
  },
  {
    groupKey: 'nav.group.kccLifecycle',
    items: [
      { to: '/loan-applications', labelKey: 'nav.loanApplications', icon: FileSpreadsheet },
      { to: '/loan-sanction', labelKey: 'nav.loanSanction', icon: CheckSquare },
      { to: '/loan-issue', labelKey: 'nav.loanIssue', icon: Banknote },
      { to: '/loan-renewal', labelKey: 'nav.loanRenewal', icon: RefreshCw },
    ],
  },
  {
    groupKey: 'nav.group.reportsAdmin',
    items: [
      { to: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
      { to: '/audit-logs', labelKey: 'nav.auditLogs', icon: History },
      { to: '/users', labelKey: 'nav.users', icon: UserCog, adminOnly: true },
      { to: '/locations', labelKey: 'nav.locations', icon: Map, adminOnly: true },
      { to: '/settings', labelKey: 'nav.settings', icon: Settings, adminOnly: true },
      { to: '/backup', labelKey: 'nav.backup', icon: DatabaseBackup, adminOnly: true },
    ],
  },
];

const ROUTE_TITLE_KEYS: Record<string, string> = {
  '/': 'nav.dashboard',
  '/members': 'nav.members',
  '/land-records': 'nav.landRecords',
  '/cultivation': 'nav.cultivation',
  '/scale-of-finance': 'nav.scaleOfFinance',
  '/guarantors': 'nav.guarantors',
  '/loan-applications': 'nav.loanApplications',
  '/loan-sanction': 'nav.loanSanction',
  '/loan-issue': 'nav.loanIssue',
  '/loan-renewal': 'nav.loanRenewal',
  '/reports': 'nav.reports',
  '/audit-logs': 'nav.auditLogs',
  '/users': 'nav.users',
  '/locations': 'nav.locations',
  '/settings': 'nav.settings',
  '/backup': 'nav.backup',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isAdmin, signOut } = useAuth();
  const { society } = useData();
  const { language, t } = useLanguage();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const titleKey = ROUTE_TITLE_KEYS[location.pathname];
  const pageTitle = titleKey ? t(titleKey) : t('app.workspace');

  const societyDisplayName =
    language === 'ta' && society?.societyNameTa
      ? society.societyNameTa
      : society?.societyName || t('app.societyFallback');

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <span className="text-sm font-bold tracking-tight text-white block truncate">
              {t('app.title')}
            </span>
            <span className="text-[11px] text-slate-400 block truncate">
              {society?.societyCode || t('app.subtitle')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((grp) => {
            const visibleItems = grp.items.filter((i) => !i.adminOnly || isAdmin);
            if (visibleItems.length === 0) return null;
            return (
              <div key={grp.groupKey}>
                <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400">
                  {t(grp.groupKey)}
                </p>
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-emerald-800 text-white'
                              : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{t(item.labelKey)}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-xs text-slate-400 space-y-2 shrink-0">
          <div className="truncate font-medium text-slate-200">{profile?.displayName}</div>
          <div className="truncate text-[11px]">
            {isAdmin ? t('role.admin') : t('role.staff')} · {profile?.email}
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <span className="truncate max-w-[220px] hidden xl:inline">
                  {societyDisplayName}
                </span>
                <span className="hidden xl:inline" aria-hidden="true">/</span>
                <h1 className="text-base font-semibold text-slate-900 truncate">{pageTitle}</h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
              title={t('topbar.globalSearch')}
            >
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden md:inline">{t('btn.search')}</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('auth.signOut')}</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
