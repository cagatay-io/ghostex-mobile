/**
 * Achievements: the badges earned by using Ghostex, the phone's copy of the desktop's page (apps/desktop/src/app/
 * native_achievements/ in the Ghostex repo). The Sessions list's ☰ menu opens it, for the computer that is chosen.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import FullSet from '../achievements/FullSet';
import { BADGES } from '../achievements/badges.generated';
import { badgeGroups, isFull, readBadges, type Badge, type BadgesAnswer } from '../achievements/client';
import BottomSheet from '../components/common/BottomSheet';
import { AchievementsCopy as Copy } from '../copy/achievements';
import { coreText } from '../i18n/coreText';
import { useMachinesStore } from '../machines/store';
import type { RootStackParamList } from '../navigation/types';
import { useAppearance, type Appearance } from '../theme/useAppearance';

type Props = NativeStackScreenProps<RootStackParamList, 'Achievements'>;

const isHidden = (badge: Badge): boolean => badge.secret && badge.earnedAt === null;

function BadgePicture({ badge, size }: { badge: Badge; size: number }) {
  const id = isHidden(badge) ? 'secret' : badge.id;
  const xml = BADGES[badge.earnedAt === null ? `${id}-locked` : id];
  // A badge newer than this phone's drawings keeps its place.
  return xml === undefined ? (
    <View style={{ width: size, height: size }} />
  ) : (
    <SvgXml xml={xml} width={size} height={size} />
  );
}

export default function AchievementsScreen({ route }: Props) {
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const insets = useSafeAreaInsets();
  const { machineId } = route.params;
  const machine = useMachinesStore((s) => s.machines.find((one) => one.id === machineId));
  const [answer, setAnswer] = useState<BadgesAnswer | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<Badge | null>(null);

  const load = useCallback(async () => {
    if (machine === undefined) return;
    const next = await readBadges(machine);
    // A failed refresh keeps the badges on the screen.
    setAnswer((current) => (next.kind === 'failed' && current?.kind === 'board' ? current : next));
  }, [machine]);
  useEffect(() => {
    void load();
  }, [load]);

  const board = answer?.kind === 'board' ? answer.board : null;
  const words =
    machine === undefined
      ? Copy.noComputer
      : answer?.kind === 'tooOld'
        ? Copy.tooOld
        : answer?.kind === 'failed'
          ? Copy.failed
          : null;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={appearance.muted}
            onRefresh={() => {
              setRefreshing(true);
              void load().finally(() => setRefreshing(false));
            }}
          />
        }
      >
        {words === null ? null : <Text style={styles.about}>{words}</Text>}
        {board === null || machine === undefined ? null : (
          <>
            <View style={styles.top}>
              <Text style={styles.count}>{Copy.count(board.earned, board.needed)}</Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.min(100, (board.earned / board.needed) * 100)}%` }]} />
              </View>
              <Text style={styles.about}>{Copy.about}</Text>
            </View>
            {isFull(board) ? <FullSet machine={machine} offer={board.offer} /> : null}
            {badgeGroups(board).map((group) => (
              <View key={group.name} style={styles.group}>
                <Text style={styles.heading}>{coreText(group.name)}</Text>
                <View style={styles.grid}>
                  {group.badges.map((badge) => (
                    <Pressable
                      key={badge.id}
                      accessibilityRole="button"
                      accessibilityLabel={isHidden(badge) ? Copy.secret : coreText(badge.name)}
                      onPress={() => setOpen(badge)}
                      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
                    >
                      <BadgePicture badge={badge} size={72} />
                      <Text style={[styles.name, badge.earnedAt === null && styles.lockedName]} numberOfLines={2}>
                        {isHidden(badge) ? Copy.secret : coreText(badge.name)}
                      </Text>
                      {badge.earnedAt === null && badge.needed > 1 ? (
                        <Text style={styles.progress}>{Copy.count(badge.progress, badge.needed)}</Text>
                      ) : null}
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
            {isFull(board) ? null : <Text style={styles.about}>{Copy.extrasLater}</Text>}
          </>
        )}
      </ScrollView>
      <BottomSheet visible={open !== null} onClose={() => setOpen(null)}>
        {open === null ? null : (
          <View style={styles.sheet}>
            <BadgePicture badge={open} size={148} />
            <Text style={styles.sheetName}>{isHidden(open) ? Copy.secret : coreText(open.name)}</Text>
            <Text style={styles.sheetHow}>{isHidden(open) ? Copy.secretHow : coreText(open.how)}</Text>
            <Text style={styles.about}>
              {open.earnedAt !== null
                ? Copy.earnedOn(
                    new Date(open.earnedAt).toLocaleDateString(undefined, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    }),
                  )
                : open.needed > 1
                  ? Copy.count(open.progress, open.needed)
                  : Copy.notYet}
            </Text>
          </View>
        )}
      </BottomSheet>
    </View>
  );
}

const createStyles = (appearance: Appearance) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: appearance.page },
    content: { padding: 16, gap: 24 },
    top: { gap: 8 },
    count: { color: appearance.foreground, fontSize: 17, fontWeight: '600' },
    track: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: appearance.border },
    fill: { height: 6, borderRadius: 3, backgroundColor: appearance.foreground },
    about: { color: appearance.muted, fontSize: 13, lineHeight: 18 },
    group: { gap: 8 },
    heading: { color: appearance.foreground, fontSize: 15, fontWeight: '600' },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    tile: {
      width: '33.33%',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 4,
      borderRadius: 12,
    },
    pressed: { opacity: 0.6 },
    // The tile's whole width: Android rounds a text's own width down and drops its last word.
    name: {
      alignSelf: 'stretch',
      color: appearance.foreground,
      fontSize: 13,
      lineHeight: 17,
      fontWeight: '500',
      textAlign: 'center',
    },
    lockedName: { color: appearance.muted },
    progress: { color: appearance.muted, fontSize: 12, marginTop: -4 },
    sheet: { alignItems: 'center', gap: 10, paddingTop: 8, paddingBottom: 16 },
    sheetName: { color: appearance.foreground, fontSize: 20, fontWeight: '600', marginTop: 6 },
    sheetHow: { color: appearance.foreground, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  });
