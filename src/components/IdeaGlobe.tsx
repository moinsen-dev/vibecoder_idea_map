import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry, LineString, Point, Position } from 'geojson';
import type { Idea } from '../types';
import { colorForType } from '../data';
import {
  GLOBE_PHYSICS,
  angularSpeed,
  dragRotationDelta,
  greatCircleArc,
  idleSpeedFactor,
  integrateAngularMotion,
  sampleAngularVelocity,
  type GlobeVector,
} from '../globe-physics';

interface IdeaGlobeProps {
  ideas: Idea[];
  latestId: string | null;
  onSelectIdea?: (id: string) => void;
  children?: ReactNode;
}

type Atlas = { objects: { countries: unknown } };
type GlobeMotionState = 'idle' | 'dragging' | 'coasting' | 'paused' | 'reduced';

// MapLibre 6 resolves its worker from a runtime URL that bundlers cannot follow; point it at the emitted asset.
setWorkerUrl(maplibreWorkerUrl);

const countries = feature(
  worldAtlas as Parameters<typeof feature>[0],
  (worldAtlas as Atlas).objects.countries as Parameters<typeof feature>[1],
) as unknown as FeatureCollection<Geometry, { name?: string }>;

const aliases: Record<string, string> = {
  'United States': 'United States of America',
  'Czechia': 'Czech Rep.',
  'Bosnia & Herzegovina': 'Bosnia and Herz.',
  'Dominican Republic': 'Dominican Rep.',
  'Equatorial Guinea': 'Eq. Guinea',
  'South Sudan': 'S. Sudan',
  'Central African Republic': 'Central African Rep.',
  'Democratic Republic of the Congo': 'Dem. Rep. Congo',
  'Republic of the Congo': 'Congo',
};

function visitPositions(value: unknown, callback: (position: Position) => void): void {
  if (!Array.isArray(value)) return;
  if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
    callback(value as Position);
    return;
  }
  value.forEach((child) => visitPositions(child, callback));
}

function coordinateForCountry(countryCode: string): [number, number] | null {
  let displayName: string;
  try {
    displayName = new Intl.DisplayNames(['en'], { type: 'region' }).of(countryCode.toUpperCase()) ?? countryCode;
  } catch {
    return null;
  }
  const expected = aliases[displayName] ?? displayName;
  const country = countries.features.find((item) => item.properties?.name === expected);
  if (!country) return null;
  const longitudes: number[] = [];
  const latitudes: number[] = [];
  visitPositions((country.geometry as { coordinates?: unknown }).coordinates, (position) => {
    longitudes.push(position[0]);
    latitudes.push(position[1]);
  });
  if (!longitudes.length) return null;
  longitudes.sort((a, b) => a - b);
  latitudes.sort((a, b) => a - b);
  const middle = Math.floor(longitudes.length / 2);
  return [longitudes[middle], latitudes[middle]];
}

function ideaCoordinate(idea: Idea): [number, number] | null {
  if (typeof idea.longitude === 'number' && typeof idea.latitude === 'number') return [idea.longitude, idea.latitude];
  return idea.countryCode ? coordinateForCountry(idea.countryCode) : null;
}

function pointCollection(ideas: Idea[]): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: ideas.flatMap((idea): Feature<Point, GeoJsonProperties>[] => {
      const coordinates = ideaCoordinate(idea);
      if (!coordinates) return [];
      return [{
        type: 'Feature',
        id: idea.id,
        geometry: { type: 'Point', coordinates },
        properties: { id: idea.id, color: colorForType(idea.type), title: idea.title },
      }];
    }),
  };
}

const MAX_ARC_IDEAS = 10;
const ARC_DASH_STEPS: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
];

/** Great-circle links between the newest located ideas; identical or near-identical places produce no arc. */
function arcCollection(ideas: Idea[]): FeatureCollection<LineString> {
  const located = ideas
    .map(ideaCoordinate)
    .filter((coordinate): coordinate is [number, number] => coordinate !== null)
    .slice(0, MAX_ARC_IDEAS);
  const seen = new Set<string>();
  const features: Feature<LineString>[] = [];
  for (let index = 1; index < located.length; index += 1) {
    const from = located[index];
    const to = located[index - 1];
    if (Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) < 0.5) continue;
    const key = `${from.join(',')}>${to.join(',')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: greatCircleArc(from, to) },
    });
  }
  return { type: 'FeatureCollection', features };
}

function createPulseElement(): HTMLDivElement {
  const element = document.createElement('div');
  element.className = 'globe-pulse';
  for (const tag of ['span', 'i', 'b'] as const) {
    element.append(document.createElement(tag));
  }
  return element;
}

export function IdeaGlobe({ ideas, latestId, onSelectIdea, children }: IdeaGlobeProps) {
  const selectRef = useRef(onSelectIdea);
  selectRef.current = onSelectIdea;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pulseRef = useRef<Marker | null>(null);
  const starfieldRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const points = useMemo(() => pointCollection(ideas), [ideas]);
  const arcs = useMemo(() => arcCollection(ideas), [ideas]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const container = containerRef.current;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    container.dataset.reducedMotion = String(reduceMotion);
    container.dataset.rotationPaused = String(reduceMotion);
    container.dataset.physics = 'inertia-v1';
    container.dataset.motion = reduceMotion ? 'reduced' : 'idle';
    container.dataset.angularSpeed = '0.000';
    const stageWidth = container.clientWidth;
    const globeZoom = Math.max(0.95, Math.min(2.7, 1.35 + Math.log2((stageWidth * 0.86) / 400)));
    const map = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {},
        layers: [{ id: 'space', type: 'background', paint: { 'background-color': '#01040b' } }],
      },
      center: [7, 28],
      zoom: globeZoom,
      minZoom: 0.7,
      maxZoom: 5,
      attributionControl: false,
      renderWorldCopies: false,
      dragPan: false,
      dragRotate: false,
      pitchWithRotate: false,
      canvasContextAttributes: { antialias: true },
    });
    mapRef.current = map;
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-left');

    let animationFrame = 0;
    let resumeTimer = 0;
    let interacting = false;
    let idleElapsedSeconds = 0;
    let secondsSinceInteraction = 0;
    let lastDecorationTime = 0;
    let dashStep = -1;
    let lastFrameTime = performance.now();
    let motionState: GlobeMotionState = reduceMotion ? 'reduced' : 'idle';
    let angularVelocity: GlobeVector = { longitude: 0, latitude: 0 };
    // Points are a few pixels wide: a click anywhere within 10 px of one opens it.
    const pointNear = (point: { x: number; y: number }) => (map.getLayer('idea-points')
      ? map.queryRenderedFeatures(
        [[point.x - 10, point.y - 10], [point.x + 10, point.y + 10]],
        { layers: ['idea-points'] },
      )[0]
      : undefined);
    let activePointer: { id: number; x: number; y: number; time: number; moved: boolean; startX: number; startY: number } | null = null;

    const writeAngularSpeed = () => {
      container.dataset.angularSpeed = angularSpeed(angularVelocity).toFixed(3);
    };
    const setMotion = (next: GlobeMotionState) => {
      if (motionState === next) return;
      motionState = next;
      container.dataset.motion = next;
    };

    // Purely visual ambient motion (breathing glow, flowing arc dashes, drifting starfield); never moves the globe itself.
    const decorate = (seconds: number) => {
      if (map.getLayer('idea-glow')) {
        map.setPaintProperty('idea-glow', 'circle-radius', 8 + 3.5 * Math.sin(seconds * 1.7));
        map.setPaintProperty('idea-glow', 'circle-opacity', 0.34 + 0.12 * Math.sin(seconds * 1.7 + 1));
      }
      const nextStep = Math.floor(seconds * 12) % ARC_DASH_STEPS.length;
      if (nextStep !== dashStep && map.getLayer('idea-arcs')) {
        dashStep = nextStep;
        map.setPaintProperty('idea-arcs', 'line-dasharray', ARC_DASH_STEPS[nextStep]);
      }
      const stars = starfieldRef.current;
      if (stars) {
        const longitude = map.getCenter().lng;
        stars.style.backgroundPosition = `${(-longitude * 1.6).toFixed(1)}px 0, ${(29 - longitude * 3.2).toFixed(1)}px 18px`;
      }
    };

    const rotate = (time: number) => {
      const frameSeconds = Math.max(0, Math.min(GLOBE_PHYSICS.maxFrameSeconds, (time - lastFrameTime) / 1_000));
      lastFrameTime = time;
      if (!reduceMotion && !activePointer) {
        if (angularSpeed(angularVelocity) > GLOBE_PHYSICS.stopAngularSpeed) {
          idleElapsedSeconds = 0;
          secondsSinceInteraction = 0;
          const center = map.getCenter();
          const next = integrateAngularMotion(
            { longitude: center.lng, latitude: center.lat },
            angularVelocity,
            frameSeconds,
          );
          angularVelocity = next.velocity;
          map.setCenter({ lng: next.center.longitude, lat: next.center.latitude });
          writeAngularSpeed();
          if (angularSpeed(angularVelocity) > GLOBE_PHYSICS.stopAngularSpeed) {
            setMotion('coasting');
          } else if (interacting) {
            setMotion('paused');
          } else {
            container.dataset.rotationPaused = 'false';
            setMotion('idle');
          }
        } else if (!interacting && frameSeconds > 0) {
          idleElapsedSeconds += frameSeconds;
          secondsSinceInteraction += frameSeconds;
          if (idleElapsedSeconds >= GLOBE_PHYSICS.idleFrameSeconds) {
            const center = map.getCenter();
            map.setCenter({
              lng: center.lng + GLOBE_PHYSICS.autoLongitudeSpeed * idleSpeedFactor(secondsSinceInteraction) * idleElapsedSeconds,
              lat: center.lat,
            });
            idleElapsedSeconds = 0;
          }
          container.dataset.rotationPaused = 'false';
          setMotion('idle');
        } else {
          idleElapsedSeconds = 0;
          setMotion('paused');
        }
      }
      if (!reduceMotion && time - lastDecorationTime >= 50) {
        lastDecorationTime = time;
        decorate(time / 1_000);
      }
      animationFrame = requestAnimationFrame(rotate);
    };
    const pause = (state: GlobeMotionState = 'paused') => {
      interacting = true;
      idleElapsedSeconds = 0;
      secondsSinceInteraction = 0;
      angularVelocity = { longitude: 0, latitude: 0 };
      writeAngularSpeed();
      setInteracted(true);
      container.dataset.rotationPaused = 'true';
      setMotion(state);
      window.clearTimeout(resumeTimer);
    };
    const resume = () => {
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        interacting = false;
        if (reduceMotion) {
          container.dataset.rotationPaused = 'true';
          setMotion('reduced');
        } else if (angularSpeed(angularVelocity) <= GLOBE_PHYSICS.stopAngularSpeed) {
          container.dataset.rotationPaused = 'false';
          setMotion('idle');
        }
      }, 4500);
    };
    const recordCenter = () => {
      const center = map.getCenter();
      container.dataset.center = `${center.lng.toFixed(5)},${center.lat.toFixed(5)}`;
    };
    const beginPointerRotation = (event: PointerEvent) => {
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      if ((event.target as Element | null)?.closest('.maplibregl-control-container')) {
        pause('paused');
        resume();
        return;
      }
      pause('dragging');
      activePointer = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        time: performance.now(),
        moved: false,
        startX: event.clientX,
        startY: event.clientY,
      };
      try { container.setPointerCapture(event.pointerId); } catch { /* capture is best-effort */ }
    };
    const rotateFromPointer = (event: PointerEvent) => {
      if (!activePointer || event.pointerId !== activePointer.id) return;
      const deltaX = event.clientX - activePointer.x;
      const deltaY = event.clientY - activePointer.y;
      if (deltaX || deltaY) {
        event.preventDefault();
        const now = performance.now();
        const delta = dragRotationDelta(deltaX, deltaY, container.clientWidth, container.clientHeight);
        const center = map.getCenter();
        map.setCenter({
          lng: center.lng + delta.longitude,
          lat: Math.max(-GLOBE_PHYSICS.maxLatitude, Math.min(GLOBE_PHYSICS.maxLatitude, center.lat + delta.latitude)),
        });
        angularVelocity = sampleAngularVelocity(
          angularVelocity,
          delta,
          (now - activePointer.time) / 1_000,
        );
        writeAngularSpeed();
        setMotion('dragging');
        activePointer = {
          ...activePointer,
          x: event.clientX,
          y: event.clientY,
          time: now,
          moved: activePointer.moved || Math.abs(deltaX) + Math.abs(deltaY) > 1,
        };
      }
    };
    const endPointerRotation = (event: PointerEvent) => {
      if (!activePointer || event.pointerId !== activePointer.id) return;
      const moved = activePointer.moved;
      // Pointer capture keeps MapLibre's own click from firing, so a press that barely moved is the click.
      if (Math.hypot(event.clientX - activePointer.startX, event.clientY - activePointer.startY) < 6) {
        const bounds = container.getBoundingClientRect();
        const hit = pointNear({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
        const id = hit?.properties?.id;
        if (typeof id === 'string') selectRef.current?.(id);
      }
      activePointer = null;
      try { container.releasePointerCapture(event.pointerId); } catch { /* already released */ }
      if (reduceMotion || !moved) angularVelocity = { longitude: 0, latitude: 0 };
      writeAngularSpeed();
      setMotion(reduceMotion
        ? 'reduced'
        : angularSpeed(angularVelocity) > GLOBE_PHYSICS.stopAngularSpeed ? 'coasting' : 'paused');
      resume();
    };
    const cancelPointerRotation = (event: PointerEvent) => {
      if (!activePointer || event.pointerId !== activePointer.id) return;
      activePointer = null;
      angularVelocity = { longitude: 0, latitude: 0 };
      writeAngularSpeed();
      setMotion(reduceMotion ? 'reduced' : 'paused');
      resume();
    };
    const pauseForWheelZoom = () => {
      pause('paused');
      resume();
    };

    map.on('load', () => {
      map.setProjection({ type: 'globe' });
      map.addSource('countries', { type: 'geojson', data: countries });
      map.addLayer({
        id: 'country-fill',
        type: 'fill',
        source: 'countries',
        paint: { 'fill-color': '#062148', 'fill-opacity': 0.76 },
      });
      map.addLayer({
        id: 'country-lines',
        type: 'line',
        source: 'countries',
        paint: { 'line-color': '#2d77c6', 'line-opacity': 0.82, 'line-width': 0.75 },
      });
      map.addSource('arcs', { type: 'geojson', data: arcs });
      map.addLayer({
        id: 'idea-arcs-base',
        type: 'line',
        source: 'arcs',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#ceff28', 'line-opacity': 0.14, 'line-width': 1.1 },
      });
      map.addLayer({
        id: 'idea-arcs',
        type: 'line',
        source: 'arcs',
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#ceff28', 'line-opacity': 0.7, 'line-width': 1.4, 'line-dasharray': ARC_DASH_STEPS[0] },
      });
      map.addSource('ideas', { type: 'geojson', data: points });
      map.addLayer({
        id: 'idea-glow',
        type: 'circle',
        source: 'ideas',
        paint: {
          'circle-radius': 7,
          'circle-blur': 1,
          'circle-opacity': 0.38,
          'circle-color': ['get', 'color'],
        },
      });
      map.addLayer({
        id: 'idea-points',
        type: 'circle',
        source: 'ideas',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 0, 2.1, 4, 4],
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#f7ffd8',
          'circle-stroke-width': 0.5,
        },
      });
      map.on('mousemove', (event) => {
        map.getCanvas().style.cursor = pointNear(event.point) ? 'pointer' : '';
      });
      setReady(true);
      recordCenter();
      animationFrame = requestAnimationFrame(rotate);
    });
    map.on('move', recordCenter);
    container.addEventListener('pointerdown', beginPointerRotation);
    container.addEventListener('pointermove', rotateFromPointer);
    container.addEventListener('pointerup', endPointerRotation);
    container.addEventListener('pointercancel', cancelPointerRotation);
    container.addEventListener('wheel', pauseForWheelZoom, { passive: true });

    return () => {
      cancelAnimationFrame(animationFrame);
      window.clearTimeout(resumeTimer);
      pulseRef.current?.remove();
      pulseRef.current = null;
      container.removeEventListener('pointerdown', beginPointerRotation);
      container.removeEventListener('pointermove', rotateFromPointer);
      container.removeEventListener('pointerup', endPointerRotation);
      container.removeEventListener('pointercancel', cancelPointerRotation);
      container.removeEventListener('wheel', pauseForWheelZoom);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource('ideas') as GeoJSONSource | undefined)?.setData(points);
  }, [points, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource('arcs') as GeoJSONSource | undefined)?.setData(arcs);
  }, [arcs, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !latestId) return;
    const latest = ideas.find((idea) => idea.id === latestId);
    const coordinates = latest ? ideaCoordinate(latest) : null;
    pulseRef.current?.remove();
    pulseRef.current = null;
    if (containerRef.current) delete containerRef.current.dataset.pulseId;
    if (!coordinates) return;
    if (containerRef.current) containerRef.current.dataset.pulseId = latestId;
    pulseRef.current = new Marker({ element: createPulseElement(), anchor: 'center' })
      .setLngLat(coordinates)
      .addTo(map);
    const timer = window.setTimeout(() => {
      pulseRef.current?.remove();
      pulseRef.current = null;
      if (containerRef.current?.dataset.pulseId === latestId) {
        delete containerRef.current.dataset.pulseId;
      }
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [ideas, latestId, ready]);

  return (
    <section className="globe-stage" aria-label="Interactive live world view" id="live">
      <div ref={starfieldRef} className="starfield" aria-hidden="true" />
      <div className="globe-halo" aria-hidden="true" />
      <div
        ref={containerRef}
        className="globe-map"
        data-testid="globe"
        data-ready={String(ready)}
        data-interacted={String(interacted)}
        data-point-count={String(points.features.length)}
        data-arc-count={String(arcs.features.length)}
        onPointerDownCapture={() => setInteracted(true)}
      />
      <p className="globe-help">Drag to spin · Scroll to zoom · Click a point</p>
      {children}
    </section>
  );
}
