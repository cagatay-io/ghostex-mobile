/**
 * Settings › Demo experience: what the sample machine is, and the way to remove it.
 */

import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useConfirmInPlace } from '../components/common/confirmInPlace';
import { SetupButton } from '../components/onboarding/SetupPrimitives';
import { useInventoryStore } from '../inventory/store';
import { useMachinesStore } from '../machines/store';
import type { RootStackParamList } from '../navigation/types';
import { useSpacesStore } from '../spaces/store';
import { useWorkspacesStore } from '../workspaces/store';
import { Caption, SettingsScreenLayout } from '../screens/settings/SettingsControls';
import { DemoCopy } from './copy';
import { DEMO_MACHINE_ID } from './identity';

export default function DemoSettingsPage() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const removeMachine = useMachinesStore((state) => state.removeMachine);
  // Remove asks "Are you sure?" on its own button first (components/common/confirmInPlace.ts).
  const confirm = useConfirmInPlace();

  const remove = async (): Promise<void> => {
    useInventoryStore.getState().clearMachine(DEMO_MACHINE_ID);
    useSpacesStore.getState().clearMachine(DEMO_MACHINE_ID);
    useWorkspacesStore.getState().clearMachine(DEMO_MACHINE_ID);
    await removeMachine(DEMO_MACHINE_ID);
    if (navigation.canGoBack()) navigation.goBack();
  };

  return (
    <SettingsScreenLayout intro={DemoCopy.settingsIntro}>
      <Caption>{DemoCopy.banner}</Caption>
      <SetupButton
        label={confirm.label('remove', DemoCopy.remove)}
        variant="secondary"
        onPress={() => confirm.press('remove', () => void remove())}
      />
    </SettingsScreenLayout>
  );
}
