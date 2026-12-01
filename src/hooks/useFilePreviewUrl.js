import { useCallback, useEffect, useState } from 'react';

// Object URL previewing a local file; the previous URL is revoked when it changes and on unmount.
const useFilePreviewUrl = () => {
  const [url, setUrl] = useState(null);

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const setFile = useCallback((file) => setUrl(file ? URL.createObjectURL(file) : null), []);

  return [url, setFile];
};

export default useFilePreviewUrl;
