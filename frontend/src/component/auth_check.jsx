import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../import";
   import {DotSpinner} from 'ldrs/react'
    import 'ldrs/react/DotSpinner.css'
        // Default values shown
// Default values shown

function AuthCheck({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="h-screen w-full flex flex-col gap-1 justify-center items-center">
     
        <DotSpinner size="50" speed="0.9" color="blue" />
        <h2 className="text-blue-800">Loading...</h2>
        <p className="text-xs text-gray-500">Checking access permissions...</p>
      </div>
    );
  }

  if (!user?.access_token) {
    if (location.pathname === "/login") return children;
    return <Navigate to="/login" replace />;
  }

  if (location.pathname === "/login") {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default AuthCheck;
