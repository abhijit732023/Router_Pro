// ...existing code...
import React, { useEffect, useState, useRef } from "react";
import { useAuth } from "../import.js";
import axios from "axios";

function formatMs(ms) {
  if (ms <= 0) return "00:00:00";
  const total = Math.floor(ms / 1000);
  const h = String(Math.floor(total / 3600)).padStart(2, "0");
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const [remainingMs, setRemainingMs] = useState(null);
  const [loading, setLoading] = useState(false);
  const intervalRef = useRef(null);

  // compute expiry timestamp (ms)
  const computeExpiry = () => {
    if (!user) return null;
    // prefer explicit millisecond timestamp
    if (user.access_expires_at) return Number(user.access_expires_at);
    // numeric expires_at could be seconds or ms
    if (user.expires_at) {
      const v = Number(user.expires_at);
      // if value looks like seconds (10 digits), convert to ms
      return v > 1e12 ? v : v * (v < 1e11 ? 1000 : 1);
    }
    // fallback to expires_in (seconds from now)
    if (user.expires_in) return Date.now() + Number(user.expires_in) * 1000;
    return null;
  };

  useEffect(() => {
    const update = () => {
      const exp = computeExpiry();
      if (!exp) {
        setRemainingMs(null);
        return;
      }
      setRemainingMs(Math.max(0, exp - Date.now()));
    };

    update();
    clearInterval(intervalRef.current);
    intervalRef.current = setInterval(update, 1000);
    return () => clearInterval(intervalRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.access_expires_at, user?.expires_at, user?.expires_in, user]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const res = await axios.post(
        "https://balajidryfruits.com/shortest_path/get/refresh_token.php",
        {},
        { withCredentials: true }
      );
      if (res?.data) {
        const newToken = res.data.access_token ?? res.data.token;
        const expiresIn = res.data.expires_in ?? res.data.expires ?? null;
        if (newToken && setUser) {
          const updated = {
            ...user,
            access_token: newToken,
          };
          if (expiresIn) {
            updated.expires_in = Number(expiresIn);
            updated.access_expires_at = Date.now() + Number(expiresIn) * 1000;
          } else if (res.data.access_expires_at) {
            updated.access_expires_at = Number(res.data.access_expires_at);
          }
          try {
            setUser(updated);
            localStorage.setItem("user", JSON.stringify(updated));
          } catch {
            // ignore if setUser not persist
          }
          alert("Token refreshed");
        } else {
          alert("Refresh returned no token");
        }
      } else {
        alert("Refresh failed");
      }
    } catch (err) {
      console.error(err);
      alert("Unable to refresh token");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (val) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).then(
      () => alert("Copied"),
      () => alert("Copy failed")
    );
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white shadow-md rounded-lg p-6 w-full max-w-lg text-center">
          <div className="text-lg font-semibold">Not signed in</div>
          <div className="text-sm text-slate-500 mt-2">
            Please login to view your profile.
          </div>
        </div>
      </div>
    );
  }

  const expMs = computeExpiry();
  const expired = expMs ? Date.now() >= expMs : false;

  const initials = (
    user.name || `${user.first_name || ""} ${user.last_name || ""}`
  )
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50  flex items-start justify-center">
      <div className="w-full max-w-3xl  p-3">
        {/* UPDATE THIS DIV: Added grid classes */}
        <div className="grid grid-cols-1 md:grid-cols-[auto_1fr]  gap-6">
          {/* ITEM 1: Avatar (Spans rows on desktop to stay left of the headers and first grid row) */}
          <div className="md:row-span-2 flex items-center justify-center ">
            <div className="w-24 h-24 rounded-full bg-blue-600 text-white flex items-center justify-center text-2xl font-bold">
              {initials}
            </div>
          </div>

          {/* ITEM 2: Header Info (Name, Role, Buttons) */}
          <div className="flex-1  p-4 rounded-lg">
            <div className="flex bg-gray-100 flex-col p-3 items-center justify-center sm:flex-row rounded-xl sm:items-center  gap-4">
              <div className="bg-gray-100">
                <h1 className="text-2xl font-semibold text-slate-900">
                  {user.name || user.email || "User"}
                </h1>
                {user.role && (
                  <div className="text-sm text-slate-500 mt-1">{user.role}</div>
                )}
              </div>
              <div className="w-full grid grid-cols-2 gap-2">
                <button
                  onClick={handleRefresh}
                  disabled={loading}
                  className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm shadow hover:bg-blue-700 transition"
                >
                  {loading ? "Refreshing…" : "Refresh Token"}
                </button>
                <button
                  onClick={() => {
                    try {
                      logout();
                    } catch {
                      window.location.href = "/login";
                    }
                  }}
                  className="px-4 py-2 rounded-md bg-red-600 text-white text-sm shadow hover:bg-red-700 transition"
                >
                  Logout
                </button>
              </div>
            </div>

            {/* Internal Grid for Details */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Email */}
              <div className="p-4 bg-gray-100 rounded-lg">
                <div className="text-xs text-slate-500">Email</div>
                <div className="text-sm font-medium text-slate-800 break-words">
                  {user.email || "—"}
                </div>
              </div>

              {/* Mobile */}
              <div className="p-4  bg-gray-100 rounded-lg">
                <div className="text-xs text-slate-500">Mobile</div>
                <div className="text-sm font-medium text-slate-800">
                  {user.mobile_no || user.phone || "—"}
                </div>
              </div>

              {/* Access Token (Full width of the internal grid) */}
              <div className="p-4 bg-gray-100 rounded-lg col-span-1 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <div className="overflow-hidden">
                    <div className="text-xs text-slate-500">Access Token</div>
                    <div className="text-sm font-mono text-slate-800 truncate">
                      {user.access_token ? (
                        <span className="select-all">
                          {user.access_token.length > 72
                            ? `${user.access_token.slice(
                                0,
                                36
                              )}…${user.access_token.slice(-36)}`
                            : user.access_token}
                        </span>
                      ) : (
                        "—"
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleCopy(user.access_token)}
                    className="ml-2 px-3 py-1 rounded-md border text-sm bg-white hover:bg-slate-50"
                  >
                    Copy
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* ITEM 5: Bottom Info (Spans both columns of the main container) */}
          <div className="md:col-span-2 space-y-3">
            {/* Token Expiry Progress */}
            <div className="p-4 bg-gray-100 rounded-lg flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500">Token expires in</div>
                <div
                  className={`text-lg font-semibold ${
                    expired ? "text-red-600" : "text-slate-800"
                  }`}
                >
                  {remainingMs === null ? "Unknown" : formatMs(remainingMs)}
                </div>
              </div>
              <div className="w-full sm:w-40">
                <div className="h-2 bg-gray-300 rounded-full overflow-hidden">
                  <div
                    className={`h-2 rounded-full ${
                      expired ? "bg-red-500" : "bg-blue-600"
                    }`}
                    style={{ width: `${remainingMs*100/user.expires_at}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Raw Info Box */}
            <div className="p-4 bg-gray-100 rounded-lg">
              <div className="text-xs text-slate-500">Raw expiry info</div>
              <div className="text-sm text-slate-800">
                access_expires_at: {user.access_expires_at ?? "—"}
              </div>
              <div className="text-xs text-slate-500 mt-2">
                Last updated:{" "}
                {user.updated_at
                  ? new Date(user.updated_at).toLocaleString()
                  : "—"}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 text-sm text-slate-500 border-t pt-4">
          <strong>Note:</strong> For production, ensure tokens are stored
          securely...
        </div>
      </div>
    </div>
  );
}
// ...existing code...
