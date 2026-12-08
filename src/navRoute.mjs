// Pure helpers between the app's flat route ({ page, ...params }) and a history place ({ page, params }).

// These were Settings tabs; a link that still opens them as a tab goes to their own page.
export const MOVED_TABS = ['club', 'activity', 'automations'];

export function toRoute(page, params = {}) {
  if (page === 'settings' && MOVED_TABS.includes(params.tab)) {
    const { tab, ...rest } = params;
    return { page: tab, ...rest };
  }
  return { page, ...params };
}

export function routeToPlace(route) {
  const { page, ...params } = route;
  return { page, params };
}

export function placeToRoute(place) {
  return { page: place.page, ...(place.params || {}) };
}

// A history entry is usable while its page is still allowed for the current user (role change, feature off).
export const usableFor = (allowedPages) => (entry) => allowedPages.includes(entry.page);
