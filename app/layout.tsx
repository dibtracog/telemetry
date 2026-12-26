import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Curtain } from './components/Curtain.tsx';
import './globals.css';

export const metadata: Metadata = { title: 'Telemetry', description: 'Predictions about you, to beat.' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Curtain>{children}</Curtain>
      </body>
    </html>
  );
}
