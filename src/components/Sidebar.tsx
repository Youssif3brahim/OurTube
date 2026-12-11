import {
  Download,
  FileText,
  FolderOpen,
  Home,
  Languages,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import type { Dictionary } from '../i18n/translations';
import type { LanguageCode, ScreenId, ThemeMode } from '../types/ourtube';

interface SidebarProps {
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  activeDownloadsCount: number;
  language: LanguageCode;
  onToggleLanguage: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  ytdlpUpdating: boolean;
  dict: Dictionary;
}

export function Sidebar({
  activeScreen,
  onNavigate,
  activeDownloadsCount,
  language,
  onToggleLanguage,
  theme,
  onToggleTheme,
  ytdlpUpdating,
  dict,
}: SidebarProps) {
  const navItems: { id: ScreenId; label: string; icon: typeof Home; badge?: number }[] = [
    { id: 'home', label: dict.nav.home, icon: Home },
    {
      id: 'queue',
      label: dict.nav.queue,
      icon: Download,
      badge: activeDownloadsCount > 0 ? activeDownloadsCount : undefined,
    },
    { id: 'library', label: dict.nav.library, icon: FolderOpen },
    { id: 'transcript', label: dict.nav.transcripts, icon: FileText },
    { id: 'settings', label: dict.nav.settings, icon: Settings },
  ];

  // Preview and Spotify sub-screens keep Home highlighted as their entry point, matching reference
  const effectiveActive: ScreenId =
    activeScreen === 'preview' || activeScreen === 'spotify' ? 'home' : activeScreen;

  const isLight = theme === 'light';

  return (
    <aside className="sidebar" aria-label={dict.appName}>
      <div className="brand-header">
        <div className="brand-mark" aria-hidden="true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
            <path
              d="M5 12C5 8.134 8.134 5 12 5C15.866 5 19 8.134 19 12C19 15.866 15.866 19 12 19"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M10.2 9.2L15.2 12L10.2 14.8V9.2Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <div className="brand-wordmark">
          Our<span>Tube</span>
        </div>
      </div>

      <nav className="nav-list">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isCurrent = effectiveActive === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isCurrent ? 'is-active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={isCurrent ? 'page' : undefined}
            >
              <Icon size={17} />
              <span className="nav-item-label">{item.label}</span>
              {item.badge !== undefined && (
                <span className="nav-badge tabular">{item.badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-quick-actions">
          <button
            type="button"
            className="sidebar-chip-btn"
            onClick={onToggleTheme}
            title={isLight ? dict.sidebar.themeDark : dict.sidebar.themeLight}
          >
            {isLight ? <Moon size={14} /> : <Sun size={14} />}
            <span className="sidebar-chip-label">
              {isLight ? dict.sidebar.themeDark : dict.sidebar.themeLight}
            </span>
          </button>
          <button
            type="button"
            className="sidebar-chip-btn"
            onClick={onToggleLanguage}
            title={language === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
          >
            <Languages size={14} />
            <span className="sidebar-chip-label">{dict.sidebar.langSwitch}</span>
          </button>
        </div>
        <div className="engine-status-line">
          <span className={`status-dot ${ytdlpUpdating ? 'is-warn' : ''}`} />
          <span className="engine-status-text">
            {ytdlpUpdating ? dict.sidebar.engineUpdating : dict.sidebar.engineReady}
          </span>
        </div>
        <div
          className="engine-status-text"
          title={dict.sidebar.developedBy}
          style={{
            fontSize: 11,
            color: 'var(--text-muted)',
            paddingInline: 8,
            lineHeight: 1.4,
            unicodeBidi: 'plaintext',
          }}
        >
          {dict.sidebar.developedBy || 'Developed by Youssif Ebrahim'}
        </div>
      </div>
    </aside>
  );
}
