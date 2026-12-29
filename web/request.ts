import { GET as download } from '../app/api/export/route.ts';
import { POST as upload } from '../app/api/import/route.ts';
import { POST as theories } from '../app/api/theories/route.ts';
import { POST as setup } from '../app/api/setup/route.ts';
import { POST as missing } from '../app/api/missing/route.ts';
import { POST as visit } from '../app/api/visit/route.ts';
import { POST as whatIf } from '../app/api/what-if/route.ts';
import { local } from './open.ts';

const routes: Record<string, (request: Request) => Response | Promise<Response>> = {
  '/api/export': download, '/api/import': upload, '/api/theories': theories,
  '/api/setup': setup, '/api/missing': missing, '/api/visit': visit, '/api/what-if': whatIf,
};

export async function request(path: string, options?: RequestInit): Promise<Response> {
  const url = new URL(path, location.origin);
  try {
    return await local(() => routes[url.pathname](new Request(url, options)));
  } catch (error) {
    console.error(error);
    return Response.json({ error: 'Could not complete this action. Check browser storage and try again.' }, { status: 500 });
  }
}
