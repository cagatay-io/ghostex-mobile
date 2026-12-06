/**
 * The Themes page's library: Built-in, Community and Your themes as three tabs beside the search field and the page
 * arrows, then one row of cards (picture, name, byline, Applied), as on the desktop's Settings > Themes. Only the
 * shown setup's themes are listed. Community themes come from the first connected computer's catalog
 * (./themeComputer.ts). One tap on a card applies it; the look from before is kept, and the trial bar under the cards
 * puts it back or keeps the new one (../../theme/lookBeforeTrying.ts).
 *
 * CDXC:Theming 2026-12-03 DECISION: User: "i don't like the area here scrolling inside the scroll of the themes, let's
 * make it pages instead please and show just 1 row at a time ... i dont wanna show light mode themes when i'm in dark
 * mode configuration". The library shows one row of cards at a time with arrows and "1 / N" beside the search, no
 * scrolling area; the Dark setup lists the dark themes and the Light setup the light ones, with no All / Dark / Light
 * filter. A card fills the shown setup only and never changes which appearance Ghostex uses (../../theme/setups.ts).
 * The phone has no built-in light themes yet (the desktop's light art themes need artworks the phone lacks), so the
 * Light setup's Built-in tab holds Default.
 *
 * CDXC:Theming 2026-12-06 DECISION: User, on the Themes page redesign: "i see my theme twice" (the Your theme card
 * beside the same look saved), "i dont like those i want these in a 3 dot menu when i hover over my theme
 * thumbnail", then picked One toolbar (Q696), the Trial bar under the cards (Q697) and Your themes as the third tab
 * (Q698), and "same stuff on phone please also" (Q702). Your themes are full-size cards (a little Ghostex window in
 * their colours), led by a Save this look card while the look on screen isn't saved; the ⋯ on a card's picture
 * (always shown: a phone has no hover) opens Rename, Update to current look and Delete in the shared menu. Submit to
 * Community themes stays on the computer, which takes the window picture a submission needs. While a theme is being
 * tried, a bar under the cards says Trying <name> with Go back and Keep <name>. Supersedes the 2026-11-30 Your theme
 * card and its Keep this theme note.
 * SEE-ALSO: apps/desktop/src/app/window/settings_modal/tabs/theme/library.rs and user_themes.rs (the desktop's),
 * ../../theme/savedThemes.ts (the phone's Your themes).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ImageSourcePropType,
  type ViewInstance,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Glyph } from '../../chat/native/cards/icons';
import { measureInWindow } from '../../components/common/measureInWindow';
import SegmentedStrip from '../../components/common/SegmentedStrip';
import ContextMenu, { type ContextMenuItem, type MenuAnchor } from '../../components/sessions/ContextMenu';
import { machineDisplayLabel } from '../../machines/store';
import { useSettingsStore, type GhostexSettings } from '../../settings/store';
import { patchThemeSettings } from '../../settingsSync/settingsSync';
import { artworkById, artworkThumbSource, isKnownArtworkId } from '../../theme/artworks';
import {
  communityThemeMatches,
  communityThemePatch,
  fetchCommunityPreview,
  fetchCommunityThemes,
  type CommunityList,
  type CommunityTheme,
} from '../../theme/communityThemes';
import {
  applyLook,
  backToLookBeforeTrying,
  forgetLookBeforeTrying,
  isLookOnScreen,
  keepLookBeforeTrying,
  useLookBeforeTrying,
} from '../../theme/lookBeforeTrying';
import { colorWithOpacity, GhostexRadii } from '../../theme/palette';
import {
  deleteSavedTheme,
  isSavedThemeOnScreen,
  renameSavedTheme,
  saveLook,
  updateSavedTheme,
  useSavedThemes,
  type SavedTheme,
} from '../../theme/savedThemes';
import { themeSquares } from '../../theme/sidebarAppearance';
import {
  ALL_THEME_LOOKS,
  defaultSetupMatches,
  defaultSetupPatch,
  themeLookMatches,
  themeLookPatch,
  type ThemeLook,
} from '../../theme/themeLooks';
import { resolveRoleOverBase, rolesForAppearance } from '../../theme/themeRoles';
import { useAppearance, type Appearance } from '../../theme/useAppearance';
import { UpdateComputerCard } from '../../machines/UpdateComputerCard';
import { openAddComputer } from './openAddComputer';
import { NoticeCard, useSettingsStyles } from './SettingsControls';
import { SettingsSearchAnchor } from './search/SettingsSearchAnchor';
import { useThemeComputer } from './themeComputer';

type Tab = 'builtIn' | 'community' | 'yours';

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
  /** The line under the name ("by <author>", "Saved 6 Dec"). */
  readonly byline: string;
  readonly description: string;
  readonly credits: string | null;
  readonly dark: boolean;
  readonly picture: ImageSourcePropType | null;
  readonly gradient: readonly [string, string, string] | null;
  readonly tint: string | null;
  /** A drawn picture instead (a saved theme's little window, Save this look's +). */
  readonly drawn: ReactNode;
  readonly applied: boolean;
  /** Tries the theme (the look on screen is kept first), or opens the name field for Save this look. */
  readonly apply: () => void;
  /** Your themes' cards: the theme its ⋯ menu acts on. */
  readonly saved: SavedTheme | null;
};

type CommunityState =
  | { readonly kind: 'noComputer' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'list'; readonly computer: string; readonly machineId: string; readonly list: CommunityList };

/** The name field under the cards: a new saved theme, or a new name for one. */
type Naming = { readonly kind: 'new' } | { readonly kind: 'rename'; readonly id: string; readonly name: string };

/** The first connected computer's community catalog, read when the Community tab first opens. */
function useCommunityThemes(active: boolean): { state: CommunityState; retry: () => void } {
  const machine = useThemeComputer();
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
    drawn: null,
    applied: !communityOn && themeLookMatches(settings, look),
    apply: () => patchThemeSettings(themeLookPatch(look, settings.themeRoles)),
    saved: null,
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
    drawn: null,
    applied: !communityOn && defaultSetupMatches(settings, true),
    apply: () => patchThemeSettings(defaultSetupPatch(true, settings.themeRoles)),
    saved: null,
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
    drawn: null,
    applied: communityThemeMatches(theme, settings),
    apply: () => patchThemeSettings(communityThemePatch(theme, settings)),
    saved: null,
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Saved 6 Dec", as the desktop's saved cards say it. */
function savedOn(savedAt: string): string {
  const at = new Date(savedAt);
  return Number.isNaN(at.getTime()) ? 'Saved' : `Saved ${at.getDate()} ${MONTHS[at.getMonth()]}`;
}

/** A saved look's colours in the shown setup: its artwork, its window's tint, and its accent. */
function savedLookColours(
  theme: SavedTheme,
  settings: GhostexSettings,
  light: boolean,
): { art: ImageSourcePropType | null; tint: string; accent: string | null } {
  const look = { ...settings, ...theme.settings } as GhostexSettings;
  const artId = light ? look.windowArtLight : look.windowArt;
  const art = isKnownArtworkId(artId) ? artworkThumbSource(artId) : null;
  const preset = light ? look.lightThemePreset : look.darkThemePreset;
  const tint =
    preset === 'custom'
      ? light
        ? look.customSidebarTitlebarLightBackgroundTintColor
        : look.customSidebarTitlebarBackgroundTintColor
      : (themeSquares(light).find((square) => square.id === preset)?.swatch ?? (light ? '#f4f4f5' : '#18181b'));
  const accent = resolveRoleOverBase(rolesForAppearance(look.themeRoles, light).accent, light, tint);
  return { art, tint, accent };
}

/** A saved look's picture: a little Ghostex window in its colours (sidebar, work area, accent) over its artwork. */
function SavedLookPicture({
  theme,
  settings,
  light,
  appearance,
}: {
  theme: SavedTheme;
  settings: GhostexSettings;
  light: boolean;
  appearance: Appearance;
}) {
  const { art, tint, accent } = savedLookColours(theme, settings, light);
  const ink = colorWithOpacity(light ? '#18181b' : '#fafafa', 30);
  const cover = art !== null ? 72 : 100;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]}>
      {art !== null ? <Image source={art} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
      <View style={miniStyles.window}>
        <View style={[miniStyles.sidebar, { backgroundColor: colorWithOpacity(tint, cover) }]}>
          <View style={[miniStyles.line, { backgroundColor: ink, width: '70%' }]} />
          <View style={[miniStyles.line, { backgroundColor: ink, width: '55%' }]} />
          <View style={[miniStyles.line, { backgroundColor: ink, width: '62%' }]} />
        </View>
        <View
          style={[
            miniStyles.work,
            { backgroundColor: colorWithOpacity(light ? '#ffffff' : '#000000', art !== null ? 28 : 18) },
          ]}
        >
          <View style={[miniStyles.bubble, { backgroundColor: accent ?? colorWithOpacity(appearance.foreground, 22) }]} />
          <View style={[miniStyles.line, { backgroundColor: ink, width: '80%' }]} />
          <View style={[miniStyles.line, { backgroundColor: ink, width: '64%' }]} />
        </View>
      </View>
    </View>
  );
}

function savedCard(
  theme: SavedTheme,
  settings: GhostexSettings,
  light: boolean,
  appearance: Appearance,
): Card {
  return {
    key: `saved-${theme.id}`,
    name: theme.name,
    author: '',
    byline: savedOn(theme.savedAt),
    description: '',
    credits: null,
    dark: !light,
    picture: null,
    gradient: null,
    tint: null,
    drawn: <SavedLookPicture theme={theme} settings={settings} light={light} appearance={appearance} />,
    applied: isSavedThemeOnScreen(theme, settings),
    apply: () => applyLook(theme.settings),
    saved: theme,
  };
}

function saveLookCard(light: boolean, appearance: Appearance, onPress: () => void): Card {
  return {
    key: 'save-look',
    name: 'Save this look',
    author: '',
    byline: 'Keep it under Your themes',
    description: '',
    credits: null,
    dark: !light,
    picture: null,
    gradient: null,
    tint: null,
    drawn: (
      <View style={[StyleSheet.absoluteFill, miniStyles.plus]}>
        <Glyph name="device-floppy" size={22} color={appearance.mutedGlyph} />
      </View>
    ),
    applied: false,
    apply: onPress,
    saved: null,
  };
}

function matches(card: Card, query: string, light: boolean): boolean {
  if (card.dark === light) return false;
  if (query === '') return true;
  return [card.name, card.author, card.description].some((text) => text.toLowerCase().includes(query));
}

function ThemeCard({
  card,
  width,
  appearance,
  onMenu,
}: {
  card: Card;
  width: number;
  appearance: Appearance;
  /** Your themes' ⋯: opens the card's menu at the button. */
  onMenu: ((theme: SavedTheme, frame: MenuAnchor) => void) | null;
}) {
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const menuButton = useRef<ViewInstance | null>(null);
  const pictureHeight = Math.round(width * 0.56);
  const gradientId = `lib-${card.key.replace(/[^a-zA-Z0-9_-]/gu, '')}`;
  const label = card.key === 'save-look' ? 'Save this look under Your themes' : `Apply ${card.name}`;
  const saved = card.saved;
  return (
    <View style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={card.applied ? `${card.name}, applied` : label}
        accessibilityState={{ selected: card.applied, disabled: card.applied }}
        disabled={card.applied}
        onPress={card.apply}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      >
        <View style={[styles.picture, { height: pictureHeight, backgroundColor: card.tint ?? appearance.cardActive }]}>
          {card.drawn}
          {card.drawn === null && card.picture === null && card.gradient !== null ? (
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
          {card.drawn === null && card.picture !== null ? (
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
      {saved !== null && onMenu !== null ? (
        <Pressable
          ref={menuButton}
          accessibilityRole="button"
          accessibilityLabel={`More for ${card.name}`}
          hitSlop={6}
          onPress={() => measureInWindow(menuButton, (frame) => onMenu(saved, frame))}
          style={({ pressed }) => [styles.menuButton, pressed && styles.applyPressed]}
        >
          <Glyph name="dots" size={16} color={appearance.foreground} />
        </Pressable>
      ) : null}
    </View>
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
  const [naming, setNaming] = useState<Naming | null>(null);
  const [name, setName] = useState('');
  const [menu, setMenu] = useState<{ theme: SavedTheme; frame: MenuAnchor } | null>(null);
  const { state, retry } = useCommunityThemes(tab === 'community');
  const kept = useLookBeforeTrying(settings);
  const savedThemes = useSavedThemes();

  const communityThemes = (state.kind === 'list' && state.list.kind === 'ready' ? state.list.themes : []).filter(
    (theme) => theme.dark !== light,
  );
  const communityApplied = communityThemes.find((theme) => communityThemeMatches(theme, settings)) ?? null;
  const communityOn = communityApplied !== null;
  const needle = query.trim().toLowerCase();
  const builtInAll = light
    ? [lightDefaultCard(settings, communityOn)]
    : ALL_THEME_LOOKS.map((look) => builtInCard(look, settings, communityOn));
  const builtIn = builtInAll.filter((card) => matches(card, needle, light));
  const community = communityThemes
    .map((theme) => communityCard(theme, settings))
    .filter((card) => matches(card, needle, light));
  const savedCurrent = savedThemes.find((theme) => isSavedThemeOnScreen(theme, settings)) ?? null;
  const startNaming = (next: Naming): void => {
    setName(next.kind === 'rename' ? next.name : '');
    setNaming(next);
  };
  const yours = [
    ...(savedCurrent === null && naming?.kind !== 'new'
      ? [saveLookCard(light, appearance, () => startNaming({ kind: 'new' }))]
      : []),
    ...savedThemes.map((theme) => savedCard(theme, settings, light, appearance)),
  ].filter((card) => matches(card, needle, light));
  const shown = tab === 'builtIn' ? builtIn : tab === 'community' ? community : yours;
  const columns = width > 0 ? Math.max(1, Math.floor((width + GRID_GAP) / (MIN_CARD_WIDTH + GRID_GAP))) : 2;
  // Rounded down: two cards and the gap landing exactly on the edge wrapped the second card.
  const cardWidth = width > 0 ? Math.floor((width - GRID_GAP * (columns - 1)) / columns) : MIN_CARD_WIDTH;
  const cardHeight = Math.round(cardWidth * 0.56) + META_HEIGHT + 2 * StyleSheet.hairlineWidth;
  const pages = Math.max(1, Math.ceil(shown.length / columns));
  const shownPage = Math.min(page, pages - 1);
  const row = shown.slice(shownPage * columns, shownPage * columns + columns);
  // A new tab or setup opens at the page holding the applied theme; a new search starts at the first page.
  const appliedIndex = shown.findIndex((card) => card.applied);
  useEffect(() => {
    setPage(needle === '' && appliedIndex >= 0 ? Math.floor(appliedIndex / columns) : 0);
    // Only when the tab, the setup or the search changes, not each time a card is applied.
  }, [tab, needle, light]);

  // The trial bar's names: the theme on screen (community, then saved, then built-in) and the kept look's saved name.
  const tryingName =
    communityApplied?.name ?? savedCurrent?.name ?? builtInAll.find((card) => card.applied)?.name ?? null;
  const keptLook = kept !== null ? ({ ...settings, ...kept } as GhostexSettings) : null;
  const keptName =
    keptLook !== null ? (savedThemes.find((theme) => isLookOnScreen(theme.settings, keptLook))?.name ?? null) : null;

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
  } else if (tab === 'community' && communityThemes.length === 0) {
    body = note('No community themes yet.');
  } else if (tab === 'yours' && shown.length === 0) {
    body = note(naming?.kind === 'new' ? 'Name this look below.' : 'No saved themes match.');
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
                if (card.key !== 'save-look') keepLookBeforeTrying(settings);
                card.apply();
              },
            }}
            width={cardWidth}
            appearance={appearance}
            onMenu={(theme, frame) => setMenu({ theme, frame })}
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

  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.apply, pressed && styles.applyPressed, disabled && styles.pageArrowOff]}
    >
      <Text numberOfLines={1} style={styles.applyText}>
        {label}
      </Text>
    </Pressable>
  );

  const typedName = name.trim();
  const finishNaming = (): void => {
    if (naming === null || typedName === '') return;
    if (naming.kind === 'new') saveLook(typedName, settings);
    else renameSavedTheme(naming.id, typedName);
    setNaming(null);
  };

  // Under the cards: the name field, or the trial bar while a theme is being tried, one at a time.
  let under: React.ReactNode = null;
  if (naming !== null) {
    under = (
      <View style={styles.bar}>
        <Text style={styles.barTitle}>{naming.kind === 'new' ? 'Name this look' : `Rename ${naming.name}`}</Text>
        <TextInput
          accessibilityLabel="Theme name"
          autoFocus
          autoCorrect={false}
          keyboardAppearance={appearance.light ? 'light' : 'dark'}
          placeholder="Theme name"
          placeholderTextColor={appearance.muted}
          returnKeyType="done"
          style={[styles.search, styles.nameInput]}
          value={name}
          onChangeText={setName}
          onSubmitEditing={finishNaming}
        />
        <View style={styles.barButtons}>
          {button('Cancel', () => setNaming(null))}
          {button('Save', finishNaming, typedName === '')}
        </View>
      </View>
    );
  } else if (kept !== null) {
    const keepLabel = tryingName !== null ? `Keep ${tryingName}` : 'Keep this look';
    under = (
      <View style={styles.bar}>
        <Text style={styles.barTitle}>{tryingName !== null ? `Trying ${tryingName}` : 'Trying a new look'}</Text>
        <Text style={styles.noteText}>
          {keptName !== null
            ? `Your look, ${keptName}, is kept until you choose.`
            : 'Your look is kept until you choose.'}
        </Text>
        <View style={styles.barButtons}>
          {button('Go back', backToLookBeforeTrying)}
          {button(keepLabel, forgetLookBeforeTrying)}
        </View>
      </View>
    );
  }

  const menuTheme = menu?.theme ?? null;
  const menuItems: ContextMenuItem[] =
    menuTheme === null
      ? []
      : [
          {
            kind: 'item',
            key: 'rename',
            label: 'Rename',
            icon: <Glyph name="pencil" size={14} color={appearance.foreground} />,
            onPress: () => {
              setMenu(null);
              startNaming({ kind: 'rename', id: menuTheme.id, name: menuTheme.name });
            },
          },
          {
            kind: 'item',
            key: 'update',
            label: 'Update to current look',
            icon: <Glyph name="refresh" size={14} color={appearance.foreground} />,
            disabled: isSavedThemeOnScreen(menuTheme, settings),
            onPress: () => {
              setMenu(null);
              updateSavedTheme(menuTheme.id, settings);
            },
          },
          { kind: 'separator', key: 'separator' },
          {
            kind: 'item',
            key: 'delete',
            label: 'Delete',
            icon: <Glyph name="trash" size={14} color={appearance.danger} />,
            destructive: true,
            confirm: true,
            onPress: () => {
              setMenu(null);
              deleteSavedTheme(menuTheme.id);
            },
          },
        ];

  return (
    <SettingsSearchAnchor label="Themes">
      <View style={settingsStyles.card}>
        <Text style={settingsStyles.cardLabel}>Themes</Text>
        <SegmentedStrip<Tab>
          accessibilityLabel="Theme library"
          selected={tab}
          onSelect={setTab}
          items={[
            { key: 'builtIn', label: 'Built-in', count: builtIn.length },
            {
              key: 'community',
              label: 'Community',
              ...(state.kind === 'list' && state.list.kind === 'ready' ? { count: community.length } : {}),
            },
            { key: 'yours', label: 'Your themes', count: savedThemes.length },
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
        {under}
        {tab === 'community' ? (
          <Text style={styles.footer}>
            Made a look you like? Save it in Your themes on your computer, then pick Submit to Community themes from its
            ⋯ menu.
          </Text>
        ) : null}
      </View>
      <ContextMenu
        visible={menu !== null}
        title={menuTheme?.name ?? ''}
        items={menuItems}
        onClose={() => setMenu(null)}
        {...(menu !== null ? { rowAnchor: menu.frame } : {})}
      />
    </SettingsSearchAnchor>
  );
}

const miniStyles = StyleSheet.create({
  window: {
    position: 'absolute',
    left: '9%',
    right: '9%',
    top: '14%',
    bottom: '14%',
    flexDirection: 'row',
    borderRadius: 5,
    overflow: 'hidden',
  },
  sidebar: {
    width: '32%',
    paddingHorizontal: 5,
    paddingTop: 7,
    gap: 4,
  },
  work: {
    flex: 1,
    paddingHorizontal: 7,
    paddingTop: 7,
    gap: 4,
  },
  bubble: {
    alignSelf: 'flex-end',
    width: '46%',
    height: 7,
    borderRadius: 3.5,
  },
  line: {
    height: 3,
    borderRadius: 1.5,
  },
  plus: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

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
      flexShrink: 1,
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
    menuButton: {
      position: 'absolute',
      top: 6,
      right: 6,
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: appearance.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: appearance.border,
    },
    bar: {
      gap: 6,
      paddingTop: 2,
    },
    barTitle: {
      color: appearance.foreground,
      fontSize: 13,
      fontWeight: '600',
    },
    barButtons: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 8,
      marginTop: 2,
    },
    nameInput: {
      flex: 0,
      color: appearance.foreground,
      fontSize: 14,
    },
  });
