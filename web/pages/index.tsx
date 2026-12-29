import Head from 'next/head';
import dynamic from 'next/dynamic';

const LocalApp = dynamic(() => import('../LocalApp.tsx'), { ssr: false });

export default function Index() {
  return <>
    <Head><title>Telemetry</title><link rel="icon" href="/icon.svg" /></Head>
    <LocalApp />
  </>;
}
