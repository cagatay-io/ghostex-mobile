import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { mixHex } from '../chat/native/cards/PillsStrip';

/** Send's place while there is nothing to send: a call about this chat (desktop `air_talk_button`). */
export function TalkButton({ color, onPress }: { color: string | null; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Talk"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color === null ? '#3f3f46' : mixHex(color, '#000000', 0.34),
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 10v4M8 6.5v11M12 3.5v17M16 7.5v9M20 10v4"
          stroke="#ffffff"
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      </Svg>
    </Pressable>
  );
}
