/**
 * Notifications: the computer's notification list as a screen, opened from the bell on the Sessions screen, drawn as
 * the desktop's Notifications panel (`notifications/AttentionList.tsx`). Its actions (Mark all read, Clear all) are icon buttons in the list's own header row, as on the desktop, so the screen's header holds only its title, and Clear all goes back out of the screen; the
 * "…" that held Clear Done went with the Done section (CDXC:Notifications 2026-11-12 in `notifications/feedPanel.ts`).
 * A card opens its session as a notification does (`ghostex://session`, a session with a question at its question
 * card).
 */

import { useCallback, useLayoutEffect } from 'react';

import { useHeaderHeight } from '@react-navigation/elements';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { sessionDeepLink } from '../app/deepLinkHandler';
import { openDeepLink } from '../app/deepLinks';
import { NotificationsCopy } from '../copy';
import type { RootStackParamList } from '../navigation/types';
import AttentionList, { type OpenSessionTarget } from '../notifications/AttentionList';
import { refreshAttentionFeeds } from '../notifications/feedStore';
import { ScreenArtBackdrop, useHasScreenArtBackdrop } from '../theme/ScreenArtBackdrop';
import { useAppearanceIsLight } from '../theme/useAppearance';
import { useAppearanceHeader } from './settings/useAppearanceHeader';

type Props = NativeStackScreenProps<RootStackParamList, 'AttentionList'>;

/**
 * CDXC:Notifications 2026-12-06 WHY: opened from the Sessions screen's bell, this screen paints the Sessions screen's
 * backdrop (the theme colour under `ScreenArtBackdrop`, area `sidebar`) from its top edge, with the header floating
 * transparent over it and a list that paints nothing; on the bare theme colour alone it read as a screen with no
 * background (user report: "notification on mobile doesn't have bg").
 */
export default function AttentionListScreen({ navigation }: Props) {
  const light = useAppearanceIsLight();
  const overArt = useHasScreenArtBackdrop(light);
  const appearance = useAppearanceHeader({ overArt });
  const headerHeight = useHeaderHeight();

  // The list is read again whenever it comes into view, so it is current on arrival.
  useFocusEffect(
    useCallback(() => {
      void refreshAttentionFeeds();
    }, []),
  );

  const openSession = useCallback((target: OpenSessionTarget) => {
    openDeepLink(
      sessionDeepLink({
        machineId: target.machineId,
        sessionId: target.sessionId,
        ...(target.question ? { view: 'question' as const } : {}),
      }),
    );
  }, []);

  // Clear all leaves the screen right away (CDXC:Notifications 2026-11-29 in `notifications/AttentionList.tsx`).
  const leave = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: NotificationsCopy.title });
  }, [navigation]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: appearance.background }]} edges={['bottom']}>
      <ScreenArtBackdrop baseColor={appearance.background} area="sidebar" lightOverride={appearance.light} />
      <View style={[styles.container, overArt ? { paddingTop: headerHeight } : null]}>
        <AttentionList onOpenSession={openSession} onCleared={leave} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
});
