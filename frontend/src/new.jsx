// ...existing code...
import { useEffect, useMemo, useState, useRef } from "react";
import Papa from "papaparse";
import { FcGoogle } from "react-icons/fc";
import { useAuth, useLocationSync } from "./import.js";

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
  FiFolder,
} from "react-icons/fi";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Tooltip,
  Popup,
} from "react-leaflet";
import L from "leaflet";
import * as XLSX from "xlsx";
import "leaflet/dist/leaflet.css";
import { FaExchangeAlt } from "react-icons/fa";
import axios from "axios";
import { Link } from "react-router-dom";
/* ---------------- LEAFLET ICON FIX ---------------- */
/* DO NOT delete L.Icon.Default.prototype._getIconUrl */

L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
});

/* current location: red marker */
const currentLocationIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

/* selected start: green marker */
const startMarkerIcon = L.icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-green.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

/* destination stops: blue marker */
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
  const { user } = useAuth();
  const [currentLocation, setCurrentLocation] = useState(null);
  const [tempRoute, setTempRoute] = useState([]);
  const [roadPath, setRoadPath] = useState([]);
  const [savedRoutes, setSavedRoutes] = useState({});
  const [selectedRoute, setSelectedRoute] = useState("");
  const [stopQuery, setStopQuery] = useState("");
  const [singleStop, setSingleStop] = useState(null);
  const [showSearch, setShowSearch] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(false);
  const [advanceIndex, setAdvanceIndex] = useState(1);
  const [mobileStopsOpen, setMobileStopsOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false); // NEW: saved routes panel toggle
  const intervalRef = useRef(null);
  const [singleSelect, setSingleSelect] = useState(null);
  const timeoutRef = useRef(null);
  // choose start (string 'live' or numeric index as string)
  const [startChoice, setStartChoice] = useState("live");
  // choose destination ("" means full route; otherwise index as string)
  const [destChoice, setDestChoice] = useState("");
  const lastSyncRef = useRef(0);
  // useLocationSync(currentLocation);
  /* ---------------- INIT & GEOLOCATION (10s updates) ---------------- */
;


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
        }
      );

    updatePos();

    intervalRef.current = setInterval(updatePos, 10000);
    return () => clearInterval(intervalRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user?.id || !currentLocation) return;

    const TEN_MIN = 10 * 60 * 1000;

    const syncLocation = async () => {
      const now = Date.now();

      // ⛔ prevent sending before 10 minutes
      if (now - lastSyncRef.current < TEN_MIN) return;

      try {
        await axios.put(
          "https://balajidryfruits.com/shortest_path/put/update_location.php",
          {
            user_id: user.id,
            lat: currentLocation.lat,
            lng: currentLocation.lng,
          }
        );
        await axios.post(
          "https://balajidryfruits.com/shortest_path/post/add_location_data.php",
          {
            user_id: user.id,
            lat: currentLocation.lat,
            lng: currentLocation.lng,
          }
        );
        lastSyncRef.current = now;
        console.log("✅ Location synced @", new Date().toLocaleTimeString());
      } catch (err) {
        console.error("❌ Location sync failed", err);
      }
    };

    // run once immediately
    syncLocation();

    // then every 10 minutes
    const apiInterval = setInterval(syncLocation, TEN_MIN);

    return () => clearInterval(apiInterval);
  }, [user?.id, currentLocation]);

  const activeRoute =
    selectedRoute && Array.isArray(savedRoutes[selectedRoute])
      ? savedRoutes[selectedRoute]
      : tempRoute || [];

  /* ---------------- DISPLAY ROUTE (supports selectable start & dest) ---------------- */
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
      if (!Number.isFinite(sIdx) || !activeRoute[sIdx]) {
        start = {
          ...(activeRoute[0] || { name: "You", address: "Current Location" }),
          lat: currentLocation.lat,
          lng: currentLocation.lng,
        };
        remaining = activeRoute.slice(1);
      } else {
        start = activeRoute[sIdx];
        const before = activeRoute.slice(0, sIdx);
        const after = activeRoute.slice(sIdx + 1);
        remaining = [...after, ...before];
      }
    }

    if (destChoice) {
      const dIdx = Number(destChoice);
      const dest = activeRoute[dIdx];
      if (!dest) return [start];
      return [start, dest];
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

  /* ---------------- OSRM ROUTE ---------------- */
  const fetchRoadPath = async (coords) => {
    if (!coords || coords.length < 2) {
      setRoadPath([]);
      return;
    }

    const str = coords.map((c) => `${c.lng},${c.lat}`).join(";");

    try {
      const res = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${str}?overview=full&geometries=geojson`
      );
      const data = await res.json();

      if (data.routes?.[0]) {
        setRoadPath(
          data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
        );
      } else {
        setRoadPath(coords.map((c) => [c.lat, c.lng]));
      }
    } catch {
      setRoadPath(coords.map((c) => [c.lat, c.lng]));
    }
  };

  /* ---------------- FILE PROCESS ---------------- */
  const processLocations = (rows) => {
    const locations = rows
      .map((r) => ({
        name: r.Name,
        address: r.Address,
        lat: parseFloat(r.Latitude),
        lng: parseFloat(r.Longitude),
      }))
      .filter((r) => !Number.isNaN(r.lat) && !Number.isNaN(r.lng));

    if (!currentLocation) {
      alert("Current location not available yet.");
      return;
    }

    const start = {
      name: "You",
      address: "Current Location",
      lat: currentLocation.lat,
      lng: currentLocation.lng,
    };

    const route = buildRoute(start, locations);
    setTempRoute(route);
    setSelectedRoute("");
    setSingleStop(null);
    setStartChoice("live");
    setDestChoice("");
    fetchRoadPath(route);
  };

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file || !currentLocation) {
      if (!currentLocation) alert("Waiting for current location...");
      return;
    }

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
        const sheet = wb.Sheets[wb.SheetNames[0]];
        processLocations(XLSX.utils.sheet_to_json(sheet));
      };
      reader.readAsArrayBuffer(file);
    }
  };

  /* ---------------- SAVE / DELETE ---------------- */
  const saveRoute = () => {
    const name = prompt("Enter route name");
    if (!name) return;

    const updated = { ...savedRoutes, [name]: tempRoute };
    localStorage.setItem("routes", JSON.stringify(updated));
    setSavedRoutes(updated);
    setTempRoute([]);
    setRoadPath([]);
    setSelectedRoute(name);
    setSingleStop(null);
    setStartChoice("live");
    setDestChoice("");
  };

  const deleteRoute = (name) => {
    if (!confirm(`Delete ${name}?`)) return;
    const copy = { ...savedRoutes };
    delete copy[name];
    localStorage.setItem("routes", JSON.stringify(copy));
    setSavedRoutes(copy);
    setSelectedRoute("");
    setRoadPath([]);
    setStartChoice("live");
    setDestChoice("");
  };

  /* ---------------- EXCEL EXPORT ---------------- */
  const downloadExcel = () => {
    const data = activeRoute.map((r, i) => ({
      Stop: i === 0 ? "Start" : `Stop ${i}`,
      Name: r.name,
      Address: r.address,
      Latitude: r.lat,
      Longitude: r.lng,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Route");
    XLSX.writeFile(wb, "optimized_route.xlsx");
  };

  /* ---------------- FILTERED STOPS ---------------- */
  const filteredStops = useMemo(() => {
    const stops = activeRoute
      .map((s, i) => ({ ...s, index: i }))
      .filter((s) => s.index !== 0);
    const q = (stopQuery || "").trim().toLowerCase();
    if (!q) return stops;
    const numMatch = q.match(/(\d+)/);
    const tokens = q.split(/\s+/);

    return stops.filter((s) => {
      if (numMatch) {
        const n = Number(numMatch[1]);
        if (s.index === n) return true;
      }
      const name = (s.name || "").toLowerCase();
      const address = (s.address || "").toLowerCase();
      if (name.includes(q) || address.includes(q)) return true;
      if (`stop ${s.index}`.includes(q)) return true;
      if (
        tokens.some(
          (t) => t.includes(`#`) && t.replace(/[^0-9]/g, "") === String(s.index)
        )
      )
        return true;
      return false;
    });
  }, [activeRoute, stopQuery]);

  const openInGoogleMaps = (n, a) =>
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${n} ${a}`
      )}`,
      "_blank"
    );

  /* ---------------- AUTO-ADVANCE ---------------- */
  useEffect(() => {
    if (!autoAdvance || !activeRoute || activeRoute.length <= 1) {
      setSingleStop(null);
      setAdvanceIndex(1);
      setDestChoice("");
      return;
    }

    let idx = advanceIndex >= 1 ? advanceIndex : 1;
    setSingleStop(activeRoute[idx]);
    setDestChoice(String(idx));
    console.log(activeRoute(idx));

    const id = setInterval(() => {
      idx = idx + 1;
      if (idx >= activeRoute.length) idx = 1;
      setAdvanceIndex(idx);
      setSingleStop(activeRoute[idx]);
      setDestChoice(String(idx));
    }, 10000);

    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoAdvance, activeRoute]);

  useEffect(() => {
    setMobileStopsOpen(false);
  }, [activeRoute, selectedRoute]);

  if (!currentLocation) return null;

  /* ---------------- RENDER PREP ---------------- */
  const destinationStops = displayRoute
    .map((s, i) => ({ s, i }))
    .filter(({ i }) => i > 0);

  const stopsCount = Math.max(0, activeRoute.length - 1);
  const visibleStops = filteredStops.slice().sort((a, b) => a.index - b.index);

  // start marker data (displayRoute[0] is always the computed start)
  const computedStart = displayRoute[0] || null;
  const startIsLive = startChoice === "live";
  // ...existing code...
  const reorderStop = (fromIndex, toIndex) => {
    // keep start at index 0; valid indices are 1 .. activeRoute.length-1
    if (
      !activeRoute ||
      activeRoute.length <= 1 ||
      !Number.isFinite(fromIndex) ||
      !Number.isFinite(toIndex)
    )
      return;
    const max = activeRoute.length - 1;
    if (fromIndex < 1 || fromIndex > max || toIndex < 1 || toIndex > max)
      return;
    if (fromIndex === toIndex) return;

    const start = activeRoute[0];
    const others = activeRoute.slice(1); // indexes 0..max-1 correspond to stops 1..max
    const item = others.splice(fromIndex - 1, 1)[0];
    others.splice(toIndex - 1, 0, item);
    let newRoute = [start, ...others];

    // --- NEW: re-optimize/rearrange all stops AFTER the destination index ---
    // Keep stops up to `toIndex` fixed (start + stops 1..toIndex). Rebuild order for the rest
    const prefixLen = toIndex + 1; // include start at index 0
    if (newRoute.length > prefixLen) {
      const prefix = newRoute.slice(0, prefixLen);
      const tail = newRoute.slice(prefixLen);
      // buildRoute expects a start point and an array of locations to order
      const rebuilt = buildRoute(prefix[prefix.length - 1], tail); // returned array starts with that start
      const rebuiltTail = rebuilt.slice(1); // drop the duplicated start
      newRoute = [...prefix, ...rebuiltTail];
    }

    if (selectedRoute) {
      const updated = { ...savedRoutes, [selectedRoute]: newRoute };
      localStorage.setItem("routes", JSON.stringify(updated));
      setSavedRoutes(updated);
    } else {
      setTempRoute(newRoute);
    }

    // focus moved stop and refresh path
    setSingleStop(newRoute[toIndex]);
    setSingleSelect(toIndex);
    setDestChoice(String(toIndex));
    fetchRoadPath(newRoute);
  };
  // ...existing code...
  return (
    <div className="h-screen w-screen relative font-sans overflow-hidden bg-slate-50 text-slate-800">
      {/* HEADER - compact, professional */}
      <header className="fixed top-0 left-0 right-0 z-[1000] flex items-center justify-between gap-3 p-3 md:p-4 bg-white/90 backdrop-blur-sm shadow-sm border-b">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-r from-indigo-600 to-cyan-400 rounded-lg flex items-center justify-center text-white font-bold shadow">
            RP
          </div>
          <div className="hidden sm:block">
            <div className="text-sm font-semibold text-slate-900">RoutePro</div>
            <div className="text-xs text-slate-500">Delivery & visit planning</div>
          </div>
        </div>

        <div className="flex-1 max-w-2xl px-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center w-full bg-white border rounded-lg shadow-sm px-3 py-2">
              <FiSearch className="text-slate-400" />
              <input
                placeholder="Search stops, address or number (e.g. 'Stop 5')"
                value={stopQuery}
                onChange={(e) => setStopQuery(e.target.value)}
                className="ml-3 w-full text-sm placeholder-slate-400 focus:outline-none"
              />
              <button
                onClick={() => {
                  setShowSearch((s) => !s);
                }}
                title="Toggle filters"
                className="ml-2 p-1 rounded-md text-slate-500 hover:bg-slate-100"
              >
                <FiRefreshCw />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="relative inline-flex items-center px-3 py-2 bg-white border rounded-lg cursor-pointer shadow-sm">
            <FiUpload className="text-indigo-600" />
            <input hidden type="file" onChange={handleFile} />
          </label>

          <button
            title="Camera"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white border shadow-sm hover:bg-slate-50"
          >
            <Link to={"/camera"} className="text-slate-700">
              <FiCamera />
            </Link>
          </button>

          <div className="hidden sm:flex items-center gap-2">
            <button
              onClick={downloadExcel}
              className="px-3 py-2 rounded-lg bg-white border shadow-sm text-sm flex items-center gap-2"
              title="Export"
            >
              <FiFileText /> Export
            </button>

            <button
              onClick={saveRoute}
              className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm shadow"
              title="Save"
            >
              <FiSave /> Save
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSavedOpen((s) => !s)}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white border shadow-sm hover:bg-slate-50"
              title="Saved routes"
            >
              <FiFolder />
            </button>

            <div className="ml-2">
              <button
                onClick={() => setMobileStopsOpen((s) => !s)}
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-blue-600 text-white shadow"
                title="Stops"
              >
                <FiMapPin />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* LEFT SAVED ROUTES (desktop) */}
      <aside className={`hidden md:flex fixed left-4 top-20 bottom-20 z-[1000] w-64 flex-col bg-white rounded-xl shadow-lg overflow-auto p-3 border transition-all ${Object.keys(savedRoutes).length ? "" : "opacity-90"}`}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-sm font-semibold">Saved Routes</div>
            <div className="text-xs text-slate-500">{Object.keys(savedRoutes).length} saved</div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => {
                setSavedRoutes(JSON.parse(localStorage.getItem("routes") || "{}"));
              }}
              className="px-2 py-1 rounded-md bg-white border text-sm"
              title="Refresh"
            >
              <FiRefreshCw />
            </button>
            <button
              onClick={() => {
                localStorage.removeItem("routes");
                setSavedRoutes({});
                setSelectedRoute("");
              }}
              className="px-2 py-1 rounded-md bg-red-50 text-red-600 border text-sm"
              title="Clear all"
            >
              Clear
            </button>
          </div>
        </div>

        <ul className="space-y-2">
          {Object.keys(savedRoutes).length === 0 && (
            <li className="text-xs text-slate-500">No saved routes yet — generate and save a route.</li>
          )}
          {Object.entries(savedRoutes).map(([name, route]) => (
            <li key={name} className={`p-2 rounded-md flex items-center justify-between border ${selectedRoute === name ? "bg-blue-50 border-blue-200" : "bg-white border-gray-100"}`}>
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{name}</div>
                <div className="text-xs text-slate-500">{Math.max(0, (route?.length || 1) - 1)} stops</div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setSelectedRoute(name);
                    setTempRoute([]);
                    setRoadPath([]);
                    // ensure activeRoute picks saved route
                  }}
                  className="px-2 py-1 rounded-md bg-white border text-sm"
                  title="Load"
                >
                  Load
                </button>
                <button
                  onClick={() => {
                    if (!confirm(`Delete saved route "${name}"?`)) return;
                    deleteRoute(name);
                  }}
                  className="px-2 py-1 rounded-md bg-white border text-sm text-red-600"
                  title="Delete"
                >
                  <FiTrash2 />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </aside>

      {/* SAVED ROUTES (mobile sheet) */}
      {savedOpen && (
        <div className="fixed left-0 right-0 top-16 z-[1100] md:hidden bg-white border-b shadow-sm p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-semibold">Saved Routes</div>
            <button onClick={() => setSavedOpen(false)} className="p-2 rounded-md bg-gray-100"><FiX /></button>
          </div>
          <div className="space-y-2 max-h-48 overflow-auto">
            {Object.keys(savedRoutes).length === 0 && <div className="text-xs text-slate-500">No saved routes</div>}
            {Object.entries(savedRoutes).map(([name, route]) => (
              <div key={name} className="flex items-center justify-between p-2 border rounded-md">
                <div>
                  <div className="text-sm font-medium">{name}</div>
                  <div className="text-xs text-slate-500">{Math.max(0, (route?.length || 1) - 1)} stops</div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setSelectedRoute(name); setSavedOpen(false); }} className="px-2 py-1 rounded-md bg-white border text-sm">Load</button>
                  <button onClick={() => { if (confirm(`Delete saved route "${name}"?`)) deleteRoute(name); }} className="px-2 py-1 rounded-md bg-white border text-sm text-red-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RIGHT STOP PANEL (desktop) */}
      {activeRoute.length > 1 && (
        <aside className="hidden md:flex fixed right-4 top-20 bottom-20 z-[1000] w-80 flex-col bg-white rounded-xl shadow-lg overflow-auto p-4 border">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-sm font-semibold">Stops</div>
              <div className="text-xs text-slate-500">{stopsCount} destinations</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setAutoAdvance((s) => !s);
                }}
                className={`px-2 py-1 rounded-md text-sm ${
                  autoAdvance ? "bg-blue-600 text-white" : "bg-white border"
                }`}
                title="Auto advance"
              >
                {autoAdvance ? "Auto" : "Idle"}
              </button>
              <button
                onClick={() => {
                  setSingleStop(null);
                  setDestChoice("");
                  setSingleSelect(null);
                }}
                className="px-2 py-1 rounded-md bg-white border text-sm"
                title="Clear focus"
              >
                <FiX />
              </button>
            </div>
          </div>

          <div className="mb-3">
            <input
              placeholder="Filter by number or text"
              value={stopQuery}
              onChange={(e) => setStopQuery(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>

          <ul className="space-y-2">
            {visibleStops.map((s) => {
              const idx = s.index;
              const focused = singleStop && singleStop === s;
              return (
                <li
                  key={idx}
                  className={`p-3 rounded-lg transition-colors ${
                    focused ? "border-blue-400 bg-blue-50" : "border-gray-100 bg-white"
                  } flex flex-col border shadow-sm`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        Stop {idx} — {s.name || "Unnamed"}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{s.address}</div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <button
                        title="Focus on this stop"
                        onClick={() => {
                          setSingleStop(s);
                          setSingleSelect(idx);
                          setDestChoice(String(idx));
                        }}
                        className="px-2 py-1 rounded-md bg-white border text-sm"
                      >
                        {singleSelect === idx ? <FiMinus /> : <FiPlus />}
                      </button>

                      <button
                        title="Open in Google Maps"
                        onClick={() => openInGoogleMaps(s.name, s.address)}
                        className="px-2 py-1 rounded-md bg-white border text-sm"
                      >
                        <FcGoogle />
                      </button>
                      <button
                        title="Move stop"
                        onClick={() => {
                          const v = prompt(
                            `Move Stop ${idx} to which number? (1..${Math.max(
                              1,
                              activeRoute.length - 1
                            )})`
                          );
                          const n = v ? Number(v.trim()) : NaN;
                          if (!Number.isFinite(n)) return;
                          reorderStop(idx, n);
                        }}
                        className="px-2 py-1 rounded-md bg-white border text-sm"
                      >
                        <FaExchangeAlt />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-4 flex gap-2">
            {singleStop && (
              <button
                onClick={() => {
                  setSingleStop(null);
                  setDestChoice("");
                  setSingleSelect(null);
                }}
                className="flex-1 px-3 py-2 rounded-lg border bg-white text-sm"
              >
                Clear focus
              </button>
            )}
            <button
              onClick={() => {
                fetchRoadPath(displayRoute);
              }}
              className="flex-1 px-3 py-2 rounded-lg bg-blue-600 text-white text-sm"
            >
              Refresh Route
            </button>
          </div>
        </aside>
      )}

      {/* MOBILE BOTTOM SHEET FOR STOPS */}
      {activeRoute.length > 1 && mobileStopsOpen && (
        <div className="fixed left-0 right-0 bottom-0 z-[1100] bg-white rounded-t-2xl shadow-xl p-4 md:hidden max-h-[70vh] overflow-auto">
          <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto mb-3" />
          <div className="flex items-center justify-between mb-3">
            <div className="text-sm font-semibold">Stops ({stopsCount})</div>
            <button
              onClick={() => setMobileStopsOpen(false)}
              className="p-2 rounded-md bg-gray-100"
            >
              <FiX />
            </button>
          </div>

          <div className="mb-3">
            <input
              placeholder="Filter stops"
              value={stopQuery}
              onChange={(e) => setStopQuery(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border text-sm"
            />
          </div>

          <ul className="space-y-2">
            {visibleStops.map((s) => {
              const idx = s.index;
              const focused = singleStop && singleStop === s;
              return (
                <li
                  key={idx}
                  className={`p-3 rounded-lg border ${
                    focused ? "border-blue-400 bg-blue-50" : "border-gray-100 bg-white"
                  } flex items-center justify-between`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">
                      Stop {idx} — {s.name || "Unnamed"}
                    </div>
                    <div className="text-xs text-slate-500 truncate">{s.address}</div>
                  </div>
                  <div className="flex gap-2 ml-3">
                    <button
                      onClick={() => {
                        setSingleStop(s);
                        setMobileStopsOpen(false);
                        setDestChoice(String(idx));
                      }}
                      className="px-2 py-1 rounded-md bg-white border"
                    >
                      <FiMapPin />
                    </button>
                    <button
                      title="Move stop"
                      onClick={() => {
                        const v = prompt(
                          `Move Stop ${idx} to which number? (1..${Math.max(
                            1,
                            activeRoute.length - 1
                          )})`
                        );
                        const n = v ? Number(v.trim()) : NaN;
                        if (!Number.isFinite(n)) return;
                        reorderStop(idx, n);
                        setMobileStopsOpen(false);
                      }}
                      className="px-2 py-1 rounded-md bg-white border"
                    >
                      Move
                    </button>
                    <button
                      onClick={() => openInGoogleMaps(s.name, s.address)}
                      className="px-2 py-1 rounded-md bg-white border"
                    >
                      <FiFileText />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* MAP */}
      <div className="absolute inset-0 top-20 md:top-20">
        <MapContainer
          preferCanvas
          zoom={13}
          zoomControl={false}
          center={[currentLocation.lat, currentLocation.lng]}
          className="h-full w-full"
        >
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

          {/* Show green start marker when start is a selected stop (not live) */}
          {!startIsLive && computedStart && (
            <Marker
              position={[computedStart.lat, computedStart.lng]}
              icon={startMarkerIcon}
              eventHandlers={{
                click: () => {
                  const idx = activeRoute.findIndex(
                    (a) =>
                      Number(a.lat) === Number(computedStart.lat) &&
                      Number(a.lng) === Number(computedStart.lng)
                  );
                  if (idx >= 0) setStartChoice(String(idx));
                },
              }}
            >
              <Tooltip>Start: {computedStart.name || "Selected Stop"}</Tooltip>
              <Popup>
                <div className="min-w-[180px]">
                  <div className="font-semibold">{computedStart.name || "Start"}</div>
                  <div className="text-xs text-slate-500 mt-1">{computedStart.address}</div>
                  <div className="mt-3 flex gap-2">
                    <button
                      className="flex-1 px-3 py-2 bg-white border rounded-md text-sm"
                      onClick={() => {
                        setStartChoice("live");
                      }}
                    >
                      Use Live
                    </button>
                    <button
                      className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-md text-sm"
                      onClick={() => {
                        setDestChoice("");
                        fetchRoadPath(displayRoute);
                      }}
                    >
                      Route from here
                    </button>
                  </div>
                </div>
              </Popup>
            </Marker>
          )}

          {/* live current location marker (red) shown only when start is live */}
          {startIsLive && currentLocation && (
            <Marker
              position={[currentLocation.lat, currentLocation.lng]}
              icon={currentLocationIcon}
              eventHandlers={{
                click: () => {
                  setSingleStop(null);
                  setDestChoice("");
                  setStartChoice("live");
                  fetchRoadPath(activeRoute);
                },
              }}
            >
              <Tooltip>You (live)</Tooltip>
              <Popup>
                <div className="text-sm">Live position — updates every 10s {autoAdvance ? " (auto-advancing)" : ""}</div>
              </Popup>
            </Marker>
          )}

          {/* destination markers (blue) */}
          {destinationStops.map(({ s, i }) => (
            <Marker
              key={i}
              position={[s.lat, s.lng]}
              icon={destinationIcon}
              eventHandlers={{
                click: () => {
                  setSingleStop(s);
                },
              }}
            >
              <Tooltip>{`Stop ${i}`}</Tooltip>
              <Popup>
                <div className="min-w-[220px]">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-lg font-bold">{`Stop ${i}`}</div>
                      <div className="font-semibold">{`(${s.name})`}</div>
                      <div className="text-xs text-slate-500 mt-1">{s.address}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    {singleStop && (
                      <button
                        onClick={() => {
                          setSingleStop(null);
                          setDestChoice("");
                          setSingleSelect(null);
                        }}
                        className="flex-1 px-3 py-2 rounded-lg border bg-white text-sm"
                      >
                        Clear focus
                      </button>
                    )}
                    <button
                      className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-md text-sm"
                      onClick={() => {
                        setSingleStop(s);
                        const matchIdx = activeRoute.findIndex(
                          (a) =>
                            Number(a.lat) === Number(s.lat) &&
                            Number(a.lng) === Number(s.lng)
                        );
                        if (matchIdx >= 0) setDestChoice(String(matchIdx));
                      }}
                    >
                      Focus
                    </button>
                    <button
                      title="Move stop (enter new number)"
                      onClick={() => {
                        const v = prompt(
                          `Move Stop ${i} to which number? (1..${Math.max(
                            1,
                            activeRoute.length - 1
                          )})`
                        );
                        const n = v ? Number(v.trim()) : NaN;
                        if (!Number.isFinite(n)) return;
                        reorderStop(i, n);
                      }}
                      className="px-2 py-1 rounded-md bg-white border text-sm"
                    >
                      <FaExchangeAlt />
                    </button>
                    <button
                      className="px-3 py-2 bg-white border rounded-md text-sm"
                      onClick={() => openInGoogleMaps(s.name, s.address)}
                    >
                      <FcGoogle />
                    </button>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}

          {roadPath.length > 1 && (
            <Polyline
              positions={roadPath}
              pathOptions={{ color: "#2563eb", weight: 5, dashArray: "6 6" }}
            />
          )}
        </MapContainer>
      </div>

      {/* ACTION BAR - floating compact */}
      {tempRoute.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-8 z-[1000] flex justify-center md:justify-end">
          <div className="w-full max-w-lg flex gap-2 p-3 bg-white rounded-xl shadow-lg border">
            <button
              onClick={downloadExcel}
              className="flex-1 md:flex-none px-4 py-2 rounded-lg bg-white border text-sm flex items-center gap-2 justify-center"
              title="Export route to Excel"
            >
              <FiFileText /> <span className="hidden sm:inline">Export</span>
            </button>

            <button
              onClick={saveRoute}
              className="flex-1 md:flex-none px-4 py-2 rounded-lg bg-emerald-600 text-white flex items-center gap-2 text-sm justify-center"
              title="Save current route"
            >
              <FiSave /> <span className="hidden sm:inline">Save</span>
            </button>

            <button
              onClick={() => setTempRoute([])}
              className="flex-1 md:flex-none px-4 py-2 rounded-lg bg-red-600 text-white flex items-center gap-2 text-sm justify-center"
              title="Discard current generated route"
            >
              <FiTrash /> <span className="hidden sm:inline">Discard</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
// ...existing code...