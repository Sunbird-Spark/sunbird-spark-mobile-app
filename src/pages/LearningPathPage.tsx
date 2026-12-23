import React, { useEffect, useState } from 'react';
import {
  IonContent,
  IonHeader,
  IonModal,
  IonPage,
  IonToolbar,
  useIonRouter,
  useIonViewDidEnter,
} from '@ionic/react';
import { useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useLearningPath } from '../hooks/useLearningPath';
import { usePathSkills } from '../hooks/usePathSkills';
import { computeCourseProgress, courseEntryLeaf } from '../services/learningPath/learningPathProgress';
import { BackIcon } from '../components/icons/CollectionIcons';
import PageLoader from '../components/common/PageLoader';
import BatchSelectSheet from '../components/common/BatchSelectSheet';
import LPProgressCard from '../components/learningPath/LPProgressCard';
import LPLedger, { type LPCurrentStep } from '../components/learningPath/LPLedger';
import LPCertificateCard from '../components/learningPath/LPCertificateCard';
import LPPathIntro from '../components/learningPath/LPPathIntro';
import './LearningPathPage.css';

/** Skills held out of the path's total; undefined until the profile has loaded. */
function skillCountsOf({ isLoading, summary }: ReturnType<typeof usePathSkills>): { held: number; total: number } | undefined {
  return isLoading || !summary ? undefined : { held: summary.held, total: summary.total };
}

/** A path with nothing in it: the id matched no path. */
function isEmptyPath({ levels, priorAssessment, outcomeAssessment }: ReturnType<typeof useLearningPath>['model']): boolean {
  return levels.length === 0 && !priorAssessment && !outcomeAssessment;
}

// What the learner should do next; its row in the list carries the Start/Resume pill. Prefers
// `resumeTarget` (the exact last-viewed leaf); falls back to the first actionable step when there is
// none, which is common right after joining: a fresh enrolment may have no summary record yet.
function getCurrentStep(
  lp: ReturnType<typeof useLearningPath>,
  nav: {
    openCourse: (courseId: string, contentId: string) => void;
    goPrior: () => void;
    goOutcome: () => void;
  }
): LPCurrentStep | undefined {
  const { model, resumeTarget, summaryByCollectionId, pathSummary } = lp;
  // A finished path has nothing left to do; its optional courses still open from their own rows.
  const outcomePending = Boolean(model.outcomeAssessment) && !lp.outcomeState.done;
  if (lp.progress.pct >= 100 && !outcomePending) return undefined;
  if (resumeTarget) {
    const { collectionId, contentId } = resumeTarget;
    return { courseId: collectionId, onOpen: () => nav.openCourse(collectionId, contentId) };
  }
  if (model.priorAssessment && !lp.priorState.done) {
    return { courseId: model.priorAssessment.identifier, onOpen: nav.goPrior };
  }
  const next = model.levels
    .flatMap((level) => level.courses)
    .find((course) => {
      const { open, optional, status } = computeCourseProgress(course, summaryByCollectionId, pathSummary);
      return open && !optional && status !== 'completed';
    });
  if (next) {
    const leaf = courseEntryLeaf(next, summaryByCollectionId, pathSummary);
    return { courseId: next.identifier, onOpen: () => nav.openCourse(next.identifier, leaf) };
  }
  if (model.outcomeAssessment && lp.outcomeState.unlocked && !lp.outcomeState.done) {
    return { courseId: model.outcomeAssessment.identifier, onOpen: nav.goOutcome };
  }
  return undefined;
}

const LearningPathPage: React.FC = () => {
  const { pathId, contextId: contextIdParam } = useParams<{ pathId: string; contextId?: string }>();
  const router = useIonRouter();
  const location = useLocation<{ parentRoute?: string }>();
  const { t } = useTranslation();
  const { isAuthenticated, userId } = useAuth();

  useEffect(() => {
    document.title = t('pageTitle.learningPath');
  }, [t]);

  const lp = useLearningPath(pathId, contextIdParam);
  // Gained/pending by the My Skills rule, so the overview and the ledger agree with My Skills.
  const pathSkills = usePathSkills(lp.model, lp.summaryByCollectionId, lp.pathSummary);

  useIonViewDidEnter(() => {
    // no-op placeholder kept for parity with CollectionPage's refresh-on-enter pattern;
    // useLearningPath's underlying queries already refetch on their own staleTime.
  });

  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [isCertPreviewOpen, setIsCertPreviewOpen] = useState(false);

  const handleBack = () => {
    if (location.state?.parentRoute) {
      router.push(location.state.parentRoute, 'back', 'pop');
    } else {
      router.goBack();
    }
  };

  const handleJoin = async () => {
    if (!selectedBatchId || !pathId || !userId) return;
    try {
      await lp.enrollment.enrol.mutateAsync({ courseId: pathId, userId, batchId: selectedBatchId });
      setIsBatchModalOpen(false);
    } catch {
      // Surfaced via lp.enrollment.enrol.error below.
    }
  };

  // Nav helpers — mirror the portal's LearningPathPage route-switch helpers
  // (basePath/goLevel/goPrior/goOutcome/openCourse) so every LP screen builds
  // the same enrolled/not-yet-enrolled URL shape.
  const basePath = contextIdParam ? `/learning-path/${pathId}/batch/${contextIdParam}` : `/learning-path/${pathId}`;
  const goLevel = (levelId: string) => router.push(`${basePath}/level/${levelId}`, 'forward', 'push');
  const goPrior = () => router.push(`${basePath}/prior`, 'forward', 'push');
  const goOutcome = () => router.push(`${basePath}/outcome`, 'forward', 'push');
  const goComplete = () => router.push(`${basePath}/complete`, 'forward', 'push');
  const openCourse = (courseId: string, contentId: string) => {
    if (!contentId) return;
    router.push(`${basePath}/course/${courseId}/content/${contentId}`, 'forward', 'push');
  };

  // A tap on something that needs a join (the prior assessment, before joining): sign in, or pick a batch.
  const promptJoin = () => {
    if (isAuthenticated) setIsBatchModalOpen(true);
    else router.push('/sign-in', 'forward', 'push');
  };

  const priorProgress = lp.priorState.progress;
  const outcomeProgress = lp.outcomeState.progress;

  const currentStep = getCurrentStep(lp, { openCourse, goPrior, goOutcome });
  // A finished path with no certificate has no certificate card, so its summary link lives here.
  const showSummaryButton = !currentStep && lp.certificateUnlocked && lp.enrollment.hasCertTemplate === false;

  const isNotFound = !lp.isLoading && !lp.isError && isEmptyPath(lp.model);

  let pathBody: React.ReactNode;
  if (lp.isCreatorViewingOwnPath) {
    pathBody = <div className="lp-creator-note">{t('learningPath.creatorCannotEnrol')}</div>;
  } else if (lp.enrollment.isEnrolled) {
    pathBody = (
      <>
        <LPProgressCard
          model={lp.model}
          progressPct={lp.progress.pct}
          doneLevels={lp.progress.doneLevels}
          batchEndDate={lp.enrollment.batchEndDate}
          skillCounts={skillCountsOf(pathSkills)}
          role={pathSkills.isLoading ? undefined : pathSkills.role}
          skillName={pathSkills.name}
          t={t}
        />
        <LPLedger
          model={lp.model}
          levelProgress={lp.levelProgress}
          levelStatuses={lp.levelStatuses}
          priorProgress={priorProgress}
          priorDone={lp.priorState.done}
          outcomeProgress={outcomeProgress}
          outcomeUnlocked={lp.outcomeState.unlocked}
          summaryByCollectionId={lp.summaryByCollectionId}
          pathSummary={lp.pathSummary}
          onOpenPrior={goPrior}
          onOpenOutcome={lp.model.outcomeAssessment ? goOutcome : undefined}
          onOpenLevel={goLevel}
          onOpenCourse={openCourse}
          heldCodes={pathSkills.heldCodes}
          skillName={pathSkills.name}
          isEnrolled={lp.enrollment.isEnrolled}
          current={currentStep}
          t={t}
        />
        <LPCertificateCard
          unlocked={lp.certificateUnlocked}
          certPreviewUrl={lp.enrollment.certPreviewUrl}
          hasCertificate={lp.enrollment.hasCertTemplate}
          onView={() => setIsCertPreviewOpen(true)}
          onViewSummary={goComplete}
          t={t}
        />
        {showSummaryButton && (
          <div className="lp-bottom-cta-wrap">
            <button type="button" className="lp-bottom-cta" onClick={goComplete}>
              <span className="lp-bottom-cta-text">{t('learningPath.viewCompletionSummary')}</span>
            </button>
          </div>
        )}
      </>
    );
  } else {
    pathBody = (
      <>
        {/* Before joining: what the path is for (its role) and what it holds, so the
            learner knows what they are signing up to. Every level reads as locked
            ("Enrol to start") until they join. */}
        <LPPathIntro
          model={lp.model}
          role={pathSkills.isLoading ? undefined : pathSkills.role}
          skillName={pathSkills.name}
          t={t}
        />
        <LPLedger
          model={lp.model}
          levelProgress={lp.levelProgress}
          levelStatuses={lp.model.levels.map(() => 'locked' as const)}
          priorProgress={null}
          priorDone={false}
          outcomeProgress={null}
          outcomeUnlocked={false}
          summaryByCollectionId={lp.summaryByCollectionId}
          pathSummary={lp.pathSummary}
          onOpenPrior={promptJoin}
          onOpenLevel={() => undefined}
          onOpenCourse={() => undefined}
          heldCodes={pathSkills.heldCodes}
          skillName={pathSkills.name}
          isEnrolled={false}
          t={t}
        />

        {isAuthenticated ? (
          <div className="lp-bottom-cta-wrap">
            <button type="button" className="lp-bottom-cta" onClick={() => setIsBatchModalOpen(true)}>
              <span className="lp-bottom-cta-text">{t('learningPath.joinThePath')}</span>
            </button>

            <BatchSelectSheet
              isOpen={isBatchModalOpen}
              onClose={() => { setIsBatchModalOpen(false); setSelectedBatchId(''); }}
              batches={lp.enrollment.enrollableBatches}
              loading={lp.enrollment.batchListLoading}
              error={lp.enrollment.batchListError}
              selectedBatchId={selectedBatchId}
              onSelect={setSelectedBatchId}
              onConfirm={handleJoin}
              confirming={lp.enrollment.enrol.isPending}
              confirmError={lp.enrollment.enrol.error?.message}
              ctaLabel={t('learningPath.joinTheBatch')}
            />
          </div>
        ) : (
          <div className="lp-anonymous-cta">
            <p>{t('collection.unlockYourLearning')}</p>
            <button type="button" className="lp-bottom-cta" onClick={() => router.push('/sign-in', 'forward', 'push')}>
              <span className="lp-bottom-cta-text">{t('collection.loginToBeginJourney')}</span>
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <IonPage className="lp-page">
      <IonHeader className="ion-no-border">
        <IonToolbar className="lp-page-header">
          <div className="lp-page-header-inner">
            <button type="button" onClick={handleBack} className="lp-page-icon-btn" aria-label={t('back')}>
              <BackIcon />
            </button>
            {/* The title lives in the bar, so the page opens on the progress card, not an empty strip. */}
            {!lp.isLoading && !lp.isError && lp.model.name && <h1 className="lp-page-header-title">{lp.model.name}</h1>}
          </div>
        </IonToolbar>
      </IonHeader>

      <IonContent fullscreen>
        <main id="main-content">
          {lp.isLoading && <PageLoader message={t('loading')} />}

          {!lp.isLoading && lp.isError && (
            <PageLoader error={t('learningPath.errorLoading')} />
          )}

          {!lp.isLoading && !lp.isError && isNotFound && (
            <PageLoader error={t('learningPath.notFound')} />
          )}

          {!lp.isLoading && !lp.isError && !isNotFound && (
            <>
              {lp.model.description && (
                <div className="lp-title-section">
                  <p className="lp-description">{lp.model.description}</p>
                </div>
              )}

              {pathBody}
            </>
          )}
        </main>
      </IonContent>

      <IonModal isOpen={isCertPreviewOpen} onDidDismiss={() => setIsCertPreviewOpen(false)} className="lp-cert-preview-modal">
        <div className="lp-cert-preview-content">
          <div className="lp-cert-preview-header">
            <h2>{t('download.previewCertificate')}</h2>
            <button type="button" className="lp-cert-preview-close" onClick={() => setIsCertPreviewOpen(false)} aria-label={t('close')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z" fill="var(--ion-color-dark, #333)" />
              </svg>
            </button>
          </div>
          {lp.enrollment.certPreviewUrl && (
            <img src={lp.enrollment.certPreviewUrl} alt={t('download.previewCertificate')} className="lp-cert-preview-img" />
          )}
        </div>
      </IonModal>
    </IonPage>
  );
};

export default LearningPathPage;
