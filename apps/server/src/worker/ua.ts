import Bowser from 'bowser';

const major = (version: string | undefined) => version?.split('.')[0] || null;

export const parseUserAgent = (ua: string) => {
  const { browser, os, platform } = Bowser.parse(ua);
  return {
    browser: browser.name ?? null,
    browser_version: major(browser.version),
    os: os.name ?? null,
    os_version: os.versionName || major(os.version),
    device: platform.type ?? null,
  };
};
