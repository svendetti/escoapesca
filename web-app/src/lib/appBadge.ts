// On Android the launcher derives its dot from active system notifications.
// On iOS and desktop the installed app can also display an explicit count.
export async function syncAppBadge(unread: number) {
  if (typeof navigator === "undefined") return;
  try {
    if (unread > 0) await navigator.setAppBadge?.(unread);
    else await navigator.clearAppBadge?.();
  } catch {
    // Permission or platform limitations must never hide the in-app count.
  }
  if (unread !== 0) return;
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const notifications = await registration?.getNotifications?.();
    for (const notification of notifications ?? []) {
      if (notification.tag.startsWith("escoapesca-")) notification.close();
    }
  } catch {
    // The browser may not allow the site to enumerate notifications.
  }
}
