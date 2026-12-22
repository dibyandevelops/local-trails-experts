import { fireEvent, render, screen } from '@testing-library/react';
import { TrailCard } from '@/components/feature-components/trail-card';
import AppFeedbackProvider from '@/components/app-feedback-provider';
import type { Trail } from '@/types';

const baseTrail: Trail = {
  id: 'trail-1',
  name: 'Forest Loop',
  description: 'Fast flowy singletrack through pine forest.',
  difficulty: 'moderate',
  location: 'Kathmandu',
  safety_labels: ['helmet_required', 'carry_water'],
  latitude: 27.7,
  longitude: 85.3,
  distance_km: 12.3,
  elevation_gain_m: 500,
  estimated_time_hours: 2,
  image_url: null,
  route_data: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('TrailCard', () => {
  it('keeps the options menu off the card', () => {
    render(<AppFeedbackProvider><TrailCard {...baseTrail} onEdit={vi.fn()} /></AppFeedbackProvider>);
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
  });

  it('uses the heart to save a trail and reflects the saved state', () => {
    const onToggleSaved = vi.fn();
    const { rerender } = render(
      <AppFeedbackProvider><TrailCard {...baseTrail} onToggleSaved={onToggleSaved} /></AppFeedbackProvider>
    );
    const save = screen.getByRole('button', { name: 'Save trail' });
    expect(save).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(save);
    expect(onToggleSaved).toHaveBeenCalledTimes(1);
    rerender(
      <AppFeedbackProvider><TrailCard {...baseTrail} onToggleSaved={onToggleSaved} isSaved /></AppFeedbackProvider>
    );
    expect(screen.getByRole('button', { name: 'Remove from saved trails' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders trail details and safety labels', () => {
    render(<AppFeedbackProvider><TrailCard {...baseTrail} /></AppFeedbackProvider>);

    expect(screen.getByText('Forest Loop')).toBeInTheDocument();
    expect(screen.getByText('Kathmandu')).toBeInTheDocument();
    expect(screen.getByText(/12.3 km/i)).toBeInTheDocument();
    expect(screen.getByText(/moderate/i)).toBeInTheDocument();
  });

  it('triggers onClick when card is clicked', () => {
    const onBeforeNavigate = vi.fn();
    render(
      <AppFeedbackProvider>
        <TrailCard
          {...baseTrail}
          detailsHref={`/trails/${baseTrail.id}`}
          onBeforeNavigate={onBeforeNavigate}
        />
      </AppFeedbackProvider>
    );

    fireEvent.click(
      screen.getByRole('link', { name: /view details for forest loop/i })
    );

    expect(onBeforeNavigate).toHaveBeenCalledTimes(1);
  });
});
