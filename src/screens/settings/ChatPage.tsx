import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import type { RootStackParamList } from '../../navigation/types';
import {
  CHAT_TEXT_SCALE_MAX,
  CHAT_TEXT_SCALE_MIN,
  CHAT_TEXT_SCALE_STEP,
  normalizeChatTextScale,
  READ_ALOUD_RATES,
  useSettingsStore,
  type MarkedHandoversStyle,
  type PreferredAgentInterface,
} from '../../settings/store';
import { setChatEnterSends, useChatEnterSends } from '../../settingsSync/chatEnterSends';
import { VOICE_SUPPORTED } from '../../voice/conversation';
import { readAloudVoices, useReadAloudOnAnywhere } from '../../voice/readAloud';
import { voiceLabel } from './ReadAloudVoicePage';
import { SettingsSection } from './SectionBoundary';
import {
  BoolChoiceRow,
  LinkRow,
  PickerRow,
  SectionHeader,
  SettingsGroup,
  SettingsScreenLayout,
  SettingToggle,
  StepperRow,
} from './SettingsControls';

/** Same option order as the desktop app's Default Agent View control. */
const PREFERRED_AGENT_INTERFACE_ROWS: { value: PreferredAgentInterface; label: string }[] = [
  { value: 'terminal', label: 'Terminal' },
  { value: 'chat', label: 'Chat' },
];

/** The desktop's Marked sections style options, in its order, plus Plain text (see `MarkedSections.tsx`). */
const MARKED_HANDOVERS_STYLE_ROWS: { value: MarkedHandoversStyle; label: string }[] = [
  { value: 'labels', label: 'Coloured labels' },
  { value: 'rule', label: 'Thin left rule' },
  { value: 'badge', label: 'Coloured badge' },
  { value: 'plain', label: 'Plain text' },
];

/**
 * Text size: how big the chat's messages and code are on this phone, in steps of 10% from 80% to 150%, like the
 * terminal's font size row (the user's decision is on `chat/native/transcript/chatText.ts`).
 */
function TextSizeSection() {
  const scale = useSettingsStore((state) => state.settings.chatTextScale);
  const setSetting = useSettingsStore((state) => state.setSetting);
  return (
    <SettingsSection name="settings:chat:text">
      <SettingsGroup>
        <StepperRow
          label="Text size"
          help="How big the chat's messages and code are on this phone. The phone's own text size applies on top."
          value={`${scale}%`}
          canDecrease={scale > CHAT_TEXT_SCALE_MIN}
          canIncrease={scale < CHAT_TEXT_SCALE_MAX}
          onStep={(delta) => setSetting('chatTextScale', normalizeChatTextScale(scale + delta * CHAT_TEXT_SCALE_STEP))}
        />
      </SettingsGroup>
    </SettingsSection>
  );
}

export default function ChatPage() {
  const preferredAgentInterface = useSettingsStore((state) => state.settings.preferredAgentInterface);
  const markedHandoversStyle = useSettingsStore((state) => state.settings.markedHandoversStyle);
  const setSetting = useSettingsStore((state) => state.setSetting);
  const chatEnterSends = useChatEnterSends();

  return (
    <SettingsScreenLayout>
      <TextSizeSection />
      {/* CDXC:SessionChat 2026-11-24 DECISION:
          Native Chat is the default for all new users and terminal-based chat is never offered to new installs or
          users already on Chat. Keep this section visible only while an existing user's saved preference is still
          `'terminal'` so their preference is preserved and they still have a clean way to switch back to Chat. */}
      {preferredAgentInterface === 'terminal' ? (
        <SettingsSection name="settings:chat:default-agent-view">
          <SettingsGroup>
            <PickerRow
              label="Default agent view"
              help="Chat is the default for new chats. Your saved Terminal choice stays until you switch."
              options={PREFERRED_AGENT_INTERFACE_ROWS}
              value={preferredAgentInterface}
              onChange={(value) => setSetting('preferredAgentInterface', value)}
            />
          </SettingsGroup>
        </SettingsSection>
      ) : null}
      <SettingsSection name="settings:chat:messages">
        <SectionHeader title="Messages" />
        <SettingsGroup>
          <SettingToggle
            settingKey="sessionChatFileEditPreviews"
            label="Show file edit previews"
            help="Shows the first seven lines of code of each edit. Off, an edit shows only the file and how many lines changed."
          />
          <SettingToggle settingKey="sessionChatMutedThinking" label="Grey thinking" />
          <SettingToggle
            settingKey="chatToolCallLines"
            label="Tool call lines (experimental)"
            help={[
              'Draws each run of tool calls as one quiet line that says what the agent did. Tap the line to see the calls.',
              "If the computer's Agent work is Reduced or Quiet, that look is used here instead.",
            ]}
          />
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection name="settings:chat:keyboard">
        <SectionHeader title="Hardware keyboard" />
        <SettingsGroup>
          <BoolChoiceRow
            label="Send with"
            help={[
              Platform.OS === 'ios'
                ? 'Return sends and Shift+Return adds a line, or Cmd+Return sends and Return adds a line.'
                : 'Return sends and Shift+Return adds a line, or Ctrl+Return sends and Return adds a line.',
              'Syncs with your computers. The on-screen keyboard is unchanged.',
            ]}
            choices={[
              ['Return', true],
              [Platform.OS === 'ios' ? 'Cmd+Return' : 'Ctrl+Return', false],
            ]}
            value={chatEnterSends}
            onChange={setChatEnterSends}
          />
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection name="settings:chat:marked-sections">
        <SectionHeader title="Marked sections" />
        <SettingsGroup>
          <PickerRow
            label="Style"
            help={[
              'How the chat colours the sections an agent marks, such as ❓ Needs you, ✅ Done and ⚠️ Read this.',
              'Which agents mark them is set on the computer, in Settings › Chat › Marked handovers.',
            ]}
            sheetTitle="Marked sections"
            options={MARKED_HANDOVERS_STYLE_ROWS}
            value={markedHandoversStyle}
            onChange={(value) => setSetting('markedHandoversStyle', value)}
          />
          {markedHandoversStyle !== 'plain' ? (
            <SettingToggle settingKey="markedHandoversEmoji" label="Show marker emojis" dependent />
          ) : null}
        </SettingsGroup>
      </SettingsSection>
      <SettingsSection name="settings:chat:read-aloud">
        <ReadAloudRows />
      </SettingsSection>
    </SettingsScreenLayout>
  );
}

/**
 * Read aloud's Voice and Speed on this phone, shown while a configured computer has Read aloud on.
 *
 * CDXC:VoiceMode 2026-10-22 WHY: the phone's voices are not the computer's, so Voice and Speed are the phone's own settings and never synced (spec 6.4). They are two rows on Settings › Chat like the desktop's (the user's Q26 for the desktop), and Speed offers the desktop's choices, 0.75x to 2x.
 */
function ReadAloudRows() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const onAnywhere = useReadAloudOnAnywhere();
  const shown = VOICE_SUPPORTED && onAnywhere;
  const voice = useSettingsStore((state) => state.settings.readAloudVoice);
  const rate = useSettingsStore((state) => state.settings.readAloudRate);
  const setSetting = useSettingsStore((state) => state.setSetting);
  const [voiceName, setVoiceName] = useState<string | null>(null);

  useEffect(() => {
    if (!shown || voice === '') {
      setVoiceName(null);
      return undefined;
    }
    let live = true;
    void readAloudVoices()
      .catch(() => null)
      .then((answer) => {
        const match = answer?.voices.find((entry) => entry.name === voice);
        if (live) setVoiceName(match === undefined ? voice : `${match.localeLabel}, ${voiceLabel(match)}`);
      });
    return () => {
      live = false;
    };
  }, [shown, voice]);

  if (!shown) return null;
  return (
    <>
      <SectionHeader title="Read aloud" />
      <SettingsGroup>
        <LinkRow
          title="Voice"
          help="The voice this phone reads replies with, from Read aloud on a reply or Auto-read in a chat's ⋯ menu."
          value={voice === '' ? "Phone's default" : (voiceName ?? voice)}
          onPress={() => navigation.navigate('SettingsPage', { page: 'readAloudVoice' })}
        />
        <PickerRow
          label="Speed"
          sheetTitle="Read-aloud speed"
          options={READ_ALOUD_RATES.map((value) => ({ value, label: `${value}x` }))}
          value={rate}
          onChange={(value) => setSetting('readAloudRate', value)}
        />
      </SettingsGroup>
    </>
  );
}
