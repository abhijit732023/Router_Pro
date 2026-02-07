import express from "express";
import multer from "multer";
import csv from "csv-parser";
import axios from "axios";
import cors from "cors";
import fs from "fs";

const app = express();
app.use(cors());

const upload = multer({ dest: "uploads/" });

/* -------------------- HELPERS -------------------- */

// Read CSV
function readCSV(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on("data", (data) => rows.push(data))
      .on("end", () => resolve(rows))
      .on("error", reject);
  });
}

// Simple address cleaner
function cleanAddress(address = "") {
  return address
    .replace(/[^a-zA-Z0-9, ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// SIMPLE Photon Geocode (Address + Pincode only)
async function geocodeSimple(address, pincode) {
  const query = `${address}, ${pincode}, India`;

  try {
    console.log("🔍 Geocoding:", query);

    const res = await axios.get("https://photon.komoot.io/api/", {
      params: { q: query, limit: 1 },
      timeout: 10000,
    });

    const feature = res.data?.features?.[0];
    if (!feature) return null;

    return {
      lat: feature.geometry.coordinates[1],
      lng: feature.geometry.coordinates[0],
    };
  } catch (err) {
    return null;
  }
}

// OSRM optimizer
async function optimizeRoute(locations) {
  const coords = locations.map((l) => `${l.lng},${l.lat}`).join(";");
  const url = `https://router.project-osrm.org/trip/v1/driving/${coords}?source=first&roundtrip=false`;
  const { data } = await axios.get(url, { timeout: 20000 });

  if (!data.trips) throw new Error("OSRM failed");
  return data;
}

/* -------------------- API -------------------- */

app.post("/optimize", upload.single("file"), async (req, res) => {
  console.log("➡️  /optimize request");

  try {
    if (!req.file) return res.status(400).json({ error: "CSV required" });

    const rows = await readCSV(req.file.path);

    const success = [];
    const failed = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];

      if (!row.Address || !row.Pincode) {
        console.log(`❌ Row ${i + 1} missing address/pincode`);
        failed.push(row);
        continue;
      }

      const address = cleanAddress(row.Address);
      const geo = await geocodeSimple(address, row.Pincode);

      if (!geo) {
        console.log(`❌ FAILED: ${address}`);
        failed.push(row);
        continue;
      }

      console.log(`✅ SUCCESS: ${address} → ${geo.lat}, ${geo.lng}`);

      success.push({
        name: row.Name || row.Shop || "Unknown",
        address: row.Address,
        pincode: row.Pincode,
        lat: geo.lat,
        lng: geo.lng,
      });

      await new Promise((r) => setTimeout(r, 800)); // photon rate limit
    }

    console.log("📍 Success:", success.length);
    console.log("⚠️ Failed:", failed.length);

    if (success.length < 2) {
      return res.status(400).json({
        error: "Not enough valid locations",
        failed,
      });
    }

    const osrm = await optimizeRoute(success);
    const trip = osrm.trips[0];

    const ordered = osrm.waypoints
      .sort((a, b) => a.waypoint_index - b.waypoint_index)
      .map((w) => success[w.waypoint_index]);

    res.json({
      total_locations: ordered.length,
      distance_km: (trip.distance / 1000).toFixed(2),
      duration_min: (trip.duration / 60).toFixed(1),
      order: ordered,
      failed,
    });
  } catch (err) {
    console.error("🔥 ERROR:", err.message);
    res.status(500).json({ error: err.message });
  } finally {
    if (req.file) fs.unlink(req.file.path, () => {});
  }
});

/* -------------------- START -------------------- */
app.listen(5000, () =>
  console.log("✅ API running on http://localhost:5000")
);
