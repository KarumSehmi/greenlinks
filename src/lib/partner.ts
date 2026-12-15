/** YouOnIt partnership details, shown in the footer, results screen and free play. */
export const partner = {
  name: 'YouOnIt',
  logo: '/partners/youonit.png',
  tagline: 'Better than FPL.',
  pitch: 'Take on your mates and compete across the whole season.',
  appStore: 'https://apps.apple.com/gb/app/youonit/id6757340269',
  googlePlay: 'https://play.google.com/store/apps/details?id=com.karum.youonit',
};

/** The right store for this visitor: App Store on iPhone, iPad and Mac, Google Play everywhere else. */
export function storeLink(): string {
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod|Macintosh/.test(ua);
  return apple ? partner.appStore : partner.googlePlay;
}
