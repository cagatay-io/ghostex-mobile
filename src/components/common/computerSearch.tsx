/**
 * The search field over a list of computers, shown once there are more than eight, and what it lets through.
 *
 * CDXC:RemoteMachines 2026-12-27 DECISION:
 * User: "this machine picker here and almost everywhere in the app must be dropdown cuz some ppl will have lots of
 * machines". On the phone a computer is picked from a button that opens a list (ActionSheet, or the chat's own sheets),
 * with each computer's icon and name, never from a row of buttons, one per computer.
 * SEE-ALSO: apps/desktop/src/app/window/settings_modal/fields/computer_dropdown.rs (the desktop's).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { t } from '../../i18n';
import { useComputerLook } from '../../machines/computerIcons';
import { GhostexRadii } from '../../theme/palette';
import { useAppearance } from '../../theme/useAppearance';
import { ComputerIconGlyph } from '../sessions/ComputerIconGlyph';

/** As many computers as a list shows before it gets a search field. */
const PLAIN_LIST_MAX = 8;

export function useComputerSearch(
  count: number,
  open: boolean,
): { field: ReactNode; matches: (name: string) => boolean } {
  const appearance = useAppearance();
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);
  if (count <= PLAIN_LIST_MAX) return { field: null, matches: () => true };
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
  return {
    field: (
      <TextInput
        accessibilityLabel={t('Search')}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardAppearance={appearance.light ? 'light' : 'dark'}
        onChangeText={setQuery}
        placeholder={t('Search')}
        placeholderTextColor={appearance.muted}
        returnKeyType="search"
        style={[
          styles.field,
          { backgroundColor: appearance.input, borderColor: appearance.border, color: appearance.foreground },
        ]}
        value={query}
      />
    ),
    matches: (name) => {
      const lower = name.toLowerCase();
      return words.every((word) => lower.includes(word));
    },
  };
}

/** A computer's own icon with its letters, as the sessions list draws it. */
export function ComputerIcon({ machineId, size, color }: { machineId: string; size: number; color: string }) {
  return <ComputerIconGlyph look={useComputerLook(machineId)} size={size} color={color} />;
}

const styles = StyleSheet.create({
  field: {
    marginTop: 14,
    height: 44,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: GhostexRadii.input,
    fontSize: 15,
  },
});
