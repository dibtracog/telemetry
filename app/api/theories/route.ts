import { join } from 'node:path';
import { backupFolder, backupTo } from '../../../db/backup.ts';
import { addTarget, deleteTheory, editQuestion, putBack, removeTarget, renameTheory } from '../../../db/manage.ts';
import { databasePath } from '../../../db/open.ts';
import { addClue, createTheory, findTheory, removeClue, setArchived, type NewClue, type NewQuestion, type NewTheory } from '../../../db/theories.ts';
import { correct } from '../../../db/visits.ts';
import { reply } from '../reply.ts';

export const POST = (request: Request): Promise<Response> =>
  reply(request, (db, { change, theory, clue, target, question, edit, name, role, turn, value, plan }) => {
    if (change === 'create') return { id: createTheory(db, plan as NewTheory) };
    if (typeof theory !== 'number') throw new RangeError('Which theory?');
    if (change === 'add_clue') return addClue(db, theory, clue as NewClue);
    if (change === 'remove_clue') return removeClue(db, theory, Number(question));
    if (change === 'add_target') return addTarget(db, theory, target as NewQuestion);
    if (change === 'remove_target') return removeTarget(db, theory, Number(question));
    if (change === 'put_back') return putBack(db, theory, Number(question), role);
    if (change === 'edit') return editQuestion(db, theory, Number(question), edit as NewQuestion);
    if (change === 'rename') return renameTheory(db, theory, name);
    if (change === 'delete') {
      if (!findTheory(db, String(theory))) throw new RangeError('That theory is already gone.');
      // The only change that can't be undone in the app, so there is always a copy from just before.
      backupTo(db, join(backupFolder(databasePath()), `before-deleting-${new Date().toISOString().replace(/[:.]/g, '-')}.db`));
      return deleteTheory(db, theory);
    }
    if (change === 'stop' || change === 'resume') return setArchived(db, theory, change === 'stop');
    if (change === 'correct') return correct(db, theory, Number(turn), Number(question), value);
    throw new RangeError('That change is unknown.');
  });
