import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app/App";
import { HomeStartup } from "./app/HomeStartup";
import { ErrorBoundary } from "./shared/ui/ErrorBoundary";
import { ToastProvider } from "./shared/ui/ToastContext";
import { AuthProvider } from "./features/account/AuthContext";
import { FavoritesProvider } from "./features/account/FavoritesContext";
import "./styles/global.css";
createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <FavoritesProvider>
              <HomeStartup><App /></HomeStartup>
            </FavoritesProvider>
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
