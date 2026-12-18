import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";

const rawGoogleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
const googleClientId =
  rawGoogleClientId && !rawGoogleClientId.startsWith("PASTE_YOUR_") ? rawGoogleClientId : "";

const rootApp = (
  <AuthProvider>
    <App />
    <ToastContainer
      position="bottom-right"
      theme="light"
      autoClose={3000}
      hideProgressBar={false}
      newestOnTop
    />
  </AuthProvider>
);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    {googleClientId ? (
      <GoogleOAuthProvider clientId={googleClientId}>{rootApp}</GoogleOAuthProvider>
    ) : (
      rootApp
    )}
  </StrictMode>,
);
