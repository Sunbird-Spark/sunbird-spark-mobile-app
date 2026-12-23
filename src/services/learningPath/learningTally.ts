import { parseCourseContextId } from '../viewer/summaryMapper';
import { applyLearningPathProgress } from '../../utils/applyLearningPathProgress';
import { isLearningPathCategory } from '../../utils/isLearningPath';
import type { TrackableCollection } from '../../types/collectionTypes';
import type { ViewerSummaryRecord } from '../../types/viewerServiceTypes';

export interface LearningSplit {
  paths: number;
  courses: number;
}
export interface LearningTally {
  total: LearningSplit;
  inProgress: LearningSplit;
  completed: LearningSplit;
}

const empty = (): LearningSplit => ({ paths: 0, courses: 0 });

/**
 * What the learner enrolled in, counted once each: standalone courses and learning paths. The
 * per-course records a path enrolment fans out ("<lpBatchId>:<courseId>" batch ids) are left out,
 * as in the learning list, and a path's progress comes from its Viewer summary. Counting every
 * lern record showed 5 courses, 1 in progress and 3 completed for one finished path.
 *
 * Ported from the portal's `services/learningPath/learningTally.ts`; a record with progress but
 * lern status 0 counts as in progress.
 */
export function tallyLearning(enrolments: TrackableCollection[], summaries: ViewerSummaryRecord[]): LearningTally {
  const tally: LearningTally = { total: empty(), inProgress: empty(), completed: empty() };
  applyLearningPathProgress(
    enrolments.filter((e) => !parseCourseContextId(e.batchId)),
    summaries
  ).forEach((e) => {
    const kind: keyof LearningSplit = isLearningPathCategory(e.content?.primaryCategory) ? 'paths' : 'courses';
    const pct = e.completionPercentage ?? 0;
    tally.total[kind] += 1;
    if (e.status === 2 || pct >= 100) tally.completed[kind] += 1;
    else if (e.status === 1 || pct > 0) tally.inProgress[kind] += 1;
  });
  return tally;
}

export const sumOf = (split: LearningSplit): number => split.paths + split.courses;
