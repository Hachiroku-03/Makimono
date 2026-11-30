import * as manager from '../download/manager';

// The download manager owns queue / pause / resume / cancel / notifications.
// These are thin compatibility shims so any older import site keeps compiling.
// The optional progress callback is accepted but ignored — the manager drives
// per-page progress internally and surfaces it on the Downloads screen.
export const downloadChapter = (
  id: string,
  _onProgress?: (done: number, total: number) => void
) => manager.enqueue(id);

export const deleteChapterLocal = (id: string) => manager.cancel(id);