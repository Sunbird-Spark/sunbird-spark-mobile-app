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
import { BackIcon } from '../components/icons/CollectionIcons';
import PageLoader from '../components/common/PageLoader';
import BatchSelectSheet from '../components/common/BatchSelectSheet';
import LPProgressCard from '../components/learningPath/LPProgressCard';
import LPLedger from '../components/learningPath/LPLedger';
import LPCertificateCard from '../components/learningPath/LPCertificateCard';
import LPPathIntro from '../components/learningPath/LPPathIntro';
import './LearningPathPage.css';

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

  // Primary Start/Resume CTA for an enrolled learner. Prefers `resumeTarget`
  // (the exact last-viewed leaf) so "Resume" genuinely continues where the
  // learner left off; falls back to the first actionable gate when nothing
  // has been touched yet (a fresh enrolment has no Viewer Service summary
  // record yet, so `resumeTarget` is null — this is the COMMON case right
  // after joining, not an edge case).
  const primaryAction = (() => {
    if (lp.resumeTarget) {
      return {
        labelKey: lp.progress.pct > 0 ? 'learningPath.resume' : 'learningPath.start',
        onClick: () => openCourse(lp.resumeTarget!.collectionId, lp.resumeTarget!.contentId),
      };
    }
    if (lp.model.priorAssessment && !lp.priorState.done) {
      return { labelKey: 'learningPath.startAssessment', onClick: goPrior };
    }
    const firstUnlockedLevelIndex = lp.levelStatuses.findIndex((s) => s !== 'locked' && s !== 'completed');
    if (firstUnlockedLevelIndex >= 0) {
      const level = lp.model.levels[firstUnlockedLevelIndex];
      return { labelKey: 'learningPath.start', onClick: () => goLevel(level.identifier) };
    }
    if (lp.model.outcomeAssessment && lp.outcomeState.unlocked && !lp.outcomeState.done) {
      return { labelKey: 'learningPath.startAssessment', onClick: goOutcome };
    }
    // A finished path with no certificate has no certificate card, so its summary link lives here.
    if (lp.certificateUnlocked && lp.enrollment.hasCertTemplate === false) {
      return { labelKey: 'learningPath.viewCompletionSummary', onClick: goComplete };
    }
    return null;
  })();

  const isNotFound = !lp.isLoading && !lp.isError && lp.model.levels.length === 0 && !lp.model.priorAssessment && !lp.model.outcomeAssessment;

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

              {lp.isCreatorViewingOwnPath ? (
                <div className="lp-creator-note">{t('learningPath.creatorCannotEnrol')}</div>
              ) : lp.enrollment.isEnrolled ? (
                <>
                  <LPProgressCard
                    model={lp.model}
                    progressPct={lp.progress.pct}
                    doneLevels={lp.progress.doneLevels}
                    batchEndDate={lp.enrollment.batchEndDate}
                    skillCounts={
                      pathSkills.isLoading || !pathSkills.summary
                        ? undefined
                        : { held: pathSkills.summary.held, total: pathSkills.summary.total }
                    }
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
                  {primaryAction && (
                    <div className="lp-bottom-cta-wrap">
                      <div
                        role="button"
                        tabIndex={0}
                        className="lp-bottom-cta"
                        onClick={primaryAction.onClick}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); primaryAction.onClick(); }
                        }}
                      >
                        <span className="lp-bottom-cta-text">{t(primaryAction.labelKey)}</span>
                      </div>
                    </div>
                  )}
                </>
              ) : (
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
                      <div
                        role="button"
                        tabIndex={0}
                        className="lp-bottom-cta"
                        onClick={() => setIsBatchModalOpen(true)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsBatchModalOpen(true); }
                        }}
                      >
                        <span className="lp-bottom-cta-text">{t('learningPath.joinThePath')}</span>
                      </div>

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
              )}
            </>
          )}
        </main>
      </IonContent>

      <IonModal isOpen={isCertPreviewOpen} onDidDismiss={() => setIsCertPreviewOpen(false)} className="lp-cert-preview-modal">
        <div className="lp-cert-preview-content">
          <div className="lp-cert-preview-header">
            <h2>{t('download.previewCertificate')}</h2>
            <button type="button" className="lp-cert-preview-close" onClick={() => setIsCertPreviewOpen(false)} aria-label={t('close')}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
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
