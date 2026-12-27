/** What the page shows once all twenty are earned: the picture, Post on X and, while it is on, the free call. */

import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { AchievementsCopy as Copy } from '../copy/achievements';
import type { MachineConnectionTarget } from '../machines/credentials';
import { useAppearance, type Appearance } from '../theme/useAppearance';
import { readFullSetPicture } from './client';

/** SEE-ALSO: apps/desktop/src/app/native_achievements/full_set.rs in the Ghostex repo, which posts the same. */
const POST =
  'https://x.com/intent/post?text=' +
  encodeURIComponent(
    'I earned all 20 badges in Ghostex, the free, open source workspace for coding agents. @maddada',
  ) +
  '&url=' +
  encodeURIComponent('https://ghostex.dev');

export default function FullSet({ machine, offer }: { machine: MachineConnectionTarget; offer: boolean }) {
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const [picture, setPicture] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void readFullSetPicture(machine).then((png) => live && setPicture(png));
    return () => {
      live = false;
    };
  }, [machine]);

  const copy = async (): Promise<boolean> => {
    if (picture === null) return false;
    try {
      await Clipboard.setImageAsync(picture);
      return true;
    } catch {
      return false;
    }
  };
  const post = async () => {
    // X takes no picture from a link, so it goes along on the clipboard.
    setCopied((await copy()) ? Copy.copiedForPost : null);
    void Linking.openURL(POST).catch(() => undefined);
  };

  return (
    <View style={styles.card}>
      <View style={styles.picture}>
        {picture === null ? null : (
          <Image
            source={{ uri: `data:image/png;base64,${picture}` }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
        )}
      </View>
      <Text style={styles.title}>{Copy.fullTitle}</Text>
      <Text style={styles.words}>{offer ? Copy.fullOffer : Copy.fullPlain}</Text>
      {offer ? <Text style={styles.small}>{Copy.limited}</Text> : null}
      <View style={styles.buttons}>
        <Pressable
          accessibilityRole="button"
          disabled={picture === null}
          onPress={() => void post()}
          style={({ pressed }) => [
            styles.button,
            styles.primary,
            (pressed || picture === null) && styles.dimmed,
          ]}
        >
          <Text style={[styles.label, styles.primaryLabel]}>{Copy.post}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={picture === null}
          onPress={() => void copy().then((done) => setCopied(done ? Copy.copied : null))}
          style={({ pressed }) => [styles.button, (pressed || picture === null) && styles.dimmed]}
        >
          <Text style={styles.label}>{Copy.copyPicture}</Text>
        </Pressable>
      </View>
      {copied === null ? null : (
        <Text style={styles.small} accessibilityLiveRegion="polite">
          {copied}
        </Text>
      )}
    </View>
  );
}

const createStyles = (appearance: Appearance) =>
  StyleSheet.create({
    card: {
      gap: 10,
      padding: 14,
      borderRadius: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: appearance.border,
      backgroundColor: appearance.panel,
    },
    picture: {
      width: '100%',
      aspectRatio: 1200 / 630,
      borderRadius: 10,
      overflow: 'hidden',
      backgroundColor: appearance.border,
    },
    title: { color: appearance.foreground, fontSize: 18, fontWeight: '600' },
    words: { color: appearance.foreground, fontSize: 15, lineHeight: 21 },
    small: { color: appearance.muted, fontSize: 13 },
    buttons: { flexDirection: 'row', gap: 8 },
    button: {
      flex: 1,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      backgroundColor: appearance.neutralFill,
    },
    primary: { backgroundColor: appearance.mainButton },
    dimmed: { opacity: 0.5 },
    label: { color: appearance.foreground, fontSize: 15, fontWeight: '600' },
    primaryLabel: { color: appearance.mainButtonText },
  });
