import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="gutter flex min-h-dvh flex-col justify-center gap-6 bg-app text-on-app">
      <h1 className="loud text-[clamp(44px,8vw,112px)]">There's nothing here.</h1>
      <Link href="/" prefetch={false} className="self-start bg-you px-6 py-3 font-dial text-[19px] font-semibold text-on-you">
        Go home
      </Link>
    </main>
  );
}
