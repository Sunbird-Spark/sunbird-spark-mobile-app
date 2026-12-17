import React, { useEffect, useMemo, useState } from 'react';
import { IonAlert, IonFooter, IonHeader, IonModal, IonPage, IonToolbar, useIonRouter } from '@ionic/react';
import { useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAutoAdvanceContent } from '../hooks/useAutoAdvanceContent';
import { isCourseLocked, pathLeavesInOrder, type PathLeaf } from '../services/learningPath/learningPathProgress';
import { useLearningPath } from '../hooks/useLearningPath';
import CollectionContentPlayer from '../components/collection/CollectionContentPlayer';
import { BackIcon } from '../components/icons/CollectionIcons';
import LPCourseUnitTree from '../components/learningPath/LPCourseUnitTree';
import LPCertificateCard from '../components/learningPath/LPCertificateCard';
import type { LPCourseNode, LPLevelNode } from '../types/learningPathTypes';
import './LearningPathPlayerPage.css';

interface OwningContext {
  course: LPCourseNode;
  level?: LPLevelNode;
  levelIndex?: number;
  kind: 'prior' | 'level' | 'outcome';
}

function findOwningCourse(
  model: ReturnType<typeof useLearningPath>['model'],
  courseId: string
): OwningContext | undefined {
  if (model.priorAssessment?.identifier === courseId) {
    return { course: model.priorAssessment, kind: 'prior' };
  }
  if (model.outcomeAssessment?.identifier === courseId) {
    return { course: model.outcomeAssessment, kind: 'outcome' };
  }
  for (let i = 0; i < model.levels.length; i++) {
    const course = model.levels[i].courses.find((c) => c.identifier === courseId);
    if (course) return { course, level: model.levels[i], levelIndex: i, kind: 'level' };
  }
  return undefined;
}

const LearningPathPlayerPage: React.FC = () => {
  const { pathId, contextId: contextIdParam, courseId, contentId } = useParams<{
    pathId: string;
    contextId?: string;
    courseId: string;
    contentId: string;
  }>();
  const router = useIonRouter();
  const location = useLocation<{ parentRoute?: string }>();
  const { t } = useTranslation();

  const lp = useLearningPath(pathId, contextIdParam);
  const owning = useMemo(() => findOwningCourse(lp.model, courseId), [lp.model, courseId]);

  useEffect(() => {
    document.title = owning?.course.name ?? t('pageTitle.learningPath');
  }, [owning, t]);

  const [isRailOpen, setIsRailOpen] = useState(false);

  const leafIds = owning?.course.leafIds ?? [];
  const currentIndex = leafIds.indexOf(contentId);

  // The whole path in reading order, so Next on a course's last leaf carries on into the next
  // course (once it unlocks) instead of stopping at a dead end. Previous/Next
  // include courses the learner already holds; auto-advance skips them. A leaf outside that order -
  // the prior/outcome assessment, say - steps within its own course.
  const navLeaves = useMemo(
    () => pathLeavesInOrder(lp.model, lp.summaryByCollectionId, lp.pathSummary, { includeOptional: true }).filter((l) => l.open),
    [lp.model, lp.summaryByCollectionId, lp.pathSummary]
  );
  const advanceLeaves = useMemo(
    () => pathLeavesInOrder(lp.model, lp.summaryByCollectionId, lp.pathSummary),
    [lp.model, lp.summaryByCollectionId, lp.pathSummary]
  );
  const inCourse = (leaf: string | undefined): PathLeaf | undefined => (leaf ? { courseId, contentId: leaf, open: true } : undefined);
  const neighbours = (leaves: PathLeaf[]) => {
    const at = leaves.findIndex((l) => l.contentId === contentId && l.courseId === courseId);
    if (at >= 0) return { prev: leaves[at - 1], next: leaves[at + 1] };
    return {
      prev: inCourse(currentIndex > 0 ? leafIds[currentIndex - 1] : undefined),
      next: inCourse(currentIndex >= 0 && currentIndex < leafIds.length - 1 ? leafIds[currentIndex + 1] : undefined),
    };
  };
  const { prev: prevLeaf, next: nextLeaf } = neighbours(navLeaves);
  // Undefined while the next course is still locked; the advance then waits for it to open.
  const following = neighbours(advanceLeaves).next;
  const advanceLeaf = following?.open ? following : undefined;

  const buildContentUrl = (leaf: Pick<PathLeaf, 'courseId' | 'contentId'>) =>
    contextIdParam
      ? `/learning-path/${pathId}/batch/${contextIdParam}/course/${leaf.courseId}/content/${leaf.contentId}`
      : `/learning-path/${pathId}/course/${leaf.courseId}/content/${leaf.contentId}`;

  // Replace, not push: moving between items keeps ONE player screen, so Back goes to the path page.
  // Stacking a screen per item (Next, auto-advance, the contents sheet) left Back on a phone
  // landing on a URL whose screen Ionic had already dropped - a blank page.
  const goToLeaf = (leaf: Pick<PathLeaf, 'courseId' | 'contentId'>) => router.push(buildContentUrl(leaf), 'none', 'replace');

  const currentContentStatus = lp.pathSummary?.contentStatus?.[contentId];

  // Finishing an item moves the learner on, as on the portal; only on the change to complete, so
  // reopening a finished item to review it does not bounce forward.
  useAutoAdvanceContent({
    contentId,
    status: currentContentStatus,
    nextContentId: advanceLeaf?.contentId,
    onAdvance: () => advanceLeaf && goToLeaf(advanceLeaf),
    enabled: lp.enrollment.isEnrolled,
  });

  const handleClose = () => {
    if (location.state?.parentRoute) {
      router.push(location.state.parentRoute, 'back', 'pop');
      return;
    }
    const base = contextIdParam
      ? `/learning-path/${pathId}/batch/${contextIdParam}`
      : `/learning-path/${pathId}`;
    router.push(base, 'back', 'pop');
  };

  let crumb = '';
  if (owning?.kind === 'level') {
    crumb = t('learningPath.playerCrumb', {
      num: (owning.levelIndex ?? 0) + 1,
      levelName: owning.level?.name,
      i: Math.max(currentIndex, 0) + 1,
      n: leafIds.length,
    });
  } else if (owning) {
    crumb = owning.course.name;
  }

  if (!lp.isLoading && !lp.enrollment.isEnrolled) {
    return (
      <IonAlert
        isOpen
        header={t('learningPath.joinRequiredTitle')}
        message={t('learningPath.joinRequiredMessage')}
        buttons={[{ text: t('ok'), handler: handleClose }]}
        onDidDismiss={handleClose}
      />
    );
  }

  if (lp.isLoading || !owning) {
    return null;
  }

  const isLocked = (id: string) => isCourseLocked(lp.model, id, lp.summaryByCollectionId, lp.pathSummary);

  // The rows don't link to a locked course, but a deep link still could.
  if (isLocked(courseId)) {
    return (
      <IonAlert
        isOpen
        header={t('learningPath.locked')}
        message={t('learningPath.courseLockedMessage')}
        buttons={[{ text: t('ok'), handler: handleClose }]}
        onDidDismiss={handleClose}
      />
    );
  }

  return (
    <IonPage className="lp-player-page">
      <IonHeader className="ion-no-border">
        <IonToolbar className="lp-page-header lp-player-header">
          <div className="lp-page-header-inner">
            <button type="button" onClick={handleClose} className="lp-page-icon-btn" aria-label={t('back')}>
              <BackIcon />
            </button>
            <span className="lp-page-header-title">{owning.course.name}</span>
          </div>
        </IonToolbar>
      </IonHeader>

      <CollectionContentPlayer
        embedded
        contentId={contentId}
        onClose={handleClose}
        collectionId={courseId}
        batchId={lp.enrollment.effectiveContextId}
        hierarchyRoot={lp.hierarchyRoot}
        isEnrolled={lp.enrollment.isEnrolled}
        isBatchEnded={lp.enrollment.isBatchEnded}
        currentContentStatus={currentContentStatus}
        lpContext={
          lp.enrollment.effectiveContextId
            ? { pathId: pathId!, contextId: lp.enrollment.effectiveContextId }
            : undefined
        }
      />

      <IonFooter className="lp-player-footer">
        <IonToolbar className="lp-player-footer-toolbar">
          <div className="lp-player-footer-inner">
            <button type="button"
              className="lp-player-nav-btn"
              disabled={!prevLeaf}
              onClick={() => prevLeaf && goToLeaf(prevLeaf)}
            >
              {t('learningPath.previous')}
            </button>
            <button type="button" className="lp-player-crumb" onClick={() => setIsRailOpen(true)}>
              {crumb}
            </button>
            <button type="button"
              className="lp-player-nav-btn"
              disabled={!nextLeaf}
              onClick={() => nextLeaf && goToLeaf(nextLeaf)}
            >
              {t('learningPath.next')}
            </button>
          </div>
        </IonToolbar>
      </IonFooter>

      <IonModal
        isOpen={isRailOpen}
        onDidDismiss={() => setIsRailOpen(false)}
        breakpoints={[0, 0.5, 0.9]}
        initialBreakpoint={0.5}
        className="lp-player-rail-modal"
      >
        <div className="lp-player-rail-inner">
          <h2 className="lp-section-title">{t('learningPath.pathContents')}</h2>
          <div className="lp-player-rail-progress">
            <span>{lp.progress.pct}%</span>
            <span>{t('learningPath.levelsDone', { done: lp.progress.doneLevels, total: lp.model.levels.length })}</span>
          </div>
          {lp.model.levels.map((level, i) => (
            <div key={level.identifier} className="lp-player-rail-level">
              <span className="lp-player-rail-level-title">
                {t('learningPath.levelN', { num: i + 1 })} · {level.name}
              </span>
              {level.courses.map((course) => (
                <div key={course.identifier} className="lp-player-rail-course">
                  <span className="lp-player-rail-course-name">
                    {course.name}
                    {isLocked(course.identifier) && ` · ${t('learningPath.locked')}`}
                  </span>
                  {course.units && (
                    <LPCourseUnitTree
                      units={course.units}
                      contentStatus={lp.pathSummary?.contentStatus}
                      activeContentId={course.identifier === courseId ? contentId : undefined}
                      disabled={isLocked(course.identifier)}
                      onSelectLeaf={(leafId) => {
                        setIsRailOpen(false);
                        goToLeaf({ courseId: course.identifier, contentId: leafId });
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          ))}
          <LPCertificateCard unlocked={lp.certificateUnlocked} hasCertificate={lp.enrollment.hasCertTemplate} certPreviewUrl={lp.enrollment.certPreviewUrl} t={t} />
        </div>
      </IonModal>
    </IonPage>
  );
};

export default LearningPathPlayerPage;
