import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import AppFeedbackProvider, { useAppFeedback } from '@/components/app-feedback-provider';

function FeedbackActions() {
  const { confirm, notify } = useAppFeedback();
  const [choice, setChoice] = useState('');
  return (
    <>
      <button type="button" onClick={async () => setChoice(String(await confirm({
        title: 'Delete item?',
        description: 'This cannot be undone.',
        confirmLabel: 'Delete',
        destructive: true,
      })))}>Ask</button>
      <button type="button" onClick={() => notify({ title: 'Saved', description: 'Your changes are saved.', tone: 'success' })}>Notify</button>
      <div>{choice}</div>
    </>
  );
}

describe('AppFeedbackProvider', () => {
  it('resolves custom confirmations from the user choice', async () => {
    render(<AppFeedbackProvider><FeedbackActions /></AppFeedbackProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(screen.getByRole('dialog', { name: 'Delete item?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.getByText('true')).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows dismissible non-blocking notices', () => {
    render(<AppFeedbackProvider><FeedbackActions /></AppFeedbackProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
