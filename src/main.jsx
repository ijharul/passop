import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider, initTheme, useTheme } from "./context/ThemeContext.jsx";

initTheme();

const rawGoogleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "").trim();
const googleClientId =
  rawGoogleClientId && !rawGoogleClientId.startsWith("PASTE_YOUR_") ? rawGoogleClientId : "";

// eslint-disable-next-line react-refresh/only-export-components
function ThemedToastContainer() {
  const { theme } = useTheme();
  return (
    <ToastContainer
      theme={theme}
      position="bottom-right"
      autoClose={3000}
      hideProgressBar={false}
      newestOnTop
    />
  );
}

const rootApp = (
  <ThemeProvider>
    <AuthProvider>
      <App />
      <ThemedToastContainer />
    </AuthProvider>
  </ThemeProvider>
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
