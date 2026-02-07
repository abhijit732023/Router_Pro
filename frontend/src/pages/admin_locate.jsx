import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Popup,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

/* ---------------- ICONS ---------------- */

const redIcon = new L.Icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const blueIcon = new L.Icon({
  iconUrl:
    "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-blue.png",
  shadowUrl: "https://unpkg.com/leaflet/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

/* ---------------- HELPERS ---------------- */

// Haversine distance (meters)
const distanceMeters = (a, b) => {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

/* ---------------- COMPONENT ---------------- */

export default function UserTrackingDashboard() {
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);

  const [allCurrentLocations, setAllCurrentLocations] = useState({});
  const [currentLocation, setCurrentLocation] = useState(null);
  const [locationHistory, setLocationHistory] = useState([]);

  /* ---------------- FETCH USERS ---------------- */

  useEffect(() => {
    axios
      .post("https://balajidryfruits.com/shortest_path/get/get_all_users.php")
      .then((res) => {
        if (res.data.status === "success") {
          setUsers(res.data.data);
        }
      });
  }, []);

  /* ---------------- FETCH ALL USERS CURRENT LOCATION ---------------- */

  useEffect(() => {
    if (!users.length) return;

    users.forEach((u) => {
      axios
        .post(
          "https://balajidryfruits.com/shortest_path/get/get_current_location.php",
          { user_id: u.id }
        )
        .then((res) => {
          if (res.data.status) {
            setAllCurrentLocations((prev) => ({
              ...prev,
              [u.id]: {
                lat: res.data.data.latitude,
                lng: res.data.data.longitude,
                name: u.name,
              },
            }));
          }
        });
    });
  }, [users]);

  /* ---------------- FETCH SELECTED USER DATA ---------------- */

  useEffect(() => {
    if (!selectedUser) return;

    axios
      .post(
        "https://balajidryfruits.com/shortest_path/get/get_current_location.php",
        { user_id: selectedUser.id }
      )
      .then((res) => {
        if (res.data.status) {
          setCurrentLocation({
            lat: res.data.data.latitude,
            lng: res.data.data.longitude,
          });
        }
      });

    axios
      .post(
        "https://balajidryfruits.com/shortest_path/get/get_location_history.php",
        { user_id: selectedUser.id }
      )
      .then((res) => {
        if (res.data.success) {
          setLocationHistory(res.data.locations);
        }
      });
  }, [selectedUser]);

  /* ---------------- FILTER HISTORY (20m RULE) ---------------- */
  const filteredHistory = useMemo(() => {
    return locationHistory;
  }, [locationHistory]);

  const polyline = filteredHistory.map((l) => [l.lng, l.lat]);

  /* ---------------- UI ---------------- */

  return (
    <div className="h-screen w-screen bg-slate-50">
      {/* HEADER */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-white shadow px-4 py-3 flex justify-between">
        <div>
          <div className="font-bold text-lg">User Tracking</div>
          <div className="text-xs text-slate-500">Live & History Locations</div>
        </div>
        <div className="text-sm text-slate-600">
          Total Users: {users.length}
        </div>
      </div>

      {/* FLOATING USERS PANEL */}
      <div className="fixed top-20 left-4 z-50 w-72 bg-white rounded-xl shadow-xl border">
        {/* Header */}
        <div className="p-3 font-semibold border-b bg-slate-50 rounded-t-xl">
          Users
        </div>

        {/* User List */}
        <div className="max-h-64 overflow-y-auto">
          {users.map((u) => (
            <div
              key={u.id}
              onClick={() => setSelectedUser(u)}
              className={`p-3 cursor-pointer border-b last:border-b-0 transition ${
                selectedUser?.id === u.id
                  ? "bg-blue-50 border-l-4 border-blue-500"
                  : "hover:bg-slate-100"
              }`}
            >
              <div className="font-medium text-sm">{u.name}</div>
              <div className="text-xs text-slate-500 truncate">{u.email}</div>
            </div>
          ))}
        </div>
      </div>

      {/* MAP */}
      <div className="fixed inset-0 z-0">
        <MapContainer
          center={[19.175119, 72.953928]}
          zoom={13}
          className="h-full w-full"
        >
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

          {/* ALL USERS CURRENT LOCATION */}
          {!selectedUser &&
            Object.values(allCurrentLocations).map((u, i) => (
              <Marker key={i} position={[u.lat, u.lng]} icon={blueIcon}>
                <Popup>{u.name}</Popup>
              </Marker>
            ))}

          {/* SELECTED USER CURRENT LOCATION */}
          {selectedUser && currentLocation && (
            <Marker
              position={[currentLocation.lat, currentLocation.lng]}
              icon={redIcon}
            >
              <Popup>Current Location</Popup>
            </Marker>
          )}

          {/* LOCATION HISTORY */}
          {selectedUser &&
            filteredHistory.map((l) => (
              <Marker
                key={l.id}
                position={[
                  l.lng + Math.random() * 0.00001,
                  l.lat + Math.random() * 0.00001,
                ]}
                icon={blueIcon}
              >
                <Popup>{l.created_at}</Popup>
              </Marker>
            ))}

          {/* ROUTE POLYLINE */}
          {polyline.length > 1 && (
            <Polyline positions={polyline} pathOptions={{ color: "blue" }} />
          )}
        </MapContainer>
      </div>

      {/* LOCATION LIST */}
      {selectedUser && (
        <div className="fixed z-[1000] right-4 bottom-4 bg-white w-80 max-h-[40vh] shadow-lg rounded-xl overflow-auto ">
          <div className="p-3 font-semibold border-b">Location History</div>
          {filteredHistory.map((l) => (
            <div key={l.id} className="p-3 text-sm border-b">
              <div className="font-mono text-xs">
                {l.lat.toFixed(5)}, {l.lng.toFixed(5)}
              </div>
              <div className="text-xs text-slate-500">{l.created_at}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
