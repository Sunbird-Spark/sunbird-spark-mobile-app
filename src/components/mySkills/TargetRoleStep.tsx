import { IonSpinner } from '@ionic/react';
import React, { useMemo, useState } from 'react';
import { useSkillFrameworks } from '../../hooks/useSkillProfile';
import type { SkillGap } from '../../types/skillServiceTypes';
import type { LPTFunction } from '../learningPath/lpTFunction';

const k = (key: string) => `mySkills.targetPicker.${key}`;

interface RoleStepProps {
  frameworkId: string;
  gap: SkillGap | undefined;
  onPick: (code: string) => void;
  disabled?: boolean;
  t: LPTFunction;
}

/** Step 2: one framework's live roles, filtered on the device as the learner types. */
export const RoleStep: React.FC<RoleStepProps> = ({ frameworkId, gap, onPick, disabled, t }) => {
  const [query, setQuery] = useState('');
  const { metas, isLoading, isError } = useSkillFrameworks([frameworkId]);
  const meta = metas[frameworkId];
  const added = new Set(
    (gap?.targets ?? []).filter((x) => x.frameworkId === frameworkId).map((x) => x.role),
  );
  const currentRole = gap?.current?.frameworkId === frameworkId ? gap.current.role : undefined;

  const roles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (meta?.roleCodes ?? [])
      .map((code) => ({
        code,
        name: meta?.roleNames[code] ?? code,
        skills: meta?.roles[code]?.length ?? 0,
      }))
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [meta, query]);

  let body: React.ReactNode;
  if (isError && !meta)
    body = (
      <p className="trs-note trs-note--error" role="alert">
        {t(k('rolesLoadError'))}
      </p>
    );
  else if (isLoading && !meta)
    body = (
      <div className="trs-spinner">
        <IonSpinner name="crescent" />
      </div>
    );
  else if ((meta?.roleCodes.length ?? 0) === 0)
    body = (
      <p className="trs-note" data-testid="target-picker-no-roles">
        {t(k('noRoles'))}
      </p>
    );
  else if (roles.length === 0) body = <p className="trs-note">{t(k('noRoleMatch'))}</p>;
  else {
    body = (
      <ul className="trs-list" data-testid="target-picker-roles">
        {roles.map((r) => {
          let state = '';
          if (r.code === currentRole) state = t(k('current'));
          else if (added.has(r.code)) state = t(k('added'));
          return (
            <li key={r.code}>
              <button
                type="button"
                className="trs-row"
                onClick={() => onPick(r.code)}
                disabled={Boolean(state) || disabled}
                data-testid={`target-picker-role-${r.code}`}
              >
                <span className="trs-row-text">
                  <span className={state ? 'trs-row-title trs-row-title--muted' : 'trs-row-title'}>
                    {r.name}
                  </span>
                  <span className="trs-row-sub">{t(k('skillCount'), { count: r.skills })}</span>
                </span>
                {state ? (
                  <span className="trs-badge">{state}</span>
                ) : (
                  <span className="trs-plus" aria-hidden="true">
                    +
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <input
        type="search"
        className="trs-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t(k('searchRoles'))}
        aria-label={t(k('searchRoles'))}
        data-testid="target-picker-role-search"
      />
      <div className="trs-body">{body}</div>
    </>
  );
};
