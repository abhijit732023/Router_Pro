import { useEffect, useRef } from "react";
import { UpdateUserLocation } from "../import.js";
import { useAuth } from "../import.js";
const FIVE_MINUTES = 5 * 60 * 1000;

export default function useLocationSync() {
const { user } = useAuth();
  const intervalRef = useRef(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!user?.id || !user?.access_token) return;
    if (startedRef.current) return;

    startedRef.current = true;

    const sendLocation = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          UpdateUserLocation(user.id, {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        () => console.log("Location permission denied")
      );
    };

    // optional: send immediately once
    sendLocation();

    intervalRef.current = setInterval(sendLocation, FIVE_MINUTES);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
        startedRef.current = false; // allow restart after logout
      }
    };
  }, [user?.id, user?.access_token]);
}
