'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { topicFor, topics, type Topic } from './guide.ts';

type Lesson = {
  title: string;
  text: string;
  choices: [string, string][];
  topic: Topic;
};

const lessons: Lesson[] = [
  {
    title: 'Find the starting point',
    text: 'Each tree is a theory, a question you want to explore over time. In the forest you’ll see a + seed and a down arrow. Which one starts a new theory?',
    choices: [
      ['+ Seed', 'Yes. That opens the planting screen. If you start inside a theory, tap the tree icon and then the group of trees to reach the forest.'],
      ['↓ Arrow', 'The down arrow opens your data and backups. Tap the + seed to plant a theory.'],
    ],
    topic: 'forest',
  },
  {
    title: 'Will I read tomorrow?',
    text: 'Let’s track reading for a week. Each theory starts with a result you want to predict. In the forest, tap the + seed and type “Reading”. Which answer would tell us whether we read at all?',
    choices: [
      ['Yes or no', 'Exactly. Use the middle icon below the name. A single page counts as Yes.'],
      ['A number', 'That works for pages or minutes. For this example we’ll use Yes or no to track whether we read at all.'],
    ],
    topic: 'plant',
  },
  {
    title: 'Choose a rhythm',
    text: 'A day without reading matters too. Which schedule lets us record those days?',
    choices: [
      ['Sometimes', 'That works for individual events like matches. We’ll choose Daily here so we can record days without reading.'],
      ['Daily', 'Yes. Each evening we can record Yes or No. If we want to read more often, we can also mark Yes as better.'],
    ],
    topic: 'options',
  },
  {
    title: 'Get help choosing clues',
    text: 'You can build a theory by hand or ask an AI for ideas. On the planting screen, choose Ask my AI. What would you check before sharing the draft?',
    choices: [
      ['What is copied', 'Review the prompt. Copy it to your own AI chat, then paste its reply back here and check the filled bubbles. Nothing is planted until you choose Plant.'],
      ['Paste', 'Paste brings a reply back into Telemetry. Start with What is copied to review what you would share.'],
    ],
    topic: 'ai',
  },
  {
    title: 'Add a clue',
    text: 'Does a busy day make it harder to read the next day? Tap a dotted +, name the clue “Busy day” and choose Yes or no. The centre is the result. The coloured bubble is a clue.',
    choices: [['Plant', 'This practice tree has two questions. In your own theory, tap the tree or its right arrow to open it.']],
    topic: 'plant',
  },
  {
    title: 'Log the first evening',
    text: 'Open Day done or Answer today. Imagine you were busy but read a chapter. Answer Yes to “Busy day”. Now, did you read?',
    choices: [
      ['Yes', 'That records a busy day with reading. The last answer saves the round. You’ll see new leaves on the tree.'],
      ['Skip', 'Skip leaves an answer blank. Use it when you’re unsure. For this practice round, imagine we recorded Yes.'],
    ],
    topic: 'daily',
  },
  {
    title: 'Read a call',
    text: 'Fast forward a few weeks. The centre says “You won’t read tomorrow.” That’s a call. Tap the confidence below to find out why.',
    choices: [['70% sure', 'In our example you often skipped reading after busy days. Telemetry expects to get about 7 out of 10 similar calls right. You can still prove it wrong.']],
    topic: 'calls',
  },
  {
    title: 'Try a different day',
    text: 'With a call showing, pull a clue bubble smaller or larger. Try changing Busy day from Yes to No. This only changes the example forecast.',
    choices: [
      ['Busy day · No', 'The example now says “You’ll read tomorrow.” In the app, tap the curved undo arrow to return to the saved call.'],
      ['Busy day · Yes', 'The example still predicts no reading. Try No to compare. In the app you can change several clues together.'],
    ],
    topic: 'experiment',
  },
  {
    title: 'Check the evidence',
    text: 'Tap Busy day without dragging. Each dot is an observation. Which comparison shows whether a busy Monday is linked to reading on Tuesday?',
    choices: [
      ['Next day', 'Right. It compares Monday’s clue with Tuesday’s result. A pattern can help prediction without showing that one caused the other.'],
      ['Same day', 'That compares Monday with Monday. Switch to Next day for Tuesday’s reading.'],
    ],
    topic: 'link',
  },
  {
    title: 'See who was right',
    text: 'The saved call said you wouldn’t read. You marked Yes as better. The next evening you finish another chapter. What should you record?',
    choices: [
      ['Yes', 'You beat me. Reading was better than the saved prediction. Advance with the arrow to see your tree grow.'],
      ['No', 'No would agree with the call, but you did read. Choose Yes to record what happened, even when the prediction was wrong.'],
    ],
    topic: 'tree',
  },
  {
    title: 'Look back',
    text: 'Tap the central result and drag across the chart. A hollow dot marks a miss. Imagine you spot a wrong answer from last Tuesday. Select Tuesday, then choose a control.',
    choices: [
      ['Why', 'Why explains the predictions and track record. Use the pencil to correct an entry.'],
      ['Pencil', 'Choose the wrong answer and enter its replacement. The original call stays on record.'],
    ],
    topic: 'fix',
  },
  {
    title: 'Compare the scores',
    text: 'In this example, Telemetry called 8 of 10 results right. “Your usual alone” got 6 right. How many extra calls did Telemetry get right?',
    choices: [
      ['2 more', 'Exactly. Tap Why to explore the latest reasoning, links and changes over time.'],
      ['8 more', 'Eight is the total. Compared with six using your usual result, that’s two more correct calls.'],
    ],
    topic: 'history',
  },
  {
    title: 'Change a question',
    text: 'Go back to the theory and tap its pencil. Imagine you removed Busy day with the × and now want it back. Where would you look?',
    choices: [
      ['Removed', 'Tap the original question to bring it back. Use Done to leave the editor.'],
      ['Add a clue', 'That creates a clue. To bring back the original one, choose Removed and tap Busy day.'],
    ],
    topic: 'edit',
  },
  {
    title: 'Track individual events',
    text: 'Now imagine a second theory for book club quizzes. You only want to record a result when a quiz happens. Which schedule fits?',
    choices: [
      ['Daily', 'Daily expects an answer each day. For one entry per quiz, plant a Sometimes theory.'],
      ['Sometimes', 'Yes. Use Give the clues before the quiz when offered. Afterward, choose It happened or How did it go? and record your result.'],
    ],
    topic: 'event',
  },
  {
    title: 'Take a break',
    text: 'You’re going away for a month. Tap the pencil inside the theory. How can you stop questions and keep the tree?',
    choices: [
      ['Pause', 'Yes. Find the tree in the forest and tap Start again when you return.'],
      ['Delete', 'Choose Keep it to cancel deletion. Pause keeps the history and lets you resume later.'],
    ],
    topic: 'pause',
  },
  {
    title: 'Keep your history',
    text: 'The web app saves in this browser. Before switching devices, open the tree, then the forest. Tap the down arrow and choose Save. Which file should you take?',
    choices: [
      ['Everything', 'Yes. Restore the JSON on the new device. Check the counts before you replace anything. Database also works for a full backup.'],
      ['Spreadsheet', 'CSV is useful for looking at answers or adding rows to existing questions. Choose Everything to take the complete theory with you.'],
    ],
    topic: 'save',
  },
  {
    title: 'Check before restoring',
    text: 'You open Your data → Restore and choose an Everything file. The preview shows 30 answers in your browser and only 5 in the file. You want to keep all 30. What do you choose?',
    choices: [
      ['Keep mine', 'Right. That cancels the replacement. To add past answers to existing questions, use a CSV file and check for conflicts.'],
      ['Replace', 'Replace would leave only the five answers from the file. Use Keep mine to cancel. Nothing changes in this practice round.'],
    ],
    topic: 'restore',
  },
  {
    title: 'Use the keyboard',
    text: 'When you’re looking at a prediction, which key explains why Telemetry made that call?',
    choices: [
      ['W', 'Yes. W opens the explanation. Escape closes it. Press ? outside a text field to reopen help.'],
      ['S', 'S skips a question during a round. Press W inside a theory to see why, or tap the percentage.'],
    ],
    topic: 'keys',
  },
];

const ids = Object.keys(topics) as Topic[];

const FirstVisit = createContext<(show: boolean) => void>(() => {});
const seenKey = 'telemetry-tutorial-seen';

/** Wait for the forest to load so people with existing theories skip onboarding. */
export function useFirstVisit(empty: boolean) {
  const setWelcome = useContext(FirstVisit);
  useEffect(() => {
    try {
      if (localStorage.getItem(seenKey)) return;
      localStorage.setItem(seenKey, '1');
    } catch {
      // Help remains available manually if this browser blocks storage.
      return;
    }
    if (empty) setWelcome(true);
  }, [empty, setWelcome]);
}

export function Help({ path, children }: { path: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [welcome, setWelcome] = useState(false);
  const [manual, setManual] = useState(false);
  const [article, setArticle] = useState<Topic | null>(null);
  const [search, setSearch] = useState('');
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const current = topicFor(path);
  const lesson = lessons[step];

  useEffect(() => {
    if (welcome) dialog.current?.showModal();
  }, [welcome]);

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

  function move(next: number) {
    setStep(next);
    setAnswer(null);
  }
  function read(topic: Topic | null) {
    setManual(true);
    setArticle(topic);
  }
  useEffect(() => {
    if (dialog.current?.open) {
      body.current?.scrollTo(0, 0);
      body.current?.focus();
    }
  }, [manual, article, step]);

  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = [current, ...ids.filter(id => id !== current)].filter(id => {
    const words = [id, topics[id].title, ...topics[id].steps].join(' ').toLowerCase();
    return terms.every(term => words.includes(term));
  });

  return (
    <>
      <FirstVisit.Provider value={setWelcome}>{children}</FirstVisit.Provider>
      <button className="help-trigger" aria-label="Help" aria-haspopup="dialog" aria-keyshortcuts="?" title="Help (?)" onClick={() => dialog.current?.showModal()}>?</button>
      <dialog ref={dialog} className="help" aria-label="Telemetry help" onKeyDown={e => e.stopPropagation()} onPaste={e => e.stopPropagation()}
        onClose={() => { setWelcome(false); setArticle(null); setSearch(''); }}>
        <header>
          <button aria-pressed={!manual} onClick={() => setManual(false)}>Tutorial</button>
          <button aria-pressed={manual} onClick={() => read(null)}>User manual</button>
          {welcome && !manual && lesson ? (
            <button className="help-skip" onClick={() => dialog.current?.close()}>Skip tutorial</button>
          ) : (
            <button className="help-close" aria-label="Close help" onClick={() => dialog.current?.close()}>×</button>
          )}
        </header>
        <div className="help-body" ref={body} tabIndex={-1}>
          {!manual && lesson && (
            <>
              <div className="help-caption">
                Practice · {step + 1} of {lessons.length}
                <select aria-label="Jump to a tutorial step" value="" onChange={e => move(Number(e.target.value))}>
                  <option value="" disabled>Jump to step</option>
                  {lessons.map(({ title }, i) => <option key={title} value={i}>{i + 1}. {title}</option>)}
                </select>
              </div>
              <progress aria-label="Tutorial progress" value={step + 1} max={lessons.length} />
              <h2>{lesson.title}</h2>
              <p>{lesson.text}</p>
              <div className="help-practice">
                <div className="help-choices">
                  {lesson.choices.map(([name], i) => (
                    <button key={name} aria-pressed={answer === i} onClick={() => setAnswer(i)}>{name}</button>
                  ))}
                </div>
                <p role="status">{answer === null ? 'Try a button above. Practice never changes your data.' : lesson.choices[answer][1]}</p>
              </div>
              <div className="help-nav">
                {step > 0 && <button onClick={() => move(step - 1)}>← Back</button>}
                <button className="help-primary" onClick={() => move(step + 1)}>{step === lessons.length - 1 ? 'Finish' : 'Next →'}</button>
              </div>
              <button className="help-link" onClick={() => read(current)}>On this screen · {topics[current].title}</button>
              {lesson.topic !== current && <button className="help-link" onClick={() => read(lesson.topic)}>Read more · {topics[lesson.topic].title}</button>}
            </>
          )}
          {!manual && !lesson && (
            <>
              <div className="help-caption">Tutorial complete</div>
              <h2>Try your own theory</h2>
              <p>Start with one result you can check tonight. In the forest, tap + to plant it. If you’re inside a theory, use the tree icon and then the group of trees to get there.</p>
              <p>Your practice answers were never saved. Open the manual for AI setup, extra results, corrections and more.</p>
              <div className="help-nav">
                <button onClick={() => move(0)}>Replay</button>
                <button className="help-primary" onClick={() => { move(0); dialog.current?.close(); }}>Done</button>
              </div>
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
