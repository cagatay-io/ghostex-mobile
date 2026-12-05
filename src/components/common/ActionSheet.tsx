/**
 * Generic action sheet: the app's dialog sheet (`HostedDialogSheet`) with a title/subtitle header and a scrollable
 * list of choice rows (label + optional detail line, destructive tint, disabled state, radio mark), the same rows
 * `showAlert()` draws for three or more choices. Half folded like a laptop it starts below the fold and its list
 * scrolls inside.
 */

import { useConfirmInPlace } from './confirmInPlace';
import { HostedDialogSheet } from './dialog/AlertHost';
import { DialogMessage, DialogRow, DialogRows, DialogTitle } from './dialog/DialogParts';

export type ActionSheetItem = {
  key: string;
  label: string;
  /** Muted description line under the label. */
  detail?: string;
  /** Keeps `detail` on one line, cut with an ellipsis. */
  detailOneLine?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** The quiet "Recommended" after the label. */
  recommended?: boolean;
  /** Set on every row of a sheet that picks one choice: the row is a radio button, on when true. */
  selected?: boolean;
  /**
   * The row asks "Are you sure?" in its own place before it acts (./confirmInPlace.ts): the first tap changes its
   * label and keeps the sheet open, a second tap at least 200 ms later runs `onPress`.
   */
  confirm?: boolean;
  onPress: () => void;
};

export type ActionSheetProps = {
  visible: boolean;
  title: string;
  subtitle?: string;
  items: ActionSheetItem[];
  onClose: () => void;
};

export default function ActionSheet({ visible, title, subtitle, items, onClose }: ActionSheetProps) {
  const confirm = useConfirmInPlace(visible);
  return (
    <HostedDialogSheet visible={visible} onDismiss={onClose} accessibilityLabel={title}>
      <DialogTitle>{title}</DialogTitle>
      {subtitle !== undefined && subtitle.length > 0 ? <DialogMessage>{subtitle}</DialogMessage> : null}
      <DialogRows>
        {items.map((item) => (
          <DialogRow
            key={item.key}
            label={confirm.label(item.key, item.label)}
            {...(item.detail !== undefined ? { detail: item.detail } : {})}
            destructive={item.destructive === true}
            disabled={item.disabled === true}
            recommended={item.recommended === true}
            detailOneLine={item.detailOneLine === true}
            {...(item.selected !== undefined ? { selected: item.selected } : {})}
            onPress={() => {
              if (item.confirm === true) confirm.press(item.key, item.onPress);
              else {
                confirm.disarm();
                item.onPress();
              }
            }}
          />
        ))}
      </DialogRows>
    </HostedDialogSheet>
  );
}
