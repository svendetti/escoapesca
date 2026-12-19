export function formatReleaseLabel(version: string) {
  return `Beta Lazio v${version}`;
}

export const APP_RELEASE_LABEL = formatReleaseLabel(__APP_VERSION__);
