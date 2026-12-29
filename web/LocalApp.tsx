import { useEffect, useState, type ReactNode } from 'react';
import { Curtain } from '../app/components/Curtain.tsx';
import Home from '../app/page.tsx';
import Add from '../app/add/page.tsx';
import Data from '../app/data/page.tsx';
import Forest from '../app/forest/page.tsx';
import Today from '../app/today/page.tsx';
import Theory from '../app/theory/[id]/page.tsx';
import Tree from '../app/theory/[id]/tree/page.tsx';
import Edit from '../app/theory/[id]/edit/page.tsx';
import Answer from '../app/theory/[id]/answer/page.tsx';
import Target from '../app/theory/[id]/[target]/page.tsx';
import Link from '../app/theory/[id]/link/[clue]/page.tsx';
import { Redirect, redirect, subscribe } from './navigation.ts';
import { local } from './open.ts';

function screen(url: URL) {
  const [, route, id, action, clue] = url.pathname.split('/');
  const props = {
    params: Promise.resolve({ id, clue, target: action }),
    searchParams: Promise.resolve(Object.fromEntries(url.searchParams)),
  };
  switch (route) {
    case '': return Home();
    case 'add': return Add();
    case 'data': return Data();
    case 'forest': return Forest(props);
    case 'today': return Today();
    case 'play': return redirect('/theory/' + id);
    case 'theory':
      switch (action) {
        case undefined: return Theory(props);
        case 'tree': return Tree(props);
        case 'edit': return Edit(props);
        case 'answer': return Answer(props);
        case 'link': return Link(props);
        default: return Target(props);
      }
    default: return redirect('/forest');
  }
}

export default function LocalApp() {
  const [page, setPage] = useState<ReactNode>(null);
  useEffect(() => {
    let revision = 0;
    async function load() {
      const ticket = ++revision;
      const url = new URL(location.href);
      try {
        const next = await local(async () => {
          try { return await screen(url); }
          catch (e) { if (e instanceof Redirect) return e; throw e; }
        });
        if (ticket !== revision) return;
        if (next instanceof Redirect) {
          history.replaceState(null, '', next.href);
          window.dispatchEvent(new Event('telemetry-route'));
        } else setPage(next);
      } catch (error) {
        console.error(error);
        setPage(<main style={{ padding: 32 }}>Telemetry couldn’t open. Check your connection and allow storage for this site. <button onClick={load}>Retry</button></main>);
      }
    }
    const stop = subscribe(load);
    void load();
    return () => { revision++; stop(); };
  }, []);
  return <Curtain>{page ?? <p style={{ padding: 32 }}>Opening Telemetry…</p>}</Curtain>;
}
