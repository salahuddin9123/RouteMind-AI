import React, { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Map as MapIcon, Globe, Box, Eye, Compass, RotateCcw,
  Navigation, ZoomIn, ZoomOut, Info, ArrowUp, ArrowDown, ArrowLeft, ArrowRight
} from 'lucide-react';
import { useApp } from '../context';
import type { CampusMapMode } from '../types';
import buildingsData from '../data/buildings.json';

const CAMPUS_CENTER: [number, number] = [22.73175, 88.49904]; // Real OSM Brainware University coordinates

function createCustomLeafletIcon(color: string, label: string, isHighlighted = false): L.DivIcon {
  const border = isHighlighted ? '2px solid #38bdf8' : '2px solid white';
  const scale = isHighlighted ? 'scale(1.15)' : 'scale(1)';
  const shadow = isHighlighted ? '0 0 14px rgba(56,189,248,0.8)' : '0 2px 10px rgba(0,0,0,0.5)';
  
  return L.divIcon({
    className: '',
    html: `<div style="
      width:34px;height:34px;border-radius:50% 50% 50% 0;
      background:${color};transform:rotate(-45deg) ${scale};
      border:${border};box-shadow:${shadow};
      display:flex;align-items:center;justify-content:center;
      cursor:pointer;transition:transform 0.2s ease;
    "><span style="transform:rotate(45deg);font-size:11px;font-weight:800;color:white;letter-spacing:-0.5px;">${label}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
}

interface CampusMapProps {
  routeFrom: string;
  routeTo: string;
  onSelectOrigin?: (id: string) => void;
  onSelectDest?: (id: string) => void;
  selectedBuildingId?: string | null;
  initialMode?: CampusMapMode;
}

export function CampusMap({
  routeFrom,
  routeTo,
  onSelectOrigin,
  onSelectDest,
  selectedBuildingId,
  initialMode = 'normal'
}: CampusMapProps) {
  const { state } = useApp();
  const [mode, setMode] = useState<CampusMapMode>(initialMode);

  // Leaflet refs
  const leafletContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const leafletLayersRef = useRef<{ buildings: L.LayerGroup; facilities: L.LayerGroup; route: L.LayerGroup }>({
    buildings: L.layerGroup(),
    facilities: L.layerGroup(),
    route: L.layerGroup(),
  });

  // MapLibre refs
  const maplibreContainerRef = useRef<HTMLDivElement>(null);
  const maplibreMapRef = useRef<maplibregl.Map | null>(null);
  const maplibreMarkersRef = useRef<maplibregl.Marker[]>([]);

  // Bind global helper for inline HTML popups
  useEffect(() => {
    (window as any).__campusSetOrigin = (id: string) => onSelectOrigin?.(id);
    (window as any).__campusSetDest = (id: string) => onSelectDest?.(id);

    return () => {
      delete (window as any).__campusSetOrigin;
      delete (window as any).__campusSetDest;
    };
  }, [onSelectOrigin, onSelectDest]);

  // ==================== LEAFLET (Normal & Satellite) ====================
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

    const isSat = mode === 'satellite';
    const tileUrl = isSat
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution = isSat
      ? 'Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
      : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    const layer = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
      subdomains: isSat ? [] : ['a', 'b', 'c']
    }).addTo(map);

    tileLayerRef.current = layer;
    layersRefAdd(map);
    leafletMapRef.current = map;
  }, [mode]);

  const layersRefAdd = (map: L.Map) => {
    layersRef.current.buildings.addTo(map);
    layersRef.current.facilities.addTo(map);
    layersRef.current.route.addTo(map);
  };

  const layersRef = leafletLayersRef;

  // Switch Leaflet Tile Layer on Mode Change
  useEffect(() => {
    if (mode === '3d' || mode === 'street') return;

    if (!leafletMapRef.current) {
      initLeaflet();
      return;
    }

    if (tileLayerRef.current) {
      leafletMapRef.current.removeLayer(tileLayerRef.current);
    }

    const isSat = mode === 'satellite';
    const tileUrl = isSat
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution = isSat
      ? 'Tiles &copy; Esri World Imagery (No Key Required)'
      : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    const newLayer = L.tileLayer(tileUrl, {
      attribution,
      maxZoom: 19,
      subdomains: isSat ? [] : ['a', 'b', 'c']
    }).addTo(leafletMapRef.current);

    tileLayerRef.current = newLayer;
  }, [mode, initLeaflet]);

  // Populate Leaflet Markers
  useEffect(() => {
    if (!leafletMapRef.current || (mode !== 'normal' && mode !== 'satellite')) return;

    const buildings = state.campusData?.buildings || (buildingsData as any[]).map(b => ({
      ...b,
      location: { lat: b.lat, lng: b.lng }
    }));
    const facilities = state.campusData?.facilities || [];

    layersRef.current.buildings.clearLayers();
    layersRef.current.facilities.clearLayers();

    buildings.forEach((b: any) => {
      const isSelected = selectedBuildingId === b.id || routeFrom === b.id || routeTo === b.id;
      const markerColor = isSelected ? '#0284c7' : '#2563eb';
      const icon = createCustomLeafletIcon(markerColor, b.romanNumber || String(b.number), isSelected);

      const popupContent = `
        <div style="padding:10px;min-width:210px;font-family:inherit;color:#f8fafc;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
            <span style="background:#2563eb;color:#ffffff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;">
              Building ${b.romanNumber}
            </span>
            <span style="color:#94a3b8;font-size:10px;font-weight:600;">(Univ. Bldg. ${b.number})</span>
          </div>
          <strong style="color:#ffffff;font-size:13px;display:block;margin-bottom:4px;line-height:1.3;">
            ${b.name || b.bhavanName}
          </strong>
          <div style="font-size:11px;color:#cbd5e1;line-height:1.4;margin-bottom:8px;">
            <div>Nearest: <span style="color:#38bdf8;font-weight:500;">${b.nearestGate}</span></div>
            <div>Crowd: <span style="color:#34d399;font-weight:500;">${b.crowdLevel || 'MODERATE'} (${b.occupancy ?? 50}%)</span></div>
          </div>
          <div style="display:flex;gap:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.15);">
            <button
              onclick="window.__campusSetOrigin && window.__campusSetOrigin('${b.id}')"
              style="flex:1;background:#2563eb;color:white;border:none;padding:5px 8px;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer;"
            >
              Route From
            </button>
            <button
              onclick="window.__campusSetDest && window.__campusSetDest('${b.id}')"
              style="flex:1;background:#334155;color:white;border:none;padding:5px 8px;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer;"
            >
              Route To
            </button>
          </div>
        </div>
      `;

      L.marker([b.location.lat, b.location.lng], { icon })
        .bindPopup(popupContent)
        .addTo(layersRef.current.buildings);
    });

    facilities.forEach((f: any) => {
      let color = '#22c55e';
      let symbol = '📍';
      if (f.type === 'gate') { color = '#f59e0b'; symbol = '🚪'; }
      if (f.type === 'canteen' || f.type === 'food_court') { color = '#ef4444'; symbol = '🍽️'; }

      const icon = createCustomLeafletIcon(color, symbol);
      L.marker([f.location.lat, f.location.lng], { icon })
        .bindPopup(`
          <div style="padding:8px;font-family:inherit;color:#f8fafc;">
            <strong style="color:white;font-size:13px;">${f.name}</strong><br/>
            <span style="color:#9ca3af;font-size:11px">${f.type.toUpperCase()}</span>
            <div style="font-size:10px;color:#cbd5e1;margin-top:4px;">Status: <strong>${f.status}</strong></div>
          </div>
        `)
        .addTo(layersRef.current.facilities);
    });
  }, [state.campusData, selectedBuildingId, routeFrom, routeTo, mode]);

  // Leaflet Route Line
  useEffect(() => {
    if (!leafletMapRef.current || (mode !== 'normal' && mode !== 'satellite')) return;
    layersRef.current.route.clearLayers();

    if (routeFrom && routeTo && routeFrom !== routeTo) {
      const buildings = (buildingsData as any[]);
      const origin = buildings.find(b => b.id === routeFrom);
      const dest = buildings.find(b => b.id === routeTo);

      if (origin && dest) {
        L.polyline([
          [origin.lat, origin.lng],
          [dest.lat, dest.lng]
        ], {
          color: '#38bdf8',
          weight: 4,
          opacity: 0.9,
          dashArray: '6 6'
        }).addTo(layersRef.current.route);

        leafletMapRef.current.fitBounds(L.latLngBounds([
          [origin.lat, origin.lng],
          [dest.lat, dest.lng]
        ]), { padding: [50, 50] });
      }
    }
  }, [routeFrom, routeTo, mode]);

  // Leaflet Fly to Selected Building
  useEffect(() => {
    if (!leafletMapRef.current || !selectedBuildingId || (mode !== 'normal' && mode !== 'satellite')) return;
    const target = (buildingsData as any[]).find(b => b.id === selectedBuildingId);
    if (target) {
      leafletMapRef.current.flyTo([target.lat, target.lng], 18.5, { duration: 1.2 });
    }
  }, [selectedBuildingId, mode]);

  // ==================== MAPLIBRE GL (3D & Street View) ====================
  const initMapLibre = useCallback(() => {
    if (!maplibreContainerRef.current || maplibreMapRef.current) return;

    const isStreet = mode === 'street';
    const pitch = isStreet ? 80 : 58;
    const bearing = isStreet ? 15 : -20;
    const zoom = isStreet ? 19.2 : 17.6;

    const map = new maplibregl.Map({
      container: maplibreContainerRef.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [CAMPUS_CENTER[1], CAMPUS_CENTER[0]],
      zoom,
      pitch,
      bearing,
      maxPitch: 85,
    });

    map.on('load', () => {
      // Add 3D Extruded Buildings Layer
      if (!map.getLayer('3d-buildings')) {
        map.addLayer({
          id: '3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 14,
          paint: {
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['get', 'render_height'],
              0, '#1e293b',
              15, '#334155',
              30, '#0284c7'
            ],
            'fill-extrusion-height': [
              'interpolate',
              ['linear'],
              ['zoom'],
              14, 0,
              14.5, ['coalesce', ['get', 'render_height'], 18]
            ],
            'fill-extrusion-base': [
              'interpolate',
              ['linear'],
              ['zoom'],
              14, 0,
              14.5, ['coalesce', ['get', 'render_min_height'], 0]
            ],
            'fill-extrusion-opacity': 0.88
          }
        });
      }

      // Add HTML markers for Buildings I through IX in 3D Map
      maplibreMarkersRef.current.forEach(m => m.remove());
      maplibreMarkersRef.current = [];

      (buildingsData as any[]).forEach(b => {
        const el = document.createElement('div');
        el.className = 'maplibre-bldg-marker';
        el.style.cssText = `
          width: 32px; height: 32px; border-radius: 50% 50% 50% 0;
          background: #2563eb; transform: rotate(-45deg);
          border: 2px solid #ffffff; box-shadow: 0 0 12px rgba(37,99,235,0.8);
          display: flex; align-items: center; justify-content: center; cursor: pointer;
        `;
        el.innerHTML = `<span style="transform: rotate(45deg); font-size: 11px; font-weight: 800; color: white;">${b.romanNumber}</span>`;

        const popup = new maplibregl.Popup({ offset: 25 }).setHTML(`
          <div style="padding: 8px; color: #0f172a; font-family: inherit;">
            <div style="font-weight: 800; font-size: 13px; color: #1e3a8a; margin-bottom: 2px;">
              Building ${b.romanNumber}: ${b.name}
            </div>
            <div style="font-size: 11px; color: #475569; margin-bottom: 6px;">
              Univ. Bldg. ${b.number} • ${b.nearestGate}
            </div>
            <div style="display: flex; gap: 4px;">
              <button onclick="window.__campusSetOrigin && window.__campusSetOrigin('${b.id}')" style="background:#2563eb;color:white;border:none;padding:4px 8px;border-radius:4px;font-size:10px;cursor:pointer;">From</button>
              <button onclick="window.__campusSetDest && window.__campusSetDest('${b.id}')" style="background:#0f172a;color:white;border:none;padding:4px 8px;border-radius:4px;font-size:10px;cursor:pointer;">To</button>
            </div>
          </div>
        `);

        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([b.lng, b.lat])
          .setPopup(popup)
          .addTo(map);

        maplibreMarkersRef.current.push(marker);
      });
    });

    maplibreMapRef.current = map;
  }, [mode]);

  useEffect(() => {
    if (mode === '3d' || mode === 'street') {
      if (!maplibreMapRef.current) {
        initMapLibre();
      } else {
        const isStreet = mode === 'street';
        maplibreMapRef.current.easeTo({
          pitch: isStreet ? 80 : 58,
          bearing: isStreet ? 15 : -20,
          zoom: isStreet ? 19.2 : 17.6,
          duration: 1000
        });
      }
    }
  }, [mode, initMapLibre]);

  // MapLibre Fly to Selected Building
  useEffect(() => {
    if (!maplibreMapRef.current || !selectedBuildingId || (mode !== '3d' && mode !== 'street')) return;
    const target = (buildingsData as any[]).find(b => b.id === selectedBuildingId);
    if (target) {
      maplibreMapRef.current.flyTo({
        center: [target.lng, target.lat],
        zoom: mode === 'street' ? 19.6 : 18.5,
        pitch: mode === 'street' ? 82 : 60,
        bearing: mode === 'street' ? 10 : -20,
        duration: 1200
      });
    }
  }, [selectedBuildingId, mode]);

  // 3D Camera Controls
  const rotateLeft = () => maplibreMapRef.current?.easeTo({ bearing: (maplibreMapRef.current.getBearing() - 30) });
  const rotateRight = () => maplibreMapRef.current?.easeTo({ bearing: (maplibreMapRef.current.getBearing() + 30) });
  const tiltUp = () => maplibreMapRef.current?.easeTo({ pitch: Math.min(85, maplibreMapRef.current.getPitch() + 15) });
  const tiltDown = () => maplibreMapRef.current?.easeTo({ pitch: Math.max(0, maplibreMapRef.current.getPitch() - 15) });
  const resetCamera = () => {
    if (mode === '3d' || mode === 'street') {
      maplibreMapRef.current?.flyTo({
        center: [CAMPUS_CENTER[1], CAMPUS_CENTER[0]],
        zoom: mode === 'street' ? 19.2 : 17.6,
        pitch: mode === 'street' ? 80 : 58,
        bearing: mode === 'street' ? 15 : -20,
        duration: 1000
      });
    } else if (leafletMapRef.current) {
      leafletMapRef.current.setView(CAMPUS_CENTER, 17);
    }
  };

  return (
    <div className="relative w-full h-[450px] md:h-full min-h-[450px] rounded-xl overflow-hidden border border-white/10 shadow-2xl bg-surface-950">
      {/* Mode Switcher Pill */}
      <div className="absolute top-3.5 right-3.5 z-[400] flex items-center bg-surface-900/95 backdrop-blur-md p-1 rounded-xl border border-white/10 shadow-xl">
        <button
          type="button"
          onClick={() => setMode('normal')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            mode === 'normal'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
          title="OpenStreetMap standard vector tiles (No Key Required)"
        >
          <MapIcon size={13} />
          <span>Normal</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('satellite')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            mode === 'satellite'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
          title="Esri World Imagery satellite view (No Key Required)"
        >
          <Globe size={13} />
          <span>Satellite</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('3d')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            mode === '3d'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
          title="MapLibre GL JS key-free 3D extruded vector buildings"
        >
          <Box size={13} />
          <span>3D Map</span>
        </button>

        <button
          type="button"
          onClick={() => setMode('street')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
            mode === 'street'
              ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
              : 'text-gray-400 hover:text-white hover:bg-white/5'
          }`}
          title="Immersive ground-level street perspective"
        >
          <Eye size={13} />
          <span>Street View</span>
        </button>
      </div>

      {/* Street View Notice Banner */}
      {mode === 'street' && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[400] max-w-lg w-[90%] bg-surface-900/90 backdrop-blur-md border border-cyan-500/40 rounded-xl px-4 py-2.5 shadow-2xl flex items-center gap-2.5 text-xs text-gray-200 animate-slide-down">
          <Info size={16} className="text-cyan-400 shrink-0" />
          <p className="text-[11px] leading-snug">
            Street-level 360° imagery not available for internal pedestrian walkways. Displaying interactive street-level 3D campus perspective.
          </p>
        </div>
      )}

      {/* 3D Map / Street View Camera Controls */}
      {(mode === '3d' || mode === 'street') && (
        <div className="absolute bottom-4 right-4 z-[400] flex flex-col gap-1.5 bg-surface-900/90 backdrop-blur-md p-1.5 rounded-xl border border-white/10 shadow-xl">
          <button
            onClick={tiltUp}
            className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded transition-colors"
            title="Tilt Up"
          >
            <ArrowUp size={14} />
          </button>
          <button
            onClick={tiltDown}
            className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded transition-colors"
            title="Tilt Down"
          >
            <ArrowDown size={14} />
          </button>
          <button
            onClick={rotateLeft}
            className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded transition-colors"
            title="Rotate Left"
          >
            <ArrowLeft size={14} />
          </button>
          <button
            onClick={rotateRight}
            className="p-1.5 text-gray-300 hover:text-white hover:bg-white/10 rounded transition-colors"
            title="Rotate Right"
          >
            <ArrowRight size={14} />
          </button>
          <button
            onClick={resetCamera}
            className="p-1.5 text-cyan-400 hover:text-cyan-300 hover:bg-white/10 rounded transition-colors border-t border-white/10 mt-1"
            title="Reset Campus View"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      )}

      {/* Map Containers */}
      <div
        ref={leafletContainerRef}
        className={`w-full h-full ${mode === 'normal' || mode === 'satellite' ? 'block' : 'hidden'}`}
        id="campus-leaflet-map"
      />

      <div
        ref={maplibreContainerRef}
        className={`w-full h-full ${mode === '3d' || mode === 'street' ? 'block' : 'hidden'}`}
        id="campus-maplibre-map"
      />
    </div>
  );
}
