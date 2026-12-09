import { CalendarClock } from 'lucide-react';
import { useClub } from './components/ui';
import { isFeatureLocked } from './licenceLock.mjs';

// Settings → Features: parts of the app an admin can switch off for the whole club (electron/service.js
// FEATURES). A feature is on unless the club setting feature_<id> is '0'. While the club settings are still
// loading, features count as off, so a switched-off part never flashes up at start.
export const FEATURES = [{ id: 'schedule', icon: CalendarClock, label: 'nav.schedule', hint: 'features.schedule.hint' }];

// A licensed feature that the club's licence does not cover counts as off too (electron/licence), and its switch is locked.
export const featureOn = (club, id) => !!club && !club.loading && club[`feature_${id}`] !== '0' && !isFeatureLocked(club, id);

export function useFeatures() {
  const club = useClub();
  return (id) => featureOn(club, id);
}

export function useFeatureLocked() {
  const club = useClub();
  return (id) => isFeatureLocked(club, id);
}
