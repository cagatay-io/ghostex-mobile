/**
 * The Sessions screen's New session (its title row's button), reachable from views it does not draw: a pane's empty
 * agents list or session chooser offers New session with it. The Sessions screen is the stack's root, so it is mounted
 * whenever a pane shows; it registers its opener on mount and clears it on unmount.
 */

let opener: (() => void) | null = null;

/** Registers the Sessions screen's New session; the returned function unregisters it. */
export function setNewSessionOpener(next: () => void): () => void {
  opener = next;
  return () => {
    if (opener === next) opener = null;
  };
}

/** Whether a New session button outside the Sessions screen can work right now. */
export function canOpenNewSession(): boolean {
  return opener !== null;
}

/** Opens the Sessions screen's New session (the agent menu, or Add computer or Add project when there is none). */
export function openNewSession(): void {
  opener?.();
}
