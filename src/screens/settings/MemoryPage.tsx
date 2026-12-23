import { useSettingsComputer } from '../../settings/settingsComputer';
import { MemoryGuardRows } from './MemoryGuardRows';
import { NoComputerCard } from './NoComputerCard';
import { SettingsScreenLayout } from './SettingsControls';

/** Settings › Memory: the memory guard of the computer picked at the top. */
export default function MemoryPage() {
  const { machine } = useSettingsComputer();
  return (
    <SettingsScreenLayout>
      {machine === null ? (
        <NoComputerCard detail="Ghostex watches your computer's memory. Add one to change how." />
      ) : (
        <MemoryGuardRows />
      )}
    </SettingsScreenLayout>
  );
}
