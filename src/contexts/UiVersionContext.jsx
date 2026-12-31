import { createContext, useContext, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { UI_VERSIONS, applyUiVersion, readUiVersion, writeUiVersion } from '../utils/uiVersion';

const CLASSIC_WITHOUT_PROVIDER = {
  uiVersion: UI_VERSIONS.CLASSIC,
  isNext: false,
  setUiVersion: () => {},
  toggleUiVersion: () => {},
};

const UiVersionContext = createContext(CLASSIC_WITHOUT_PROVIDER);

// Returns the UI version and its setters; classic with no-op setters outside the provider.
export const useUiVersion = () => useContext(UiVersionContext);

// Holds the chosen UI version, keeping state, storage and the document attribute together.
export const UiVersionProvider = ({ children }) => {
  const [uiVersion, setVersion] = useState(readUiVersion);

  const value = useMemo(() => {
    const isNext = uiVersion === UI_VERSIONS.NEXT;
    const setUiVersion = (version) => {
      writeUiVersion(version);
      applyUiVersion(version);
      setVersion(version);
    };
    const toggleUiVersion = () => setUiVersion(isNext ? UI_VERSIONS.CLASSIC : UI_VERSIONS.NEXT);
    return { uiVersion, isNext, setUiVersion, toggleUiVersion };
  }, [uiVersion]);

  return <UiVersionContext.Provider value={value}>{children}</UiVersionContext.Provider>;
};

UiVersionProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
