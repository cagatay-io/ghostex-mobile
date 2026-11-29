/**
 * The Themes page's library: Built-in themes and Community themes as two tabs, a search field and
 * All / Dark / Light, then a grid of cards (picture, name, "by <author>", Apply or Applied), as on the
 * desktop's Settings > Themes (CDXC:Theming 2026-11-29 in ../../theme/communityThemes.ts).
 * Community themes come from the first connected computer's catalog.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Glyph } from '../../chat/native/cards/icons';
import SegmentedStrip from '../../components/common/SegmentedStrip';
import { isDemoMachine } from '../../demo/identity';
import { useInventoryStore } from '../../inventory/store';
import { machineDisplayLabel, useMachinesStore, type MachineRecord } from '../../machines/store';
import { useSettingsStore, type GhostexSettings } from '../../settings/store';
import { patchThemeSettings } from '../../settingsSync/settingsSync';
import { artworkById, artworkThumbSource } from '../../theme/artworks';
import {
  communityThemeMatches,
  communityThemePatch,
  fetchCommunityPreview,
  fetchCommunityThemes,
  type CommunityList,
  type CommunityTheme,
} from '../../theme/communityThemes';
import { colorWithOpacity, GhostexRadii } from '../../theme/palette';
import { ALL_THEME_LOOKS, themeLookMatches, themeLookPatch, type ThemeLook } from '../../theme/themeLooks';
import { useAppearance, type Appearance } from '../../theme/useAppearance';
import { useSettingsStyles } from './SettingsControls';
import { SettingsSearchAnchor } from './search/SettingsSearchAnchor';

type Tab = 'builtIn' | 'community';
type Mode = 'all' | 'dark' | 'light';

/** The desktop's screenshots of each built-in theme (apps/desktop/assets/modals/settings/theme-previews). */
const BUILT_IN_PREVIEWS: Readonly<Record<string, ImageSourcePropType>> = {
  default: require('../../../assets/theme-previews/default.webp'),
  moonwater: require('../../../assets/theme-previews/moonwater.webp'),
  'polar-night': require('../../../assets/theme-previews/polar-night.webp'),
  glasshouse: require('../../../assets/theme-previews/glasshouse.webp'),
  'red-earth': require('../../../assets/theme-previews/red-earth.webp'),
  'deep-current': require('../../../assets/theme-previews/deep-current.webp'),
  'night-garden': require('../../../assets/theme-previews/night-garden.webp'),
  'nocturne-canyon': require('../../../assets/theme-previews/nocturne-canyon.webp'),
  'firefly-forest': require('../../../assets/theme-previews/firefly-forest.webp'),
  'ember-forge': require('../../../assets/theme-previews/ember-forge.webp'),
  'synthwave-84': require('../../../assets/theme-previews/synthwave-84.webp'),
  inkstone: require('../../../assets/theme-previews/inkstone.webp'),
  'orchid-dusk': require('../../../assets/theme-previews/orchid-dusk.webp'),
};

/** The narrowest a card gets before the grid drops a column. */
const MIN_CARD_WIDTH = 150;
const GRID_GAP = 10;

type Card = {
  readonly key: string;
  readonly name: string;
  readonly author: string;
  readonly description: string;
  readonly credits: string | null;
  readonly dark: boolean;
  readonly picture: ImageSourcePropType | null;
  readonly gradient: readonly [string, string, string] | null;
  readonly tint: string | null;
  readonly applied: boolean;
  readonly apply: () => void;
  /** The appearance whose colour Apply picks on purpose (none for Default). */
  readonly picks: boolean | null;
};

type CommunityState =
  | { readonly kind: 'noComputer' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'list'; readonly computer: string; readonly list: CommunityList };

function isMachineOnline(inventory: { summary: unknown; lastError: string | null } | undefined): boolean {
  return inventory !== undefined && inventory.summary !== null && inventory.lastError === null;
}

/** The first connected computer's community catalog, read when the Community tab first opens. */
function useCommunityThemes(active: boolean): { state: CommunityState; retry: () => void } {
  const machines = useMachinesStore((store) => store.machines);
  const inventories = useInventoryStore((store) => store.inventoriesByMachineId);
  const machine = useMemo<MachineRecord | null>(() => {
    const online = machines
      .filter((item) => item.disabled !== true && !isDemoMachine(item) && isMachineOnline(inventories[item.id]))
      .sort((a, b) => machineDisplayLabel(a).localeCompare(machineDisplayLabel(b)));
    return online[0] ?? null;
  }, [machines, inventories]);
  const machineId = machine?.id ?? null;
  const machineRef = useRef(machine);
  machineRef.current = machine;
  const [state, setState] = useState<CommunityState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const readFor = useRef<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const target = machineRef.current;
    if (target === null) {
      setState({ kind: 'noComputer' });
      return;
    }
    const key = `${target.id}:${attempt}`;
    if (readFor.current === key) return;
    readFor.current = key;
    let cancelled = false;
    setState({ kind: 'loading' });
    const computer = machineDisplayLabel(target);
    void fetchCommunityThemes(target, true).then(async (list) => {
      if (cancelled) return;
      setState({ kind: 'list', computer, list });
      if (list.kind !== 'ready') return;
      // Cards the list sent without a picture ask for it one by one, a few at a time.
      const missing = list.themes.filter((theme) => theme.picture === null).map((theme) => theme.id);
      const worker = async (): Promise<void> => {
        for (let id = missing.shift(); id !== undefined && !cancelled; id = missing.shift()) {
          const picture = await fetchCommunityPreview(target, id);
          if (cancelled || picture === null) continue;
          setState((current) =>
            current.kind === 'list' && current.list.kind === 'ready'
              ? {
                  ...current,
                  list: {
                    ...current.list,
                    themes: current.list.themes.map((theme) => (theme.id === id ? { ...theme, picture } : theme)),
                  },
                }
              : current,
          );
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    });
    return () => {
      cancelled = true;
      if (readFor.current === key) readFor.current = null;
    };
  }, [active, machineId, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { state, retry };
}

function builtInCard(look: ThemeLook, settings: GhostexSettings, communityOn: boolean): Card {
  const art = look.artId !== null ? artworkById(look.artId) : undefined;
  const picture = BUILT_IN_PREVIEWS[look.id] ?? (look.artId !== null ? artworkThumbSource(look.artId) : null);
  return {
    key: `builtin-${look.id}`,
    name: look.name,
    author: 'Ghostex',
    description: '',
    credits: null,
    dark: true,
    picture,
    gradient: look.preview.gradient ?? art?.previewStops ?? null,
    tint: look.preview.work,
    applied: !communityOn && themeLookMatches(settings, look),
    apply: () => patchThemeSettings(themeLookPatch(look, settings.themeRoles)),
    picks: look.kind === 'default' ? null : true,
  };
}

function communityCard(theme: CommunityTheme, settings: GhostexSettings): Card {
  return {
    key: `community-${theme.id}`,
    name: theme.name,
    author: theme.author,
    description: theme.description,
    credits: theme.credits,
    dark: theme.dark,
    picture: theme.picture !== null ? { uri: theme.picture } : null,
    gradient: null,
    tint: theme.tint,
    applied: communityThemeMatches(theme, settings),
    apply: () => patchThemeSettings(communityThemePatch(theme, settings)),
    picks: theme.dark,
  };
}

function matches(card: Card, query: string, mode: Mode): boolean {
  if (mode === 'dark' && !card.dark) return false;
  if (mode === 'light' && card.dark) return false;
  if (query === '') return true;
  return [card.name, card.author, card.description].some((text) => text.toLowerCase().includes(query));
}

function ThemeCard({ card, width, appearance }: { card: Card; width: number; appearance: Appearance }) {
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const pictureHeight = Math.round(width * 0.56);
  const gradientId = `lib-${card.key.replace(/[^a-zA-Z0-9_-]/gu, '')}`;
  return (
    <View style={[styles.card, { width }]} accessible={false}>
      <View style={[styles.picture, { height: pictureHeight, backgroundColor: card.tint ?? appearance.cardActive }]}>
        {card.picture === null && card.gradient !== null ? (
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={card.gradient[0]} />
                <Stop offset="55%" stopColor={card.gradient[1]} />
                <Stop offset="100%" stopColor={card.gradient[2]} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
          </Svg>
        ) : null}
        {card.picture !== null ? (
          <Image source={card.picture} resizeMode="cover" style={StyleSheet.absoluteFill} />
        ) : null}
      </View>
      <View style={styles.meta}>
        <View style={styles.nameLine}>
          <Glyph name={card.dark ? 'moon' : 'sun'} size={12} color={appearance.mutedGlyph} />
          <Text numberOfLines={1} style={styles.name}>
            {card.name}
          </Text>
        </View>
        <Text numberOfLines={1} style={styles.author}>
          by {card.author}
        </Text>
        {card.credits !== null ? <Text style={styles.credits}>{card.credits}</Text> : null}
        {card.applied ? (
          <View style={styles.applied} accessibilityLabel={`${card.name} is applied`}>
            <Glyph name="check" size={12} color={appearance.muted} />
            <Text style={styles.appliedText}>Applied</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Apply ${card.name}`}
            onPress={card.apply}
            style={({ pressed }) => [styles.apply, pressed && styles.applyPressed]}
          >
            <Text style={styles.applyText}>Apply</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function ThemeLibrarySection({ onPicked }: { onPicked: (dark: boolean) => void }) {
  const settings = useSettingsStore((state) => state.settings);
  const settingsStyles = useSettingsStyles();
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const [tab, setTab] = useState<Tab>('builtIn');
  const [mode, setMode] = useState<Mode>('all');
  const [query, setQuery] = useState('');
  const [width, setWidth] = useState(0);
  const { state, retry } = useCommunityThemes(tab === 'community');

  const communityThemes = state.kind === 'list' && state.list.kind === 'ready' ? state.list.themes : [];
  const communityOn = communityThemes.some((theme) => communityThemeMatches(theme, settings));
  const needle = query.trim().toLowerCase();
  const builtIn = ALL_THEME_LOOKS.map((look) => builtInCard(look, settings, communityOn)).filter((card) =>
    matches(card, needle, mode),
  );
  const community = communityThemes
    .map((theme) => communityCard(theme, settings))
    .filter((card) => matches(card, needle, mode));
  const shown = tab === 'builtIn' ? builtIn : community;

  const columns = width > 0 ? Math.max(1, Math.floor((width + GRID_GAP) / (MIN_CARD_WIDTH + GRID_GAP))) : 2;
  // Rounded down: two cards and the gap landing exactly on the edge wrapped the second card.
  const cardWidth = width > 0 ? Math.floor((width - GRID_GAP * (columns - 1)) / columns) : MIN_CARD_WIDTH;

  const note = (text: string, action?: { label: string; onPress: () => void }) => (
    <View style={styles.note}>
      <Text style={styles.noteText}>{text}</Text>
      {action !== undefined ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={({ pressed }) => [styles.apply, pressed && styles.applyPressed]}
        >
          <Text style={styles.applyText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );

  let body: React.ReactNode;
  if (tab === 'community' && state.kind === 'noComputer') {
    body = note('Connect a computer to see community themes.');
  } else if (tab === 'community' && state.kind === 'loading') {
    body = (
      <View style={styles.note}>
        <ActivityIndicator color={appearance.muted} />
        <Text style={styles.noteText}>Loading community themes…</Text>
      </View>
    );
  } else if (tab === 'community' && state.kind === 'list' && state.list.kind === 'tooOld') {
    body = note(`Update Ghostex on ${state.computer} to see community themes.`);
  } else if (tab === 'community' && state.kind === 'list' && state.list.kind === 'failed') {
    body = note(`Community themes didn’t load. ${state.list.message}`, { label: 'Try again', onPress: retry });
  } else if (tab === 'community' && communityThemes.length === 0) {
    body = note('No community themes yet.');
  } else if (shown.length === 0) {
    body = note('No themes match.');
  } else {
    body = (
      <View
        style={[styles.grid, { gap: GRID_GAP }]}
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {shown.map((card) => (
          <ThemeCard
            key={card.key}
            card={{
              ...card,
              apply: () => {
                card.apply();
                if (card.picks !== null) onPicked(card.picks);
              },
            }}
            width={cardWidth}
            appearance={appearance}
          />
        ))}
      </View>
    );
  }

  return (
    <SettingsSearchAnchor label="Themes">
      <View style={settingsStyles.card}>
        <Text style={settingsStyles.cardLabel}>Themes</Text>
        <SegmentedStrip<Tab>
          accessibilityLabel="Theme library"
          selected={tab}
          onSelect={setTab}
          items={[
            { key: 'builtIn', label: 'Built-in themes', count: builtIn.length },
            {
              key: 'community',
              label: 'Community themes',
              ...(state.kind === 'list' && state.list.kind === 'ready' ? { count: community.length } : {}),
            },
          ]}
        />
        <View style={styles.search}>
          <Glyph name="search" size={14} color={appearance.mutedGlyph} />
          <TextInput
            accessibilityLabel="Search themes"
            autoCorrect={false}
            autoCapitalize="none"
            keyboardAppearance={appearance.light ? 'light' : 'dark'}
            placeholder="Search themes"
            placeholderTextColor={appearance.muted}
            returnKeyType="search"
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
          />
        </View>
        <SegmentedStrip<Mode>
          accessibilityLabel="Dark or light themes"
          selected={mode}
          onSelect={setMode}
          items={[
            { key: 'all', label: 'All' },
            { key: 'dark', label: 'Dark' },
            { key: 'light', label: 'Light' },
          ]}
        />
        {body}
        {tab === 'community' ? (
          <Text style={styles.footer}>
            Made a theme you like? Save it on your computer under Settings › Themes › Your themes, then choose Submit to
            Community themes in its … menu.
          </Text>
        ) : null}
      </View>
    </SettingsSearchAnchor>
  );
}

const createStyles = (appearance: Appearance) =>
  StyleSheet.create({
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    card: {
      borderRadius: GhostexRadii.section,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colorWithOpacity(appearance.foreground, 14),
      overflow: 'hidden',
    },
    picture: {
      width: '100%',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colorWithOpacity(appearance.foreground, 14),
      overflow: 'hidden',
    },
    meta: {
      paddingHorizontal: 10,
      paddingTop: 8,
      paddingBottom: 10,
      gap: 2,
    },
    nameLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    name: {
      flex: 1,
      color: appearance.foreground,
      fontSize: 13,
      fontWeight: '600',
    },
    author: {
      color: appearance.muted,
      fontSize: 12,
    },
    credits: {
      color: appearance.muted,
      fontSize: 11,
    },
    applied: {
      marginTop: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 30,
    },
    appliedText: {
      color: appearance.muted,
      fontSize: 12,
    },
    apply: {
      marginTop: 6,
      alignSelf: 'flex-start',
      height: 30,
      paddingHorizontal: 14,
      borderRadius: 8,
      justifyContent: 'center',
      backgroundColor: appearance.neutralFill,
    },
    applyPressed: {
      backgroundColor: appearance.neutralFillPressed,
    },
    applyText: {
      color: appearance.foreground,
      fontSize: 13,
      fontWeight: '500',
    },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      height: 38,
      paddingHorizontal: 10,
      borderRadius: 8,
      backgroundColor: appearance.input,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: appearance.border,
    },
    searchInput: {
      flex: 1,
      color: appearance.foreground,
      fontSize: 14,
      paddingVertical: 0,
    },
    note: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 14,
    },
    noteText: {
      flex: 1,
      color: appearance.muted,
      fontSize: 13,
    },
    footer: {
      color: appearance.muted,
      fontSize: 12,
    },
  });
