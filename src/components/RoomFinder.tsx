import React, { useState, useMemo } from 'react';
import {
  Search, BookOpen, Briefcase, GraduationCap, FileText,
  Wrench, Coffee, Navigation, ChevronRight, Info, Building2, MapPin
} from 'lucide-react';
import type { RoomEntry } from '../types';
import roomsData from '../data/rooms.json';

interface RoomFinderProps {
  onRouteToRoom: (room: RoomEntry) => void;
  onFocusBuilding: (buildingNo: string) => void;
  selectedBuildingId?: string | null;
}

const CATEGORIES = [
  { id: 'Library', label: 'Library', icon: BookOpen, count: 9 },
  { id: 'Administrative', label: 'Administrative', icon: Briefcase, count: 9 },
  { id: "Teachers' Rooms", label: "Teachers' Rooms", icon: GraduationCap, count: 25 },
  { id: "Registrar's Office", label: "Registrar's Office", icon: FileText, count: 6 },
  { id: 'Services', label: 'Services', icon: Wrench, count: 9 },
  { id: 'Amenities & Common Rooms', label: 'Amenities & Common Rooms', icon: Coffee, count: 15 },
] as const;

export function RoomFinder({ onRouteToRoom, onFocusBuilding, selectedBuildingId }: RoomFinderProps) {
  const [activeCategory, setActiveCategory] = useState<string>('Library');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGuidance, setActiveGuidance] = useState<{ room: RoomEntry; textGuide: string } | null>(null);

  const allRooms = roomsData as RoomEntry[];

  // Global search or category filter
  const displayedRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      if (activeCategory === 'ALL') return allRooms;
      return allRooms.filter(r => r.category === activeCategory);
    }

    // Global search across all fields
    return allRooms.filter(r => {
      const nameL = r.name.toLowerCase();
      const catL = r.category.toLowerCase();
      const bldgL = r.building.toLowerCase();
      const bldgNoL = r.buildingNo.toLowerCase();
      const floorL = r.floor.toLowerCase();
      const roomL = r.room.toLowerCase();
      const notesL = r.notes.toLowerCase();

      return (
        nameL.includes(q) ||
        catL.includes(q) ||
        bldgL.includes(q) ||
        bldgNoL.includes(q) ||
        `building ${bldgNoL}`.includes(q) ||
        `bldg ${bldgNoL}`.includes(q) ||
        floorL.includes(q) ||
        roomL.includes(q) ||
        notesL.includes(q) ||
        // Keyword expansions
        (q.includes('sick') && (nameL.includes('sick') || nameL.includes('physician'))) ||
        (q.includes('girls') && nameL.includes('girls')) ||
        (q.includes('boys') && nameL.includes('boys')) ||
        (q.includes('common') && nameL.includes('common')) ||
        (q.includes('law') && nameL.includes('law')) ||
        (q.includes('pharma') && nameL.includes('pharma')) ||
        (q.includes('nursing') && (nameL.includes('nursing') || bldgL.includes('nursing'))) ||
        (q.includes('vc') && nameL.includes('vice chancellor')) ||
        (q.includes('placement') && nameL.includes('placement')) ||
        (q.includes('gym') && nameL.includes('gym'))
      );
    });
  }, [allRooms, activeCategory, searchQuery]);

  const handleDirections = (room: RoomEntry) => {
    const textGuide = `Go to ${room.building} (Univ. Bldg. ${room.buildingNo}), take lift/stairs to ${room.floor} floor, room ${room.room}.`;
    setActiveGuidance({ room, textGuide });
    onRouteToRoom(room);
  };

  return (
    <div className="glass-card p-5 md:p-6 border border-brand-500/30 bg-surface-900/90 rounded-2xl shadow-xl space-y-5 animate-fade-in relative overflow-hidden">
      {/* Glow accent */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-brand-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-brand-500/20 text-white shrink-0">
            <Search size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg md:text-xl font-bold text-white tracking-tight">
                Room Finder
              </h2>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30">
                {allRooms.length} Campus Rooms
              </span>
            </div>
            <p className="text-xs text-gray-400">
              Instant department, faculty room, library, and common room locator across Buildings I–IX
            </p>
          </div>
        </div>

        {/* Global Search Box */}
        <div className="relative w-full sm:w-80">
          <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            id="room-finder-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search room no. (e.g. 504), name, floor..."
            className="w-full bg-surface-800/90 border border-white/10 rounded-xl pl-9 pr-9 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Category Sub-Option Buttons */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/5 relative z-10">
        <button
          onClick={() => { setActiveCategory('ALL'); setSearchQuery(''); }}
          className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
            activeCategory === 'ALL' && !searchQuery
              ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
              : 'bg-surface-800/80 hover:bg-surface-800 text-gray-300 border border-white/5'
          }`}
        >
          <span>All Rooms</span>
          <span className="text-[10px] opacity-75 font-semibold">({allRooms.length})</span>
        </button>

        {CATEGORIES.map(cat => {
          const Icon = cat.icon;
          const isActive = activeCategory === cat.id && !searchQuery;
          return (
            <button
              key={cat.id}
              onClick={() => { setActiveCategory(cat.id); setSearchQuery(''); }}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1.5 ${
                isActive
                  ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30'
                  : 'bg-surface-800/80 hover:bg-surface-800 text-gray-300 border border-white/5'
              }`}
            >
              <Icon size={13} className={isActive ? 'text-white' : 'text-brand-400'} />
              <span>{cat.label}</span>
              <span className="text-[10px] opacity-75 font-semibold">({cat.count})</span>
            </button>
          );
        })}
      </div>

      {/* Active Guidance Banner */}
      {activeGuidance && (
        <div className="bg-gradient-to-r from-brand-950/70 to-surface-800/90 border border-brand-500/40 rounded-xl p-3.5 animate-slide-down space-y-2 relative z-10">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                <Navigation size={15} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">
                    📍 {activeGuidance.room.name}
                  </span>
                  <span className="text-[10px] px-2 py-0.2 rounded bg-brand-600 text-white font-bold">
                    Univ. Bldg. {activeGuidance.room.buildingNo}
                  </span>
                </div>
                <p className="text-xs text-emerald-300 font-medium mt-1">
                  {activeGuidance.textGuide}
                </p>
                <p className="text-[10px] text-gray-400 mt-1 flex items-center gap-1">
                  <Info size={11} className="text-cyan-400" />
                  Floor and room are directory data only (indoor floorplans are not mapped). Outdoor walking navigation is shown on the campus map.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveGuidance(null)}
              className="text-gray-400 hover:text-white text-xs p-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Room Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 relative z-10 max-h-[360px] overflow-y-auto scroll-area pr-1">
        {displayedRooms.length === 0 ? (
          <div className="col-span-full py-10 text-center text-gray-400 bg-surface-950/40 rounded-xl border border-dashed border-white/10">
            <p className="text-sm font-semibold">No room matched "{searchQuery}".</p>
            <p className="text-xs text-gray-500 mt-1">
              Try searching by room number (e.g. 504, 205), department name, or keyword (e.g. "sick room", "girls common room").
            </p>
          </div>
        ) : (
          displayedRooms.map((room, idx) => {
            const isTargeted = selectedBuildingId === room.buildingNo;
            return (
              <div
                key={`${room.buildingNo}-${room.room}-${idx}`}
                className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between group ${
                  isTargeted
                    ? 'bg-brand-950/50 border-brand-500 shadow-md shadow-brand-500/10'
                    : 'bg-surface-800/60 hover:bg-surface-800 border-white/5 hover:border-brand-500/30'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-surface-700/80 text-cyan-300 border border-white/5">
                      {room.category}
                    </span>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-brand-600/90 text-white tracking-wide">
                      Bldg {room.buildingNo}
                    </span>
                  </div>

                  <h3 className="font-bold text-white text-xs leading-snug group-hover:text-brand-300 transition-colors">
                    {room.name}
                  </h3>

                  <div className="flex items-center gap-1.5 text-[11px] text-gray-400 mt-1.5">
                    <Building2 size={12} className="text-gray-500 shrink-0" />
                    <span className="truncate">{room.building}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-white/5 text-[11px]">
                    <div className="bg-surface-900/60 px-2 py-1 rounded">
                      <span className="text-gray-500 text-[9px] uppercase font-bold block">Floor</span>
                      <span className="text-white font-semibold">{room.floor}</span>
                    </div>
                    <div className="bg-surface-900/60 px-2 py-1 rounded">
                      <span className="text-gray-500 text-[9px] uppercase font-bold block">Room No.</span>
                      <span className={`font-semibold ${room.room === 'Not specified' ? 'text-gray-400 italic' : 'text-emerald-400'}`}>
                        {room.room}
                      </span>
                    </div>
                  </div>

                  {room.notes && (
                    <p className="text-[10px] text-gray-400 italic mt-2 line-clamp-2">
                      ℹ️ {room.notes}
                    </p>
                  )}
                </div>

                <div className="pt-3 mt-3 border-t border-white/5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onFocusBuilding(room.buildingNo)}
                    className="text-[10px] px-2.5 py-1 rounded bg-surface-700 hover:bg-surface-600 text-gray-300 transition-colors flex items-center gap-1"
                    title={`Focus Building ${room.buildingNo} on Map`}
                  >
                    <MapPin size={10} /> Focus Bldg
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDirections(room)}
                    className="text-[10px] px-3 py-1 rounded bg-brand-600 hover:bg-brand-500 text-white font-semibold transition-all flex items-center gap-1 shadow-sm"
                  >
                    <Navigation size={10} /> Directions
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
