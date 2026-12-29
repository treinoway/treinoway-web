import { useEffect, useRef } from 'react';

// Calls `onRestore` when the browser shows the page again from the back/forward cache (`pageshow` with `persisted`), e.g. after the back button on a hosted payment page.
const usePageRestore = (onRestore) => {
  const onRestoreRef = useRef(onRestore);

  useEffect(() => {
    onRestoreRef.current = onRestore;
  });

  useEffect(() => {
    const handlePageShow = (event) => {
      if (event.persisted) onRestoreRef.current();
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);
};

export default usePageRestore;
