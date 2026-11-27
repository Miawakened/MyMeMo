import React, { useState } from "react";
import { Outlet, NavLink, useNavigate  } from "react-router-dom";
import ROUTES from "./routes";


export default function AppLayout() {
    const [darkMode, setDarkMode] = useState(false);
    const navigate = useNavigate();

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
                    <NavLink to={ROUTES.topicsRoute()}>
                        Topics
                    </NavLink>
                    <NavLink to={ROUTES.quizzesRoute()}>
                        Quizzes
                    </NavLink>
                    <NavLink className="new-quiz-link" to={ROUTES.newQuizRoute()}>
                        + New Quiz
                    </NavLink>
                </nav>
                <button
                    className="theme-toggle"
                    type="button"
                    onClick={() => setDarkMode(!darkMode)}
                    aria-label={`Switch to ${darkMode ? "light" : "dark"} mode`}
                >
                    {darkMode ? "☀" : "☾"}
                </button>
            </header>
            <main className="page-content">
                <Outlet />
            </main>
        </div>
    );
}
