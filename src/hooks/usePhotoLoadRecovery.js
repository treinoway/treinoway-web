import { useCallback, useEffect, useRef, useState } from 'react';

// Recovery of photos whose signed URL expired: the first load error runs `refresh` once; a URL that errored counts as failed only after that refresh ended
const usePhotoLoadRecovery = (refresh) => {
  const [erroredUrls, setErroredUrls] = useState(() => new Set());
  const [refreshed, setRefreshed] = useState(false);
  const requestedRef = useRef(false);
  const refreshRef = useRef(refresh);

  useEffect(() => {
    refreshRef.current = refresh;
  });

  const report = useCallback(async (url) => {
    setErroredUrls((current) => new Set(current).add(url));
    if (requestedRef.current) return;
    requestedRef.current = true;
    try {
      await refreshRef.current();
    } catch {
      // why: callers discard this promise, so a refresh that fails must not surface as an unhandled rejection; the frames end marked failed below
    }
    setRefreshed(true);
  }, []);

  // why: until the refresh ends the photos keep their place, so the frames do not flash the failure before the new URLs arrive
  const hasFailed = (url) => refreshed && erroredUrls.has(url);

  return { report, hasFailed };
};

export default usePhotoLoadRecovery;
