import React, { useState } from 'react';
import { IonModal, IonSpinner } from '@ionic/react';
import { useRoleHistory } from '../../hooks/useRoleHistory';
import { useSkillFrameworks } from '../../hooks/useSkillProfile';
import { RoleTimeline } from './RoleTimeline';
import { formatRoleDate, type RoleChangeActor } from '../../services/skill/roleHistory';
import type { LPTFunction } from '../learningPath/lpTFunction';
import './RoleHistory.css';

interface RoleHistorySheetProps {
  t: LPTFunction;
}

/**
 * "View role history" at the foot of the assigned role card on My Skills: a link that opens a
 * bottom sheet with the roles the learner has held. Ported from the portal's
 * `components/mySkills/RoleHistoryDialog.tsx`. The history loads with the page, so the footer can
 * say since when the current role has been held. Target roles (goals) are left out: the learner
 * changes those at will, so their history says little.
 *
 * Changes are credited without names ("Your organisation"), as on the portal: a learner may not
 * be allowed to search users.
 */
export const RoleHistorySheet: React.FC<RoleHistorySheetProps> = ({ t }) => {
  const [open, setOpen] = useState(false);
  const { timeline, isLoading, isError, refetch } = useRoleHistory();
  const { metas } = useSkillFrameworks(timeline?.frameworkIds ?? []);
  // role/list names retired roles too, so an old role still reads as a name.
  const roleName = (role: string, frameworkId: string) => metas[frameworkId]?.roleNames[role] ?? role;

  // Only a tenure that started inside the history has a real start date.
  const current = timeline?.tenures[0];
  const since = current && current.to === undefined && !current.heldBeforeHistory ? formatRoleDate(current.from) : undefined;

  const actorLabel = (by: RoleChangeActor) => {
    switch (by.kind) {
      case 'admin':
        return t('mySkills.roleHistory.byOrganisation');
      case 'hrSystem':
        return t('mySkills.roleHistory.byHrSystem');
      default:
        return '';
    }
  };

  return (
    <>
      <div className="rh-footer">
        {since && (
          <span className="rh-since" data-testid="role-history-since">
            {t('mySkills.roleHistory.since', { date: since })}
          </span>
        )}
        <button type="button" className="ms-section-link rh-open" onClick={() => setOpen(true)} data-testid="role-history-open">
          {t('mySkills.roleHistory.view')} →
        </button>
      </div>
      <IonModal
        isOpen={open}
        onDidDismiss={() => setOpen(false)}
        initialBreakpoint={1}
        breakpoints={[0, 1]}
        className="rh-sheet"
      >
        <div className="rh-inner" data-testid="role-history-sheet">
          <div className="rh-header">
            <div>
              <h2 className="rh-title">{t('mySkills.roleHistory.title')}</h2>
              <p className="rh-subtitle">{t('mySkills.roleHistory.subtitle')}</p>
            </div>
            <button type="button" className="rh-close" onClick={() => setOpen(false)} aria-label={t('close')}>
              ×
            </button>
          </div>
          <div className="rh-body">
            {isLoading && (
              <div className="rh-spinner">
                <IonSpinner name="crescent" />
              </div>
            )}
            {isError && (
              <div className="ms-profile-error" role="alert" data-testid="role-history-error">
                <span className="ms-profile-error-text">{t('mySkills.roleHistory.loadError')}</span>
                <button type="button" className="ms-profile-error-retry" onClick={refetch}>
                  {t('retry')}
                </button>
              </div>
            )}
            {timeline && <RoleTimeline timeline={timeline} roleName={roleName} actorLabel={actorLabel} t={t} />}
          </div>
        </div>
      </IonModal>
    </>
  );
};

export default RoleHistorySheet;
