import { localized, t } from '../i18n';

const named = (text: string, name: string): string => text.replace('{name}', () => name);

/** Your mesh (screens/machine-form/MeshPage.tsx): its computers, and a change asked for from the phone. */
export const MeshCopy = localized({
  title: 'Your mesh',
  rowComputers: (count: number) =>
    count === 1 ? t('1 computer') : t('{count} computers').replace('{count}', () => String(count)),
  rowWaiting: 'A change waits for your approval',
  access: 'Agent access',
  accessFor: (name: string) => named(t('Agent access for {name}'), name),
  how: 'Agents work between two computers only while Agent access is on for both. After you change something here, approve it in Ghostex on one of your computers.',
  thisComputer: (state: string) => t('This computer · {state}').replace('{state}', () => state),
  online: 'Online',
  offline: 'Offline',
  offByItself: 'It turned its own Agent access off. Turn it on there.',
  waitingOn: 'Turn on Agent access: waits for your approval in Ghostex on a computer',
  waitingOff: 'Turn off Agent access: waits for your approval in Ghostex on a computer',
  waitingAdd: 'Add to your mesh: waits for your approval in Ghostex on a computer',
  waitingRemove: 'Remove from your mesh: waits for your approval in Ghostex on a computer',
  cancel: 'Cancel',
  cancelFor: (name: string) => named(t('Cancel the change for {name}'), name),
  notInMesh: 'Not in your mesh',
  add: 'Add',
  addFor: (name: string) => named(t('Add {name} to your mesh'), name),
  removeSome: 'Remove a computer',
  remove: 'Remove',
  removeFor: (name: string) => named(t('Remove {name} from your mesh'), name),
  removeAtComputer: 'Remove this one in Ghostex on a computer: Settings › Devices.',
  done: 'Done',
  hide: 'Hide',
  tryAgain: 'Try again',
  unreachable: "Couldn't read your mesh",
  unreachableDetail: 'Check that this computer is on, then try again.',
  noMesh: 'No mesh yet',
  noMeshDetail: 'Add your computers to a mesh in Ghostex on a computer first.',
  notAsked: 'Your change was not sent',
  notCancelled: "Couldn't cancel it",
  approved: 'Change approved',
  accessOn: (name: string) => named(t('Agent access is on for {name}.'), name),
  accessOff: (name: string) => named(t('Agent access is off for {name}.'), name),
  added: (name: string) => named(t('{name} is in your mesh now.'), name),
  removed: (name: string) => named(t('{name} is no longer in your mesh.'), name),
  declined: 'Change declined',
  nothingChanged: (name: string) => named(t('Nothing was changed for {name}.'), name),
  expired: 'Nobody approved it in time',
  expiredDetail: (name: string) =>
    named(t('Nothing was changed for {name}. Ask again when you are at a computer.'), name),
  changed: 'Your mesh changed first',
  changedDetail: (name: string) => named(t('Nothing was changed for {name}. Check the list and ask again.'), name),
} as const);

/**
 * What the computer answers when it doesn't take a change, word for word (gxserver's
 * `connected_computers/mesh/requests.rs`), so the phone can show it in its language. Anything else is not shown.
 */
const REFUSALS = {
  phonesOnly: 'Only a paired phone can ask for this.',
  update: 'Update Ghostex on this computer to use this.',
  noMesh: 'Add your computers to a mesh in Ghostex on a computer first.',
  changed: 'Your mesh just changed. Check it and ask again.',
  onAComputer: 'Do this in Ghostex on a computer: Settings › Devices.',
  oneAtATime: 'Another change still waits for your approval. Cancel it, or answer it on a computer.',
  tooMany: 'You asked for many changes in a short time. Try again in a few minutes.',
} as const;

/** `message` in the phone's language when the computer's words are known, else that it may be out of reach. */
export function meshRefusal(message: string): string {
  const known: readonly string[] = Object.values(REFUSALS);
  return known.includes(message) ? t(message) : MeshCopy.unreachableDetail;
}
