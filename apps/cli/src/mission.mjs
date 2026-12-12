import { MissionStore } from '../../../packages/persistence/src/mission-store.ts';

export function openMissionStore(path) {
  try {
    return new MissionStore(path);
  } catch {
    throw Error('Invalid mission database');
  }
}

const finished = new Set(['completed', 'failed', 'cancelled']);

// Cancellation is a single atomic recordResult write: unknown or already
// finished missions are rejected from the loaded snapshot before any
// write, so a refusal never changes stored state.
export function cancelMission(store, workspace, missionId) {
  const loaded = store.load(workspace, missionId);
  if (!loaded) throw Error('Unknown mission');
  if (finished.has(loaded.state)) throw Error('Mission already finished');
  const tasks = loaded.tasks.map(task => (['pending', 'running'].includes(task.state) ? { ...task, state: 'cancelled' } : task));
  store.recordResult(workspace, missionId, { ...loaded.result, tasks });
  return store.load(workspace, missionId);
}
