export const inventoryTokenKey = "inventorySessionToken";

const authStorageKeys = ["isAuthenticated", "userRole", "currentUser", "inventoryOnly", inventoryTokenKey];

export function inventoryFetch(input: string, init: RequestInit = {}) {
  const token = localStorage.getItem(inventoryTokenKey);
  const headers: Record<string, string> = {
    ...((init.headers as Record<string, string>) ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(input, { ...init, credentials: "same-origin", headers });
}

export const inventoryWelcomeShownKey = "inventoryWelcomeShown";

export function clearInventorySession() {
  authStorageKeys.forEach((key) => localStorage.removeItem(key));
  sessionStorage.removeItem(inventoryWelcomeShownKey);
}

export function redirectIfInventorySessionMissing(response: Response) {
  if (response.status !== 401) return false;
  clearInventorySession();
  window.location.assign("/login");
  return true;
}
