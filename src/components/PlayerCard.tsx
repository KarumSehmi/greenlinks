import type { Player } from '../core/graph.ts';
import { useApp } from '../lib/context.ts';
import { country, currentClub, shortPosition } from '../lib/playerMeta.ts';
import { Avatar } from './Avatar.tsx';

export function PlayerCard({ player, role }: { player: Player; role: 'start' | 'end' }) {
  const { data, openPlayer } = useApp();
  const graph = data.graph;
  const meta = [shortPosition(player.position), country(graph, player)].filter(Boolean).join(' · ');
  return (
    <button type="button" className={`pcard ${role}`} onClick={() => openPlayer(player.title)}>
      <Avatar title={player.title} name={player.name} size={64} ring="ring" />
      <span className="pcard-body">
        <span className="pcard-role">{role === 'start' ? 'From' : 'To'}</span>
        <span className="pcard-name">{player.name}</span>
        <span className="pcard-meta">{meta}</span>
        <span className="pcard-club">{currentClub(graph, player)}</span>
      </span>
    </button>
  );
}
