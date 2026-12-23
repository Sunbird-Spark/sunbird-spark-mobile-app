import React, { useMemo } from 'react';
import type { CollectionData } from '../../types/collectionTypes';
import { CheckIcon, CalendarIcon, VideoIcon } from '../icons/CollectionIcons';
import { skillSource } from '../../services/skill/skillSource';
import CourseSkills from './CourseSkills';
import { useSkillFields } from '../../hooks/useSkillFields';

interface CollectionOverviewProps {
  collectionData: CollectionData;
  isCourse: boolean;
  t: (key: string) => string;
  hideBestSuited?: boolean;
  children?: React.ReactNode;
}

const CollectionOverview: React.FC<CollectionOverviewProps> = ({ collectionData, isCourse, t, hideBestSuited, children }) => {
  const root = collectionData.hierarchyRoot;
  // Skill tags live in the course's skill-framework field (`cuisine`, ...), not always `skill`.
  // Shown once the field is known: read under the default `skill` field, a course whose framework
  // stores its skills elsewhere would first show the wrong list.
  const { fieldOf, isLoading: fieldLoading } = useSkillFields([root?.competencyFramework]);
  const skillField = fieldOf(root?.competencyFramework);
  const skillCodes = useMemo(
    () => (root && !fieldLoading ? skillSource(root, skillField) : []),
    [root, fieldLoading, skillField]
  );

  return (
    <div className="cp-overview-wrapper">
      {/* Title + Lessons */}
      <div className="cp-title-section">
        <h1 className="cp-title">{collectionData.title}</h1>
        {collectionData.description && (
          <p className="cp-description">{collectionData.description}</p>
        )}
      </div>

      {/* Course Overview */}
      <div className="cp-overview-section">
        <h2 className="cp-section-title">
          {isCourse ? t('collection.courseOverview') : t('collection.collectionOverview')}
        </h2>
        <div className="cp-overview-meta">
          <div className="cp-overview-meta-item">
            <CalendarIcon />
            <span>{collectionData.units} {t('collection.units')}</span>
          </div>
          <div className="cp-overview-meta-item">
            <VideoIcon />
            <span>{collectionData.lessons} {t('collection.lessons')}</span>
          </div>
        </div>
      </div>

      {/* Skills the course teaches - hidden when the course is untagged */}
      {skillCodes.length > 0 && <CourseSkills codes={skillCodes} frameworkId={root?.competencyFramework} t={t} />}

      {/* Best Suited For */}
      {!hideBestSuited && collectionData.audience.length > 0 && (
        <div className="cp-best-suited-section">
          <h2 className="cp-section-title">{t('collection.bestSuitedFor')}</h2>
          <ul className="cp-check-list">
            {collectionData.audience.map((role, index) => (
              <li key={index}>
                <span className="cp-skill-icon-slot" aria-hidden="true">
                  <CheckIcon />
                </span>
                {role}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Optional extra content (e.g. progress section for enrolled view) */}
      {children}
    </div>
  );
};

export default CollectionOverview;
