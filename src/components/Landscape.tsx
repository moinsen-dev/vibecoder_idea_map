import { useMemo, useState } from 'react';
import { colorForType } from '../data';
import type { LandscapeData, Neighbour } from '../types';

interface LandscapeProps {
  data: LandscapeData | null;
  /** The projects the current question landed next to; empty while nobody asked anything. */
  near: Neighbour[];
  /** True once the local AI found nothing that does the job. */
  open: boolean;
  ownId?: string | null;
  onOpen: (id: string) => void;
}

const WIDTH = 1000;
const HEIGHT = 600;
const PAD_X = 70;
const PAD_Y = 56;
const toX = (value: number) => PAD_X + value * (WIDTH - 2 * PAD_X);
const toY = (value: number) => PAD_Y + value * (HEIGHT - 2 * PAD_Y);

/** Projects placed by topic instead of by country. The list beside it carries the same content for keyboards and screen readers. */
export function Landscape({ data, near, open, ownId, onOpen }: LandscapeProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const points = data?.points ?? [];
  const byId = useMemo(() => new Map(points.map((point) => [point.id, point])), [points]);
  const matches = near.filter((idea) => idea.relation !== 'different' && byId.has(idea.id));

  const spot = useMemo(() => {
    const own = ownId ? byId.get(ownId) : undefined;
    if (own) return { x: toX(own.x), y: toY(own.y) };
    const anchors = near.slice(0, 3).flatMap((idea) => {
      const point = byId.get(idea.id);
      return point ? [{ point, weight: Math.max(idea.closeness, 0.01) ** 6 }] : [];
    });
    const total = anchors.reduce((sum, anchor) => sum + anchor.weight, 0);
    if (!total) return null;
    // Slightly beside the weighted centre, so the marker never hides the project it landed on.
    return {
      x: toX(anchors.reduce((sum, anchor) => sum + anchor.point.x * anchor.weight, 0) / total) + 16,
      y: toY(anchors.reduce((sum, anchor) => sum + anchor.point.y * anchor.weight, 0) / total) - 16,
    };
  }, [byId, near, ownId]);

  const dot = points.length > 300 ? 3.6 : 5;
  const nearIds = new Set(matches.map((idea) => idea.id));
  const label = hovered ? byId.get(hovered) : undefined;

  return (
    <figure className="landscape">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`Topic map with ${points.length} projects. Projects close to each other solve similar problems.`}>
        {spot ? matches.map((idea) => {
          const point = byId.get(idea.id)!;
          return <line key={idea.id} className="landscape-link" x1={spot.x} y1={spot.y} x2={toX(point.x)} y2={toY(point.y)} />;
        }) : null}
        {points.map((point) => (
          <circle
            key={point.id}
            className={`landscape-point${nearIds.has(point.id) ? ' near' : near.length ? ' faded' : ''}`}
            cx={toX(point.x)} cy={toY(point.y)} r={nearIds.has(point.id) ? 8 : dot}
            fill={colorForType(point.type)}
            onClick={() => onOpen(point.id)}
            onMouseEnter={() => setHovered(point.id)}
            onMouseLeave={() => setHovered(null)}
          />
        ))}
        {data?.regions.map((region) => (
          <text key={region.label} className="landscape-region" x={toX(region.x)} y={toY(region.y)} textAnchor="middle">{region.label}</text>
        ))}
        {spot ? (
          <g className={`landscape-spot${open ? ' open' : ''}`} transform={`translate(${spot.x} ${spot.y})`}>
            <circle r={open ? 34 : 15} />
            <circle className="core" r="5" />
          </g>
        ) : null}
        {label ? (
          <text className="landscape-name" x={Math.min(Math.max(toX(label.x), 150), WIDTH - 150)} y={toY(label.y) - 15} textAnchor="middle">
            {label.title.length > 44 ? `${label.title.slice(0, 43)}…` : label.title}
          </text>
        ) : null}
      </svg>
      <figcaption>
        {points.length
          ? `${points.length} projects by topic. Neighbours solve similar problems; empty space is unexplored.`
          : 'Placing projects by topic…'}
      </figcaption>
    </figure>
  );
}
