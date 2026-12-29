/** The same instructions serve desktop and browser users. */
export const topics = {
  forest: {
    title: 'Find your way around',
    steps: [
      'Start with one question. For example, “Will I read tomorrow?” A theory is everything you track to answer it. Each theory grows into a tree.',
      'The forest shows all your theories. Tap the + seed to plant one, or tap a tree to open its predictions. Drag the background sideways or scroll to see more trees.',
      'If you have one active theory and no others, Telemetry opens it directly. Tap the tree icon at the top right, then the group of trees to reach the forest.',
      'In the forest, the down arrow opens Your data. A button beside it appears when daily questions are due. Open ? anywhere to return to this guide.',
    ],
  },
  plant: {
    title: 'Plant a theory',
    steps: [
      'Tap + in the forest. Name the result you want to predict in the big centre bubble, like “Reading”. This is your target. Use a short name.',
      'Choose Daily for something you can answer every day, including days when it didn’t happen. Choose Sometimes for a separate event like a match or an exam.',
      'Choose an answer type below the name. For reading minutes, use A number and enter “min” as the unit. For whether you read at all, use Yes or no.',
      'Tap a dotted + around the result to add a clue, like “Free evening”. A clue is something you suspect helps predict the result. You can start without one.',
      'Tap Plant. On the tree screen, tap the tree or the right arrow to go inside. Record your first answers to give Telemetry something to learn from.',
    ],
  },
  options: {
    title: 'Choose answers, goals and extra bubbles',
    steps: [
      'In an open bubble, use the arrows for A number, the middle icon for Yes or no, or the three dots for Pick one. For Pick one, enter 2 to 6 distinct choices separated by commas, like “low, fine, great”.',
      'For a number, select ↑ or ↓ if more or less is better. For Yes or no, choose ✓ or × if one outcome is better. Tap your selection again to clear the preference. This tells Telemetry when you beat its prediction.',
      'After naming the result, press Escape or open a dotted clue and use Back. With the bubble closed, tap a small white + above the centre to predict another result. You can have up to 3 results and 5 clues.',
      'When adding a clue, tap a suggested name to reuse a question. Daily theories can share answers. With several results, one result can also be a clue for another.',
      'Check the schedule before planting. Switching to Sometimes removes shared daily clues from the draft.',
    ],
  },
  ai: {
    title: 'Set up with Ask my AI',
    steps: [
      'On the planting screen, optionally enter your idea first. Tap Ask my AI, then What is copied to review the instructions and any draft details.',
      'Choose Copy. Paste into an AI chat you trust and describe what you want to predict. Only share details you’re comfortable giving that service.',
      'Copy the complete reply, return here and tap Paste. If clipboard access is blocked, use Ctrl+V. If the reply fails validation, use Copy the fix and ask for a fresh reply.',
      'Review the filled bubbles and schedule. Edit anything that looks wrong, then tap Plant. The AI helps with setup only. Telemetry makes predictions locally.',
    ],
  },
  daily: {
    title: 'Answer daily questions and catch up',
    steps: [
      'At the end of the day, open your theory and tap Day done or Answer today. You can also start from the due button in the forest. One round covers all active daily theories.',
      'Check the date. Tap Yes or No, or swipe the card right for Yes and left for No. For Pick one, tap an option. For numbers, drag the bubble or type a value and press ✓. Confirm again if prompted.',
      'Use Back to revisit a question before finishing. Skip leaves it unanswered. The last answer saves the round automatically. A shared question only needs one answer.',
      'If you missed a prediction, answer the dated question first. For gaps, choose Fill in to answer missed days in order or Skip to move on. Telemetry offers up to seven recent missing days. Days without a call don’t count toward accuracy.',
      'After answering, return to the theory to see the next call. If there’s no daily button, check whether you already finished today or paused the theory.',
    ],
  },
  event: {
    title: 'Record a Sometimes event',
    steps: [
      'Choose Sometimes when planting. Each entry represents one event, even if two happen on the same day. Open that theory directly for each event.',
      'If Give the clues appears, enter what you know before the event. For a match, this could be “Home game”. Return to the centre to read the call when available.',
      'After the event, tap It happened or How did it go? Answer the remaining questions. Finish the round to record one entry.',
      'Repeat for the next event. The tree counts events instead of calendar days. There are no missing days to fill in.',
    ],
  },
  calls: {
    title: 'Read a prediction and its verdict',
    steps: [
      'Look at the middle bubble. A call is Telemetry’s prediction, such as “You’ll read tomorrow.” For a number, check which side of the line it predicts. Tap a smaller result bubble to switch targets.',
      'Tap the percentage or press W to see why. “70% sure” means it expects about 70 correct calls in 100 similar situations. It can still be wrong today.',
      'Answer what actually happened. “Called it” means the call matched. “You beat me” means you did better than predicted in the direction you chose. “I was wrong” is another miss.',
      'Use the right arrow to review the next verdict and continue to the tree. No verdict appears for a result with no prediction or no answer.',
      'Watch for notes about changes in your patterns. Tap a note to dismiss it. For a longer explanation, open the result’s history and choose Why.',
    ],
  },
  experiment: {
    title: 'Try a what-if without saving',
    steps: [
      'Open an active theory with a prediction and at least one clue. Find a coloured clue bubble around the main result.',
      'Drag away from the clue’s centre to grow it or toward the centre to shrink it. Watch its value change. You can adjust more than one clue.',
      'Compare the new prediction with the original. Check the actual outcome or number line as well as the percentage. An unchanged call is possible.',
      'Tap the curved undo arrow or press Escape to put everything back. This experiment never records answers or changes the original call.',
    ],
  },
  link: {
    title: 'Check whether a clue helps',
    steps: [
      'Tap a coloured clue without dragging. An outline means the evidence is still uncertain. A filled, joined clue means Telemetry found a pattern strong enough to use.',
      'Read the groups below the dots. Each dot represents an observation. For numbers, the bars mark group averages. For choices, compare the percentages. “Too early” means more answers are needed.',
      'For daily theories, compare Same day with Next day when available. One asks whether things happened together. The other asks whether the clue came before the result.',
      'Tap the result on the right to switch between available targets. A link can help predict an outcome without proving what caused it. Use Back to return.',
    ],
  },
  tree: {
    title: 'Read the tree and rewind time',
    steps: [
      'Tap the tree icon in a theory. Each branch represents a question. Buds appear before the first answers. New answers grow leaves.',
      'Outlined clue leaves mean the link is still uncertain. Filled clue leaves show when the evidence was strong. The large count shows days or events.',
      'Once there’s history, drag the bottom timeline to an earlier point. This only changes the view. Return to the right end for the latest tree.',
      'Tap the tree or right arrow to go inside. Tap the group of trees at the top right for all theories.',
    ],
  },
  history: {
    title: 'Explore history and accuracy',
    steps: [
      'Tap the main result in a theory. Drag across the chart to select a day or event. Read the actual answer and the prediction for that entry.',
      'The dot shows your answer. A hollow dot marks a missed prediction. A short line shows the predicted option or number threshold. Check the text for skipped entries and days without a call.',
      'Compare the number called right with “Your usual alone”. That second score shows how often simply guessing your usual result would have worked.',
      'Tap Why or scroll down. As answers accumulate, look for recent results, surprising misses, the reasoning behind the latest call, links and changes over time.',
    ],
  },
  fix: {
    title: 'Correct an answer or fill a skip',
    steps: [
      'Tap the central result, then select the date or event on the history chart. Check the date before editing.',
      'Tap the pencil at the bottom right. Select the bubble for the wrong or skipped answer, including a clue if needed.',
      'Enter the correct value just as you would in a normal round. Return to the chart to check it. The original prediction stays on record.',
    ],
  },
  edit: {
    title: 'Edit, remove or bring back questions',
    steps: [
      'Inside the theory, tap the pencil. Edit the theory name at the top or tap a bubble to edit its name and question. Use Done to close the bubble.',
      'Use a dotted + to add a clue or a white + above the centre for another result. If an answer type is locked, add a new question for the new format.',
      'Use the small × on a bubble to remove that question. Keep at least one result. To undo a removal, tap Removed and select the question to put back.',
      'Changes save as you go. Tap Done to return to the theory.',
    ],
  },
  pause: {
    title: 'Pause, resume or delete a theory',
    steps: [
      'Tap the theory’s pencil. Close any open bubble with Done to see the theory controls.',
      'Tap Pause to stop questions and keep the history. Find the paused tree in the forest and tap Start again inside it, or use Resume in the editor.',
      'For permanent removal, save an Everything backup first. Tap Delete, review what will be lost, then choose Keep it to cancel or Delete for good to confirm. Removed only brings back individual questions.',
    ],
  },
  save: {
    title: 'Back up or move to another device',
    steps: [
      'On the website, answers live in this browser on this device. Clearing site data or closing a private session can erase them. The desktop app has its own separate database. There is no automatic sync.',
      'Open the forest and tap the down arrow at the top right for Your data. Choose Save, then Everything for a complete JSON backup. Keep the downloaded file somewhere private. Exports are unencrypted.',
      'Choose Spreadsheet for a CSV of answers and calls you can inspect, or Database for a complete SQLite file. Use Everything or Database to move to a fresh installation.',
      'On the other device, open Your data and choose Restore. Select your backup and compare the counts before replacing anything.',
    ],
  },
  restore: {
    title: 'Restore a backup or merge a spreadsheet',
    steps: [
      'Save a fresh Everything backup first. In Your data, tap Restore or drop a file onto the screen. Choose a Telemetry export up to 32 MiB.',
      'JSON and SQLite replace everything. Compare “what you have” with “the file”. Choose Keep mine to cancel or Replace to use the file, then See the forest.',
      'CSV adds past answers to existing questions. Start with an exported spreadsheet. Keep the first six columns and question IDs. Use YYYY-MM-DD for past days or the theory ID and entry number for events.',
      'Use 1 for Yes, 0 for No and the option index starting at 0 for Pick one. Check the preview. Duplicates are ignored. Resolve any listed row conflicts in the file and preview again.',
      'Choose Add them to merge or Never mind to cancel. If the data changed during preview, check the new counts before confirming.',
    ],
  },
  keys: {
    title: 'Keyboard shortcuts',
    steps: [
      'Press ? outside a text field for help. Escape closes help. Use Tab to move between controls and Enter or Space to activate the focused button.',
      'In the forest, use ← and → to pan. On a tree, use them to rewind or advance, hold Shift for ten steps, or press Home or End. Enter opens the theory.',
      'Inside a theory, W explains the call. Use ← and → to switch results. On a focused clue, arrows try different values and Enter opens its link. Escape backs out.',
      'During questions, use Y or N, the option number starting at 1, or type a number and press Enter. S skips. On verdicts, use ← and → to review or Escape to leave.',
      'In history, use ← and → to select an entry, Shift for seven at once, Home or End to jump, and Enter to correct an answer.',
    ],
  },
};

export type Topic = keyof typeof topics;

export function topicFor(path: string): Topic {
  if (path === '/add') return 'plant';
  if (path === '/data') return 'save';
  if (path === '/today') return 'daily';
  if (path.endsWith('/answer')) return 'event';
  if (path.endsWith('/edit')) return 'edit';
  if (path.endsWith('/tree')) return 'tree';
  if (path.includes('/link/')) return 'link';
  if (path.startsWith('/theory/')) return path.split('/').length > 3 ? 'history' : 'calls';
  return 'forest';
}
