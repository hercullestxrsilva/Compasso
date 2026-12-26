/** Folders of the computer chosen by the student (File System Access: Chrome and Edge on computers). */
type Mode = 'read' | 'readwrite';
type Permissioned = FileSystemDirectoryHandle & {
  queryPermission?: (d: { mode: Mode }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: Mode }) => Promise<PermissionState>;
};
interface PickerOptions {
  /** The browser remembers the last place visited for each id. */
  id: string;
  mode: Mode;
  startIn?: string;
}
type PickerWindow = Window & {
  showDirectoryPicker?: (o: PickerOptions) => Promise<FileSystemDirectoryHandle>;
};

export const hasFolderPicker = () =>
  typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function';

/** Asks for a folder; null when the student cancels. Call it straight from a click. */
export async function pickFolder(options: PickerOptions): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await (window as PickerWindow).showDirectoryPicker!(options);
  } catch (error) {
    if ((error as { name?: string })?.name === 'AbortError') return null;
    throw error;
  }
}

/** Browsers ask again after a restart: call it from the click that uses a remembered folder. */
export async function folderAllowed(handle: FileSystemDirectoryHandle, mode: Mode) {
  const h = handle as Permissioned;
  if (!h.queryPermission || !h.requestPermission) return true;
  if ((await h.queryPermission({ mode })) === 'granted') return true;
  return (await h.requestPermission({ mode })) === 'granted';
}
