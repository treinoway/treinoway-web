export const UI_VERSIONS = { CLASSIC: 'classic', NEXT: 'next' };

export const UI_VERSION_STORAGE_KEY = 'treinoway:uiVersion';

// Returns the look stored in this browser; anything missing, unknown or unreadable is classic.
export const readUiVersion = () => {
  try {
    return localStorage.getItem(UI_VERSION_STORAGE_KEY) === UI_VERSIONS.NEXT ? UI_VERSIONS.NEXT : UI_VERSIONS.CLASSIC;
  } catch {
    return UI_VERSIONS.CLASSIC;
  }
};

// Stores the chosen look in this browser; a blocked storage is ignored.
export const writeUiVersion = (version) => {
  try {
    localStorage.setItem(UI_VERSION_STORAGE_KEY, version);
  } catch {
    // why: with the storage blocked the choice still holds for the session, through the context and the attribute.
  }
};

// Sets data-ui="next" on the document for next and removes the attribute for anything else.
export const applyUiVersion = (version) => {
  const root = document.documentElement;
  if (version === UI_VERSIONS.NEXT) root.dataset.ui = UI_VERSIONS.NEXT;
  else delete root.dataset.ui;
};
