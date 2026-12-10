import React from 'react';
import { IonFooter, IonToolbar } from '@ionic/react';

interface CoursePlayerNavProps {
  /** Every lesson in the course, in curriculum order. */
  contentIds: string[];
  currentId: string;
  onGo: (contentId: string) => void;
  t: (key: string) => string;
}

/**
 * Previous / Next bar under a course lesson, so a learner can move on without going back to
 * Course Curriculum. Deliberately no auto-advance: it would hide a quiz's score a second after
 * the learner submits it.
 */
const CoursePlayerNav: React.FC<CoursePlayerNavProps> = ({ contentIds, currentId, onGo, t }) => {
  const at = contentIds.indexOf(currentId);
  if (at < 0) return null;
  const prevId = at > 0 ? contentIds[at - 1] : undefined;
  const nextId = at < contentIds.length - 1 ? contentIds[at + 1] : undefined;

  return (
    <IonFooter className="cp-player-nav">
      <IonToolbar className="cp-player-nav-toolbar">
        <div className="cp-player-nav-inner">
          <button
            type="button"
            className="cp-player-nav-btn"
            data-testid="cp-player-prev"
            disabled={!prevId}
            onClick={() => prevId && onGo(prevId)}
          >
            {t('previousLesson')}
          </button>
          <span className="cp-player-nav-count" data-testid="cp-player-count">
            {at + 1} / {contentIds.length}
          </span>
          <button
            type="button"
            className="cp-player-nav-btn"
            data-testid="cp-player-next"
            disabled={!nextId}
            onClick={() => nextId && onGo(nextId)}
          >
            {t('nextLesson')}
          </button>
        </div>
      </IonToolbar>
    </IonFooter>
  );
};

export default CoursePlayerNav;
