import { useSettingsComputer } from '../../settings/settingsComputer';
import { AgentSessionModeRows } from './AgentSessionModeRows';
import { ClaudeCompactionRows } from './ClaudeCompactionRows';
import { NoComputerCard } from './NoComputerCard';
import { NoProjectFolderRows } from './NoProjectFolderRows';
import { SettingsSection } from './SectionBoundary';
import { SettingsScreenLayout } from './SettingsControls';

/** Settings › Agents: how agents run and compact their chats on the computer picked at the top. */
export default function AgentsPage() {
  const { machine } = useSettingsComputer();
  if (machine === null) {
    return (
      <SettingsScreenLayout>
        <NoComputerCard detail="Agents run on your computer. Add one to change how." />
      </SettingsScreenLayout>
    );
  }
  return (
    <SettingsScreenLayout>
      <SettingsSection name="settings:agents:session-mode">
        <AgentSessionModeRows />
      </SettingsSection>
      <SettingsSection name="settings:agents:claude-code">
        <ClaudeCompactionRows />
      </SettingsSection>
      <SettingsSection name="settings:agents:no-project">
        <NoProjectFolderRows />
      </SettingsSection>
    </SettingsScreenLayout>
  );
}
