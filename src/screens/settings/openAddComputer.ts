import { navigationRef } from '../../app/deepLinks';

/** A notice's "Add a computer": the connect steps, as the Sessions screen's Add a computer opens them. */
export function openAddComputer(): void {
  if (navigationRef.isReady()) navigationRef.navigate('ConnectChoose');
}
