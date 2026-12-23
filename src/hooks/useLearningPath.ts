import { useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useCollection } from './useCollection';
import { useViewerSummary } from './useViewerSummary';
import { useRefreshWhileUnlocking } from './useRefreshWhileUnlocking';
import { useLearningPathEnrollment } from './useLearningPathEnrollment';
import { useLevelWaivers } from './useLevelWaivers';
import { parseLearningPath } from '../services/learningPath/learningPathMapper';
import { useSkillFields } from './useSkillFields';
import { useSkillLabels } from './useSkillProfile';
import { withSkillNames } from '../services/learningPath/skillNames';
import {
  computeCourseProgress,
  computeLevelProgress,
  computePathProgress,
  deriveLevelStatuses,
  isAwaitingNextCourse,
  isCertificateUnlocked,
  getResumeTarget,
} from '../services/learningPath/learningPathProgress';
import { getPathSummary, buildCourseSummaryMapForContext } from '../services/viewer/summaryMapper';

const NO_IDS: string[] = [];

/**
 * Composes the Learning Path hierarchy, Viewer Service progress, and
 * enrolment state into the single object every LP screen consumes.
 *
 * Creator/mentor management surfaces from the portal PR
 * (`isMentorViewingPath`, batch dashboards) are out of scope for the mobile
 * consumption UI — `isCreatorViewingOwnPath` is kept only to block a path's
 * own creator from seeing the learner enrol prompt, mirroring how
 * `CollectionPage` already handles `isCreator` for Courses.
 */
export function useLearningPath(pathId: string | undefined, contextIdParam: string | undefined) {
  const { isAuthenticated, userId: currentUserId } = useAuth();
  const { data: hierarchyData, isLoading: hierarchyLoading, isError: hierarchyError } = useCollection(pathId);
  const { data: summaryRecords = [], isLoading: summaryLoading } = useViewerSummary();
  const enrollment = useLearningPathEnrollment(pathId, contextIdParam, summaryRecords, isAuthenticated);

  const isCreatorViewingOwnPath =
    !!isAuthenticated && !!hierarchyData?.createdBy && !!currentUserId && hierarchyData.createdBy === currentUserId;
  const isTrackable = (hierarchyData?.trackable?.enabled?.toLowerCase() ?? '') === 'yes';

  // Skill tags live in the path's skill-framework field (`cuisine`, ...), not always `skill`.
  const pathFrameworkId = hierarchyData?.hierarchyRoot?.competencyFramework;
  // Until the field is known the path would be parsed under `skill` and show no skills, so the page
  // waits for it (it shares the framework read used for names).
  const { fieldOf, isLoading: fieldLoading } = useSkillFields([pathFrameworkId]);
  const skillField = fieldOf(pathFrameworkId);
  // Skill names come from the framework ("French Cuisine"), as on the course page; until it loads,
  // or for a code it doesn't know, the de-slugged code is shown.
  const { labelOf } = useSkillLabels(pathFrameworkId ? [pathFrameworkId] : NO_IDS);
  const model = useMemo(
    () => withSkillNames(
      parseLearningPath(hierarchyData?.hierarchyRoot ?? null, skillField),
      (code) => labelOf(code, pathFrameworkId).name,
    ),
    [hierarchyData, skillField, labelOf, pathFrameworkId]
  );
  const pathSummary = useMemo(
    () => getPathSummary(summaryRecords, pathId, contextIdParam),
    [summaryRecords, pathId, contextIdParam]
  );
  const summaryByCollectionId = useMemo(
    () => buildCourseSummaryMapForContext(summaryRecords, enrollment.effectiveContextId),
    [summaryRecords, enrollment.effectiveContextId]
  );

  // Needs model/pathSummary/summaryByCollectionId, so it's declared after them
  // (moved down from a pathId-only stub — see `useLevelWaivers`).
  const waivers = useLevelWaivers(model, pathSummary, summaryByCollectionId);

  const progress = useMemo(
    () => computePathProgress(model, pathSummary, summaryByCollectionId),
    [model, pathSummary, summaryByCollectionId]
  );

  const levelProgress = useMemo(
    () => model.levels.map((level) => computeLevelProgress(level, summaryByCollectionId, pathSummary)),
    [model.levels, summaryByCollectionId, pathSummary]
  );

  const priorProgress = useMemo(
    () => (model.priorAssessment ? computeCourseProgress(model.priorAssessment, summaryByCollectionId, pathSummary) : null),
    [model.priorAssessment, summaryByCollectionId, pathSummary]
  );
  const priorState = { progress: priorProgress, done: !model.priorAssessment || (priorProgress?.pct ?? 0) >= 100 };

  // Computed before outcomeState/certificateUnlocked below — both need to
  // treat a Level waived wholesale by a prior assessment as satisfied even
  // when `computeLevelProgress` doesn't independently reach 100 for it.
  const levelStatuses = useMemo(
    () =>
      deriveLevelStatuses(
        model,
        levelProgress,
        model.levels.map((level) =>
          level.courses.some((course) => computeCourseProgress(course, summaryByCollectionId, pathSummary).open)
        ),
        waivers,
        enrollment.isEnrolled
      ),
    [model, levelProgress, summaryByCollectionId, pathSummary, waivers, enrollment.isEnrolled]
  );

  const outcomeProgress = useMemo(
    () =>
      model.outcomeAssessment ? computeCourseProgress(model.outcomeAssessment, summaryByCollectionId, pathSummary) : null,
    [model.outcomeAssessment, summaryByCollectionId, pathSummary]
  );
  const outcomeState = {
    progress: outcomeProgress,
    // Opens like any other course: once the service enrols the learner in it.
    unlocked: enrollment.isEnrolled && Boolean(outcomeProgress?.open),
    done: (outcomeProgress?.pct ?? 0) >= 100,
  };

  const isAwaitingCourse = useMemo(
    () =>
      enrollment.isEnrolled && priorState.done && isAwaitingNextCourse(model, summaryByCollectionId, pathSummary),
    [enrollment.isEnrolled, priorState.done, model, summaryByCollectionId, pathSummary]
  );
  useRefreshWhileUnlocking(isAwaitingCourse);

  const certificateUnlocked = isCertificateUnlocked(
    !!model.outcomeAssessment,
    levelProgress,
    outcomeProgress,
    levelStatuses
  );

  const resumeTarget = useMemo(
    () => getResumeTarget(model, pathSummary, summaryRecords),
    [model, pathSummary, summaryRecords]
  );

  return {
    model,
    policy: model.policy,
    progress,
    levelProgress,
    levelStatuses,
    priorState,
    outcomeState,
    certificateUnlocked,
    enrollment,
    resumeTarget,
    pathSummary,
    summaryByCollectionId,
    summaryRecords,
    createdBy: hierarchyData?.createdBy,
    /** Full nested Level→Course→Unit→Resource tree, for player telemetry rollup building. */
    hierarchyRoot: hierarchyData?.hierarchyRoot,
    isTrackable,
    isCreatorViewingOwnPath,
    isLoading: hierarchyLoading || summaryLoading || fieldLoading,
    isError: hierarchyError,
  };
}
