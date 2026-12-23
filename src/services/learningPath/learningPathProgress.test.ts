import { describe, expect, it } from 'vitest';
import {
  courseEntryLeaf,
  pathLeavesInOrder,
  computeCourseProgress,
  computeLevelProgress,
  computePathProgress,
  deriveLevelStatuses,
  getAssessmentScore,
  getCourseContentStatus,
  getResumeTarget,
  isAwaitingNextCourse,
  isCertificateUnlocked,
  isCourseLocked,
  isLeafComplete,
  isOutcomeUnlocked,
} from './learningPathProgress';
import { parseLearningPath } from './learningPathMapper';
import { LP_HIERARCHY_WITH_ASSESSMENTS } from './__fixtures__/lpHierarchyWithAssessments.fixture';
import { LP_HIERARCHY_NO_ASSESSMENTS } from './__fixtures__/lpHierarchyNoAssessments.fixture';
import type { LPCourseNode, LevelProgressInfo } from '../../types/learningPathTypes';
import type { ViewerSummaryRecord } from '../../types/viewerServiceTypes';
import type { LearningPathModel } from '../../types/learningPathTypes';

function record(overrides: Partial<ViewerSummaryRecord>): ViewerSummaryRecord {
  return {
    userId: 'u1',
    active: true,
    status: 1,
    progress: 0,
    contentStatus: {},
    ...overrides,
  };
}

const model = parseLearningPath(LP_HIERARCHY_NO_ASSESSMENTS);
const [level1, level2] = model.levels;
const course1 = level1.courses[0]; // 2 leaves
const course2 = level2.courses[0]; // 1 leaf

describe('getCourseContentStatus', () => {
  it('returns undefined when neither record has a contentStatus', () => {
    expect(getCourseContentStatus(course1, new Map())).toBeUndefined();
  });

  it('merges path and course contentStatus, course wins per leaf', () => {
    const pathSummary = record({ contentStatus: { leaf1: 1, leaf2: 2 } });
    const summaryByCollectionId = new Map([
      [course1.identifier, record({ contentStatus: { leaf1: 2 } })],
    ]);
    const merged = getCourseContentStatus(course1, summaryByCollectionId, pathSummary);
    expect(merged).toEqual({ leaf1: 2, leaf2: 2 });
  });

  it('does not let an empty-but-present course contentStatus mask the path map', () => {
    const pathSummary = record({ contentStatus: { leaf1: 2 } });
    const summaryByCollectionId = new Map([[course1.identifier, record({ contentStatus: {} })]]);
    const merged = getCourseContentStatus(course1, summaryByCollectionId, pathSummary);
    expect(merged).toEqual({ leaf1: 2 });
  });
});

describe('isLeafComplete', () => {
  it('is true only for status === 2', () => {
    expect(isLeafComplete({ a: 2 }, 'a')).toBe(true);
    expect(isLeafComplete({ a: 1 }, 'a')).toBe(false);
    expect(isLeafComplete(undefined, 'a')).toBe(false);
  });
});

describe('computeCourseProgress', () => {
  it('is notStarted with no records', () => {
    const progress = computeCourseProgress(course1, new Map());
    expect(progress).toEqual({ pct: 0, completed: 0, total: 2, status: 'notStarted', optional: false, open: false });
  });

  it('derives pct from contentStatus when no aggregate percentage is present', () => {
    const summaryByCollectionId = new Map([
      [course1.identifier, record({ contentStatus: { [course1.leafIds[0]]: 2 } })],
    ]);
    const progress = computeCourseProgress(course1, summaryByCollectionId);
    expect(progress).toEqual({ pct: 50, completed: 1, total: 2, status: 'active', optional: false, open: true });
  });

  it('takes the MAX of aggregatePct and contentStatusPct - stale 0% aggregate never masks a completed leaf', () => {
    const summaryByCollectionId = new Map([
      [
        course1.identifier,
        record({ completionPercentage: 0, contentStatus: { [course1.leafIds[0]]: 2, [course1.leafIds[1]]: 2 } }),
      ],
    ]);
    const progress = computeCourseProgress(course1, summaryByCollectionId);
    expect(progress.pct).toBe(100);
    expect(progress.status).toBe('completed');
  });

  it('prefers a fresher aggregatePct over a stale contentStatus', () => {
    const summaryByCollectionId = new Map([
      [course1.identifier, record({ completionPercentage: 100, contentStatus: {} })],
    ]);
    const progress = computeCourseProgress(course1, summaryByCollectionId);
    expect(progress.pct).toBe(100);
    expect(progress.status).toBe('completed');
  });
});

describe('computeLevelProgress', () => {
  it('averages course percentages and counts completed courses', () => {
    const summaryByCollectionId = new Map([
      [course1.identifier, record({ completionPercentage: 100 })],
    ]);
    const progress = computeLevelProgress(level1, summaryByCollectionId);
    // level1 has only 1 course in this fixture
    expect(progress).toEqual({ pct: 100, completed: 1, total: 1, doneCourses: 1 });
  });

  it('is all zero for a level with no progress records', () => {
    const progress = computeLevelProgress(level2, new Map());
    expect(progress).toEqual({ pct: 0, completed: 0, total: 1, doneCourses: 0 });
  });
});

describe('computePathProgress', () => {
  it('is all zero with no path summary', () => {
    const progress = computePathProgress(model, undefined, new Map());
    expect(progress).toEqual({ pct: 0, completed: 0, total: model.leafTotal, doneLevels: 0, levelCount: 2 });
  });

  it('prefers the path record own completionPercentage', () => {
    const pathSummary = record({ completionPercentage: 42, contentStatus: {} });
    const progress = computePathProgress(model, pathSummary, new Map());
    expect(progress.pct).toBe(42);
    expect(progress.levelCount).toBe(2);
  });

  it('falls back to contentStatus-derived pct when completionPercentage is absent', () => {
    const pathSummary = record({
      contentStatus: { [course1.leafIds[0]]: 2, [course1.leafIds[1]]: 2, [course2.leafIds[0]]: 2 },
    });
    const progress = computePathProgress(model, pathSummary, new Map());
    expect(progress.pct).toBe(100); // 3/3 leaves complete
  });

  it('counts a level as done only once its course-progress average hits 100%', () => {
    const summaryByCollectionId = new Map([
      [course1.identifier, record({ completionPercentage: 100 })],
      [course2.identifier, record({ completionPercentage: 100 })],
    ]);
    const pathSummary = record({ completionPercentage: 100 });
    const progress = computePathProgress(model, pathSummary, summaryByCollectionId);
    expect(progress.doneLevels).toBe(2);
  });
});

describe('deriveLevelStatuses', () => {
  const model = parseLearningPath(LP_HIERARCHY_NO_ASSESSMENTS);
  const at = (pct: number) => ({ pct, completed: 0, total: 1, doneCourses: 0 });

  it('follows the enrolments: a level with no open course is locked', () => {
    expect(deriveLevelStatuses(model, [at(50), at(0)], [true, false])).toEqual(['active', 'locked']);
    expect(deriveLevelStatuses(model, [at(100), at(0)], [true, true])).toEqual(['completed', 'notStarted']);
  });

  it('keeps the next level locked until its enrolment arrives, even when the previous one is done', () => {
    expect(deriveLevelStatuses(model, [at(100), at(0)], [true, false])).toEqual(['completed', 'locked']);
  });

  it('a waiver entry overrides the derived status', () => {
    const statuses = deriveLevelStatuses(model, [at(0), at(0)], [false, false], {
      [model.levels[0]!.identifier]: { status: 'waived', note: 'Waived - scored 5/5' },
    });
    expect(statuses).toEqual(['waived', 'locked']);
  });

  // Regression: an unenrolled visitor with stale or foreign completion data must never see an
  // openable-looking level.
  it('locks every level when not enrolled in the path, regardless of progress data', () => {
    expect(deriveLevelStatuses(model, [at(100), at(50)], [true, true], {}, false)).toEqual(['locked', 'locked']);
  });
});

describe('course locking', () => {
  const model = parseLearningPath(LP_HIERARCHY_WITH_ASSESSMENTS);
  const first = model.levels[0]!.courses[0]!;
  const enrolled = (id: string) =>
    new Map([[id, { collectionId: id, contextId: `lp:${id}`, active: true, status: 0, progress: 0 } as ViewerSummaryRecord]]);
  const path = (extra: Partial<ViewerSummaryRecord>) =>
    ({ collectionId: model.identifier, contextId: 'lp', active: true, status: 0, progress: 0, ...extra }) as ViewerSummaryRecord;

  it('locks a course until the learner is enrolled in it', () => {
    expect(isCourseLocked(model, first.identifier, new Map())).toBe(true);
    expect(isCourseLocked(model, first.identifier, enrolled(first.identifier))).toBe(false);
  });

  it('keeps optional and finished courses open without an enrolment', () => {
    expect(isCourseLocked(model, first.identifier, new Map(), path({ optionalNodes: [first.identifier] }))).toBe(false);
    const done = Object.fromEntries(first.leafIds.map((id) => [id, 2]));
    expect(isCourseLocked(model, first.identifier, new Map(), path({ contentStatus: done }))).toBe(false);
  });

  it('locks the outcome assessment like any other course, but never the prior', () => {
    expect(isCourseLocked(model, model.outcomeAssessment!.identifier, new Map())).toBe(true);
    expect(isCourseLocked(model, model.priorAssessment!.identifier, new Map())).toBe(false);
  });

  it('is awaiting the next course only while required courses remain and none is open', () => {
    expect(isAwaitingNextCourse(model, new Map())).toBe(true);
    expect(isAwaitingNextCourse(model, enrolled(first.identifier))).toBe(false);
    const all = [...model.levels.flatMap((l) => l.courses), model.outcomeAssessment!].map((c) => c.identifier);
    expect(isAwaitingNextCourse(model, new Map(), path({ optionalNodes: all }))).toBe(false);
  });
});

describe('isOutcomeUnlocked', () => {
  it('is false when there are no levels', () => {
    expect(isOutcomeUnlocked([])).toBe(false);
  });

  it('is false unless every level is 100%', () => {
    expect(
      isOutcomeUnlocked([
        { pct: 100, completed: 1, total: 1, doneCourses: 1 },
        { pct: 99, completed: 0, total: 1, doneCourses: 0 },
      ])
    ).toBe(false);
  });

  it('is true when every level is 100%', () => {
    expect(
      isOutcomeUnlocked([
        { pct: 100, completed: 1, total: 1, doneCourses: 1 },
        { pct: 100, completed: 1, total: 1, doneCourses: 1 },
      ])
    ).toBe(true);
  });
});

describe('isCertificateUnlocked', () => {
  const allLevelsDone: LevelProgressInfo[] = [
    { pct: 100, completed: 1, total: 1, doneCourses: 1 },
  ];
  const notAllLevelsDone: LevelProgressInfo[] = [
    { pct: 50, completed: 0, total: 1, doneCourses: 0 },
  ];

  it('is false when levels are not all complete, regardless of outcome', () => {
    expect(isCertificateUnlocked(true, notAllLevelsDone, { pct: 100, completed: 1, total: 1 })).toBe(false);
  });

  // An assessment-only path (root unwraps entirely into prior + outcome) has no
  // content Levels, and `isOutcomeUnlocked([])` is false — which used to lock
  // the certificate forever. Mirrors useLearningPath's own special case.
  describe('assessment-only path (no content Levels)', () => {
    it('unlocks once the outcome assessment is done', () => {
      expect(isCertificateUnlocked(true, [], { pct: 100, completed: 1, total: 1 })).toBe(true);
    });

    it('stays locked while the outcome assessment is incomplete', () => {
      expect(isCertificateUnlocked(true, [], { pct: 40, completed: 0, total: 1 })).toBe(false);
    });

    it('stays locked when there is no outcome assessment either (degenerate path)', () => {
      expect(isCertificateUnlocked(false, [], null)).toBe(false);
    });
  });

  it('unlocks on levels alone when there is no outcome assessment', () => {
    expect(isCertificateUnlocked(false, allLevelsDone, null)).toBe(true);
  });

  it('with an outcome assessment, requires the outcome itself to hit 100% too', () => {
    expect(isCertificateUnlocked(true, allLevelsDone, { pct: 50, completed: 0, total: 1 })).toBe(false);
    expect(isCertificateUnlocked(true, allLevelsDone, { pct: 100, completed: 1, total: 1 })).toBe(true);
  });

  it('is not gated on the whole-path completionPercentage (which the caller never passes in)', () => {
    // Regression guard: the function signature intentionally has no path-level pct parameter.
    expect(isCertificateUnlocked(true, allLevelsDone, { pct: 100, completed: 1, total: 1 })).toBe(true);
  });
});

describe('getAssessmentScore', () => {
  it('returns null when there is no assessmentStatus on the path summary', () => {
    expect(getAssessmentScore('course_prior', record({}))).toBeNull();
  });

  it('resolves by identifier first', () => {
    const pathSummary = record({
      assessmentStatus: { course_prior: { score: 8, max_score: 10, attempts: 2 } },
    });
    expect(getAssessmentScore('course_prior', pathSummary)).toEqual({ score: 8, maxScore: 10, attemptCount: 2 });
  });

  it('falls back to leafIds when the course identifier itself has no entry', () => {
    const pathSummary = record({
      assessmentStatus: { qs_prior: { score: 5, max_score: 10 } },
    });
    expect(getAssessmentScore('course_prior', pathSummary, ['qs_prior'])).toEqual({ score: 5, maxScore: 10 });
  });
});

describe('getResumeTarget', () => {
  const enrolledIn = (course: LPCourseNode) =>
    record({ collectionId: course.identifier, contextId: `ctx1:${course.identifier}` });

  it('returns null when the path summary has no contextId (not enrolled)', () => {
    expect(getResumeTarget(model, undefined)).toBeNull();
  });

  it('resumes at the path record lastReadContentId when it maps to a known course', () => {
    const pathSummary = record({ contextId: 'ctx1', lastReadContentId: course1.leafIds[0] });
    const target = getResumeTarget(model, pathSummary, [pathSummary, enrolledIn(course1)]);
    expect(target?.collectionId).toBe(course1.identifier);
    expect(target?.contentId).toBe(course1.leafIds[0]);
  });

  it('falls back to the first incomplete leaf in document order when lastReadContentId is unset', () => {
    const pathSummary = record({
      contextId: 'ctx1',
      contentStatus: { [course1.leafIds[0]]: 2 },
    });
    const target = getResumeTarget(model, pathSummary, [pathSummary, enrolledIn(course1)]);
    expect(target?.contentId).toBe(course1.leafIds[1]);
  });

  it('moves on to the next open course when the last-read one is finished', () => {
    const contentStatus = Object.fromEntries(course1.leafIds.map((id) => [id, 2]));
    const path = record({ contextId: 'ctx1', contentStatus, lastReadContentId: course1.leafIds[0] });
    const records = [path, enrolledIn(course1), enrolledIn(course2)];
    expect(getResumeTarget(model, path, records)?.collectionId).toBe(course2.identifier);
  });

  it('never resumes into a locked course', () => {
    const contentStatus = Object.fromEntries(course1.leafIds.map((id) => [id, 2]));
    const waiting = record({ contextId: 'ctx1', contentStatus });
    expect(getResumeTarget(model, waiting, [waiting, enrolledIn(course1)])).toBeNull();
    const lastRead = record({ contextId: 'ctx1', lastReadContentId: course2.leafIds[0] });
    expect(getResumeTarget(model, lastRead, [lastRead, enrolledIn(course1)])?.collectionId).toBe(course1.identifier);
  });

  it('resolves the course fan-out contextId over a blindly-constructed one', () => {
    const pathSummary = record({ contextId: 'ctx1', lastReadContentId: course1.leafIds[0] });
    const fanOutRecord = record({
      collectionId: course1.identifier,
      contextId: `ctx1:${course1.identifier}`,
    });
    const target = getResumeTarget(model, pathSummary, [pathSummary, fanOutRecord]);
    expect(target?.contextId).toBe(`ctx1:${course1.identifier}`);
  });
});

// Sanity check against the richer fixture with prior/outcome assessments unwrapped.
describe('progress helpers against LP_HIERARCHY_WITH_ASSESSMENTS', () => {
  const fullModel = parseLearningPath(LP_HIERARCHY_WITH_ASSESSMENTS);

  it('computes prior assessment course progress independently of content levels', () => {
    expect(fullModel.priorAssessment).toBeDefined();
    const progress = computeCourseProgress(fullModel.priorAssessment as LPCourseNode, new Map());
    expect(progress.status).toBe('notStarted');
  });

  it('outcome unlock requires the single content level complete', () => {
    expect(fullModel.levels).toHaveLength(1);
    expect(isOutcomeUnlocked([{ pct: 100, completed: 1, total: 1, doneCourses: 1 }])).toBe(true);
    expect(isOutcomeUnlocked([{ pct: 0, completed: 0, total: 1, doneCourses: 0 }])).toBe(false);
  });
});

describe('courseEntryLeaf', () => {
  const c = { identifier: 'c', name: 'C', leafNodesCount: 3, leafIds: ['a', 'b', 'c'], skills: [], skillCodes: [], isAssessmentCourse: false };
  const summary = (contentStatus: Record<string, number>) => ({ contentStatus }) as unknown as ViewerSummaryRecord;

  it('opens at the first unfinished item', () => {
    expect(courseEntryLeaf(c, new Map(), summary({ a: 2, b: 1 }))).toBe('b');
  });

  it('opens at the first item once everything is done, and before anything is started', () => {
    expect(courseEntryLeaf(c, new Map(), summary({ a: 2, b: 2, c: 2 }))).toBe('a');
    expect(courseEntryLeaf(c, new Map(), undefined)).toBe('a');
  });
});

describe('pathLeavesInOrder', () => {
  const course = (id: string, leafIds: string[]) => ({ identifier: id, name: id, leafNodesCount: leafIds.length, leafIds, skills: [], skillCodes: [], isAssessmentCourse: false });
  const model = {
    identifier: 'lp', name: 'LP', policy: 'Fixed', allSkills: [], allSkillCodes: [], courseTotal: 3, leafTotal: 4,
    levels: [
      { identifier: 'l1', name: 'L1', index: 0, skills: [], skillCodes: [], courses: [course('c1', ['a', 'b']), course('c2', ['c'])] },
      { identifier: 'l2', name: 'L2', index: 1, skills: [], skillCodes: [], courses: [course('c3', ['d'])] },
    ],
  } as unknown as LearningPathModel;

  const enrolled = (...ids: string[]) =>
    new Map(ids.map((id) => [id, { collectionId: id, contentStatus: {} } as unknown as ViewerSummaryRecord]));
  const waived = { contentStatus: {}, optionalNodes: ['c2'] } as unknown as ViewerSummaryRecord;

  it('lists every leaf in reading order, marking those of a locked course', () => {
    expect(pathLeavesInOrder(model, enrolled('c1', 'c2'), undefined).map((l) => [l.contentId, l.open])).toEqual([
      ['a', true], ['b', true], ['c', true], ['d', false],
    ]);
  });

  it('leaves out courses a prior assessment waived, unless asked to keep them', () => {
    expect(pathLeavesInOrder(model, enrolled('c1'), waived).map((l) => l.contentId)).toEqual(['a', 'b', 'd']);
    expect(
      pathLeavesInOrder(model, enrolled('c1'), waived, { includeOptional: true }).map((l) => [l.contentId, l.open])
    ).toEqual([['a', true], ['b', true], ['c', true], ['d', false]]);
  });
});
