import Link from 'next/link';
import { appDatabase } from '../../db/open.ts';
import { activeTheories, leftRightTheory } from '../../db/theories.ts';

/** The only way around: a quiet row under the card. */
export function Nav({ here }: { here: string }) {
  const db = appDatabase();
  const links = [
    ...(activeTheories(db, 'daily').length ? [['/', 'Today']] : []),
    ...activeTheories(db, 'each_time').map((t) => [`/play/${t.id}`, t.name]),
    [`/play/${leftRightTheory(db).id}`, 'Left or right'],
    ['/add', 'Add a theory'],
  ];
  return (
    <nav aria-label="Theories" className="mt-6 flex max-w-[560px] flex-wrap justify-center gap-x-6 gap-y-2 text-[15px]">
      {links.map(([href, name]) => (
        <Link key={href} href={href} prefetch={false} aria-current={href === here ? 'page' : undefined} className={href === here ? 'text-ink' : 'text-quiet underline decoration-edge/60 underline-offset-4 hover:text-ink'}>
          {name}
        </Link>
      ))}
    </nav>
  );
}

export function Screen({ here, children }: { here: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-cols-[minmax(0,1fr)] content-center justify-items-center px-4 py-10">
      {children}
      <Nav here={here} />
    </main>
  );
}
