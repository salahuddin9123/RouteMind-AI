import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import L from 'leaflet';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Map as MapIcon, Globe, Box, Eye, RotateCcw, Navigation, Info,
  ArrowUp, ArrowDown, ArrowLeft, ArrowRight, ZoomIn, ZoomOut,
  Play, Square, X, Building2, Layers, Plus, AlertTriangle
} from 'lucide-react';
import { useApp } from '../context';
import type { CampusMapMode, RoomEntry } from '../types';
import buildingsData from '../data/buildings.json';
import roomsData from '../data/rooms.json';
import {
  CAMPUS_CENTER,
  CAMPUS_GATES,
  CAMPUS_PARKING,
  getWaypointById,
  isWebGLAvailable,
} from '../data/campusConfig';

function computeBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function createBuildingLeafletIcon(roman: string, shortName: string, isHighlighted = false): L.DivIcon {
  const bg = isHighlighted ? '#0284c7' : '#2563eb';
  const border = isHighlighted ? '2px solid #7dd3fc' : '2px solid #ffffff';
  const shadow = isHighlighted ? '0 0 14px rgba(56,189,248,0.85)' : '0 2px 8px rgba(0,0,0,0.5)';
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;transform:translate(-50%,-100%);">
      <div style="background:${bg};color:#fff;border:${border};box-shadow:${shadow};border-radius:8px;padding:2px 6px;font-size:10px;font-weight:800;white-space:nowrap;letter-spacing:0.2px;">
        ${roman} · ${shortName}
      </div>
      <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${bg};margin-top:-1px;"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function createPointLeafletIcon(color: string, text: string): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="transform:translate(-50%,-50%);background:${color};color:#fff;border:2px solid #fff;border-radius:999px;padding:2px 7px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.55);cursor:pointer;">${text}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

interface CampusMapProps {
  routeFrom: string;
  routeTo: string;
  orderedStops?: string[];
  routeMode?: 'normal' | 'running-late' | 'after-dark' | 'parking' | 'tour';
  showParking?: boolean;
  onSelectOrigin?: (id: string) => void;
  onSelectDest?: (id: string) => void;
  onAddStop?: (id: string) => void;
  onSelectBuilding?: (id: string | null) => void;
  selectedBuildingId?: string | null;
  flyThroughSignal?: number;
  initialMode?: CampusMapMode;
}

export function CampusMap({
  routeFrom,
  routeTo,
  orderedStops,
  routeMode = 'normal',
  showParking = false,
  onSelectOrigin,
  onSelectDest,
  onAddStop,
  onSelectBuilding,
  selectedBuildingId,
  flyThroughSignal = 0,
  initialMode,
}: CampusMapProps) {
  const { state } = useApp();
  const webglOk = useMemo(() => isWebGLAvailable(), []);
  const [mapLibreFailed, setMapLibreFailed] = useState(false);

  const defaultMode: CampusMapMode = initialMode || (webglOk ? '3d' : 'normal');
  const [mode, setMode] = useState<CampusMapMode>(defaultMode);
  const [isFlying, setIsFlying] = useState(false);
  const [cardBuildingId, setCardBuildingId] = useState<string | null>(null);
  const [mapNotice, setMapNotice] = useState<string | null>(
    !webglOk ? 'WebGL is unavailable in this browser — showing 2D OpenStreetMap fallback.' : null
  );

  // Sync card when user selects a building externally (e.g. room finder or AI button)
  useEffect(() => {
    if (selectedBuildingId) {
      setCardBuildingId(selectedBuildingId);
    }
  }, [selectedBuildingId]);

  const effectiveMode: CampusMapMode =
    (!webglOk || mapLibreFailed) && (mode === '3d' || mode === 'street') ? 'normal' : mode;

  // Build ordered waypoint array for active route
  const routeWaypoints = useMemo(() => {
    const ids =
      orderedStops && orderedStops.length >= 2
        ? orderedStops
        : routeFrom && routeTo && routeFrom !== routeTo
          ? [routeFrom, routeTo]
          : [];
    return ids.map((id) => getWaypointById(id)).filter((w): w is NonNullable<typeof w> => Boolean(w));
  }, [orderedStops, routeFrom, routeTo]);

  // Leaflet refs
  const leafletContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const leafletLayersRef = useRef<{
    buildings: L.LayerGroup;
    facilities: L.LayerGroup;
    route: L.LayerGroup;
  }>({
    buildings: L.layerGroup(),
    facilities: L.layerGroup(),
    route: L.layerGroup(),
  });

  // MapLibre refs
  const maplibreContainerRef = useRef<HTMLDivElement>(null);
  const maplibreMapRef = useRef<maplibregl.Map | null>(null);
  const maplibreLoadedRef = useRef(false);
  const maplibreMarkersRef = useRef<maplibregl.Marker[]>([]);
  const flyAbortRef = useRef(false);

  const selectedBuilding = useMemo(() => {
    if (!cardBuildingId) return null;
    return (buildingsData as any[]).find((b) => b.id === cardBuildingId || b.romanNumber === cardBuildingId) || null;
  }, [cardBuildingId]);

  const buildingRooms = useMemo(() => {
    if (!selectedBuilding) return [] as RoomEntry[];
    return (roomsData as RoomEntry[]).filter(
      (r) =>
        r.buildingNo === selectedBuilding.romanNumber ||
        r.buildingNo === selectedBuilding.id
    );
  }, [selectedBuilding]);

  const stopFlyThrough = useCallback(() => {
    flyAbortRef.current = true;
    setIsFlying(false);
    maplibreMapRef.current?.stop();
  }, []);

  const runFlyThrough = useCallback(async () => {
    if (routeWaypoints.length < 2) {
      setMapNotice('Pick a start gate/building and a destination first to start a 3D fly-through.');
      setTimeout(() => setMapNotice(null), 3500);
      return;
    }

    // Switch to 3D mode if WebGL works
    if (webglOk && !mapLibreFailed && effectiveMode !== '3d') {
      setMode('3d');
    }

    flyAbortRef.current = false;
    setIsFlying(true);

    // Give MapLibre a moment to mount if just switched
    const waitStart = Date.now();
    while (webglOk && !mapLibreFailed && (!maplibreMapRef.current || !maplibreLoadedRef.current)) {
      if (flyAbortRef.current || Date.now() - waitStart > 4500) break;
      await new Promise((r) => setTimeout(r, 120));
    }

    const map = maplibreMapRef.current;
    if (!map || !webglOk || mapLibreFailed) {
      // 2D fallback pan animation
      const lMap = leafletMapRef.current;
      if (lMap) {
        for (const wp of routeWaypoints) {
          if (flyAbortRef.current) break;
          lMap.flyTo([wp.lat, wp.lng], 18.2, { duration: 1.4 });
          await new Promise((r) => setTimeout(r, 1700));
        }
      }
      setIsFlying(false);
      return;
    }

    for (let i = 0; i < routeWaypoints.length; i++) {
      if (flyAbortRef.current) break;
      const wp = routeWaypoints[i];
      const next = routeWaypoints[i + 1];
      const bearing = next ? computeBearing(wp.lat, wp.lng, next.lat, next.lng) : map.getBearing();

      map.flyTo({
        center: [wp.lng, wp.lat],
        zoom: i === 0 ? 18.2 : 18.6,
        pitch: 62,
        bearing,
        duration: 1800,
        essential: true,
      });

      await new Promise((r) => setTimeout(r, 2100));
    }

    // Final overview framing
    if (!flyAbortRef.current && routeWaypoints.length >= 2) {
      const bounds = new maplibregl.LngLatBounds();
      routeWaypoints.forEach((wp) => bounds.extend([wp.lng, wp.lat]));
      map.fitBounds(bounds, { padding: 70, pitch: 55, duration: 1200, maxZoom: 18.5 });
    }

    setIsFlying(false);
  }, [routeWaypoints, webglOk, mapLibreFailed, effectiveMode]);

  // External trigger for fly-through (e.g. from Visitor Guided Tour or Student quick actions)
  useEffect(() => {
    if (flyThroughSignal > 0 && routeWaypoints.length >= 2) {
      runFlyThrough();
    }
  }, [flyThroughSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup fly-through on unmount
  useEffect(() => {
    return () => {
      flyAbortRef.current = true;
    };
  }, []);

  // ==================== LEAFLET (2D OSM & Satellite Fallback) ====================
  const initLeaflet = useCallback(() => {
    if (!leafletContainerRef.current || leafletMapRef.current) return;

    if ((leafletContainerRef.current as any)._leaflet_id) {
      delete (leafletContainerRef.current as any)._leaflet_id;
    }

    const map = L.map(leafletContainerRef.current, {
      center: CAMPUS_CENTER,
      zoom: 17,
      zoomControl: false,
      attributionControl: true,
    });

    const isSat = effectiveMode === 'satellite';
    const tileUrl = isSat
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution = isSat
      ? 'Tiles &copy; Esri World Imagery'
      : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    tileLayerRef.current = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
      subdomains: isSat ? [] : ['a', 'b', 'c'],
    }).addTo(map);

    leafletLayersRef.current.buildings.addTo(map);
    leafletLayersRef.current.facilities.addTo(map);
    leafletLayersRef.current.route.addTo(map);
    leafletMapRef.current = map;
  }, [effectiveMode]);

  useEffect(() => {
    if (effectiveMode !== 'normal' && effectiveMode !== 'satellite') return;
    if (!leafletMapRef.current) {
      initLeaflet();
    } else {
      leafletMapRef.current.invalidateSize();
      if (tileLayerRef.current) {
        leafletMapRef.current.removeLayer(tileLayerRef.current);
      }
      const isSat = effectiveMode === 'satellite';
      const tileUrl = isSat
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
      const attribution = isSat
        ? 'Tiles &copy; Esri World Imagery'
        : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
      tileLayerRef.current = L.tileLayer(tileUrl, {
        attribution,
        maxZoom: 19,
        subdomains: isSat ? [] : ['a', 'b', 'c'],
      }).addTo(leafletMapRef.current);
    }
  }, [effectiveMode, initLeaflet]);

  // Populate Leaflet Markers (Buildings I–IX, Gates, optional Parking)
  useEffect(() => {
    if (!leafletMapRef.current || (effectiveMode !== 'normal' && effectiveMode !== 'satellite')) return;

    leafletLayersRef.current.buildings.clearLayers();
    leafletLayersRef.current.facilities.clearLayers();

    (buildingsData as any[]).forEach((b) => {
      const isSelected =
        selectedBuildingId === b.id ||
        cardBuildingId === b.id ||
        routeFrom === b.id ||
        routeTo === b.id;
      const shortName = (b.bhavanName || b.name).replace(/\s*Bhavan\s*/i, '').trim();
      const marker = L.marker([b.lat, b.lng], {
        icon: createBuildingLeafletIcon(b.romanNumber, shortName, isSelected),
      });
      marker.on('click', () => {
        setCardBuildingId(b.id);
        onSelectBuilding?.(b.id);
      });
      marker.addTo(leafletLayersRef.current.buildings);
    });

    CAMPUS_GATES.forEach((g) => {
      L.marker([g.lat, g.lng], {
        icon: createPointLeafletIcon('#d97706', g.shortLabel),
      })
        .bindTooltip(`${g.label} (approx. coords)`, { direction: 'top' })
        .addTo(leafletLayersRef.current.facilities);
    });

    if (showParking || state.role === 'faculty' || routeMode === 'parking') {
      CAMPUS_PARKING.forEach((p) => {
        L.marker([p.lat, p.lng], {
          icon: createPointLeafletIcon('#7c3aed', `P · ${p.shortLabel}`),
        })
          .bindTooltip(`${p.label}`, { direction: 'top' })
          .addTo(leafletLayersRef.current.facilities);
      });
    }
  }, [effectiveMode, selectedBuildingId, cardBuildingId, routeFrom, routeTo, showParking, state.role, routeMode, onSelectBuilding]);

  // Leaflet Route Line (explicitly dashed approximate guide)
  useEffect(() => {
    if (!leafletMapRef.current || (effectiveMode !== 'normal' && effectiveMode !== 'satellite')) return;
    leafletLayersRef.current.route.clearLayers();

    if (routeWaypoints.length >= 2) {
      const color =
        routeMode === 'running-late'
          ? '#f97316'
          : routeMode === 'after-dark'
            ? '#eab308'
            : routeMode === 'parking'
              ? '#a855f7'
              : '#38bdf8';

      const latLngs: [number, number][] = routeWaypoints.map((w) => [w.lat, w.lng]);
      L.polyline(latLngs, {
        color,
        weight: 4,
        opacity: 0.9,
        dashArray: '8 8',
      })
        .bindTooltip('Approximate straight-line guide (OSM campus footpaths missing)', { sticky: true })
        .addTo(leafletLayersRef.current.route);

      leafletMapRef.current.fitBounds(L.latLngBounds(latLngs), { padding: [55, 55], maxZoom: 18 });
    }
  }, [routeWaypoints, routeMode, effectiveMode]);

  useEffect(() => {
    if (!leafletMapRef.current || !selectedBuildingId || (effectiveMode !== 'normal' && effectiveMode !== 'satellite')) return;
    const wp = getWaypointById(selectedBuildingId);
    if (wp) leafletMapRef.current.flyTo([wp.lat, wp.lng], 18.2, { duration: 1.0 });
  }, [selectedBuildingId, effectiveMode]);

  // ==================== MAPLIBRE GL (3D Extruded Campus Map) ====================
  const syncMapLibreRoute = useCallback(() => {
    const map = maplibreMapRef.current;
    if (!map || !maplibreLoadedRef.current) return;

    const sourceId = 'campus-route-guide';
    const layerId = 'campus-route-guide-line';

    const geojson: GeoJSON.FeatureCollection =
      routeWaypoints.length >= 2
        ? {
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: {
                  type: 'LineString',
                  coordinates: routeWaypoints.map((w) => [w.lng, w.lat]),
                },
              },
            ],
          }
        : { type: 'FeatureCollection', features: [] };

    const lineColor =
      routeMode === 'running-late'
        ? '#f97316'
        : routeMode === 'after-dark'
          ? '#eab308'
          : routeMode === 'parking'
            ? '#a855f7'
            : '#38bdf8';

    try {
      const existing = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(geojson);
        if (map.getLayer(layerId)) {
          map.setPaintProperty(layerId, 'line-color', lineColor);
        }
      } else {
        map.addSource(sourceId, { type: 'geojson', data: geojson });
        map.addLayer({
          id: layerId,
          type: 'line',
          source: sourceId,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': lineColor,
            'line-width': 5,
            'line-dasharray': [2, 2],
            'line-opacity': 0.95,
          },
        });
      }

      if (routeWaypoints.length >= 2 && !isFlying) {
        const bounds = new maplibregl.LngLatBounds();
        routeWaypoints.forEach((w) => bounds.extend([w.lng, w.lat]));
        map.fitBounds(bounds, { padding: 70, maxZoom: 18.5, duration: 900 });
      }
    } catch {
      // Style may still be reloading
    }
  }, [routeWaypoints, routeMode, isFlying]);

  const populateMapLibreMarkers = useCallback(() => {
    const map = maplibreMapRef.current;
    if (!map) return;

    maplibreMarkersRef.current.forEach((m) => m.remove());
    maplibreMarkersRef.current = [];

    // Buildings I–IX labeled with Roman numeral AND name from buildings.json
    (buildingsData as any[]).forEach((b) => {
      const isSelected =
        selectedBuildingId === b.id ||
        cardBuildingId === b.id ||
        routeFrom === b.id ||
        routeTo === b.id;
      const shortName = (b.bhavanName || b.name).replace(/\s*Bhavan\s*/i, '').trim();

      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'campus-3d-marker';
      el.setAttribute('aria-label', `Building ${b.romanNumber}: ${b.bhavanName || b.name}`);
      el.style.cssText = `
        display:flex;flex-direction:column;align-items:center;background:transparent;border:none;padding:0;cursor:pointer;
      `;
      const bg = isSelected ? '#0284c7' : '#1d4ed8';
      const border = isSelected ? '#7dd3fc' : '#ffffff';
      const shadow = isSelected ? '0 0 18px rgba(56,189,248,0.9)' : '0 4px 12px rgba(0,0,0,0.55)';
      el.innerHTML = `
        <span style="
          background:${bg};color:#fff;border:2px solid ${border};box-shadow:${shadow};
          border-radius:8px;padding:3px 7px;font-size:10px;font-weight:800;white-space:nowrap;
          letter-spacing:0.2px;font-family:Inter,sans-serif;
        ">${b.romanNumber} · ${shortName}</span>
        <span style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid ${bg};margin-top:-1px;"></span>
      `;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        setCardBuildingId(b.id);
        onSelectBuilding?.(b.id);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([b.lng, b.lat])
        .addTo(map);
      maplibreMarkersRef.current.push(marker);
    });

    // Gates
    CAMPUS_GATES.forEach((g) => {
      const el = document.createElement('div');
      el.style.cssText = `
        background:#d97706;color:#fff;border:2px solid #fff;border-radius:999px;
        padding:2px 8px;font-size:10px;font-weight:800;white-space:nowrap;
        box-shadow:0 3px 10px rgba(0,0,0,0.55);font-family:Inter,sans-serif;
      `;
      el.textContent = g.shortLabel;
      const marker = new maplibregl.Marker({ element: el }).setLngLat([g.lng, g.lat]).addTo(map);
      maplibreMarkersRef.current.push(marker);
    });

    // Faculty Parking placeholders
    if (showParking || state.role === 'faculty' || routeMode === 'parking') {
      CAMPUS_PARKING.forEach((p) => {
        const el = document.createElement('div');
        el.style.cssText = `
          background:#7c3aed;color:#fff;border:2px dashed #fde68a;border-radius:999px;
          padding:2px 8px;font-size:9px;font-weight:800;white-space:nowrap;
          box-shadow:0 3px 10px rgba(0,0,0,0.55);font-family:Inter,sans-serif;
        `;
        el.title = p.note || p.label;
        el.textContent = `P? ${p.shortLabel}`;
        const marker = new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map);
        maplibreMarkersRef.current.push(marker);
      });
    }
  }, [selectedBuildingId, cardBuildingId, routeFrom, routeTo, showParking, state.role, routeMode, onSelectBuilding]);

  const initMapLibre = useCallback(() => {
    if (!webglOk || mapLibreFailed || !maplibreContainerRef.current || maplibreMapRef.current) return;

    try {
      const isStreet = effectiveMode === 'street';
      const map = new maplibregl.Map({
        container: maplibreContainerRef.current,
        style: 'https://tiles.openfreemap.org/styles/liberty',
        center: [CAMPUS_CENTER[1], CAMPUS_CENTER[0]],
        zoom: isStreet ? 19 : 17.4,
        pitch: isStreet ? 78 : 55,
        bearing: isStreet ? 15 : -18,
        maxPitch: 85,
        attributionControl: { compact: true },
      });

      map.on('error', () => {
        // Only fall back if initial style load never completed
        if (!maplibreLoadedRef.current) {
          setMapLibreFailed(true);
          setMapNotice('3D vector tiles could not be loaded — displaying 2D OpenStreetMap fallback.');
        }
      });

      map.on('load', () => {
        maplibreLoadedRef.current = true;

        // Add extruded 3D buildings if not already extruded by the style
        try {
          const sources = map.getStyle()?.sources || {};
          const sourceKey = sources['openmaptiles']
            ? 'openmaptiles'
            : Object.keys(sources).find((k) => (sources[k] as any)?.type === 'vector');

          if (sourceKey && !map.getLayer('routemind-3d-buildings')) {
            // Avoid double-extruding if Liberty already has a building-3d layer
            if (!map.getLayer('building-3d')) {
              map.addLayer({
                id: 'routemind-3d-buildings',
                source: sourceKey,
                'source-layer': 'building',
                type: 'fill-extrusion',
                minzoom: 14,
                paint: {
                  'fill-extrusion-color': [
                    'interpolate',
                    ['linear'],
                    ['coalesce', ['get', 'render_height'], 14],
                    0, '#334155',
                    15, '#475569',
                    30, '#0284c7',
                  ],
                  'fill-extrusion-height': [
                    'interpolate',
                    ['linear'],
                    ['zoom'],
                    14, 0,
                    14.5, ['coalesce', ['get', 'render_height'], 16],
                  ],
                  'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                  'fill-extrusion-opacity': 0.88,
                },
              });
            } else {
              // Ensure existing building-3d layer is styled clearly for campus visibility
              map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.88);
            }
          }
        } catch {
          // Non-fatal: continue with vector map + markers
        }

        populateMapLibreMarkers();
        syncMapLibreRoute();
      });

      maplibreMapRef.current = map;
    } catch {
      setMapLibreFailed(true);
      setMapNotice('WebGL context could not be created — showing 2D OpenStreetMap fallback.');
    }
  }, [webglOk, mapLibreFailed, effectiveMode, populateMapLibreMarkers, syncMapLibreRoute]);

  useEffect(() => {
    if (effectiveMode === '3d' || effectiveMode === 'street') {
      if (!maplibreMapRef.current) {
        initMapLibre();
      } else {
        maplibreMapRef.current.resize();
        maplibreMapRef.current.easeTo({
          pitch: effectiveMode === 'street' ? 78 : 55,
          bearing: effectiveMode === 'street' ? 15 : -18,
          zoom: effectiveMode === 'street' ? 19 : 17.4,
          duration: 800,
        });
      }
    }
  }, [effectiveMode, initMapLibre]);

  useEffect(() => {
    if (maplibreLoadedRef.current) populateMapLibreMarkers();
  }, [populateMapLibreMarkers]);

  useEffect(() => {
    if (maplibreLoadedRef.current) syncMapLibreRoute();
  }, [syncMapLibreRoute]);

  useEffect(() => {
    if (!maplibreMapRef.current || !maplibreLoadedRef.current || !selectedBuildingId || isFlying) return;
    if (effectiveMode !== '3d' && effectiveMode !== 'street') return;
    const wp = getWaypointById(selectedBuildingId);
    if (wp) {
      maplibreMapRef.current.flyTo({
        center: [wp.lng, wp.lat],
        zoom: effectiveMode === 'street' ? 19.2 : 18.2,
        pitch: effectiveMode === 'street' ? 78 : 58,
        duration: 1000,
      });
    }
  }, [selectedBuildingId, effectiveMode, isFlying]);

  // Camera controls
  const rotateLeft = () => maplibreMapRef.current?.easeTo({ bearing: maplibreMapRef.current.getBearing() - 30 });
  const rotateRight = () => maplibreMapRef.current?.easeTo({ bearing: maplibreMapRef.current.getBearing() + 30 });
  const tiltUp = () => maplibreMapRef.current?.easeTo({ pitch: Math.min(85, maplibreMapRef.current.getPitch() + 15) });
  const tiltDown = () => maplibreMapRef.current?.easeTo({ pitch: Math.max(0, maplibreMapRef.current.getPitch() - 15) });
  const zoomIn = () => {
    if (effectiveMode === '3d' || effectiveMode === 'street') maplibreMapRef.current?.zoomIn();
    else leafletMapRef.current?.zoomIn();
  };
  const zoomOut = () => {
    if (effectiveMode === '3d' || effectiveMode === 'street') maplibreMapRef.current?.zoomOut();
    else leafletMapRef.current?.zoomOut();
  };
  const resetCamera = () => {
    stopFlyThrough();
    if (effectiveMode === '3d' || effectiveMode === 'street') {
      maplibreMapRef.current?.flyTo({
        center: [CAMPUS_CENTER[1], CAMPUS_CENTER[0]],
        zoom: effectiveMode === 'street' ? 19 : 17.4,
        pitch: effectiveMode === 'street' ? 78 : 55,
        bearing: effectiveMode === 'street' ? 15 : -18,
        duration: 900,
      });
    } else {
      leafletMapRef.current?.setView(CAMPUS_CENTER, 17);
    }
  };

  return (
    <div className="relative w-full h-[460px] md:h-full min-h-[460px] rounded-xl overflow-hidden border border-white/10 shadow-2xl bg-surface-950">
      {/* Top-Left: Prominent 2D / 3D Toggle + Fly-Through Button */}
      <div className="absolute top-3 left-3 z-[420] flex flex-wrap items-center gap-2">
        <div className="flex items-center bg-surface-900/95 backdrop-blur-md p-1 rounded-xl border border-white/10 shadow-xl">
          <button
            type="button"
            id="map-toggle-2d"
            onClick={() => setMode('normal')}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              effectiveMode === 'normal'
                ? 'bg-brand-600 text-white shadow'
                : 'text-gray-400 hover:text-white'
            }`}
            title="2D OpenStreetMap (no API key)"
          >
            <MapIcon size={13} /> 2D
          </button>
          <button
            type="button"
            id="map-toggle-3d"
            onClick={() => {
              if (!webglOk || mapLibreFailed) {
                setMapNotice('WebGL unavailable — staying on 2D OpenStreetMap map.');
                return;
              }
              setMode('3d');
            }}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              effectiveMode === '3d'
                ? 'bg-brand-600 text-white shadow'
                : 'text-gray-400 hover:text-white'
            }`}
            title="3D MapLibre GL JS (OpenFreeMap, no API key)"
          >
            <Box size={13} /> 3D
          </button>
          <button
            type="button"
            onClick={() => setMode('satellite')}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              effectiveMode === 'satellite'
                ? 'bg-brand-600 text-white shadow'
                : 'text-gray-400 hover:text-white'
            }`}
            title="Satellite imagery (Esri World Imagery, no API key)"
          >
            <Globe size={13} /> <span className="hidden sm:inline">Sat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!webglOk || mapLibreFailed) {
                setMapNotice('WebGL unavailable — staying on 2D OpenStreetMap map.');
                return;
              }
              setMode('street');
            }}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              effectiveMode === 'street'
                ? 'bg-brand-600 text-white shadow'
                : 'text-gray-400 hover:text-white'
            }`}
            title="Low-angle 3D perspective"
          >
            <Eye size={13} /> <span className="hidden sm:inline">Street</span>
          </button>
        </div>

        {/* Fly-through button */}
        <button
          type="button"
          id="map-flythrough-btn"
          onClick={isFlying ? stopFlyThrough : runFlyThrough}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shadow-xl border transition-all backdrop-blur-md ${
            isFlying
              ? 'bg-red-600/90 hover:bg-red-500 text-white border-red-400/50'
              : 'bg-surface-900/95 hover:bg-brand-600 text-cyan-300 hover:text-white border-cyan-500/30'
          }`}
        >
          {isFlying ? <Square size={12} /> : <Play size={12} />}
          {isFlying ? 'Stop Fly-Through' : 'Fly-Through'}
        </button>
      </div>

      {/* Notices */}
      {(mapNotice || effectiveMode === 'street') && (
        <div className="absolute top-16 left-3 z-[420] max-w-md bg-surface-900/95 backdrop-blur-md border border-amber-500/40 rounded-xl px-3 py-2 shadow-xl flex items-center gap-2 text-[11px] text-amber-200">
          <Info size={14} className="text-amber-400 shrink-0" />
          <span>
            {mapNotice ||
              '360° street imagery is not available inside campus walkways. Showing low-angle 3D view.'}
          </span>
        </div>
      )}

      {/* Honest Footpath Label when route is drawn */}
      {routeWaypoints.length >= 2 && (
        <div className="absolute top-3 right-3 z-[410] hidden sm:flex items-center gap-1.5 bg-surface-900/90 backdrop-blur-md border border-amber-500/30 rounded-lg px-2.5 py-1.5 text-[10px] text-amber-200 shadow-lg">
          <AlertTriangle size={12} className="text-amber-400 shrink-0" />
          <span>Dashed guide — OSM footpaths missing</span>
        </div>
      )}

      {/* Clickable Building Detail Card */}
      {selectedBuilding && (
        <div
          id="building-detail-card"
          className="absolute bottom-3 left-3 z-[450] w-[calc(100%-6rem)] sm:w-80 max-h-[65%] overflow-y-auto scroll-area bg-surface-900/95 backdrop-blur-md border border-brand-500/40 rounded-xl p-4 shadow-2xl space-y-3 animate-fade-in"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-brand-600 text-white">
                  Building {selectedBuilding.romanNumber}
                </span>
                <span className="text-[10px] text-gray-400">
                  No. {selectedBuilding.number} • {selectedBuilding.floors || '?'} floors
                </span>
              </div>
              <h3 className="text-sm font-bold text-white leading-snug">
                {selectedBuilding.bhavanName || selectedBuilding.name}
              </h3>
              <p className="text-[10px] text-cyan-300 mt-0.5">
                Nearest: {selectedBuilding.nearestGate}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCardBuildingId(null);
                onSelectBuilding?.(null);
              }}
              className="text-gray-400 hover:text-white p-1"
              aria-label="Close building card"
            >
              <X size={15} />
            </button>
          </div>

          <p className="text-[11px] text-gray-300 leading-relaxed">
            {selectedBuilding.description}
          </p>

          {/* Rooms inside (from rooms.json) */}
          <div className="border-t border-white/10 pt-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1">
                <Layers size={11} className="text-brand-400" /> Rooms inside ({buildingRooms.length})
              </span>
              <span className="text-[9px] text-amber-300">Data only (no indoor map)</span>
            </div>
            {buildingRooms.length === 0 ? (
              <p className="text-[11px] text-gray-500 italic">
                Room-level list pending data from Brainware University.
              </p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto scroll-area pr-1">
                {buildingRooms.map((room, i) => (
                  <div
                    key={`${room.name}-${room.room}-${i}`}
                    className="bg-surface-800/80 border border-white/5 rounded-lg px-2.5 py-1.5 text-[10px]"
                  >
                    <p className="font-semibold text-white">{room.name}</p>
                    <p className="text-gray-400">
                      {room.floor} floor • Room <span className="text-emerald-400 font-semibold">{room.room}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => onSelectOrigin?.(selectedBuilding.id)}
              className="flex-1 text-[10px] font-semibold px-2 py-1.5 rounded-lg bg-surface-700 hover:bg-surface-600 text-white transition-colors"
            >
              Start Here
            </button>
            <button
              type="button"
              onClick={() => onSelectDest?.(selectedBuilding.id)}
              className="flex-1 text-[10px] font-semibold px-2 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white transition-colors flex items-center justify-center gap-1"
            >
              <Navigation size={10} /> Route Here
            </button>
            {onAddStop && (
              <button
                type="button"
                onClick={() => onAddStop(selectedBuilding.id)}
                className="text-[10px] font-semibold px-2 py-1.5 rounded-lg bg-cyan-600/80 hover:bg-cyan-500 text-white transition-colors flex items-center gap-1"
                title="Add as multi-stop waypoint"
              >
                <Plus size={10} /> Stop
              </button>
            )}
          </div>
        </div>
      )}

      {/* Camera controls */}
      <div className="absolute bottom-4 right-3 z-[420] flex flex-col gap-1 bg-surface-900/95 backdrop-blur-md p-1.5 rounded-xl border border-white/10 shadow-xl">
        <button type="button" onClick={zoomIn} className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded" title="Zoom In">
          <ZoomIn size={14} />
        </button>
        <button type="button" onClick={zoomOut} className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded" title="Zoom Out">
          <ZoomOut size={14} />
        </button>
        {(effectiveMode === '3d' || effectiveMode === 'street') && (
          <>
            <button type="button" onClick={tiltUp} className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded border-t border-white/10" title="Tilt Up">
              <ArrowUp size={14} />
            </button>
            <button type="button" onClick={tiltDown} className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded" title="Tilt Down">
              <ArrowDown size={14} />
            </button>
            <button type="button" onClick={rotateLeft} className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded" title="Rotate Left">
              <ArrowLeft size={14} />
            </button>
            <button type="button" onClick={rotateRight} className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded" title="Rotate Right">
              <ArrowRight size={14} />
            </button>
          </>
        )}
        <button type="button" onClick={resetCamera} className="p-1.5 text-cyan-400 hover:text-cyan-300 hover:bg-white/10 rounded border-t border-white/10" title="Reset View">
          <RotateCcw size={14} />
        </button>
      </div>

      {/* Subtle Building count indicator (hidden when detail card open on small screens) */}
      {!selectedBuilding && (
        <div className="absolute bottom-3 left-3 z-[400] bg-surface-900/90 backdrop-blur-md border border-white/10 rounded-lg px-2.5 py-1.5 text-[10px] text-gray-300 flex items-center gap-1.5 pointer-events-none">
          <Building2 size={12} className="text-brand-400" />
          <span>Tap Buildings I–IX for rooms & directions</span>
        </div>
      )}

      {/* Map Containers */}
      <div
        ref={leafletContainerRef}
        className={`w-full h-full ${effectiveMode === 'normal' || effectiveMode === 'satellite' ? 'block' : 'hidden'}`}
        id="campus-leaflet-map"
      />
      <div
        ref={maplibreContainerRef}
        className={`w-full h-full ${effectiveMode === '3d' || effectiveMode === 'street' ? 'block' : 'hidden'}`}
        id="campus-maplibre-map"
      />
    </div>
  );
}
