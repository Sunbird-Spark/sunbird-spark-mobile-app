import { IonModal, IonSpinner } from '@ionic/react';
import React, { useState } from 'react';
import useDebounce from '../../hooks/useDebounce';
import { useFrameworkNames, useLearnerFrameworkSearch } from '../../hooks/useLearnerFrameworks';
import type { FrameworkOption } from '../../services/skill/learnerFrameworks';
import { targetCounts } from '../../services/skill/roleReadiness';
import type { SkillGap } from '../../types/skillServiceTypes';
import type { LPTFunction } from '../learningPath/lpTFunction';
import './TargetRoleSheet.css';
import { RoleStep } from './TargetRoleStep';

interface TargetRoleSheetProps {
  gap: SkillGap | undefined;
  /** Where the sheet opens: the current role's framework, else the one the learner has most skills in. */
  homeFrameworkId?: string;
  onAdd: (frameworkId: string, code: string) => void;
  disabled?: boolean;
  t: LPTFunction;
}

const k = (key: string) => `mySkills.targetPicker.${key}`;

/**
 * The frameworks to list, with the home framework pinned first while nothing is searched - if it
 * is one the learner may pick from: one of the org's Live frameworks, or the current role's own.
 */
function arrangeFrameworks(
  frameworks: FrameworkOption[],
  opts: {
    homeFrameworkId: string | undefined;
    currentFrameworkId: string | undefined;
    searching: boolean;
    nameOf: (id: string) => string;
  },
): FrameworkOption[] {
  const { homeFrameworkId, currentFrameworkId, searching, nameOf } = opts;
  if (searching || !homeFrameworkId) return frameworks;
  const listed = frameworks.find((f) => f.id === homeFrameworkId);
  const pinned =
    listed ??
    (homeFrameworkId === currentFrameworkId
      ? { id: homeFrameworkId, name: nameOf(homeFrameworkId) }
      : undefined);
  return pinned ? [pinned, ...frameworks.filter((f) => f.id !== homeFrameworkId)] : frameworks;
}

/**
 * "Add a target role" from any of the org's frameworks, as a full-height sheet in two searchable
 * steps - framework, then role. Listing every role at once would take a `role/list` per framework,
 * which does not scale to an org with many. Ported from the portal's `targetPicker/TargetRolePicker`.
 */
export const TargetRoleSheet: React.FC<TargetRoleSheetProps> = ({
  gap,
  homeFrameworkId,
  onAdd,
  disabled,
  t,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string>();
  const searchFor = useDebounce(query, 300);
  const { frameworks, isLoading, isError, isPlaceholder } = useLearnerFrameworkSearch(
    searchFor,
    open,
  );
  const nameOf = useFrameworkNames(homeFrameworkId ? [homeFrameworkId] : []);

  const currentFrameworkId = gap?.current?.frameworkId;
  const list = arrangeFrameworks(frameworks, {
    homeFrameworkId,
    currentFrameworkId,
    searching: Boolean(searchFor.trim()),
    nameOf,
  });
  // One framework in the org: nothing to choose, so go straight to its roles. Only on a real
  // answer - not while loading, on an error, or from an earlier search's results.
  const settled = !searchFor.trim() && !query.trim() && !isLoading && !isError && !isPlaceholder;
  const onlyOne = settled && frameworks.length === 1 && list.length === 1 ? list[0]?.id : undefined;
  const selected = picked ?? onlyOne;
  const counts = targetCounts(gap);

  const close = () => {
    setOpen(false);
    setQuery('');
    setPicked(undefined);
  };

  let frameworkBody: React.ReactNode;
  if (isError)
    frameworkBody = (
      <p className="trs-note trs-note--error" role="alert">
        {t(k('loadError'))}
      </p>
    );
  else if (isLoading && list.length === 0)
    frameworkBody = (
      <div className="trs-spinner">
        <IonSpinner name="crescent" />
      </div>
    );
  else if (list.length === 0) frameworkBody = <p className="trs-note">{t(k('noFrameworks'))}</p>;
  else {
    frameworkBody = (
      <ul className="trs-list" data-testid="target-picker-frameworks">
        {list.map((f) => {
          const count = counts[f.id] ?? 0;
          const sub = [
            f.id === currentFrameworkId ? t(k('yourFramework')) : '',
            count > 0 ? t(k('targetCount'), { count }) : '',
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <li key={f.id}>
              <button
                type="button"
                className="trs-row"
                onClick={() => setPicked(f.id)}
                data-testid={`target-picker-framework-${f.id}`}
              >
                <span className="trs-row-text">
                  <span className="trs-row-title">{f.name}</span>
                  {sub && <span className="trs-row-sub">{sub}</span>}
                </span>
                <span className="trs-chevron" aria-hidden="true">
                  ›
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <button
        type="button"
        className="trs-open"
        onClick={() => setOpen(true)}
        disabled={disabled}
        data-testid="add-target-role"
      >
        <span className="trs-open-plus" aria-hidden="true">
          +
        </span>
        {t('mySkills.addTarget')}
      </button>
      <IonModal
        isOpen={open}
        onDidDismiss={close}
        initialBreakpoint={1}
        breakpoints={[0, 1]}
        className="trs-sheet"
      >
        <div className="trs-inner" data-testid="target-picker">
          <div className="trs-header">
            {selected && !onlyOne ? (
              <button
                type="button"
                className="trs-back"
                onClick={() => setPicked(undefined)}
                data-testid="target-picker-back"
              >
                ‹ {t(k('back'))}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="trs-close" onClick={close} aria-label={t('close')}>
              ×
            </button>
          </div>
          <h2 className="trs-title">
            {selected
              ? t(k('roles'), {
                  framework: list.find((f) => f.id === selected)?.name ?? nameOf(selected),
                })
              : t('mySkills.addTarget')}
          </h2>
          {selected ? (
            <RoleStep
              key={selected}
              frameworkId={selected}
              gap={gap}
              disabled={disabled}
              onPick={(code) => {
                onAdd(selected, code);
                close();
              }}
              t={t}
            />
          ) : (
            <>
              <input
                type="search"
                className="trs-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(k('searchFrameworks'))}
                aria-label={t(k('searchFrameworks'))}
                data-testid="target-picker-framework-search"
              />
              <div className="trs-body">{frameworkBody}</div>
            </>
          )}
        </div>
      </IonModal>
    </>
  );
};

export default TargetRoleSheet;
