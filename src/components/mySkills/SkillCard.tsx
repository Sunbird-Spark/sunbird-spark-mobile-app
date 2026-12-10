import React from 'react';
import { IonIcon } from '@ionic/react';
import { checkmark, chevronDownOutline, lockClosedOutline } from 'ionicons/icons';
import { toSourceKind } from '../../services/skill/mySkills';
import { alsoTaughtIn } from '../../services/skill/evidenceSources';
import type { MySkillEntry, SkillPathRef, SkillSourceKind } from '../../services/skill/mySkills';
import type { SkillLabel } from '../../services/skill';
import type { SkillEvidence } from '../../types/skillServiceTypes';
import type { LPTFunction } from '../learningPath/lpTFunction';

interface SkillCardProps {
  entry: MySkillEntry;
  label: SkillLabel;
  isExpanded: boolean;
  onToggle: () => void;
  onOpenPath: (path: SkillPathRef) => void;
  t: LPTFunction;
}

function formatSkillDate(ms: number | undefined): string {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * What to call an evidence source. A content id means nothing to a learner, so an unnamed one is
 * left out; an outside certificate's id is its certificate number, so that one stays.
 */
function evidenceName(ev: SkillEvidence): string | undefined {
  if (ev.sourceName) return ev.sourceName;
  return toSourceKind(ev.sourceType) === 'external' && ev.sourceId ? ev.sourceId : undefined;
}

/**
 * One evidence row as three short lines: what it was and when ("COURSE · 01 Dec 2026"), its name,
 * and the enrolled path it was earned in. Every row carries its own kind and date, so a row never
 * reduces to a bare "Course" with nothing after it. A path that proved the skill itself is named
 * by its own link rather than "in <the same path>".
 */
function evidenceRow(ev: SkillEvidence): {
  kind: SkillSourceKind;
  name?: string;
  date?: string;
  /** The path the row links to as its name (the path proved the skill itself). */
  selfPath?: SkillPathRef;
  /** The enrolled path a course or assessment sat in. */
  inPath?: SkillPathRef;
} {
  const kind = toSourceKind(ev.sourceType);
  const date = formatSkillDate(ev.occurredOn);
  const isSelf = Boolean(ev.sourcePath && ev.sourcePath.pathId === ev.sourceId);
  const name = isSelf ? undefined : evidenceName(ev);
  return {
    kind,
    ...(name ? { name } : {}),
    ...(date ? { date } : {}),
    ...(isSelf && ev.sourcePath ? { selfPath: ev.sourcePath } : {}),
    ...(!isSelf && ev.sourcePath ? { inPath: ev.sourcePath } : {}),
  };
}

const Dot: React.FC = () => <span className="ms-skill-card-dot" aria-hidden="true">·</span>;

const PathLinks: React.FC<{ heading: string; paths: SkillPathRef[]; onOpenPath: (path: SkillPathRef) => void }> = ({
  heading,
  paths,
  onOpenPath,
}) => {
  if (paths.length === 0) return null;
  return (
    <div className="ms-skill-card-section">
      <span className="ms-skill-card-section-title">{heading}</span>
      {paths.map((path) => (
        <button key={path.pathId} type="button" className="ms-skill-card-path-link" onClick={() => onOpenPath(path)}>
          {path.pathName}
        </button>
      ))}
    </div>
  );
};

/**
 * One skill: its name, the group it sits under, gained or pending - and, expanded, either what
 * proved it ("How I earned this") or which enrolled paths still teach it. Ported from the
 * portal's `components/mySkills/SkillCard.tsx`.
 */
export const SkillCard: React.FC<SkillCardProps> = ({ entry, label, isExpanded, onToggle, onOpenPath, t }) => {
  const { gained, source, gainedAt, evidence, paths } = entry;
  const sourceLabel = (kind: string) => t(`mySkills.source.${kind}`);

  return (
    <div
      className={`ms-skill-card${gained ? ' ms-skill-card--gained' : ' ms-skill-card--pending'}`}
      data-testid={gained ? 'skill-card-gained' : 'skill-card-pending'}
    >
      <button type="button" className="ms-skill-card-header" onClick={onToggle} aria-expanded={isExpanded}>
        <span className={`ms-skill-card-icon${gained ? ' ms-skill-card-icon--gained' : ''}`} aria-hidden="true">
          <IonIcon icon={gained ? checkmark : lockClosedOutline} />
        </span>
        <span className="ms-skill-card-main">
          {label.group && <span className="ms-skill-card-group">{label.group}</span>}
          <span className="ms-skill-card-name">{label.name}</span>
          <span className="ms-skill-card-meta">
            <span className={gained ? 'ms-skill-card-status--gained' : 'ms-skill-card-status--pending'}>
              {gained ? t('mySkills.gained') : t('mySkills.pending')}
            </span>
            {gained && source && (
              <>
                <Dot />
                <span>{sourceLabel(source)}</span>
              </>
            )}
            {gained && gainedAt !== undefined && (
              <>
                <Dot />
                <span>{formatSkillDate(gainedAt)}</span>
              </>
            )}
            {!gained && (
              <>
                <Dot />
                <span>{t('mySkills.pathCount', { count: paths.length })}</span>
              </>
            )}
          </span>
        </span>
        <IonIcon
          icon={chevronDownOutline}
          className={`ms-skill-card-chevron${isExpanded ? ' ms-skill-card-chevron--open' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isExpanded && (
        <div className="ms-skill-card-details" data-testid="skill-card-details">
          {gained ? (
            <>
              <div className="ms-skill-card-section" data-testid="skill-evidence">
                <span className="ms-skill-card-section-title">{t('mySkills.howEarned')}</span>
                {evidence.length === 0 ? (
                  <p className="ms-skill-card-muted">{t('mySkills.noEvidence')}</p>
                ) : (
                  <ul className="ms-skill-card-evidence">
                    {evidence.map((ev) => {
                      const row = evidenceRow(ev);
                      return (
                        <li key={ev.evidenceId} className="ms-evidence-item">
                          <span className="ms-evidence-meta">
                            {sourceLabel(row.kind)}
                            {row.date && (
                              <>
                                {' '}
                                <Dot /> {row.date}
                              </>
                            )}
                          </span>
                          {row.name && <span className="ms-evidence-name">{row.name}</span>}
                          {row.selfPath && (
                            <button
                              type="button"
                              className="ms-skill-card-path-link"
                              onClick={() => row.selfPath && onOpenPath(row.selfPath)}
                            >
                              {row.selfPath.pathName}
                            </button>
                          )}
                          {row.inPath && (
                            <span className="ms-evidence-path" data-testid="skill-evidence-path">
                              {t('mySkills.earnedIn')}{' '}
                              <button
                                type="button"
                                className="ms-skill-card-path-link"
                                onClick={() => row.inPath && onOpenPath(row.inPath)}
                              >
                                {row.inPath.pathName}
                              </button>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <PathLinks heading={t('mySkills.alsoTaughtIn')} paths={alsoTaughtIn(entry)} onOpenPath={onOpenPath} />
            </>
          ) : (
            <PathLinks heading={t('mySkills.stillToDoIn')} paths={paths} onOpenPath={onOpenPath} />
          )}
        </div>
      )}
    </div>
  );
};

export default SkillCard;
