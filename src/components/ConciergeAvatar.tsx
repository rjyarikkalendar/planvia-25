import { cn } from '@/lib/utils';

export default function ConciergeAvatar({ className, thinking = false }: { className?: string; thinking?: boolean }) {
  return (
    <div className={cn('stork-avatar shrink-0 rounded-full bg-secondary', thinking && 'stork-thinking', className)}>
      <svg viewBox="0 0 100 100" role="img" aria-label="PlanVIA stork" className="h-full w-full">
        <path d="M28 80 Q22 63 36 54 L47 47 Q35 43 35 31 Q34 15 51 14 Q68 13 69 30 L66 42 Q58 49 59 59 Q77 60 81 80Z" className="stork-feather" />
        <path d="M58 35 L92 43 L60 45Z" className="stork-beak" />
        <path d="M37 33 L66 32 L64 42 Q56 47 51 39 Q42 46 38 39Z" className="stork-shades" />
        <path d="M39 34 L48 34 M55 34 L62 34" className="stork-shine" fill="none" strokeWidth="2" />
        <path d="M35 57 Q49 69 66 55 L63 65 Q48 76 34 63Z" className="stork-beak" />
        <path d="M30 78 Q42 64 51 79" fill="none" className="stork-outline" strokeWidth="3" strokeLinecap="round" />
        <path d="M42 16 L38 10 M48 14 L47 7" fill="none" className="stork-outline" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  );
}