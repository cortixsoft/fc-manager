// A licensed feature the licence does not cover is listed in the club settings' licenceLocked (settings.get). The
// list is only given while licence checks are enforced; without it nothing is locked.
export const isFeatureLocked = (club, id) => !!club && Array.isArray(club.licenceLocked) && club.licenceLocked.includes(id);
