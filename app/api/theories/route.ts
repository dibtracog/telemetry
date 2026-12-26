import { addClue, createTheory, removeClue, setArchived, type NewClue, type NewTheory } from '../../../db/theories.ts';
import { correct } from '../../../db/visits.ts';
import { reply } from '../reply.ts';

export const POST = (request: Request): Promise<Response> =>
  reply(request, (db, { change, theory, clue, question, turn, value, plan }) => {
    if (change === 'create') return { id: createTheory(db, plan as NewTheory) };
    if (typeof theory !== 'number') throw new RangeError('Which theory?');
    if (change === 'add_clue') return addClue(db, theory, clue as NewClue);
    if (change === 'remove_clue') return removeClue(db, theory, Number(question));
    if (change === 'stop' || change === 'resume') return setArchived(db, theory, change === 'stop');
    if (change === 'correct') return correct(db, theory, Number(turn), Number(question), value);
    throw new RangeError('That change is unknown.');
  });
