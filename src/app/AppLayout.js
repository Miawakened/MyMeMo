import React, { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, NavLink, Link, useNavigate } from "react-router-dom";
import ROUTES from "./routes";
import GuestDataImport from "./GuestDataImport";
import { useDispatch } from "react-redux";
import { requestErrorMessage } from "../utils/requestErrorMessage";
import { clearAccountTopics } from "../features/topics/topicsSlice";
import { clearAccountQuizzes } from "../features/quizzes/quizzesSlice";
import {
  accountApiFetch, advanceAccountSession, accountSessionVersion,
} from "../utils/accountApiFetch";

const authSignalKey = "mymemo:auth-changed";

function notifyOtherTabs() {
  try {
    window.localStorage.setItem(authSignalKey, `${Date.now()}-${Math.random()}`);
  } catch {
    // Cross-tab notifications are unavailable if browser storage is blocked.
  }
}

export default function AppLayout() {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem("mymemo:theme") === "dark";
    } catch {
      return false;
    }
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [sessionExpired, setSessionExpired] = useState(false);
const showSaveNotice = useCallback((message) => {
  setSaveNotice(message);
}, []);

useEffect(() => {
  if (!saveNotice) return;

  const timeoutId = window.setTimeout(() => setSaveNotice(""), 4000);
  return () => window.clearTimeout(timeoutId);
}, [saveNotice]);

  const [isOnline, setIsOnline] = useState(() => {
    return typeof navigator === "undefined" ? true : navigator.onLine;
  });
  const navigate = useNavigate();
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
  const dispatch = useDispatch();
  const currentUserIdRef = useRef(null);

  useEffect(() => {
    let active = true;
  
    function clearAccountCaches() {
      dispatch(clearAccountTopics());
      dispatch(clearAccountQuizzes());
    }
  
    async function refreshCurrentUser() {
      const version = accountSessionVersion();
      try {
        const response = await fetch(`${apiUrl}/api/auth/me`, {
          credentials: "include",
        });
  
        if (!response.ok) {
          if (active && version === accountSessionVersion() && response.status === 401) {
            advanceAccountSession();
            clearAccountCaches();
            currentUserIdRef.current = null;
            setCurrentUser(null);
            setAuthLoading(false);
          }
          return;
        }
  
        const data = await response.json();
  
        if (active && version === accountSessionVersion()) {
          const nextUser = data.user;
  
          if (currentUserIdRef.current !== nextUser.id) {
            clearAccountCaches();
            currentUserIdRef.current = nextUser.id;
          }
  
          setCurrentUser(nextUser);
          setSessionExpired(false);
        }
      } catch {
        // A network or server failure does not establish session expiration.
      } finally {
        if (active && version === accountSessionVersion()) {
          setAuthLoading(false);
        }
      }
    }
  
    function handleAuthChanged() {
      advanceAccountSession();
      clearAccountCaches();
      currentUserIdRef.current = null;
      setCurrentUser(null);
      setAuthLoading(true);
      refreshCurrentUser();
    }

    function handleLocalAuthChanged() {
      notifyOtherTabs();
      handleAuthChanged();
    }

    function handleStorage(event) {
      if (event.key === authSignalKey) handleAuthChanged();
    }

    refreshCurrentUser();
    window.addEventListener("auth-changed", handleLocalAuthChanged);
    window.addEventListener("storage", handleStorage);
  
    return () => {
      active = false;
      window.removeEventListener("auth-changed", handleLocalAuthChanged);
      window.removeEventListener("storage", handleStorage);
    };
  }, [apiUrl, dispatch]);

  useEffect(() => {
    const updateOnlineStatus = () => setIsOnline(navigator.onLine);
  
    window.addEventListener("online", updateOnlineStatus);
    window.addEventListener("offline", updateOnlineStatus);
    updateOnlineStatus();
  
    return () => {
      window.removeEventListener("online", updateOnlineStatus);
      window.removeEventListener("offline", updateOnlineStatus);
    };
  }, []);

  useEffect(() => {
    function handleSessionExpired() {
      if (!currentUserIdRef.current) return;
  
      dispatch(clearAccountTopics());
      dispatch(clearAccountQuizzes());
      currentUserIdRef.current = null;
      setCurrentUser(null);
      setSessionExpired(true);
      setAuthLoading(false);
      notifyOtherTabs();
      navigate("/sign-in", { replace: true });
    }
  
    window.addEventListener("account-session-expired", handleSessionExpired);
  
    return () => {
      window.removeEventListener("account-session-expired", handleSessionExpired);
    };
  }, [dispatch, navigate]);

  useEffect(() => {
    try {
      window.localStorage.setItem("mymemo:theme", darkMode ? "dark" : "light");
    } catch {
      // The theme still works for this session if browser storage is unavailable.
    }
  }, [darkMode]);

  async function handleLogout() {
    setLogoutLoading(true);
    setLogoutError("");

    try {
      const response = await accountApiFetch(`${apiUrl}/api/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
      
      if (response.status === 401) return;

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Could not log out.");
      }

      advanceAccountSession();
      notifyOtherTabs();
      dispatch(clearAccountTopics());
      dispatch(clearAccountQuizzes());
      currentUserIdRef.current = null;

      setCurrentUser(null);
      navigate("/sign-in");
    } catch (error) {
      setLogoutError(requestErrorMessage(error, "Could not log out."));
    } finally {
      setLogoutLoading(false);
    }
  }

  return (
    <div className={`app-shell${darkMode ? " dark-mode" : ""}`}>
      <header className="site-header">
        <div className="brand-group">
          <button
            className="back-button"
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M13 6 7 12l6 6M7 12h14"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <NavLink className="brand" to={ROUTES.topicsRoute()} aria-label="Mia home">
            MyMeMo<span>✦</span>
          </NavLink>
        </div>

        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to={ROUTES.topicsRoute()}>Topics</NavLink>
          <NavLink to={ROUTES.quizzesRoute()}>Quizzes</NavLink>

          {!authLoading &&
            (currentUser ? (
              <NavLink to="/my-space">My Space</NavLink>
            ) : (
              <NavLink to="/sign-in">Sign in</NavLink>
            ))}

          <NavLink className="new-quiz-link" to={ROUTES.newQuizRoute()} aria-label="Create a new quiz">
            + New Quiz
          </NavLink>
        </nav>

        <button
          className="theme-toggle"
          type="button"
          onClick={() => setDarkMode(!darkMode)}
          aria-label={`Switch to ${darkMode ? "light" : "dark"} mode`}
        >
          {darkMode ? (
            <svg className="theme-toggle-sun" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4.1" fill="currentColor" />
              <g fill="currentColor">
                <rect x="11" y="1.5" width="2" height="3.8" rx="1" />
                <rect x="11" y="18.7" width="2" height="3.8" rx="1" />
                <rect x="1.5" y="11" width="3.8" height="2" rx="1" />
                <rect x="18.7" y="11" width="3.8" height="2" rx="1" />
                <rect x="11" y="1.5" width="2" height="3.8" rx="1" transform="rotate(45 12 12)" />
                <rect x="11" y="1.5" width="2" height="3.8" rx="1" transform="rotate(135 12 12)" />
                <rect x="11" y="1.5" width="2" height="3.8" rx="1" transform="rotate(225 12 12)" />
                <rect x="11" y="1.5" width="2" height="3.8" rx="1" transform="rotate(315 12 12)" />
              </g>
            </svg>
          ) : (
            "☾"
          )}
        </button>
      </header>

      <main className="page-content">
      {sessionExpired && (
        <p className="offline-notice" role="alert">
          Your sign-in session expired. Please sign in again to continue.
        </p>
      )}
      {!isOnline && (
        <p className="offline-notice" role="status">
          You’re offline. Guest changes can still be saved on this device. Account
          changes need an internet connection.
        </p>
      )}

      {saveNotice && (
        <p className="save-notice" role="status">
          {saveNotice}
        </p>
)}
      <GuestDataImport
        currentUser={currentUser}
        authLoading={authLoading}
        apiUrl={apiUrl}
      />
        {logoutError && (
          <p className="logout-error" role="alert">
            {logoutError}
          </p>
        )}
        <Outlet
          key={currentUser?.id ?? "guest"}
          context={{
            currentUser,
            setCurrentUser,
            authLoading,
            apiUrl,
            showSaveNotice,
            handleLogout,
            logoutLoading,
            logoutError,
          }}
        />
      </main>
      <footer className="site-footer">
        <Link to="/terms-of-use">Terms of Use</Link>
      </footer>
    </div>
  );
}
