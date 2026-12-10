const authStorageKeys = ["isAuthenticated", "userRole", "currentUser"];

export function redirectIfInventorySessionMissing(response: Response) {
  if (response.status !== 401) return false;
  authStorageKeys.forEach((key) => localStorage.removeItem(key));
  window.location.assign("/login");
  return true;
}
