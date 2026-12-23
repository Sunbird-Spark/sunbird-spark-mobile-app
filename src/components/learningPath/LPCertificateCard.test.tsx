import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LPCertificateCard from './LPCertificateCard';

const t = (key: string) => key;

describe('LPCertificateCard', () => {
  it('shows the locked message when not unlocked', () => {
    render(<LPCertificateCard unlocked={false} hasCertificate t={t} />);
    expect(screen.getByText('learningPath.certificateLocked')).toBeInTheDocument();
    expect(screen.queryByText('learningPath.viewCertificate')).not.toBeInTheDocument();
  });

  it('shows the unlocked message and a view button when a preview URL is present', () => {
    const onView = vi.fn();
    render(<LPCertificateCard unlocked hasCertificate certPreviewUrl="https://example.com/cert.png" onView={onView} t={t} />);
    expect(screen.getByText('learningPath.certificateUnlocked')).toBeInTheDocument();
    fireEvent.click(screen.getByText('learningPath.viewCertificate'));
    expect(onView).toHaveBeenCalled();
  });

  it('does not show the view button when unlocked but no preview URL exists yet', () => {
    render(<LPCertificateCard unlocked hasCertificate t={t} />);
    expect(screen.queryByText('learningPath.viewCertificate')).not.toBeInTheDocument();
  });

  it('renders nothing until it is known whether the batch has a certificate', () => {
    const { container } = render(<LPCertificateCard unlocked t={t} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the batch has no certificate template, even when complete (negative)', () => {
    const { container } = render(
      <LPCertificateCard unlocked hasCertificate={false} certPreviewUrl="https://example.com/cert.png" onViewSummary={vi.fn()} t={t} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('hides the completion summary on an unfinished path without a certificate', () => {
    render(<LPCertificateCard unlocked={false} hasCertificate={false} onViewSummary={vi.fn()} t={t} />);
    expect(screen.queryByText('learningPath.viewCompletionSummary')).not.toBeInTheDocument();
  });
});
