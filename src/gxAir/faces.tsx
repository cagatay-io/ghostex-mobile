/**
 * Gx Air's faces: every project's ghost with the project's icon at its bottom right, as on the desktop.
 *
 * CDXC:GxAir 2026-12-26 SEE-ALSO: apps/desktop/src/app/gx_air/faces.rs in the main repo, with the same colours,
 * expressions and way of picking them, so a project has one ghost on every device.
 */

import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import GbotFace, { GbotGhost } from '../components/sessions/GbotFace';
import { StarGlyph } from '../components/sessions/icons';
import { ProjectIcon } from '../components/sessions/rows';
import type { AirProject } from '../contract/airList';
import type { GbotGhostFace } from '../contract/gbots';

/** Those a project gets before one is chosen. */
const COLORS = ['#db942f', '#4fae78', '#e0559f', '#8767da', '#e2574c', '#4c84ea', '#2aa6a0'] as const;
const EXPRESSIONS: readonly GbotGhostFace[] = ['happy', 'wink', 'cheek', 'specs', 'eyes', 'sleepy'];
export const GX_AI_COLOR = '#4c84ea';
/** The small one of a face's two parts, of the big one's size. */
const BADGE = 0.55;

/** Which of the two is the big one, for every project (the computer's `gxAirShowBig`). */
export type BigFace = 'ghost' | 'icon';

/** Which ghost an id has: always the same one. */
function pick(id: string, choices: number): number {
  let sum = 7;
  for (const byte of new TextEncoder().encode(id)) sum = (Math.imul(sum, 31) + byte) >>> 0;
  return (sum >>> 4) % choices;
}

/** The chosen colour, else the one of the icon chosen in Gx Max, else one of its own. */
export function ghostColor(project: AirProject): string {
  const chosen = [project.ghostColor, project.header.icon.glyphColor].find((color) => /^#[0-9a-f]{6}$/i.test(color));
  return chosen ?? COLORS[pick(project.faceId, COLORS.length)] ?? COLORS[0];
}

function expression(id: string): GbotGhostFace {
  return EXPRESSIONS[pick(id, EXPRESSIONS.length)] ?? 'eyes';
}

function WithBadge({
  big,
  badge,
  behind,
  size,
}: {
  big: ReactElement;
  badge: ReactElement;
  behind: string;
  size: number;
}) {
  const side = size * BADGE;
  return (
    <View style={{ width: size, height: size }}>
      {big}
      <View
        style={[
          styles.badge,
          {
            left: size - side * 0.72,
            top: size - side * 0.78,
            borderRadius: side * 0.3,
            backgroundColor: behind,
          },
        ]}
      >
        {badge}
      </View>
    </View>
  );
}

/** `behind`: what the face stands on, which shows through neither of the two. */
export function ProjectFace({
  project,
  big,
  behind,
  size,
}: {
  project: AirProject;
  big: BigFace;
  behind: string;
  size: number;
}) {
  const small = size * BADGE;
  const ghost = (side: number) => (
    <GbotFace face={`ghost:${expression(project.faceId)}`} color={ghostColor(project)} size={side} />
  );
  const icon = (side: number) => <ProjectIcon icon={project.header.icon} title={project.title} size={side} />;
  return big === 'icon' ? (
    <WithBadge big={icon(size)} badge={ghost(small)} behind="transparent" size={size} />
  ) : (
    <WithBadge big={ghost(size)} badge={icon(small)} behind={behind} size={size} />
  );
}

/** One of a project's other chats: the project's colour with an expression of its own. */
export function ChatFace({ project, sessionId, size }: { project: AirProject; sessionId: string; size: number }) {
  const id = `combined-session:${project.header.projectId}:${sessionId}`;
  return <GbotGhost color={ghostColor(project)} expression={expression(id)} size={size} />;
}

export function GxAiFace({ ink, behind, size }: { ink: string; behind: string; size: number }) {
  const side = size * BADGE;
  return (
    <WithBadge
      big={<GbotGhost color={GX_AI_COLOR} expression="eyes" size={size} />}
      badge={
        <View style={[styles.star, { width: side, height: side }]}>
          <StarGlyph size={side * 0.62} color={ink} filled />
        </View>
      }
      behind={behind}
      size={size}
    />
  );
}

const styles = StyleSheet.create({
  badge: { position: 'absolute' },
  star: { alignItems: 'center', justifyContent: 'center' },
});
