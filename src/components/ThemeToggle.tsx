import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  const isDark = resolvedTheme === 'dark';
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  function handleToggle() {
    // Target scheme = the opposite of the currently *rendered* scheme.
    const currentRendered = theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme;
    const target = currentRendered === 'dark' ? 'light' : 'dark';
    const currentSystem = systemPrefersDark ? 'dark' : 'light';

    // If the target matches the current system preference, the user is
    // undoing their adjustment: remove the stored value (back to system).
    // Otherwise, store the target literally.
    setTheme(target === currentSystem ? 'system' : target);
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={
        theme === 'system'
          ? 'Use system theme (' + (isDark ? 'dark' : 'light') + ')'
          : isDark
            ? 'Switch to light theme'
            : 'Switch to dark theme'
      }
      title={theme === 'system' ? 'System theme' : isDark ? 'Dark mode' : 'Light mode'}
      className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
    >
      <span className="sr-only">
        {theme === 'system'
          ? 'System theme (' + (isDark ? 'dark' : 'light') + ')'
          : isDark
            ? 'Dark mode'
            : 'Light mode'}
      </span>
      {isDark ? <Sun size={18} className="text-[var(--muted-foreground)]" /> : <Moon size={18} className="text-[var(--muted-foreground)]" />}
    </button>
  );
}
