import { getPathSummary } from '../services/viewer/summaryMapper';
import { pathCompletionPct } from '../services/learningPath/learningPathProgress';
import { isLearningPathCategory } from './isLearningPath';
import type { TrackableCollection } from '../types/collectionTypes';
import type { ViewerSummaryRecord } from '../types/viewerServiceTypes';

/**
 * Learning Paths are v1/Viewer-Service-only (see `LearningPathPage.tsx`) — their
 * `completionPercentage`/`status` from the legacy `course/v1/user/enrollment/list`
 * record is the plain enrolment row, not the rolled-up path progress, and is never
 * kept in sync with it. Seen live: My Learning showed a Learning Path as 100%
 * complete while its own Overview ledger (sourced from the Viewer Service summary)
 * correctly showed "not started".
 *
 * Overwrites `completionPercentage`/`status` on every enrolled Learning Path item with the
 * path page's own figure (`pathCompletionPct`): the summary's percentage when the service
 * sends one - the live service doesn't yet - else completed leaves over the path's leaf count.
 * Reading only the summary's percentage showed every path at 0%. Mirrors the portal's
 * `withPathProgress`. A path with no summary record yet keeps lern's figure; course items pass
 * through untouched.
 */
/** 2 completed, 1 in progress, 0 not started - the enrolment status codes. */
function statusOf(pct: number): number {
  if (pct >= 100) return 2;
  if (pct > 0) return 1;
  return 0;
}

export function applyLearningPathProgress(
  items: TrackableCollection[],
  summaryRecords: ViewerSummaryRecord[]
): TrackableCollection[] {
  return items.map((item) => {
    if (!isLearningPathCategory(item.content?.primaryCategory)) return item;

    const pathId = item.collectionId || item.courseId;
    const pathSummary = getPathSummary(summaryRecords, pathId, item.batchId);
    if (!pathSummary) return item;

    const completionPercentage = pathCompletionPct(pathSummary, item.leafNodesCount ?? 0);
    const status = statusOf(completionPercentage);

    return { ...item, completionPercentage, status };
  });
}
