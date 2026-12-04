import type { SportType } from '@/types';

export const SPORT_OPTIONS: Array<{ value: SportType; label: string }> = [
  { value: 'mtb', label: 'Mountain Biking Trails' },
  { value: 'downhill_mtb', label: 'Downhill MTB Trails' },
  { value: 'enduro_mtb', label: 'Enduro MTB Trails' },
  { value: 'devotion_trail_rides', label: 'Devotion Trail Rides (Temple Loop)' },
  { value: 'hiking', label: 'Hiking' },
  { value: 'trail_running', label: 'Trail Running' },
  { value: 'local_tour', label: 'Local Tours' },
  { value: 'road_cycling', label: 'Road Cycling' },
  { value: 'xc_trails', label: 'XC Trails' },
  { value: 'gravel_rides', label: 'Gravel Rides' },
  { value: 'dirt_bike_riding', label: 'Dirt Bike Riding' },
  { value: 'training', label: 'Training & Coaching' },
];

export const TRAIL_SPORTS: Array<{ value: SportType; label: string }> = [
  { value: 'mtb', label: 'Mountain Biking Trails' },
  { value: 'downhill_mtb', label: 'Downhill MTB Trails' },
  { value: 'enduro_mtb', label: 'Enduro MTB Trails' },
  { value: 'hiking', label: 'Hiking' },
  { value: 'trail_running', label: 'Trail Running' },
  { value: 'devotion_trail_rides', label: 'Devotion Trail Rides (Temple Loop)' },
  // { value: 'local_tour', label: 'Local Tours' },
  { value: 'road_cycling', label: 'Road Cycling' },
  { value: 'xc_trails', label: 'XC Trails' },
  { value: 'gravel_rides', label: 'Gravel Rides' },
  { value: 'dirt_bike_riding', label: 'Dirt Bike Riding' },
];

export const DEFAULT_TRAIL_SPORT: SportType = 'mtb';

const LABEL_MAP = new Map(SPORT_OPTIONS.map((item) => [item.value, item.label]));

export function getSportLabel(value: string | null | undefined) {
  if (!value) return '';
  // Backwards compatibility: older records might still use the old code.
  if (value === 'devotion_trail') {
    return LABEL_MAP.get('devotion_trail_rides') || 'Devotion Trail Rides (Temple Loop)';
  }
  return LABEL_MAP.get(value as SportType) || value;
}
