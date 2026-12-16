const key = "escoapesca:pending-email";

export function readPendingEmail() {
  try { return sessionStorage.getItem(key) ?? ""; }
  catch { return ""; }
}

export function setPendingEmail(email: string | null) {
  try {
    if (email) sessionStorage.setItem(key, email);
    else sessionStorage.removeItem(key);
  } catch {
    // Registration can still pass the address via router state.
  }
}
