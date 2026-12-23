'use client';

import { THEME_LIST, type ThemeConfig, type ThemeId } from '@/lib/themes/themeConfig';

interface ThemeSwitcherProps {
  activeTheme: ThemeConfig;
  onSelectTheme: (themeId: ThemeId) => void;
  saving?: boolean;
}

export default function ThemeSwitcher({
  activeTheme,
  onSelectTheme,
  saving = false,
}: ThemeSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Room atmosphere theme"
      className="pointer-events-auto inline-flex items-center gap-1.5 border px-2 py-1 backdrop-blur-md transition-colors duration-500"
      style={{
        backgroundColor: activeTheme.hudBg,
        borderColor: activeTheme.hudBorder,
        color: activeTheme.hudText,
      }}
    >
      <div className="flex items-center gap-1">
        {THEME_LIST.map((t) => {
          const active = t.id === activeTheme.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTheme(t.id)}
              title={`${t.name} — ${t.tagline}`}
              aria-label={`Switch to ${t.name}`}
              aria-pressed={active}
              className={`relative h-4 w-4 rounded-full border transition duration-200 ${
                active ? 'scale-115 ring-2 ring-offset-1 ring-offset-transparent' : 'opacity-75 hover:scale-105 hover:opacity-100'
              }`}
              style={{
                background: `linear-gradient(135deg, ${t.swatch} 55%, ${t.accentSwatch} 55%)`,
                borderColor: active ? activeTheme.hudAccent : 'rgba(255,255,255,0.28)',
                boxShadow: active ? `0 0 8px ${t.accentSwatch}88` : undefined,
              }}
            />
          );
        })}
      </div>
      <span
        className="hidden border-l pl-2 font-mono text-[10px] uppercase tracking-[0.16em] md:inline-block"
        style={{
          borderColor: activeTheme.hudBorder,
          color: activeTheme.hudMuted,
        }}
      >
        {saving ? 'Saving…' : activeTheme.shortName}
      </span>
    </div>
  );
}
