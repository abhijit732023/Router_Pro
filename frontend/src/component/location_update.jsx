import axios from "axios";

export const UpdateUserLocation = async (userId, location) => {
  if (!userId || !location) return;
  console.log(userId, location.lat, location.lng);

  console.log("SYNC @", new Date().toLocaleTimeString());

  try {
    await axios.put(
      "https://balajidryfruits.com/shortest_path/put/update_location.php",
      {
        user_id: userId,
        lat: location.lat,
        lng: location.lng,
      },
      { withCredentials: true }
    );
  } catch (err) {
    console.log("Location sync failed", err);
  }
};
