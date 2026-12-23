import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RoleNextSteps } from './RoleNextSteps';

vi.mock('@ionic/react', () => ({ IonIcon: () => <span /> }));

const names: Record<string, string> = {
  'a:dev': 'Developer',
  'b:dev': 'Developer',
  'a:lead': 'Lead',
};
const t = (key: string) => key;

describe('RoleNextSteps', () => {
  // Roles from different frameworks can share a name; the tabs must still tell them apart.
  it('names the framework on tabs only where role names clash', () => {
    render(
      <RoleNextSteps
        candidates={[]}
        roles={['a:dev', 'b:dev', 'a:lead']}
        activeRole="a:dev"
        roleName={(c) => names[c]!}
        frameworkName={(c) => (c.startsWith('a') ? 'Alpha' : 'Beta')}
        onSelectRole={vi.fn()}
        onOpen={vi.fn()}
        t={t}
      />,
    );
    expect(screen.getByTestId('role-option-a:dev')).toHaveTextContent('Developer · Alpha');
    expect(screen.getByTestId('role-option-b:dev')).toHaveTextContent('Developer · Beta');
    expect(screen.getByTestId('role-option-a:lead')).toHaveTextContent(/^Lead$/);
  });
});
