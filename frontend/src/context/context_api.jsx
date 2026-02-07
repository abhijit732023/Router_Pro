import React, { createContext, useContext, useEffect, useState } from "react";
import axios from "axios";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState({      id: "",
      name: "",
      email: "",
      mobile_no: "",
      access_token: "",
      expires_at: 0,});
  const [loading, setLoading] = useState(true);

  const login = (data) => {
    const expiresAt = Date.now() + data.expires_in * 1000;

    const authData = {
      id: data.id,
      name: data.name,
      email: data.email,
      mobile_no: data.mobile_no,
      access_token: data.access_token,
      expires_at: expiresAt,
    };

    setUser(authData);
  };

  const logout = () => {
    setUser(null);
  };

  // 🔥 REFRESH TOKEN (SINGLE RESPONSIBILITY)
  const refreshToken = async () => {
    try {
      const res = await axios.post(
        "https://balajidryfruits.com/shortest_path/get/refresh_token.php",
        {},
        { withCredentials: true }
      );
      console.log(res.data);
      

      if (res.data?.status && res.data?.access_token) {
        login(res.data);
        return true;
      }
      throw new Error("Refresh failed");
    } catch (err) {
      logout();
      return false;
    }
  };

  // 🔥 Restore + Auto refresh on load
  useEffect(() => {
    const initAuth = async () => {
      // const stored = localStorage.getItem("authData");
      // if (!stored) {
      //   setLoading(false);
      //   return;
      // }

      // const parsed = JSON.parse(stored);

      if (Date.now() < user.expires_at && user.expires_at!==0) {
        setUser(user);
      } else {
        await refreshToken();
      }

      setLoading(false);
    };

    initAuth();
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, login, logout, refreshToken, loading }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
