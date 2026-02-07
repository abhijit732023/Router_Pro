import React, { useState } from "react";
import { useAuth } from "../import.js";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, Lock, Eye, EyeOff, Loader2, ArrowRight, ShieldCheck } from "lucide-react";

const LoginPage = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (!email || !password) {
      setError("Credentials required for authentication");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(
        "https://balajidryfruits.com/shortest_path/post/login.php",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ email, password }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.status) {
        setError(data.message || "Invalid security credentials");
      } else {
        login(data);
      }
    } catch (err) {
      setError("Network protocol error. Connection failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f0f7ff] flex items-center justify-center p-4 font-sans relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
        <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-100/50 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-100/50 blur-[120px] rounded-full" />
      </div>

      <motion.main
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-[500px] z-10"
      >
        <div className="bg-white rounded-[2rem] shadow-[0_20px_50px_rgba(0,0,0,0.05)] border border-white p-8 md:p-10 backdrop-blur-sm">
          
          {/* LOGO SECTION */}
          <div className="flex justify-center mb-2">
            <div className="flex items-center gap-3 px-4 py-2  bg-white">
              <div className="w-10 h-10  flex bg-gradient-to-br from-blue-600 to-indigo-700 rounded-xl items-center justify-center text-white font-black shadow-lg shadow-blue-600/20">
                RP
              </div>
              <div className="">
                <h1 className="text-sm font-black text-slate-900 tracking-tight leading-none uppercase">
                  RouterPro
                </h1>
                <span className="text-[10px] text-blue-600 font-bold tracking-widest uppercase">
                  Navigator
                </span>
              </div>
            </div>
          </div>

          <header className="text-center mb-6">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Access Control</h2>
            <p className="text-slate-500 text-sm mt-2">Identify yourself to establish session</p>
          </header>

          <form onSubmit={handleLogin} className="space-y-5">
            {/* Email Field */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                Security Identity (Email)
              </label>
              <div className="relative group">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-100 rounded-2xl text-sm text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-600/5 focus:border-blue-600/20 transition-all placeholder:text-slate-400"
                  placeholder="name@protocol.com"
                  required
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest ml-1">
                Access Key
              </label>
              <div className="relative group">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-12 py-3.5 bg-slate-50 border border-slate-100 rounded-2xl text-sm text-slate-900 focus:outline-none focus:ring-4 focus:ring-blue-600/5 focus:border-blue-600/20 transition-all placeholder:text-slate-400"
                  placeholder="••••••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-blue-600 transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-red-50 border border-red-100 text-red-600 px-4 py-3 rounded-xl text-xs flex items-start gap-2"
                >
                  <ShieldCheck size={14} className="mt-0.5 shrink-0" />
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full group relative flex items-center justify-center gap-2 py-4 bg-slate-900 text-white rounded-2xl font-bold text-sm hover:bg-blue-600 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed overflow-hidden shadow-xl shadow-blue-900/10"
            >
              <span className="relative z-10">
                {loading ? "Authenticating..." : "Establish Connection"}
              </span>
              {!loading && <ArrowRight size={16} className="relative z-10 group-hover:translate-x-1 transition-transform" />}
              {loading && <Loader2 size={16} className="animate-spin" />}
            </button>
          </form>

          <footer className="mt-10 text-center">
            <p className="text-slate-400 text-[10px] uppercase tracking-[0.2em] font-bold">
              Secure Terminal Node v4.0.1
            </p>
          </footer>
        </div>

        {/* Outer Links */}
        <div className="flex justify-between items-center px-4 mt-6">
          <button className="text-xs text-slate-500 hover:text-blue-600 font-medium transition-colors">
            Request Access
          </button>
          <button className="text-xs text-slate-500 hover:text-blue-600 font-medium transition-colors">
            Forgot Password?
          </button>
        </div>
      </motion.main>
    </div>
  );
};

export default LoginPage;