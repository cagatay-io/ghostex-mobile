/** What a held approval's menu says above Allow and Deny: why the agent asks, then exactly what it would run and where. */

import { StyleSheet, Text, View } from 'react-native';

import { ApprovalCommandBox } from '../../chat/native/cards/ApprovalText';
import { nameWithBreaks } from '../../components/common/nameBreaks';
import type { ContextMenuItem } from '../../components/sessions/ContextMenu';
import { InboxCopy } from '../../copy';
import type { InboxItem } from '../../inbox/list';
import { useAppearance } from '../../theme/useAppearance';

type Allows = NonNullable<InboxItem['allows']>;

/** `masked`: the menu masks its own words in Broadcast mode, but not what is drawn here. */
export function approvalMenuItems(allows: Allows, masked: (words: string) => string): ContextMenuItem[] {
  return [
    {
      kind: 'custom',
      key: 'allows',
      render: () => (
        <WhatItAllows
          code={masked(allows.code)}
          path={masked(allows.path)}
          more={masked(allows.more)}
          why={masked(allows.why)}
        />
      ),
    },
    { kind: 'separator', key: 'allows-line' },
  ];
}

function WhatItAllows({ code, path, more, why }: Allows) {
  const appearance = useAppearance();
  return (
    <View style={styles.column}>
      {why.length > 0 ? <Text style={[styles.why, { color: appearance.foreground }]}>{why}</Text> : null}
      {/* `compact`: no scroll box of its own, so no end of a long command is out of sight above Allow. */}
      {code.length > 0 ? <ApprovalCommandBox display={null} command={code} shell={false} cut={more} compact /> : null}
      {path.length > 0 ? (
        <Text style={[styles.path, { color: appearance.muted }]}>
          {InboxCopy.inFolder.replace('{path}', nameWithBreaks(path))}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { paddingHorizontal: 10, paddingTop: 2, paddingBottom: 6, gap: 8 },
  why: { fontSize: 14, lineHeight: 19 },
  path: { fontSize: 12, lineHeight: 16 },
});
