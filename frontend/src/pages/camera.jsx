import React, { useRef, useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../import";
import { 
  FiCamera, FiX, FiCheck, FiRefreshCw, FiMapPin, 
  FiImage, FiInfo, FiArrowLeft, FiLoader 
} from "react-icons/fi";
import { useNavigate } from "react-router-dom";

export default function CameraPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [preview, setPreview] = useState(null);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [location, setLocation] = useState(null);
  const [shutterEffect, setShutterEffect] = useState(false);

  // Get location immediately on component mount or capture
  const fetchLocation = () => {
    navigator.geolocation.getCurrentPosition(
      (pos) => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => console.error("Location Error:", err),
      { enableHighAccuracy: true }
    );
  };

  useEffect(() => {
    fetchLocation();
  }, []);

  const openCamera = () => {
    fileInputRef.current.click();
  };

  const onFileChange = (e) => {
    const selected = e.target.files[0];
    if (!selected) return;

    // Trigger visual shutter effect
    setShutterEffect(true);
    setTimeout(() => setShutterEffect(false), 150);

    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    fetchLocation(); // Update location at time of capture
  };

  const uploadImage = async () => {
    if (!file) return;
    setUploading(true);

    const formData = new FormData();
    const filename = `${Date.now()}_${user?.name || "user"}.jpg`;
    formData.append("image", file, filename);

    try {
      // 1. Log Location Data
      if (location) {
        await axios.post(
          "https://balajidryfruits.com/shortest_path/post/add_location_data.php",
          {
            user_id: user?.id,
            lat: location.lat,
            lng: location.lng,
          }
        );
      }

      // 2. Upload Image
      const res = await axios.post(
        "https://balajidryfruits.com/shortest_path/save_image.php",
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );

      if (res.data.success) {
        alert("✅ Documentation saved successfully");
        setFile(null);
        setPreview(null);
        navigate(-1); // Go back to map
      } else {
        throw new Error("Upload failed");
      }
    } catch (err) {
      alert("❌ Upload failed. Please check connection.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#050505] flex flex-col text-white font-sans overflow-hidden">
      
      {/* --- TOP BAR --- */}
      <header className="z-50 flex items-center justify-between p-6 bg-gradient-to-b from-black/80 to-transparent">
        <button 
          onClick={() => navigate(-1)} 
          className="p-3 bg-white/10 backdrop-blur-md rounded-2xl hover:bg-white/20 transition-all"
        >
          <FiArrowLeft size={20} />
        </button>
        <div className="text-center">
            <h1 className="text-xs font-black uppercase tracking-[0.2em] text-blue-500">Evidence Capture</h1>
            <p className="text-[10px] text-slate-400 font-medium">Auto-tagging Location Active</p>
        </div>
        <div className="w-10" /> {/* Spacer */}
      </header>

      {/* --- MAIN CAMERA VIEWPORT --- */}
      <main className="flex-1 relative flex items-center justify-center p-4">
        {/* Shutter Animation Overlay */}
        {shutterEffect && <div className="absolute inset-0 bg-white z-[100] animate-pulse" />}

        {/* Viewfinder Brackets (Only visible when no preview) */}
        {!preview && (
            <div className="absolute inset-10 border border-white/10 rounded-3xl pointer-events-none">
                <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-blue-500 rounded-tl-xl" />
                <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-blue-500 rounded-tr-xl" />
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-blue-500 rounded-bl-xl" />
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-blue-500 rounded-br-xl" />
                
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-1 h-1 bg-red-500 rounded-full animate-ping" />
                </div>
            </div>
        )}

        <div className={`relative w-full h-full max-w-md bg-slate-900/40 rounded-[40px] overflow-hidden border border-white/10 shadow-2xl transition-all duration-500 ${preview ? 'scale-100' : 'scale-95'}`}>
            {preview ? (
                <div className="relative w-full h-full">
                    <img src={preview} alt="Capture" className="w-full h-full object-cover" />
                    
                    {/* Metadata Overlay Tag */}
                    <div className="absolute bottom-6 left-6 right-6 p-4 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-blue-600 rounded-lg">
                                <FiMapPin size={16} />
                            </div>
                            <div>
                                <p className="text-[10px] font-black uppercase text-blue-400">GPS STAMP</p>
                                <p className="text-xs font-mono">{location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : "Fetching GPS..."}</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-[10px] font-black uppercase text-slate-400">Format</p>
                            <p className="text-xs font-mono uppercase">{file?.type.split('/')[1] || 'JPG'}</p>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-4 text-slate-500">
                    <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center animate-pulse">
                        <FiImage size={32} />
                    </div>
                    <p className="text-sm font-medium">Ready for capture</p>
                </div>
            )}
        </div>
      </main>

      {/* --- HIDDEN INPUT --- */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onFileChange}
        className="hidden"
      />

      {/* --- ACTION CONTROLS --- */}
      <footer className="z-50 p-10 flex flex-col items-center bg-gradient-to-t from-black to-transparent">
        {!file ? (
          <button
            onClick={openCamera}
            className="group relative w-20 h-20 bg-white rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(255,255,255,0.3)] active:scale-90 transition-all"
          >
            <div className="absolute inset-1.5 border-2 border-black rounded-full" />
            <FiCamera size={28} className="text-black" />
          </button>
        ) : (
          <div className="flex items-center gap-6 w-full max-w-xs">
            <button
              onClick={() => { setFile(null); setPreview(null); }}
              className="flex-1 py-4 bg-white/10 backdrop-blur-xl border border-white/10 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-white/20 active:scale-95 transition-all"
            >
              <FiRefreshCw size={18} /> Retake
            </button>

            <button
              onClick={uploadImage}
              disabled={uploading}
              className={`flex-[1.5] py-4 bg-blue-600 rounded-2xl font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-blue-600/40 active:scale-95 transition-all ${uploading ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              {uploading ? (
                <>
                  <FiLoader className="animate-spin" size={18} />
                  Saving...
                </>
              ) : (
                <>
                  <FiCheck size={20} /> Submit
                </>
              )}
            </button>
          </div>
        )}
        
        <p className="mt-8 text-[10px] text-slate-600 font-bold uppercase tracking-widest">
            {user?.name || "Unauthorized Agent"} // Session Verified
        </p>
      </footer>

      <style>{`
        @keyframes pulse-soft {
            0%, 100% { opacity: 0.1; }
            50% { opacity: 0.3; }
        }
        .animate-pulse-soft { animation: pulse-soft 3s infinite ease-in-out; }
      `}</style>
    </div>
  );
}