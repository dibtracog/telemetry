import Link from 'next/link';

/** The very first screen: what this is, and two short ways in. */
export function Welcome() {
  return (
    <div className="flex grow flex-col">
      <div aria-hidden="true" className="gutter flex h-[30vh] items-end justify-end pb-[3vh]">
        <span className="size-[25vh] rounded-full bg-you" />
      </div>
      <section className="gutter flex grow flex-col justify-center gap-6 bg-app py-8 text-on-app">
        <h1 className="loud text-[clamp(48px,min(9vw,17vh),150px)]">Tell me one thing. I'll predict it.</h1>
        <p className="max-w-[60ch] text-[18px]">Exercise, spending, sleep, exam results: anything you can answer in a few seconds. I make a call, you try to beat it, and I work out what drives you.</p>
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <Link prefetch={false} href="/add?by=hand" className="bg-you px-6 py-3 font-dial text-[19px] font-semibold text-on-you hover:brightness-110">
            Choose what to predict
          </Link>
          <Link prefetch={false} href="/add" className="flex min-h-11 items-center underline underline-offset-4 hover:decoration-2">
            Not sure? Work it out with your AI
          </Link>
        </div>
        <p className="text-[15px]">Everything stays on this laptop.</p>
      </section>
    </div>
  );
}
