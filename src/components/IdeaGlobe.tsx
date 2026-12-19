import { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';
import type { Feature, FeatureCollection, GeoJsonProperties, Geometry, Point, Position } from 'geojson';
import type { Idea } from '../types';
import { colorForCategory } from '../data';
import {
  GLOBE_PHYSICS,
  angularSpeed,
  dragRotationDelta,
  integrateAngularMotion,
  sampleAngularVelocity,
  type GlobeVector,
} from '../globe-physics';

interface IdeaGlobeProps {
  ideas: Idea[];
  latestId: string | null;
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
        properties: { id: idea.id, color: colorForCategory(idea.category), title: idea.title },
      }];
    }),
  };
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
  const pulseRef = useRef<Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const points = useMemo(() => pointCollection(ideas), [ideas]);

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
    let lastFrameTime = performance.now();
    let motionState: GlobeMotionState = reduceMotion ? 'reduced' : 'idle';
    let angularVelocity: GlobeVector = { longitude: 0, latitude: 0 };
    let activePointer: { id: number; x: number; y: number; time: number; moved: boolean } | null = null;

    const writeAngularSpeed = () => {
      container.dataset.angularSpeed = angularSpeed(angularVelocity).toFixed(3);
    };
    const setMotion = (next: GlobeMotionState) => {
      if (motionState === next) return;
      motionState = next;
      container.dataset.motion = next;
    };

    const rotate = (time: number) => {
      const frameSeconds = Math.max(0, Math.min(GLOBE_PHYSICS.maxFrameSeconds, (time - lastFrameTime) / 1_000));
      lastFrameTime = time;
      if (!reduceMotion && !activePointer) {
        if (angularSpeed(angularVelocity) > GLOBE_PHYSICS.stopAngularSpeed) {
          idleElapsedSeconds = 0;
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
          if (idleElapsedSeconds >= GLOBE_PHYSICS.idleFrameSeconds) {
            const center = map.getCenter();
            map.setCenter({
              lng: center.lng + GLOBE_PHYSICS.autoLongitudeSpeed * idleElapsedSeconds,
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
      animationFrame = requestAnimationFrame(rotate);
    };
    const pause = (state: GlobeMotionState = 'paused') => {
      interacting = true;
      idleElapsedSeconds = 0;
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
          id: event.pointerId,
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
      <div className="starfield" aria-hidden="true" />
      <div className="globe-halo" aria-hidden="true" />
      <div
        ref={containerRef}
        className="globe-map"
        data-testid="globe"
        data-ready={String(ready)}
        data-interacted={String(interacted)}
        data-point-count={String(points.features.length)}
        onPointerDownCapture={() => setInteracted(true)}
      />
      <p className="globe-help">Drag or flick to spin · Scroll to zoom</p>
    </section>
  );
}
