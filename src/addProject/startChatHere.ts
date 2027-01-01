/**
 * "Start chat here" after Add project, on all three ways to add one: the message that the folder already is a project
 * offers it, and so does a short notice once a new one was added. It opens the agent menu on that project
 * (`openAgentMenuOn`).
 *
 * CDXC:Projects 2026-12-30 DECISION:
 * User (Q3576, discussion 3239), "Yes, in both places": when the project exists already, and after adding a new one.
 * Nothing starts before an agent is picked. The notice is the app's own toast, so nothing on the Sessions page moves.
 */

import { showAlert } from '../components/common/dialog/alert';
import { showToast } from '../components/common/toastStore';
import type { GhostexProject } from '../contract/mobileSummary';
import { AddProjectCopy } from '../copy';
import { useInventoryStore } from '../inventory/store';
import { openAgentMenuOn } from '../screens/sessions-screen/newSessionOpener';
import { duplicateProjectFor } from './submit';

/** The projects the phone knows on a computer, read before an add: `sayProjectAdded` tells a new one from them. */
export function projectIdsOn(machineId: string): ReadonlySet<string> {
  const projects = useInventoryStore.getState().inventoriesByMachineId[machineId]?.summary?.projects ?? [];
  return new Set(projects.map((project) => project.projectId));
}

/** "Project already exists". Not now, Back and a tap outside only close it. */
export function sayProjectExists(machineId: string, project: GhostexProject, path: string): void {
  showAlert(AddProjectCopy.duplicateTitle, AddProjectCopy.duplicateBody(project.name ?? project.path ?? path), [
    {
      text: AddProjectCopy.startChatHere,
      onPress: () => openAgentMenuOn({ machineId, projectId: project.projectId }),
    },
    { text: AddProjectCopy.notNow, style: 'cancel' },
  ]);
}

/**
 * After an add and the refresh that follows it. The computer names the project; an older one that doesn't is asked by
 * path. A path only the computer could read (`~/app`) can turn out to be a project the phone knew: then it says that.
 */
export function sayProjectAdded(
  machineId: string,
  added: { projectId: string | null; path: string },
  before: ReadonlySet<string>,
): void {
  const projects = useInventoryStore.getState().inventoriesByMachineId[machineId]?.summary?.projects ?? [];
  const project =
    projects.find((entry) => entry.projectId === added.projectId) ?? duplicateProjectFor(machineId, added.path);
  // The refresh failed or the list doesn't hold it: no button that could not open anything.
  if (project === null) return;
  if (before.has(project.projectId)) {
    sayProjectExists(machineId, project, added.path);
    return;
  }
  const { projectId } = project;
  showToast(project.name ?? project.path ?? added.path, {
    title: AddProjectCopy.addedTitle,
    action: { label: AddProjectCopy.startChatHere, onPress: () => openAgentMenuOn({ machineId, projectId }) },
  });
}
