import { useRef, type MouseEvent } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/i18n';

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { language } = useLanguage();
  const busy = useRef(false);
  const dark = resolvedTheme === 'dark';
  const label = language === 'de' ? (dark ? 'Helles Design' : 'Dunkles Design') : language === 'ru' ? (dark ? 'Светлая тема' : 'Тёмная тема') : language === 'es' ? (dark ? 'Tema claro' : 'Tema oscuro') : (dark ? 'Light theme' : 'Dark theme');

  const toggle = async (event: MouseEvent<HTMLButtonElement>) => {
    if (busy.current) return;
    const next = dark ? 'light' : 'dark';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduceMotion) {
      setTheme(next);
      return;
    }

    busy.current = true;
    const { x, y, width, height } = event.currentTarget.getBoundingClientRect();
    const cx = x + width / 2;
    const cy = y + height / 2;
    const radius = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    document.documentElement.classList.add('theme-reveal');
    try {
      const transition = document.startViewTransition(() => {
        document.documentElement.classList.toggle('dark', next === 'dark');
        setTheme(next);
      });
      await transition.ready;
      await document.documentElement.animate(
        { clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${radius}px at ${cx}px ${cy}px)`] },
        { duration: 650, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
      ).finished;
      await transition.finished;
    } catch {
      setTheme(next);
    } finally {
      document.documentElement.classList.remove('theme-reveal');
      busy.current = false;
    }
  };

  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={label} title={label} className="shrink-0 text-foreground">
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </Button>
  );
}