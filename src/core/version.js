export const APP_VERSION = "7.1";

// Bump DATA_VERSION only when stored records change in a way an older app would misread
// without an IndexedDB version change. Older apps that see a higher value refuse to open the data.
export const DATA_VERSION = 1;
