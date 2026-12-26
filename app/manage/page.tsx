import { managed } from '../../db/manage.ts';
import { appDatabase } from '../../db/open.ts';
import { Screen } from '../components/Bar.tsx';
import { Manage } from '../components/Manage.tsx';

export const dynamic = 'force-dynamic';

export default function ManagePage() {
  return (
    <Screen here="/manage">
      <Manage theories={managed(appDatabase())} />
    </Screen>
  );
}
