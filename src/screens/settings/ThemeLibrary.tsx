/**
 * The Themes page's library: Built-in themes and Community themes as two tabs, a search field with the page arrows,
 * then one row of cards (picture, name, "by <author>", Applied), as on the desktop's Settings > Themes
 * (CDXC:Theming 2026-11-29 in ../../theme/communityThemes.ts). Only the shown setup's themes are listed.
 * Community themes come from the first connected computer's catalog. One tap on a card applies it;
 * the look from before is kept and comes back from the Your theme card (../../theme/lookBeforeTrying.ts).
 *
 * CDXC:Theming 2026-11-30 DECISION: User, on the Community themes Ship-it page (Q5542 note): "show max
 * of 2.5 rows (scroll to see the rest) keep area same height always". The grid scrolls inside an area
 * two and a half cards tall on both tabs, whatever the number of cards; what shows instead of cards
 * takes the same area. Superseded 2026-12-03 below.
 *
 * CDXC:Theming 2026-12-03 DECISION: User: "i don't like the area here scrolling inside the scroll of the themes, let's
 * make it pages instead please and show just 1 row at a time ... i dont wanna show light mode themes when i'm in dark
 * mode configuration". The library shows one row of cards at a time with arrows and "1 / N" beside the search, no
 * scrolling area; the Dark setup lists the dark themes and the Light setup the light ones, with no All / Dark / Light
 * filter. A card fills the shown setup only and never changes which appearance Ghostex uses (../../theme/setups.ts).
 * The phone has no built-in light themes yet (the desktop's light art themes need artworks the phone lacks), so the
 * Light setup's Built-in themes tab holds Default.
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
import {
  backToLookBeforeTrying,
  forgetLookBeforeTrying,
  keepLookBeforeTrying,
  useLookBeforeTrying,
} from '../../theme/lookBeforeTrying';
import { colorWithOpacity, GhostexRadii } from '../../theme/palette';
import {
  ALL_THEME_LOOKS,
  defaultSetupMatches,
  defaultSetupPatch,
  themeLookMatches,
  themeLookPatch,
  type ThemeLook,
} from '../../theme/themeLooks';
import { useAppearance, type Appearance } from '../../theme/useAppearance';
import { UpdateComputerCard } from '../../machines/UpdateComputerCard';
import { openAddComputer } from './openAddComputer';
import { NoticeCard, useSettingsStyles } from './SettingsControls';
import { SettingsSearchAnchor } from './search/SettingsSearchAnchor';

type Tab = 'builtIn' | 'community';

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
/** The card under its picture: name, author and one more line, so every card is as tall. */
const META_HEIGHT = 66;

type Card = {
  readonly key: string;
  readonly name: string;
  readonly author: string;
  /** The line under the name ("by <author>"). */
  readonly byline: string;
  readonly description: string;
  readonly credits: string | null;
  readonly dark: boolean;
  readonly picture: ImageSourcePropType | null;
  readonly gradient: readonly [string, string, string] | null;
  readonly tint: string | null;
  readonly applied: boolean;
  readonly apply: () => void;
};

type CommunityState =
  | { readonly kind: 'noComputer' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'list'; readonly computer: string; readonly machineId: string; readonly list: CommunityList };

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
      setState({ kind: 'list', computer, machineId: target.id, list });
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
    byline: 'by Ghostex',
    description: '',
    credits: null,
    dark: true,
    picture,
    gradient: look.preview.gradient ?? art?.previewStops ?? null,
    tint: look.preview.work,
    applied: !communityOn && themeLookMatches(settings, look),
    apply: () => patchThemeSettings(themeLookPatch(look, settings.themeRoles)),
  };
}

/** The Light setup's Default card: Ghostex's default light look, filling the Light setup only. */
function lightDefaultCard(settings: GhostexSettings, communityOn: boolean): Card {
  return {
    key: 'builtin-default-light',
    name: 'Default',
    author: 'Ghostex',
    byline: 'by Ghostex',
    description: '',
    credits: null,
    dark: false,
    picture: artworkThumbSource('gm-light'),
    gradient: artworkById('gm-light')?.previewStops ?? null,
    tint: '#fcf3da',
    applied: !communityOn && defaultSetupMatches(settings, true),
    apply: () => patchThemeSettings(defaultSetupPatch(true, settings.themeRoles)),
  };
}

function communityCard(theme: CommunityTheme, settings: GhostexSettings): Card {
  return {
    key: `community-${theme.id}`,
    name: theme.name,
    author: theme.author,
    byline: `by ${theme.author}`,
    description: theme.description,
    credits: theme.credits,
    dark: theme.dark,
    picture: theme.picture !== null ? { uri: theme.picture } : null,
    gradient: null,
    tint: theme.tint,
    applied: communityThemeMatches(theme, settings),
    apply: () => patchThemeSettings(communityThemePatch(theme, settings)),
  };
}

/** The Your theme card: the look from before trying, with its built-in look's picture when it is one. */
function yourThemeCard(
  kept: Partial<Record<keyof GhostexSettings, unknown>>,
  settings: GhostexSettings,
  light: boolean,
): Card {
  const look = { ...settings, ...kept } as GhostexSettings;
  const builtIn = light ? undefined : ALL_THEME_LOOKS.find((item) => themeLookMatches(look, item));
  const dark = !light;
  return {
    key: 'your-theme',
    name: 'Your theme',
    author: '',
    byline: 'The look you had before',
    description: '',
    credits: null,
    dark,
    picture: builtIn !== undefined ? (BUILT_IN_PREVIEWS[builtIn.id] ?? null) : null,
    gradient: null,
    tint: dark ? look.customSidebarTitlebarBackgroundTintColor : look.customSidebarTitlebarLightBackgroundTintColor,
    applied: false,
    apply: backToLookBeforeTrying,
  };
}

function matches(card: Card, query: string, light: boolean): boolean {
  if (card.dark === light) return false;
  if (query === '') return true;
  return [card.name, card.author, card.description].some((text) => text.toLowerCase().includes(query));
}

function ThemeCard({ card, width, appearance }: { card: Card; width: number; appearance: Appearance }) {
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const pictureHeight = Math.round(width * 0.56);
  const gradientId = `lib-${card.key.replace(/[^a-zA-Z0-9_-]/gu, '')}`;
  const label = card.key === 'your-theme' ? 'Go back to your theme' : `Apply ${card.name}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={card.applied ? `${card.name} is applied` : label}
      accessibilityState={{ selected: card.applied, disabled: card.applied }}
      disabled={card.applied}
      onPress={card.apply}
      style={({ pressed }) => [styles.card, { width }, pressed && styles.cardPressed]}
    >
      <View style={[styles.picture, { height: pictureHeight, backgroundColor: card.tint ?? appearance.cardActive }]}>
        {card.picture === null && card.gradient !== null ? (
          <Svg style={StyleSheet.absoluteFill} viewBox="0 0 1 1" preserveAspectRatio="none" pointerEvents="none">
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={card.gradient[0]} />
                <Stop offset="55%" stopColor={card.gradient[1]} />
                <Stop offset="100%" stopColor={card.gradient[2]} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="1" height="1" fill={`url(#${gradientId})`} />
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
          {card.byline}
        </Text>
        {card.applied ? (
          <View style={styles.applied}>
            <Glyph name="check" size={12} color={appearance.muted} />
            <Text style={styles.appliedText}>Applied</Text>
          </View>
        ) : card.credits !== null ? (
          <Text numberOfLines={1} style={styles.credits}>
            {card.credits}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The library of the shown setup (`light`, or the Dark setup). */
export function ThemeLibrarySection({ light }: { light: boolean }) {
  const settings = useSettingsStore((state) => state.settings);
  const settingsStyles = useSettingsStyles();
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const [tab, setTab] = useState<Tab>('builtIn');
  const [query, setQuery] = useState('');
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const { state, retry } = useCommunityThemes(tab === 'community');
  const kept = useLookBeforeTrying(settings);

  const communityThemes = (state.kind === 'list' && state.list.kind === 'ready' ? state.list.themes : []).filter(
    (theme) => theme.dark !== light,
  );
  const communityOn = communityThemes.some((theme) => communityThemeMatches(theme, settings));
  const needle = query.trim().toLowerCase();
  const builtIn = (
    light
      ? [lightDefaultCard(settings, communityOn)]
      : ALL_THEME_LOOKS.map((look) => builtInCard(look, settings, communityOn))
  ).filter((card) => matches(card, needle, light));
  const community = communityThemes
    .map((theme) => communityCard(theme, settings))
    .filter((card) => matches(card, needle, light));
  const yourTheme = kept !== null ? yourThemeCard(kept, settings, light) : null;
  const shown = [...(yourTheme !== null ? [yourTheme] : []), ...(tab === 'builtIn' ? builtIn : community)];
  const columns = width > 0 ? Math.max(1, Math.floor((width + GRID_GAP) / (MIN_CARD_WIDTH + GRID_GAP))) : 2;
  // Rounded down: two cards and the gap landing exactly on the edge wrapped the second card.
  const cardWidth = width > 0 ? Math.floor((width - GRID_GAP * (columns - 1)) / columns) : MIN_CARD_WIDTH;
  const cardHeight = Math.round(cardWidth * 0.56) + META_HEIGHT + 2 * StyleSheet.hairlineWidth;
  const pages = Math.max(1, Math.ceil(shown.length / columns));
  const shownPage = Math.min(page, pages - 1);
  const row = shown.slice(shownPage * columns, shownPage * columns + columns);
  // A new tab, search or setup starts at the first page.
  useEffect(() => setPage(0), [tab, needle, light]);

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
    body = (
      <NoticeCard
        icon="device-desktop"
        title="No computer connected"
        detail="Community themes come from a connected computer. Add one, or connect one you added."
        action={{ label: 'Add a computer', onPress: openAddComputer }}
      />
    );
  } else if (tab === 'community' && state.kind === 'loading') {
    body = (
      <View style={styles.note}>
        <ActivityIndicator color={appearance.muted} />
        <Text style={styles.noteText}>Loading community themes…</Text>
      </View>
    );
  } else if (tab === 'community' && state.kind === 'list' && state.list.kind === 'tooOld') {
    body = (
      <UpdateComputerCard
        machineId={state.machineId}
        detail={`Ghostex on ${state.computer} is too old to list community themes.`}
      />
    );
  } else if (tab === 'community' && state.kind === 'list' && state.list.kind === 'failed') {
    body = note(`Community themes didn’t load. ${state.list.message}`, { label: 'Try again', onPress: retry });
  } else if (tab === 'community' && communityThemes.length === 0 && yourTheme === null) {
    body = note('No community themes yet.');
  } else if (shown.length === 0) {
    body = note('No themes match.');
  } else {
    body = (
      <View style={[styles.grid, { gap: GRID_GAP }]}>
        {row.map((card) => (
          <ThemeCard
            key={card.key}
            card={{
              ...card,
              apply: () => {
                if (card.key !== 'your-theme') keepLookBeforeTrying(settings);
                card.apply();
              },
            }}
            width={cardWidth}
            appearance={appearance}
          />
        ))}
      </View>
    );
  }

  const arrow = (direction: 'previous' | 'next') => {
    const disabled = direction === 'previous' ? shownPage === 0 : shownPage >= pages - 1;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={direction === 'previous' ? 'Previous themes' : 'Next themes'}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={4}
        onPress={() => setPage(Math.max(0, Math.min(pages - 1, shownPage + (direction === 'previous' ? -1 : 1))))}
        style={({ pressed }) => [styles.pageArrow, pressed && styles.applyPressed, disabled && styles.pageArrowOff]}
      >
        <Glyph
          name={direction === 'previous' ? 'chevron-left' : 'chevron-right'}
          size={16}
          color={appearance.foreground}
        />
      </Pressable>
    );
  };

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
        <View style={styles.searchRow}>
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
          {arrow('previous')}
          <Text accessibilityLabel={`Page ${shownPage + 1} of ${pages}`} style={styles.pageCount}>
            {`${shownPage + 1} / ${pages}`}
          </Text>
          {arrow('next')}
        </View>
        <View style={{ height: cardHeight }} onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}>
          {body}
        </View>
        {yourTheme !== null ? (
          <View style={styles.note}>
            <Text style={styles.noteText}>Your theme puts back the look you had before you tried themes.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={forgetLookBeforeTrying}
              style={({ pressed }) => [styles.apply, pressed && styles.applyPressed]}
            >
              <Text style={styles.applyText}>Keep this theme</Text>
            </Pressable>
          </View>
        ) : null}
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
    cardPressed: {
      backgroundColor: appearance.neutralFillPressed,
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
      height: META_HEIGHT,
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
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    appliedText: {
      color: appearance.muted,
      fontSize: 12,
    },
    apply: {
      alignSelf: 'center',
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
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    pageArrow: {
      width: 34,
      height: 38,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: appearance.neutralFill,
    },
    pageArrowOff: {
      opacity: 0.4,
    },
    pageCount: {
      minWidth: 40,
      textAlign: 'center',
      color: appearance.muted,
      fontSize: 13,
      fontVariant: ['tabular-nums'],
    },
    search: {
      flex: 1,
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
