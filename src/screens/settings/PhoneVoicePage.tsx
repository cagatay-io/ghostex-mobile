/**
 * Settings › Voice on this phone: dictation on the phone itself, its microphone, and the waiting music in calls. The
 * computer's dictation and voice agent are Settings › Voice (VoicePage.tsx).
 */

import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { RootStackParamList } from '../../navigation/types';
import { useAppUpdateStore } from '../../updates/appUpdateStore';
import { downloadLiveWordsLanguage, liveWordsMissingLanguage } from '../../voice/dictation';
import {
  loadPhoneDictation,
  phoneRecognizerAvailable,
  phoneRecognizesOffline,
  setPhoneDictation,
  usePhoneDictationStore,
} from '../../voice/phoneDictation';
import {
  changeWaitingMusic,
  loadWaitingMusic,
  previewWaitingMusic,
  stopWaitingMusicPreview,
  useWaitingMusicStore,
  waitingMusicSupported,
  WAITING_MUSIC_PIECES,
  type WaitingMusicDownloadState,
  WAITING_MUSIC_VOLUME_MAX,
  WAITING_MUSIC_VOLUME_MIN,
  type WaitingMusicPiece,
} from '../../voice/waitingMusic';
import { SETTINGS_PAGE_ORDER } from './pages';
import { SettingsSection } from './SectionBoundary';
import {
  LinkRow,
  NoticeCard,
  SectionHeader,
  SettingsGroup,
  SettingsScreenLayout,
  SettingsSlider,
  ToggleRow,
  useRowStyle,
  useSettingsStyles,
} from './SettingsControls';
import { SettingsSearchAnchor } from './search/SettingsSearchAnchor';

export default function PhoneVoicePage() {
  return (
    <SettingsScreenLayout>
      <PhoneSection />
      <WaitingMusicSection />
    </SettingsScreenLayout>
  );
}

/**
 * The voice agent's waiting music in calls on this phone (`voice/waitingMusic.ts`): the switch, its own volume and the
 * piece, each with a short preview. Saved on this phone, so it shows without a computer too.
 */
function WaitingMusicSection() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const settings = useWaitingMusicStore((state) => state.settings);
  const loaded = useWaitingMusicStore((state) => state.loaded);
  const previewing = useWaitingMusicStore((state) => state.previewing);
  const downloads = useWaitingMusicStore((state) => state.downloads);
  const supported = waitingMusicSupported();

  useEffect(() => {
    void loadWaitingMusic();
  }, []);
  // A preview stops when the page is left, covered by another page, or closed.
  useFocusEffect(useCallback(() => stopWaitingMusicPreview, []));

  return (
    <SettingsSection name="settings:phoneVoice:waiting-music">
      <SectionHeader title="Calls on this phone" />
      {!supported ? (
        <NoticeCard
          icon="download"
          title="Update the app for waiting music"
          detail="This phone's Ghostex app is too old to play waiting music in calls."
          // Only builds that update themselves have Settings › Updates (an App Store build updates from the store).
          action={
            SETTINGS_PAGE_ORDER.includes('updates')
              ? {
                  label: 'Check for app updates',
                  onPress: () => {
                    void useAppUpdateStore.getState().checkForUpdates();
                    navigation.navigate('SettingsPage', { page: 'updates' });
                  },
                }
              : null
          }
        />
      ) : !loaded ? null : (
        <>
          <SettingsGroup>
            <ToggleRow
              label="Waiting music"
              help="Plays quietly in a call while the agent thinks or runs a tool for longer than 1.5 seconds. It fades out when the agent speaks or you talk."
              value={settings.enabled}
              onValueChange={(enabled) => void changeWaitingMusic({ enabled })}
            />
            {/* Shown while the music is off too: the volume and piece can be set, and previewed, before turning it on. */}
            <SettingsSlider
              label="Waiting music volume"
              help="A share of the call's volume. The agent's voice stays as it is."
              minimumValue={WAITING_MUSIC_VOLUME_MIN}
              maximumValue={WAITING_MUSIC_VOLUME_MAX}
              // Stepless; 5 % is only how far a VoiceOver or TalkBack swipe moves it.
              step={5}
              continuous
              value={settings.volumePercent}
              valueLabel={`${Math.round(settings.volumePercent)}%`}
              onValueChange={(volumePercent) => void changeWaitingMusic({ volumePercent })}
            />
          </SettingsGroup>
          <SectionHeader
            title="Music"
            help="The pieces are from OpenGameArt, given to the public domain by their authors (CC0)."
          />
          <SettingsGroup>
            {WAITING_MUSIC_PIECES.map((piece) => (
              <MusicPieceRow
                key={piece.id}
                piece={piece}
                selected={settings.piece === piece.id}
                previewing={previewing === piece.id}
                download={downloads[piece.id]}
              />
            ))}
          </SettingsGroup>
        </>
      )}
    </SettingsSection>
  );
}

/**
 * One piece: a tap picks it; Preview plays a few seconds of it (Stop ends that early). A piece not built into the app
 * says on its second line how far its download is, or that it failed (`voice/waitingMusic.ts`, Q5945).
 */
function MusicPieceRow({
  piece,
  selected,
  previewing,
  download,
}: {
  piece: WaitingMusicPiece;
  selected: boolean;
  previewing: boolean;
  download: WaitingMusicDownloadState | undefined;
}) {
  const styles = useSettingsStyles();
  const row = useRowStyle();
  const detail =
    download?.kind === 'downloading'
      ? `Downloading, ${Math.round(download.fraction * 100)}%`
      : download?.kind === 'failed'
        ? 'Could not download. It tries again the next time it plays.'
        : piece.author;
  return (
    <SettingsSearchAnchor label={piece.title}>
      <View style={row}>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ selected }}
          accessibilityLabel={`${piece.title}, by ${piece.author}`}
          style={local.pieceChoice}
          onPress={() => void changeWaitingMusic({ piece: piece.id })}
        >
          <View style={styles.rowText}>
            <Text style={styles.cardLabel}>{piece.title}</Text>
            <Text style={styles.linkDescription}>{detail}</Text>
          </View>
          <View style={[styles.radioOuter, selected && styles.radioOuterSelected]}>
            {selected && <View style={styles.radioInner} />}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={previewing ? `Stop the preview of ${piece.title}` : `Preview ${piece.title}`}
          hitSlop={6}
          style={({ pressed }) => [styles.stepperButton, local.previewButton, pressed && styles.rowPressed]}
          onPress={() => (previewing ? stopWaitingMusicPreview() : void previewWaitingMusic(piece.id))}
        >
          <Text style={styles.segmentText}>{previewing ? 'Stop' : 'Preview'}</Text>
        </Pressable>
      </View>
    </SettingsSearchAnchor>
  );
}

/**
 * The phone's own settings: Dictate on this phone (`voice/phoneDictation.ts`) and the microphone.
 *
 * CDXC:Dictate 2026-12-03 DECISION: User (Q5444): "Build same one they have but not enabled unless user enables it";
 * the page the user answered (Q5832) put it here: a "Dictate on this phone" switch, off by default, in Settings › Voice
 * › This phone, saying it is faster but less accurate than the computer.
 */
function PhoneSection() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const onPhone = usePhoneDictationStore((state) => state.enabled);
  useEffect(() => {
    void loadPhoneDictation();
  }, []);
  const recognizer = phoneRecognizerAvailable();

  // Android says whether it is allowed without asking; an iPhone would ask, so it is not read there.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO).then(setAllowed, () => setAllowed(null));
  }, []);

  // Read again when the app is back in front: the download's page is Android's own.
  const [missingLanguage, setMissingLanguage] = useState<string | null>(null);
  useEffect(() => {
    const read = () => void liveWordsMissingLanguage().then(setMissingLanguage);
    read();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') read();
    });
    return () => subscription.remove();
  }, []);

  const phone = Platform.OS === 'ios' ? 'iPhone' : 'phone';
  return (
    <SettingsSection name="settings:phoneVoice:phone">
      <SettingsGroup>
        {recognizer || onPhone ? (
          <ToggleRow
            label="Dictate on this phone"
            help={[
              `This phone turns what you dictate into text. That is faster but less accurate than Hex or Superwhisper on your computer.${phoneRecognizesOffline() ? ' It works offline.' : ''}`,
              "While it is off, the phone records and the chat's computer writes the text.",
            ]}
            value={onPhone}
            onValueChange={(enabled) => void setPhoneDictation(enabled)}
          />
        ) : null}
        {missingLanguage !== null && !onPhone ? (
          <LinkRow
            title="Show words while you talk"
            description={`Needs a language download first (${missingLanguage})`}
            help="Shows your words as you say them. The phone downloads the language once; your computer still writes the final text."
            onPress={() => void downloadLiveWordsLanguage()}
          />
        ) : null}
        <LinkRow
          title="Microphone"
          help={`Dictation uses the ${phone}'s microphone, or a headset while one is connected. Allow or block it in the phone's own settings, which this opens.`}
          value={allowed === null ? undefined : allowed ? 'Allowed' : 'Not allowed'}
          external
          onPress={() => void Linking.openSettings().catch(() => undefined)}
        />
      </SettingsGroup>
    </SettingsSection>
  );
}

const local = StyleSheet.create({
  pieceChoice: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  previewButton: { width: 'auto', minWidth: 76, paddingHorizontal: 12 },
});
