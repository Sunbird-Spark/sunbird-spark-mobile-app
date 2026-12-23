import { describe, expect, it } from 'vitest';
import { applyLearningPathProgress } from './applyLearningPathProgress';
import type { TrackableCollection } from '../types/collectionTypes';
import type { ViewerSummaryRecord } from '../types/viewerServiceTypes';

const path = (extra: Partial<TrackableCollection> = {}): TrackableCollection =>
  ({
    courseId: 'do_lp',
    batchId: 'b1',
    completionPercentage: 50,
    status: 1,
    leafNodesCount: 4,
    content: { primaryCategory: 'Learning Path' },
    ...extra,
  }) as TrackableCollection;

const summary = (extra: Partial<ViewerSummaryRecord> = {}): ViewerSummaryRecord =>
  ({ collectionId: 'do_lp', contextId: 'b1', contentStatus: {}, ...extra }) as unknown as ViewerSummaryRecord;

describe('applyLearningPathProgress', () => {
  // The live service sends no completionPercentage: reading only that showed every path at 0%.
  it('falls back to completed leaves over the leaf count when the summary has no percentage', () => {
    const [item] = applyLearningPathProgress([path()], [summary({ contentStatus: { a: 2, b: 2, c: 2, d: 1 } })]);
    expect(item?.completionPercentage).toBe(75);
    expect(item?.status).toBe(1);
  });

  it("uses the summary's own percentage when it sends one", () => {
    const [item] = applyLearningPathProgress([path()], [summary({ completionPercentage: 100 })]);
    expect(item?.completionPercentage).toBe(100);
    expect(item?.status).toBe(2);
  });

  it("keeps lern's figure for a path with no summary record yet", () => {
    const [item] = applyLearningPathProgress([path()], []);
    expect(item?.completionPercentage).toBe(50);
  });

  it('leaves courses untouched', () => {
    const course = path({ content: { primaryCategory: 'Course' } });
    expect(applyLearningPathProgress([course], [summary({ completionPercentage: 100 })])[0]).toBe(course);
  });
});
