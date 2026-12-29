import { holdFinishedTurns } from './grouping';
import { parseMobileSummary } from './mobileSummary';

declare const test: (name: string, body: () => void) => void;
declare const expect: (value: unknown) => { toBe(expected: unknown): void };

const list = (workerState: string) =>
  parseMobileSummary(
    JSON.stringify({
      projects: [{ projectId: 'P1', title: 'Shop' }],
      sessions: [
        {
          provider: 'zmx',
          projectId: 'P1',
          sessionId: 'G1',
          title: 'Coordinator',
          status: 'running',
          activity: 'attention',
          isLive: true,
          coordinatorRole: 'coordinator',
          attention: { kind: 'finished' },
        },
        // Asleep while something it waits for runs: `hasBusyThreads` does not count it, the crew does.
        {
          provider: 'zmx',
          projectId: 'P1',
          sessionId: 'G2',
          title: 'Worker',
          status: 'sleeping',
          activity: 'idle',
          coordinatorProjectId: 'P1',
          coordinatorSessionId: 'G1',
          coordinatorThreadState: workerState,
        },
      ],
    }),
  )!;

test('a held finished turn is marked, so Close Inactive and Sleep Inactive leave its coordinator alone', () => {
  const [coordinator] = holdFinishedTurns(list('working')).sessions;
  expect(coordinator.activity).toBe('idle');
  expect(coordinator.finishedTurnHeld).toBe(true);
});

test('the finished turn shows once no worker works', () => {
  const summary = list('done');
  expect(holdFinishedTurns(summary)).toBe(summary);
  expect(summary.sessions[0].activity).toBe('attention');
});
