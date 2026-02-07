import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
} from "react-router-dom";
import {
  LoginPage,
  AuthProvider,
  Profile,
  AuthCheck,
  UserLocationsMap,
  CameraPage
} from "./import.js";
const router = createBrowserRouter(
  [
    {
      path: "/",
      element: (
        <AuthCheck>
          <App />
        </AuthCheck>
      ),
    },
    {
      path: "/login",
      element: (
        <AuthCheck>
          <LoginPage />
        </AuthCheck>
      ),
    },
    {
      path: "/profile",
      element: <Profile />,
    },
    {
      path: "/admin/locations",
      element: (
        <AuthCheck>
          <UserLocationsMap />
        </AuthCheck>
      ),
    },
    {
      path: "/camera",
      element: (
        <AuthCheck>
          <CameraPage />
        </AuthCheck>
      ),
    },
    {
      path: "*",
      element: (
        <AuthCheck>
          <Navigate to={"/"} replace />
        </AuthCheck>
      ),
    },
  ],
  {
    basename: "/shortest_path/",
  }
);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router}></RouterProvider>
    </AuthProvider>
  </StrictMode>
);
