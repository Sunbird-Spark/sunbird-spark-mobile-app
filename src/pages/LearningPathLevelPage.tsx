import React, { useEffect, useMemo } from 'react';
import { IonContent, IonHeader, IonPage, IonToolbar, useIonRouter } from '@ionic/react';
import { useParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useLearningPath } from '../hooks/useLearningPath';
import { usePathSkills } from '../hooks/usePathSkills';
import { computeCourseProgress, courseEntryLeaf } from '../services/learningPath/learningPathProgress';
import { BackIcon } from '../components/icons/CollectionIcons';
import PageLoader from '../components/common/PageLoader';
import LPStatusBadge from '../components/learningPath/LPStatusBadge';
import LPCourseRow from '../components/learningPath/LPCourseRow';
import LPLevelSkillsCard from '../components/learningPath/LPLevelSkillsCard';
import './LearningPathLevelPage.css';

const LearningPathLevelPage: React.FC = () => {
  const { pathId, contextId: contextIdParam, levelId } = useParams<{
    pathId: string;
    contextId?: string;
    levelId: string;
  }>();
  const router = useIonRouter();
  const location = useLocation<{ parentRoute?: string }>();
  const { t } = useTranslation();

  useEffect(() => {
    document.title = t('pageTitle.learningPathLevel');
  }, [t]);

  const lp = useLearningPath(pathId, contextIdParam);
  const pathSkills = usePathSkills(lp.model, lp.summaryByCollectionId, lp.pathSummary);

  const levelIndex = lp.model.levels.findIndex((l) => l.identifier === levelId);
  const level = levelIndex >= 0 ? lp.model.levels[levelIndex] : undefined;
  const status = levelIndex >= 0 ? lp.levelStatuses[levelIndex] : undefined;
  const progress = levelIndex >= 0 ? lp.levelProgress[levelIndex] : undefined;

  const courseProgresses = useMemo(() => {
    if (!level) return [];
    return level.courses.map((course) => computeCourseProgress(course, lp.summaryByCollectionId, lp.pathSummary));
  }, [level, lp.summaryByCollectionId, lp.pathSummary]);

  const handleBack = () => {
    if (location.state?.parentRoute) {
      router.push(location.state.parentRoute, 'back', 'pop');
    } else {
      router.goBack();
    }
  };

  const openCourse = (courseIndex: number) => {
    if (!level || !pathId) return;
    const course = level.courses[courseIndex];
    // The first unfinished leaf, so Resume continues the course (see `courseEntryLeaf`).
    const firstLeaf = courseEntryLeaf(course, lp.summaryByCollectionId, lp.pathSummary);
    if (!firstLeaf) return;
    const base = contextIdParam
      ? `/learning-path/${pathId}/batch/${contextIdParam}/course/${course.identifier}/content/${firstLeaf}`
      : `/learning-path/${pathId}/course/${course.identifier}/content/${firstLeaf}`;
    router.push(base, 'forward', 'push');
  };

  const notFound = !lp.isLoading && !lp.isError && !level;

  return (
    <IonPage className="lp-level-page">
      <IonHeader className="ion-no-border">
        <IonToolbar className="lp-page-header">
          <div className="lp-page-header-inner">
            <button type="button" onClick={handleBack} className="lp-page-icon-btn" aria-label={t('back')}>
              <BackIcon />
            </button>
          </div>
        </IonToolbar>
      </IonHeader>

      <IonContent fullscreen>
        <main id="main-content">
          {lp.isLoading && <PageLoader message={t('loading')} />}
          {!lp.isLoading && lp.isError && <PageLoader error={t('learningPath.errorLoading')} />}
          {notFound && <PageLoader error={t('learningPath.notFound')} />}

          {level && status && (
            <>
              <div className="lp-level-header-section">
                <div className="lp-level-header-title-row">
                  <h1 className="lp-level-title">
                    {t('learningPath.levelN', { num: levelIndex + 1 })} · {level.name}
                  </h1>
                  <LPStatusBadge status={status} t={t} />
                </div>
                {level.description && <p className="lp-level-description">{level.description}</p>}
              </div>

              <div className="lp-level-stat-strip">
                <div className="lp-progress-stat">
                  <span className="lp-progress-stat-label">{t('learningPath.courses')}</span>
                  <span className="lp-progress-stat-value">
                    {progress?.completed ?? 0}/{progress?.total ?? level.courses.length}
                  </span>
                </div>
                <div className="lp-progress-stat">
                  <span className="lp-progress-stat-label">{t('learningPath.progress')}</span>
                  <span className="lp-progress-stat-value">{progress?.pct ?? 0}%</span>
                </div>
                <div className="lp-progress-stat">
                  <span className="lp-progress-stat-label">{t('learningPath.skills')}</span>
                  <span className="lp-progress-stat-value">{level.skillCodes.length}</span>
                </div>
              </div>

              <div className="lp-level-courses">
                {level.courses.map((course, i) => (
                  <LPCourseRow
                    key={course.identifier}
                    course={course}
                    status={courseProgresses[i]?.open ? courseProgresses[i].status : 'locked'}
                    completed={courseProgresses[i]?.completed}
                    total={courseProgresses[i]?.total}
                    pct={courseProgresses[i]?.pct ?? 0}
                    isOptional={courseProgresses[i]?.optional}
                    onClick={status === 'locked' ? undefined : () => openCourse(i)}
                    t={t}
                  />
                ))}
              </div>

              <LPLevelSkillsCard
                codes={level.skillCodes}
                stateOf={lp.enrollment.isEnrolled && !pathSkills.isLoading ? pathSkills.stateOf : undefined}
                name={pathSkills.name}
                t={t}
              />
            </>
          )}
        </main>
      </IonContent>
    </IonPage>
  );
};

export default LearningPathLevelPage;
