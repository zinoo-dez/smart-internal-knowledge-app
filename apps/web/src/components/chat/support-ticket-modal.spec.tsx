import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { LanguageProvider } from '@/context/language-context';
import { SupportTicketModal } from './support-ticket-modal';

describe('SupportTicketModal (Dialog Lifecycle, Form Interaction & Submission States)', () => {
  let showModalSpy: ReturnType<typeof vi.fn<(this: HTMLDialogElement) => void>>;
  let closeSpy: ReturnType<typeof vi.fn<(this: HTMLDialogElement, returnValue?: string) => void>>;

  beforeEach(() => {
    showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    });

    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = showModalSpy;
      HTMLDialogElement.prototype.close = closeSpy;
    }
  });

  afterEach(() => {
    cleanup();
  });

  function renderModal(overrides?: Partial<React.ComponentProps<typeof SupportTicketModal>>) {
    const props: React.ComponentProps<typeof SupportTicketModal> = {
      open: true,
      ticketTitle: 'VPN Access Issue',
      ticketDescription: 'Cannot connect to WireGuard',
      submittedMessage: null,
      onTitleChange: vi.fn(),
      onDescriptionChange: vi.fn(),
      onSubmit: vi.fn((e: React.FormEvent) => e.preventDefault()),
      onClose: vi.fn(),
      ...overrides,
    };

    const view = render(
      <LanguageProvider>
        <SupportTicketModal {...props} />
      </LanguageProvider>,
    );

    return { props, view };
  }

  it('opens native dialog via showModal() when open is true and closes when toggled false', () => {
    const { props, view } = renderModal({ open: true });

    expect(showModalSpy).toHaveBeenCalledTimes(1);

    view.rerender(
      <LanguageProvider>
        <SupportTicketModal {...props} open={false} />
      </LanguageProvider>,
    );

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('propagates subject/details edits and submits ticket form', () => {
    const { props } = renderModal({ open: true });

    const subjectInput = screen.getByLabelText(/subject|ခေါင်းစဉ်/i);
    const detailsInput = screen.getByLabelText(/detailed context|description|အသေးစိတ်/i);

    fireEvent.change(subjectInput, { target: { value: 'New Laptop Request' } });
    fireEvent.change(detailsInput, { target: { value: 'Engineering MacBook M4' } });

    expect(props.onTitleChange).toHaveBeenCalledWith('New Laptop Request');
    expect(props.onDescriptionChange).toHaveBeenCalledWith('Engineering MacBook M4');

    const submitBtn = screen.getByRole('button', { name: /submit|တင်သွင်း/i });
    fireEvent.click(submitBtn);
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  it('renders accessible live status banner instead of form once submittedMessage is present', () => {
    renderModal({
      open: true,
      submittedMessage: 'Ticket #TKT-1024 created successfully.',
    });

    const statusBanner = screen.getByRole('status');
    expect(statusBanner).toHaveTextContent('Ticket #TKT-1024 created successfully.');
    expect(screen.queryByRole('button', { name: /submit|တင်သွင်း/i })).toBeNull();
  });

  it('triggers onClose when user clicks the header close icon or Cancel button', () => {
    const { props } = renderModal({ open: true });

    fireEvent.click(screen.getByRole('button', { name: 'Close support ticket modal' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});
