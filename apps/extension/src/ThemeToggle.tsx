import type { ReactNode } from "react";
import { useLocale } from "./i18n";
import { setTheme, useTheme, type ThemeChoice } from "./motion/theme";

/** Light · Dark · System, as one compact control in the header. */
export function ThemeToggle() {
  const { language } = useLocale();
  const c = (zh: string, en: string) => (language === "zh" ? zh : en);
  const { choice } = useTheme();
  const options: { value: ThemeChoice; label: string; icon: ReactNode }[] = [
    { value: "light", label: c("浅色", "Light"), icon: <path d="M12 4v1.5M12 18.5V20M4 12h1.5M18.5 12H20M6.3 6.3l1.1 1.1M16.6 16.6l1.1 1.1M6.3 17.7l1.1-1.1M16.6 7.4l1.1-1.1M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z" /> },
    { value: "dark", label: c("深色", "Dark"), icon: <path d="M19 14.2A7.5 7.5 0 0 1 9.8 5a7.5 7.5 0 1 0 9.2 9.2Z" /> },
    { value: "system", label: c("跟随系统", "System"), icon: <path d="M4.5 6h15v10h-15zM9 19.5h6M12 16v3.5" /> },
  ];
  return (
    <div className="s-theme" role="radiogroup" aria-label={c("界面主题", "Appearance")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={choice === o.value}
          aria-label={o.label}
          title={o.label}
          onClick={(e) => setTheme(o.value, e.currentTarget)}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{o.icon}</svg>
        </button>
      ))}
    </div>
  );
}
