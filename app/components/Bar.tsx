import Link from 'next/link';
import { appDatabase } from '../../db/open.ts';
import { activeTheories } from '../../db/theories.ts';

/** The only way around: one row at the top. */
function Bar({ here }: { here: string }) {
  const db = appDatabase();
  const links = [
    ...(activeTheories(db, 'daily').length ? [['/', 'Today']] : []),
    ...activeTheories(db, 'each_time').map((t) => [`/play/${t.id}`, t.name]),
    ['/add', 'New theory'],
  ];
  return (
    <header className="gutter flex min-h-14 items-stretch gap-x-6 overflow-x-auto font-dial whitespace-nowrap sm:gap-x-8">
      <Link href="/" prefetch={false} aria-label="Telemetry, home" className="flex shrink-0 items-center gap-2 text-[19px] font-bold">
        <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
          <path d="M0 11h20v9H0z" className="fill-app" />
          <circle cx="13" cy="5" r="3.6" className="fill-you" />
        </svg>
        <span className="hidden sm:inline">Telemetry</span>
      </Link>
      <nav aria-label="Theories" className="flex gap-x-6 text-[16px]">
        {links.map(([href, name]) => (
          <Link key={href} href={href} prefetch={false} aria-current={href === here ? 'page' : undefined} className={`flex max-w-60 items-center border-b-4 pt-1 ${href === here ? 'border-ink' : 'border-transparent text-quiet hover:text-ink'}`}>
            <span className="truncate">{name}</span>
          </Link>
        ))}
      </nav>
    </header>
  );
}

export function Screen({ here, children }: { here: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Bar here={here} />
      <main className="flex min-w-0 grow flex-col">{children}</main>
    </div>
  );
}
