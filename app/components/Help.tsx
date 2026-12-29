'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Walkthrough } from './Walkthrough.tsx';
import { topicFor, topics, type Topic } from './guide.ts';

const ids = Object.keys(topics) as Topic[];

export function Help({ path, children }: { path: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [manual, setManual] = useState(false);
  const [article, setArticle] = useState<Topic | null>(null);
  const [search, setSearch] = useState('');
  const current = topicFor(path);

  useEffect(() => {
    if (!['/', '/forest', '/add'].includes(path) && !path.endsWith('/tree')) setActive(false);
  }, [path]);

  function start() {
    dialog.current?.close();
    setActive(true);
    if (!active && !['/', '/forest', '/add'].includes(path)) router.push('/add');
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key !== '?' || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      if (event.target instanceof Element && event.target.closest('input,textarea,[contenteditable]')) return;
      event.preventDefault();
      dialog.current?.showModal();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  function read(topic: Topic | null) {
    setManual(true);
    setArticle(topic);
  }
  useEffect(() => {
    if (dialog.current?.open) {
      body.current?.scrollTo(0, 0);
      body.current?.focus();
    }
  }, [manual, article]);

  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = [current, ...ids.filter(id => id !== current)].filter(id => {
    const words = [id, topics[id].title, ...topics[id].steps].join(' ').toLowerCase();
    return terms.every(term => words.includes(term));
  });

  return (
    <>
      <Walkthrough.Provider value={{ active, setActive }}>{children}</Walkthrough.Provider>
      <button className="help-trigger" aria-label="Help" aria-haspopup="dialog" aria-keyshortcuts="?" title="Help (?)" onClick={() => dialog.current?.showModal()}>?</button>
      <dialog ref={dialog} className="help" aria-label="Telemetry help" onKeyDown={e => e.stopPropagation()} onPaste={e => e.stopPropagation()}
        onClose={() => { setArticle(null); setSearch(''); }}>
        <header>
          <button aria-pressed={!manual} onClick={() => setManual(false)}>Tutorial</button>
          <button aria-pressed={manual} onClick={() => read(null)}>User manual</button>
          <button className="help-close" aria-label="Close help" onClick={() => dialog.current?.close()}>×</button>
        </header>
        <div className="help-body" ref={body} tabIndex={-1}>
          {!manual && (
            <>
              <h2>Create a theory</h2>
              <p>Follow the highlighted controls to choose a result, set a schedule and add an optional clue. You’ll work in the app with your own answers.</p>
              <p>Plant saves your theory. You can skip the guide at any time and keep editing.</p>
              <div className="help-nav">
                {active && <button onClick={() => { setActive(false); dialog.current?.close(); }}>End tutorial</button>}
                <button className="help-primary" onClick={start}>{active ? 'Resume tutorial' : 'Start tutorial'}</button>
              </div>
              <button className="help-link" onClick={() => read(current)}>On this screen · {topics[current].title}</button>
            </>
          )}
          {manual && (article ? (
            <>
              <button className="help-link" onClick={() => read(null)}>← All topics</button>
              <h2>{topics[article].title}</h2>
              <ol>{topics[article].steps.map(text => <li key={text}>{text}</li>)}</ol>
              <div className="help-nav">
                <button onClick={() => read(null)}>All topics</button>
                {article !== ids.at(-1) && <button className="help-primary" onClick={() => read(ids[ids.indexOf(article) + 1])}>Next topic →</button>}
              </div>
            </>
          ) : (
            <>
              <h2>What do you need?</h2>
              <input type="search" aria-label="Search the manual" placeholder="Search for clues, backups, shortcuts…" value={search} onChange={e => setSearch(e.target.value)} />
              {!matches.length && <p role="status">No matching topics. Try a shorter word or clear the search.</p>}
              {matches.map(id => (
                <button key={id} className="help-topic" onClick={() => read(id)}>
                  <span>{id === current && <small>On this screen</small>}{topics[id].title}</span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
            </>
          ))}
        </div>
      </dialog>
    </>
  );
}
