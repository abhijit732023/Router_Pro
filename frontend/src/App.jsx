import { useEffect, useMemo, useState, useRef } from "react";
import Papa from "papaparse";
import { FcGoogle } from "react-icons/fc";
import { useAuth } from "./import.js";

import {
  FiTrash2,
  FiSearch,
  FiX,
  FiCamera,
  FiRefreshCw,
  FiUpload,
  FiSave,
  FiFileText,
  FiMapPin,
  FiTrash,
  FiPlus,
  FiMinus,
  FiLogOut,
  FiUser,
  FiChevronLeft,
  FiChevronRight,
  FiCheckCircle,
  FiNavigation,
  FiMenu,
  FiInfo,
} from "react-icons/fi";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Popup,
  ScaleControl,
} from "react-leaflet";
import L from "leaflet";
import * as XLSX from "xlsx";
import "leaflet/dist/leaflet.css";
import { FaExchangeAlt } from "react-icons/fa";
import axios from "axios";
import { Link } from "react-router-dom";

/* ---------------- LEAFLET ICON FIX ---------------- */
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
});

const currentLocationIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const startMarkerIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const destinationIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

/* ---------------- HELPERS ---------------- */
const distance = (a, b) => {
  const dx = a.lat - b.lat;
  const dy = a.lng - b.lng;
  return Math.sqrt(dx * dx + dy * dy);
};

const haversineKm = (a, b) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const buildRoute = (start, locations) => {
  const remaining = [...locations];
  const route = [start];
  let current = start;
  while (remaining.length) {
    let nearestIndex = 0;
    let min = Infinity;
    remaining.forEach((loc, i) => {
      const d = distance(current, loc);
      if (d < min) {
        min = d;
        nearestIndex = i;
      }
    });
    current = remaining.splice(nearestIndex, 1)[0];
    route.push(current);
  }
  return route;
};

/* ---------------- APP ---------------- */
export default function App() {
  const { user, logout } = useAuth();

  // Logic States
  const [currentLocation, setCurrentLocation] = useState(null);
  const [tempRoute, setTempRoute] = useState([]);
  const [roadPath, setRoadPath] = useState([]);
  const [savedRoutes, setSavedRoutes] = useState({});
  const [selectedRoute, setSelectedRoute] = useState("");
  const [stopQuery, setStopQuery] = useState("");
  const [singleStop, setSingleStop] = useState(null);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [advanceIndex, setAdvanceIndex] = useState(1);
  const [startChoice, setStartChoice] = useState("live");
  const [destChoice, setDestChoice] = useState("");
  const [singleSelect, setSingleSelect] = useState(null);
  const [visitedStops, setVisitedStops] = useState(new Set());
  const [menuOpen, setMenuOpen] = useState(false);

  // UI States
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    window.innerWidth < 768,
  );
  const [isStatsExpanded, setIsStatsExpanded] = useState(false);

  const intervalRef = useRef(null);
  const mapRef = useRef(null);
  const lastSyncRef = useRef(0);

  /* ---------------- GEOLOCATION & SYNC ---------------- */
  useEffect(() => {
    setSavedRoutes(JSON.parse(localStorage.getItem("routes") || "{}"));
    const updatePos = () =>
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          setCurrentLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        () => {
          if (!currentLocation) alert("Location permission denied");
        },
      );
    updatePos();
    intervalRef.current = setInterval(updatePos, 10000);
    return () => clearInterval(intervalRef.current);
  }, []);

  useEffect(() => {
    if (!user?.id || !currentLocation) return;
    const TEN_MIN = 10 * 60 * 1000;
    const syncLocation = async () => {
      const now = Date.now();
      if (now - lastSyncRef.current < TEN_MIN) return;
      try {
        await axios.put(
          "https://balajidryfruits.com/shortest_path/put/update_location.php",
          {
            user_id: user.id,
            lat: currentLocation.lat,
            lng: currentLocation.lng,
          },
        );
        await axios.post(
          "https://balajidryfruits.com/shortest_path/post/add_location_data.php",
          {
            user_id: user.id,
            lat: currentLocation.lat,
            lng: currentLocation.lng,
          },
        );
        lastSyncRef.current = now;
      } catch (err) {
        console.error("❌ Location sync failed", err);
      }
    };
    syncLocation();
    const apiInterval = setInterval(syncLocation, TEN_MIN);
    return () => clearInterval(apiInterval);
  }, [user?.id, currentLocation]);

  /* ---------------- ROUTE PREP ---------------- */
  const activeRoute =
    selectedRoute && Array.isArray(savedRoutes[selectedRoute])
      ? savedRoutes[selectedRoute]
      : tempRoute || [];

  const { segmentDistancesKm, totalDistanceKm } = useMemo(() => {
    const routeForDistance = (activeRoute || []).map((r, i) => {
      if (i === 0 && startChoice === "live" && currentLocation) {
        return { ...r, lat: currentLocation.lat, lng: currentLocation.lng };
      }
      return r;
    });
    const segs = [];
    for (let i = 1; i < routeForDistance.length; i++) {
      const prev = routeForDistance[i - 1];
      const cur = routeForDistance[i];
      segs.push(prev && cur ? haversineKm(prev, cur) : 0);
    }
    return {
      segmentDistancesKm: segs,
      totalDistanceKm: segs.reduce((a, b) => a + b, 0),
    };
  }, [activeRoute, currentLocation, startChoice]);

  const displayRoute = useMemo(() => {
    if (!currentLocation || activeRoute.length === 0) return [];
    let start;
    let remaining = [];
    if (startChoice === "live") {
      start = {
        ...(activeRoute[0] || { name: "You", address: "Current Location" }),
        lat: currentLocation.lat,
        lng: currentLocation.lng,
      };
      remaining = activeRoute.slice(1);
    } else {
      const sIdx = Number(startChoice);
      start = activeRoute[sIdx] || activeRoute[0];
      const before = activeRoute.slice(0, sIdx);
      const after = activeRoute.slice(sIdx + 1);
      remaining = [...after, ...before];
    }
    if (destChoice) {
      const dIdx = Number(destChoice);
      const dest = activeRoute[dIdx];
      return dest ? [start, dest] : [start];
    }
    return [start, ...remaining];
  }, [activeRoute, startChoice, destChoice, currentLocation]);

  useEffect(() => {
    if (displayRoute.length < 2) {
      setRoadPath([]);
      return;
    }
    fetchRoadPath(displayRoute);
  }, [displayRoute]);

  const fetchRoadPath = async (coords) => {
    const str = coords.map((c) => `${c.lng},${c.lat}`).join(";");
    try {
      const res = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${str}?overview=full&geometries=geojson`,
      );
      const data = await res.json();
      setRoadPath(
        data.routes?.[0]
          ? data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
          : coords.map((c) => [c.lat, c.lng]),
      );
    } catch {
      setRoadPath(coords.map((c) => [c.lat, c.lng]));
    }
  };

  /* ---------------- ACTIONS ---------------- */
  const processLocations = (rows) => {
    if (!currentLocation) return alert("Waiting for GPS...");
    const start = {
      name: "You",
      address: "Current Location",
      lat: currentLocation.lat,
      lng: currentLocation.lng,
    };
    const locations = rows
      .map((r) => ({
        name: (r.name || r["source.name"] || "Stop").toString(),
        address: (r.address || "").toString(),
        lat: parseFloat(r.latitude || r.lat || r.Latitude),
        lng: parseFloat(r.longitude || r.lng || r.long || r.Longitude),
      }))
      .filter((r) => !isNaN(r.lat) && !isNaN(r.lng));

    const route = buildRoute(start, locations);
    setTempRoute(route);
    setSelectedRoute("");
    setSidebarCollapsed(false);
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const ext = file.name.split(".").pop().toLowerCase();
    if (ext === "csv") {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (res) => processLocations(res.data),
      });
    } else {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const wb = XLSX.read(new Uint8Array(evt.target.result), {
          type: "array",
        });
        processLocations(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]));
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const saveRoute = () => {
    const name = prompt("Enter route name");
    if (!name) return;
    const updated = { ...savedRoutes, [name]: tempRoute };
    localStorage.setItem("routes", JSON.stringify(updated));
    setSavedRoutes(updated);
    setSelectedRoute(name);
    setTempRoute([]);
  };

  const deleteRoute = (name) => {
    if (!confirm(`Delete ${name}?`)) return;
    const copy = { ...savedRoutes };
    delete copy[name];
    localStorage.setItem("routes", JSON.stringify(copy));
    setSavedRoutes(copy);
    setSelectedRoute("");
  };

  const deleteStop = (idx) => {
    if (idx < 1 || !confirm(`Delete Stop ${idx}?`)) return;
    const newRoute = activeRoute.filter((_, i) => i !== idx);
    if (selectedRoute) {
      const updated = { ...savedRoutes, [selectedRoute]: newRoute };
      localStorage.setItem("routes", JSON.stringify(updated));
      setSavedRoutes(updated);
    } else {
      setTempRoute(newRoute);
    }
  };

  const reorderStop = (fromIndex, toIndex) => {
    if (fromIndex < 1 || toIndex < 1 || fromIndex === toIndex) return;
    const newRoute = [...activeRoute];
    const [movedItem] = newRoute.splice(fromIndex, 1);
    newRoute.splice(toIndex, 0, movedItem);

    if (newRoute.length > toIndex + 1) {
      const prefix = newRoute.slice(0, toIndex + 1);
      const tail = newRoute.slice(toIndex + 1);
      const rebuilt = buildRoute(prefix[prefix.length - 1], tail);
      const final = [...prefix, ...rebuilt.slice(1)];
      if (selectedRoute) {
        const updated = { ...savedRoutes, [selectedRoute]: final };
        localStorage.setItem("routes", JSON.stringify(updated));
        setSavedRoutes(updated);
      } else {
        setTempRoute(final);
      }
    }
  };

  const stepTo = (idx) => {
    setAdvanceIndex(idx);
    setSingleStop(activeRoute[idx]);
    setSingleSelect(idx);
    setDestChoice(String(idx));
    if (window.innerWidth < 768) setSidebarCollapsed(true);
    if (mapRef.current)
      mapRef.current.flyTo([activeRoute[idx].lat, activeRoute[idx].lng], 16);
  };

  const logoutSession = async () => {
    if (window.confirm("Logout?")) {
      await axios.post(
        "https://balajidryfruits.com/shortest_path/post/logout.php",
        {},
        { withCredentials: true },
      );
      logout();
    }
  };

  const toggleVisited = (idx) => {
    const next = new Set(visitedStops);
    next.has(idx) ? next.delete(idx) : next.add(idx);
    setVisitedStops(next);
  };

  const filteredStops = useMemo(() => {
    const stops = activeRoute
      .map((s, i) => ({ ...s, index: i }))
      .filter((s) => s.index !== 0);
    const q = stopQuery.toLowerCase();
    return q
      ? stops.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.address.toLowerCase().includes(q),
        )
      : stops;
  }, [activeRoute, stopQuery]);

  const stopsCount = activeRoute.length - 1;

  if (!currentLocation)
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#0a0f1d] text-white">
        <div className="flex flex-col items-center gap-6">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div>
            <FiNavigation
              className="absolute inset-0 m-auto text-blue-400"
              size={24}
            />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold tracking-tight">
              System Initialization
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Calibrating global positioning satellites...
            </p>
          </div>
        </div>
      </div>
    );

  return (
    <div className="h-screen w-screen relative font-sans overflow-hidden bg-slate-950 text-slate-900">
      {/* --- PREMIUM FLOATING HEADER --- */}
      <header className="fixed top-0 left-0 right-0 md:top-4 md:left-4 md:right-4 z-[1001] pointer-events-none">
        <div className="max-w-7xl mx-auto flex items-center justify-between px-4 py-3 md:px-0">
          {/* Logo & Stats */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <div className="flex items-center gap-3 px-3 py-2 rounded-2xl border border-white/40">
              <div className="w-10 h-10 hidden sm:flex bg-gradient-to-br from-blue-600 to-indigo-700 rounded-xl flex items-center justify-center text-white font-black shadow-lg shadow-blue-600/20">
                RP
              </div>
              <div className="pr-2">
                <h1 className="text-sm font-black text-slate-900 tracking-tight leading-none uppercase">
                  RoutePro
                </h1>
                <span className="text-[10px] text-blue-600 font-bold tracking-widest">
                  NAVIGATOR
                </span>
              </div>
            </div>

            <button
              onClick={() => setIsStatsExpanded(!isStatsExpanded)}
              className="flex items-center gap-4 px-5 py-2.5 bg-slate-900/90 backdrop-blur-xl shadow-2xl rounded-2xl border border-white/10 text-white transition-all active:scale-95"
            >
              <div className="flex flex-col items-start border-r border-white/10 pr-4">
                <span className="text-[9px] uppercase text-slate-500 font-black tracking-tighter">
                  Total Track
                </span>
                <span className="text-sm font-mono text-blue-400 font-bold">
                  {totalDistanceKm?.toFixed(2) || "0.00"} km
                </span>
              </div>
              <div className="hidden xs:flex flex-col items-start">
                <span className="text-[9px] uppercase text-slate-500 font-black tracking-tighter">
                  ETE
                </span>
                <span className="text-sm font-mono text-emerald-400 font-bold">
                  {((totalDistanceKm || 0) * 1.5).toFixed(0)} min
                </span>
              </div>
              <FiInfo
                className={`ml-1 text-slate-500 transition-transform ${isStatsExpanded ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          {/* User Actions */}
          <div className="flex items-center gap-2 pointer-events-auto">
            {/* <button
              onClick={() => setAutoAdvance(!autoAdvance)}
              className={`p-3 rounded-2xl border transition-all ${autoAdvance ? "bg-blue-600 text-white border-blue-400 shadow-lg" : "bg-white/80 backdrop-blur-lg text-slate-700 border-white/40 shadow-xl"}`}
            >
              <FiRefreshCw
                className={autoAdvance ? "animate-spin" : ""}
                size={18}
              />
            </button> */}
            {/* <div className="hidden sm:flex gap-2">
              <Link
                to="/profile"
                className="p-3 bg-white/80 backdrop-blur-lg shadow-xl rounded-2xl text-slate-700 hover:bg-white transition-all border border-white/40"
              >
                <FiUser size={18} />
              </Link>
              <button
                onClick={logoutSession}
                className="p-3 bg-red-500/90 backdrop-blur-lg shadow-xl rounded-2xl text-white hover:bg-red-600 transition-all border border-red-400/20"
              >
                <FiLogOut size={18} />
              </button>
            </div> */}
            <button
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="md:hidden p-3 bg-white shadow-xl rounded-2xl text-slate-800 border border-white/40"
            >
              <FiMenu size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* --- SMART SIDEBAR / BOTTOM SHEET --- */}
      <aside
        className={`fixed z-[1002] transition-all duration-500 ease-in-out 
        ${
          window.innerWidth < 768
            ? `bottom-0 left-0 right-0 h-[80vh] rounded-t-[40px] ${sidebarCollapsed ? "translate-y-[calc(100%-60px)]" : "translate-y-0"}`
            : `left-6 top-24 bottom-6 w-[380px] ${sidebarCollapsed ? "-translate-x-[calc(100%+40px)]" : "translate-x-0"}`
        }`}
      >
        <div className="h-full bg-white/95 backdrop-blur-2xl shadow-[0_32px_64px_-12px_rgba(0,0,0,0.2)] md:rounded-[32px] border border-white/20 flex flex-col overflow-hidden relative">
          {/* Swipe Indicator (Mobile Only) */}
          <div className="md:hidden w-full flex justify-center py-3">
            <div
              className="w-12 h-1.5 bg-slate-200 rounded-full cursor-pointer"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            />
          </div>

          <div className="p-6 md:pt-8 border-b border-slate-100/50">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-black text-slate-900 text-2xl tracking-tight">
                  Destinations
                </h2>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                  Manifest Management
                </p>
              </div>
              <div className="flex flex-col items-end">
                <span className="px-3 py-1 bg-blue-600 text-white text-[10px] font-black rounded-full shadow-lg shadow-blue-600/20">
                  {stopsCount} STOPS
                </span>
              </div>
            </div>

            <div className="relative h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="absolute inset-0 bg-blue-600 transition-all duration-1000 ease-out"
                style={{
                  width: `${(visitedStops.size / (stopsCount || 1)) * 100}%`,
                }}
              />
            </div>
            <div className="flex justify-between mt-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                {visitedStops.size} completed
              </span>
              <span className="text-[10px] text-blue-600 font-black">
                {Math.round((visitedStops.size / (stopsCount || 1)) * 100)}%
              </span>
            </div>
          </div>

          <div className="px-6 py-4">
            <div className="relative group">
              <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
              <input
                placeholder="Find a stop..."
                className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-transparent focus:bg-white focus:ring-4 ring-blue-500/10 focus:border-blue-500/20 rounded-2xl text-sm font-medium outline-none transition-all shadow-inner"
                value={stopQuery}
                onChange={(e) => setStopQuery(e.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-6 space-y-3 custom-scrollbar pb-24">
            {filteredStops.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mb-4">
                  <FiMapPin className="text-slate-300" size={24} />
                </div>
                <p className="text-slate-400 text-sm font-medium">
                  No locations found.
                  <br />
                  Upload a CSV to begin.
                </p>
              </div>
            ) : (
              filteredStops.map((s) => {
                const active = singleSelect === s.index;
                const visited = visitedStops.has(s.index);
                return (
                  <div
                    key={s.index}
                    className={`group relative p-4 rounded-[24px] border transition-all cursor-pointer ${active ? "bg-blue-600 border-blue-500 shadow-xl scale-[1.02] z-10" : "bg-white border-slate-100 hover:border-blue-200"}`}
                    onClick={() => stepTo(s.index)}
                  >
                    <div className="flex items-start gap-4">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleVisited(s.index);
                        }}
                        className={`mt-1 h-6 w-6 rounded-full flex items-center justify-center transition-all ${visited ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20" : active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-300 hover:text-blue-500"}`}
                      >
                        <FiCheckCircle size={14} />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center mb-0.5">
                          <span
                            className={`text-[9px] font-black uppercase tracking-tighter ${active ? "text-white/60" : "text-blue-600/50"}`}
                          >
                            Point {s.index}
                          </span>
                          {segmentDistancesKm[s.index - 1] > 0 && (
                            <span
                              className={`text-[10px] font-bold ${active ? "text-white/80" : "text-slate-400"}`}
                            >
                              {segmentDistancesKm[s.index - 1].toFixed(1)}km
                            </span>
                          )}
                        </div>
                        <h3
                          className={`font-bold text-sm truncate ${active ? "text-white" : visited ? "text-slate-400 line-through" : "text-slate-900"}`}
                        >
                          {s.name}
                        </h3>
                        <p
                          className={`text-[11px] truncate mt-0.5 ${active ? "text-white/70" : "text-slate-500"}`}
                        >
                          {s.address}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`flex items-center gap-2 mt-4 pt-4 border-t transition-all duration-300 ${active ? "border-white/10 opacity-100 translate-y-0 h-auto" : "border-transparent opacity-0 translate-y-2 h-0 overflow-hidden group-hover:opacity-100 group-hover:h-auto group-hover:translate-y-0"}`}
                    >
                      <button
                        onClick={() =>
                          window.open(
                            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name} ${s.address}`)}`,
                          )
                        }
                        className={`flex-1 py-2 rounded-xl text-[11px] font-black flex items-center justify-center gap-2 transition-colors ${active ? "bg-white text-blue-600" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
                      >
                        <FcGoogle /> GOOGLE MAPS
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          const v = prompt("Move to position?");
                          if (v) reorderStop(s.index, parseInt(v));
                        }}
                        className={`p-2 rounded-xl border transition-colors ${active ? "bg-white/10 border-white/20 text-white" : "bg-white border-slate-200 text-slate-400"}`}
                      >
                        <FaExchangeAlt size={14} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteStop(s.index);
                        }}
                        className={`p-2 rounded-xl border transition-colors ${active ? "bg-red-400 text-white border-red-400" : "bg-red-50 border-red-100 text-red-500"}`}
                      >
                        <FiTrash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Sidebar Footer */}
          <div className="absolute bottom-0 left-0 right-0 p-6 bg-white/80 backdrop-blur-lg border-t border-slate-100 flex gap-3">
            <div className="relative flex-1">
              <select
                value={selectedRoute}
                onChange={(e) => setSelectedRoute(e.target.value)}
                className="w-full h-12 pl-4 pr-10 rounded-2xl border-slate-200 text-xs font-black bg-slate-50 shadow-sm appearance-none focus:ring-2 ring-blue-500/10 outline-none"
              >
                <option value="">📁 SAVED ROUTES</option>
                {Object.keys(savedRoutes).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                <FiChevronRight className="rotate-90" />
              </div>
            </div>
            <label className="h-12 w-12 flex items-center justify-center bg-blue-600 text-white rounded-2xl shadow-lg shadow-blue-600/30 cursor-pointer hover:bg-blue-700 active:scale-90 transition-all">
              <FiUpload size={20} />
              <input hidden type="file" onChange={handleFile} />
            </label>
          </div>
        </div>

        {/* Sidebar Toggle Handle (Desktop Only) */}
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="hidden md:flex absolute -right-5 top-1/2 -translate-y-1/2 w-10 h-20 bg-white/95 backdrop-blur-xl shadow-2xl border border-white/20 rounded-r-3xl items-center justify-center text-slate-400 hover:text-blue-600 transition-all z-[1003]"
        >
          {sidebarCollapsed ? (
            <FiChevronRight size={20} />
          ) : (
            <FiChevronLeft size={20} />
          )}
        </button>
      </aside>

      {/* --- FULLSCREEN MAP --- */}
      <main className="absolute inset-0 z-0">
        <MapContainer
          preferCanvas
          zoom={13}
          zoomControl={false}
          center={[currentLocation.lat, currentLocation.lng]}
          className="h-full w-full grayscale-[0.2] contrast-[1.1] brightness-[1.05]"
          whenCreated={(m) => (mapRef.current = m)}
        >
          <TileLayer url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png" />

          {/* Live Position */}
          {startChoice === "live" ? (
            <Marker
              position={[currentLocation.lat, currentLocation.lng]}
              icon={currentLocationIcon}
            >
              <Popup className="custom-popup">You are here</Popup>
            </Marker>
          ) : (
            activeRoute[startChoice] && (
              <Marker
                position={[
                  activeRoute[startChoice].lat,
                  activeRoute[startChoice].lng,
                ]}
                icon={startMarkerIcon}
              />
            )
          )}

          {/* Markers */}
          {activeRoute.map(
            (s, i) =>
              i !== 0 && (
                <Marker
                  key={i}
                  position={[s.lat, s.lng]}
                  icon={destinationIcon}
                >
                  <Popup className="custom-popup">
                    <div className="p-3 min-w-[190px] space-y-3">
                      {/* HEADER */}
                      <div>
                        <p className="text-[9px] font-black text-blue-600 uppercase tracking-widest">
                          Stop {i} of {activeRoute.length - 1}
                        </p>
                        <p className="font-bold text-slate-900 leading-tight text-sm">
                          {s.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {s.address}
                        </p>
                      </div>

                      {/* TRIP STATS */}
                      <div className="bg-slate-50 rounded-xl p-2 text-[11px] space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-500">From Prev</span>
                          <span className="font-bold text-slate-700">
                            {segmentDistancesKm[i - 1]?.toFixed(2) || "0.00"} km
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-slate-500">Trip Total</span>
                          <span className="font-bold text-blue-600">
                            {totalDistanceKm.toFixed(2)} km
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-slate-500">ETA</span>
                          <span className="font-bold text-emerald-600">
                            {((segmentDistancesKm[i - 1] || 0) * 1.7).toFixed(
                              0,
                            )}{" "}
                            min
                          </span>
                        </div>

                        <div className="flex justify-between">
                          <span className="text-slate-500">Coords</span>
                          <span className="font-mono text-[10px] text-slate-600">
                            {s.lat.toFixed(3)}, {s.lng.toFixed(3)}
                          </span>
                        </div>
                      </div>

                      {/* ACTIONS */}
                      <div className="flex flex-col gap-2 pt-1">
                        <button
                          onClick={() => stepTo(i)}
                          className="w-full py-2 bg-blue-600 text-white text-[10px] font-black rounded-lg shadow-md"
                        >
                          NAVIGATE TO STOP
                        </button>

                        <button
                          onClick={() => toggleVisited(i)}
                          className={`w-full py-2 text-[10px] font-bold rounded-lg uppercase transition-colors ${
                            visitedStops.has(i)
                              ? "bg-emerald-500 text-white"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {visitedStops.has(i)
                            ? "MARKED VISITED"
                            : "MARK AS VISITED"}
                        </button>

                        <button
                          onClick={() =>
                            window.open(
                              `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`,
                            )
                          }
                          className="w-full py-2 bg-white border border-slate-200 text-slate-700 text-[10px] font-bold rounded-lg"
                        >
                          OPEN IN GOOGLE MAPS
                        </button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ),
          )}

          {roadPath.length > 1 && (
            <Polyline
              positions={roadPath}
              pathOptions={{
                color: "#2563eb",
                weight: 6,
                dashArray: "1, 12",
                lineCap: "round",
                opacity: 0.8,
              }}
            />
          )}
          <ScaleControl position="bottomright" />
        </MapContainer>
      </main>

      {/* --- SAVE/EXPORT ACTIONS HUD --- */}
      {tempRoute.length > 0 && (
        <div className="fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[1001] w-full max-w-sm px-6">
          <div className="flex items-center gap-2 p-2.5 bg-slate-900/90 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] rounded-[28px] border border-white/10 animate-bounce-subtle">
            <button
              onClick={saveRoute}
              className="flex-1 flex items-center justify-center gap-2 py-4 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl text-xs font-black uppercase tracking-tighter transition-all active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <FiSave size={18} /> SAVE
            </button>
            <button
              onClick={() => {
                const data = activeRoute.map((r, i) => ({
                  Stop: i,
                  Name: r.name,
                  Address: r.address,
                  Lat: r.lat,
                  Lng: r.lng,
                }));
                const ws = XLSX.utils.json_to_sheet(data);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, "Route");
                XLSX.writeFile(wb, "route_optimized.xlsx");
              }}
              className="flex-1 flex items-center justify-center gap-2 py-4 bg-white/10 hover:bg-white/20 text-white rounded-2xl text-xs font-black uppercase tracking-tighter transition-all active:scale-95"
            >
              <FiFileText size={18} /> EXPORT
            </button>
            <button
              onClick={() => setTempRoute([])}
              className="p-4 text-red-400 hover:bg-red-400/10 rounded-2xl transition-all"
            >
              <FiTrash2 size={20} />
            </button>
          </div>
        </div>
      )}

      {/* --- FLOATING UTILITIES --- */}
      <div className="fixed right-6 bottom-24 md:bottom-10 z-[999] flex flex-col items-center gap-3">
        {/* Fly to My Location */}
        <button
          onClick={() => {
            mapRef.current?.flyTo(
              [currentLocation.lat, currentLocation.lng],
              17,
            );
            setMenuOpen(false);
          }}
          className={`flex items-center gap-3 px-4 py-3 bg-white shadow-xl rounded-2xl border border-slate-100 transition-all duration-300
    ${menuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"}`}
        >
          <FiNavigation className="text-blue-600" size={18} />
        </button>

        {/* Camera */}
        <Link
          to="/camera"
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-3 px-4 py-3 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xl rounded-2xl transition-all duration-300
    ${menuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"}`}
        >
          <FiCamera size={18} />
        </Link>

        {/* Profile */}
        <Link
          to="/profile"
          onClick={() => setMenuOpen(false)}
          className={`flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-lg shadow-xl rounded-2xl border border-white/40 transition-all duration-300
    ${menuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"}`}
        >
          <FiUser size={18} />
        </Link>

        {/* Logout */}
        <button
          onClick={() => {
            const ok = window.confirm("Logout?");
            if (ok) logoutSession();
            setMenuOpen(false);
          }}
          className={`flex items-center gap-3 px-4 py-3 bg-red-500 text-white shadow-xl rounded-2xl transition-all duration-300
    ${menuOpen ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6 pointer-events-none"}`}
        >
          <FiLogOut size={18} />
        </button>

        {/* MAIN FAB BUTTON */}
        <button
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`p-5 rounded-full shadow-2xl transition-all duration-300 text-white
      ${menuOpen ? "bg-gray-300  rotate-45" : "bg-gradient-to-br from-blue-600 to-indigo-700"}
    `}
        >
          <FiPlus className={`${menuOpen ? "text-gray-600" : ""}`} size={26} />
        </button>
      </div>

      <style>{`
        @keyframes bounce-subtle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
        .animate-bounce-subtle { animation: bounce-subtle 3s infinite ease-in-out; }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
        .leaflet-container { font-family: inherit; }
        .custom-popup .leaflet-popup-content-wrapper { 
          border-radius: 20px !important; 
          padding: 8px !important; 
          box-shadow: 0 20px 40px -10px rgba(0,0,0,0.2) !important;
          background: rgba(255, 255, 255, 0.95) !important;
          backdrop-filter: blur(10px) !important;
        }
        .custom-popup .leaflet-popup-tip { display: none; }
        .leaflet-bar { border: none !important; box-shadow: 0 10px 20px rgba(0,0,0,0.1) !important; }
        @media (max-width: 768px) {
          .custom-popup .leaflet-popup-content-wrapper { bottom: 100px !important; }
        }
      `}</style>
    </div>
  );
}
