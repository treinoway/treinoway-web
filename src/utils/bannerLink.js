const INTERNAL_LINK = /^\/(?!\/)[^\s\\]*$/;
const EXTERNAL_LINK = /^https:\/\/[^\s\\/]+[^\s\\]*$/;

/** Kind of a banner link, mirroring the service rule: 'internal' (`/path`), 'external' (`https://…`) or null. */
const getBannerLinkKind = (url) => {
  if (!url) return null;
  if (INTERNAL_LINK.test(url)) return 'internal';
  if (EXTERNAL_LINK.test(url)) return 'external';
  return null;
};

export default getBannerLinkKind;
