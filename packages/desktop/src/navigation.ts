/** Whether a URL belongs to our own interface, and may be opened in the app window. */
export function isAppUrl(url: string, appOrigin: string): boolean {
  return URL.canParse(url) && new URL(url).origin === appOrigin;
}

/** Whether a URL may be handed over to the default browser. */
export function isExternalWebUrl(url: string): boolean {
  return URL.canParse(url) && ["http:", "https:"].includes(new URL(url).protocol);
}
