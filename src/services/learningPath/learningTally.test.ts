import { describe, expect, it } from 'vitest';
import { sumOf, tallyLearning } from './learningTally';
import type { TrackableCollection } from '../../types/collectionTypes';
import type { ViewerSummaryRecord } from '../../types/viewerServiceTypes';

const rec = (extra: Partial<TrackableCollection>): TrackableCollection =>
  ({ courseId: 'c', batchId: 'b', status: 0, completionPercentage: 0, content: { primaryCategory: 'Course' }, ...extra }) as TrackableCollection;

describe('tallyLearning', () => {
  // One finished path used to read as 5 courses, 1 in progress, 3 completed.
  it('counts a path once, ignores its fanned-out course records, and reads its progress from Viewer', () => {
    const enrolments = [
      rec({ courseId: 'do_lp', batchId: 'lpb', status: 1, completionPercentage: 50, leafNodesCount: 2, content: { primaryCategory: 'Learning Path' } }),
      rec({ courseId: 'c1', batchId: 'lpb:c1', status: 2, completionPercentage: 100 }),
      rec({ courseId: 'c2', batchId: 'lpb:c2', status: 2, completionPercentage: 100 }),
      rec({ courseId: 'solo', batchId: 'sb', status: 0, completionPercentage: 10 }),
    ];
    const summaries = [
      { collectionId: 'do_lp', contextId: 'lpb', contentStatus: { a: 2, b: 2 } },
    ] as unknown as ViewerSummaryRecord[];
    const tally = tallyLearning(enrolments, summaries);
    expect(tally.total).toEqual({ paths: 1, courses: 1 });
    expect(tally.completed).toEqual({ paths: 1, courses: 0 });
    // Status 0 with progress is in progress.
    expect(tally.inProgress).toEqual({ paths: 0, courses: 1 });
    expect(sumOf(tally.total)).toBe(2);
  });
});
