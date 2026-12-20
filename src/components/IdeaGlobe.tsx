import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry, LineString, Point, Position } from 'geojson';
import type { Idea } from '../types';
import { colorForCategory } from '../data';
import { greatCircleArc, idleSpeedFactor } from '../globe-motion';

interface IdeaGlobeProps {
  ideas: Idea[];
  latestId: string | null;
}

type Atlas = { objects: { countries: unknown } };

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
        properties: { id: idea.id, color: colorForCategory(idea.category), title: idea.title },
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

export function IdeaGlobe({ ideas, latestId }: IdeaGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const pulseRef = useRef<maplibregl.Marker | null>(null);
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
    const stageWidth = container.clientWidth;
    const globeZoom = Math.max(0.95, Math.min(2.7, 1.35 + Math.log2((stageWidth * 0.86) / 400)));
    const map = new maplibregl.Map({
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
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-left');

    let animationFrame = 0;
    let resumeTimer = 0;
    let interacting = false;
    let lastTime = performance.now();
    let secondsSinceInteraction = 0;
    let lastDecorationTime = 0;
    let dashStep = -1;
    let activePointer: { id: number; x: number; y: number } | null = null;

    // Purely visual ambient motion (breathing glow, flowing arc dashes, drifting starfield).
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
      if (!reduceMotion && !interacting && time - lastTime > 30) {
        const elapsed = Math.min(0.1, (time - lastTime) / 1_000);
        secondsSinceInteraction += elapsed;
        const center = map.getCenter();
        center.lng -= 2.4 * idleSpeedFactor(secondsSinceInteraction) * elapsed;
        map.setCenter(center);
        lastTime = time;
      }
      if (!reduceMotion && time - lastDecorationTime >= 50) {
        lastDecorationTime = time;
        decorate(time / 1_000);
      }
      animationFrame = requestAnimationFrame(rotate);
    };
    const pause = () => {
      interacting = true;
      secondsSinceInteraction = 0;
      setInteracted(true);
      container.dataset.rotationPaused = 'true';
      window.clearTimeout(resumeTimer);
    };
    const resume = () => {
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        interacting = false;
        container.dataset.rotationPaused = String(reduceMotion);
      }, 4500);
    };
    const recordCenter = () => {
      const center = map.getCenter();
      container.dataset.center = `${center.lng.toFixed(5)},${center.lat.toFixed(5)}`;
    };
    const beginPointerRotation = (event: PointerEvent) => {
      pause();
      activePointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      try { container.setPointerCapture(event.pointerId); } catch { /* capture is best-effort */ }
    };
    const rotateFromPointer = (event: PointerEvent) => {
      if (!activePointer || event.pointerId !== activePointer.id) return;
      const deltaX = event.clientX - activePointer.x;
      const deltaY = event.clientY - activePointer.y;
      if (deltaX || deltaY) {
        const center = map.getCenter();
        map.setCenter({
          lng: center.lng - deltaX * 0.28,
          lat: Math.max(-75, Math.min(75, center.lat + deltaY * 0.18)),
        });
        activePointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    };
    const endPointerRotation = (event: PointerEvent) => {
      if (!activePointer || event.pointerId !== activePointer.id) return;
      activePointer = null;
      try { container.releasePointerCapture(event.pointerId); } catch { /* already released */ }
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
      setReady(true);
      recordCenter();
      animationFrame = requestAnimationFrame(rotate);
    });
    map.on('move', recordCenter);
    map.on('dragstart', pause);
    map.on('zoomstart', pause);
    map.on('rotatestart', pause);
    map.on('dragend', resume);
    map.on('zoomend', resume);
    map.on('rotateend', resume);
    container.addEventListener('pointerdown', beginPointerRotation);
    container.addEventListener('pointermove', rotateFromPointer);
    container.addEventListener('pointerup', endPointerRotation);
    container.addEventListener('pointercancel', endPointerRotation);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.clearTimeout(resumeTimer);
      pulseRef.current?.remove();
      pulseRef.current = null;
      container.removeEventListener('pointerdown', beginPointerRotation);
      container.removeEventListener('pointermove', rotateFromPointer);
      container.removeEventListener('pointerup', endPointerRotation);
      container.removeEventListener('pointercancel', endPointerRotation);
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
    pulseRef.current = new maplibregl.Marker({ element: createPulseElement(), anchor: 'center' })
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
      <p className="globe-help">Drag to explore · Scroll to zoom</p>
    </section>
  );
}
