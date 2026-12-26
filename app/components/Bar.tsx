import Link from 'next/link';
import { appDatabase } from '../../db/open.ts';
import { activeTheories, stoppedTheories } from '../../db/theories.ts';

/** The only way around: one row at the top. */
function Bar({ here }: { here: string }) {
  const db = appDatabase();
  const own = [...(activeTheories(db, 'daily').length ? [['/', 'Today']] : []), ...activeTheories(db, 'each_time').map((t) => [`/play/${t.id}`, t.name])];
  const links = [...own, ['/add', 'New theory']];
  const link = ([href, name]: string[]) => (
    <Link key={href} href={href} prefetch={false} aria-current={href === here ? 'page' : undefined} className={`flex max-w-60 shrink-0 items-center border-b-4 pt-1 ${href === here ? 'border-ink' : 'border-transparent text-quiet hover:text-ink'}`}>
      <span className="truncate">{name}</span>
    </Link>
  );
  return (
    <header className="gutter flex min-h-14 items-stretch gap-x-6 font-dial text-[16px] whitespace-nowrap sm:gap-x-8">
      <Link href="/" prefetch={false} aria-label="Telemetry, home" className="flex shrink-0 items-center gap-2 text-[19px] font-bold">
        <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
          <path d="M0 11h20v9H0z" className="fill-app" />
          <circle cx="13" cy="5" r="3.6" className="fill-you" />
        </svg>
        <span className="hidden sm:inline">Telemetry</span>
      </Link>
      <nav aria-label="Theories" className="flex min-w-0 grow gap-x-6 overflow-x-auto">
        {links.map(link)}
      </nav>
      {/* Outside the row that scrolls, so it is always in sight. */}
      {(own.length > 0 || stoppedTheories(db).length > 0) && link(['/manage', 'Manage'])}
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
