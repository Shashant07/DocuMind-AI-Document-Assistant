
import { useEffect, useState } from "react";

import api from "./services/api";
import DocumentsPage from "./pages/DocumentsPage";

import "./App.css";

function App() {
  const [user, setUser] = useState(null);

  const [checkingSession, setCheckingSession] = useState(true);

  const [authMode, setAuthMode] = useState("login");

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });

  // Check existing login session on application startup.
  useEffect(() => {
    let active = true;

    const checkSession = async () => {
      try {
        const response = await api.get("/auth/me");

        if (active) {
          setUser(response.data.user);
        }
      } catch (error) {
        if (
          active &&
          error.response &&
          error.response.status !== 401
        ) {
          setError(
            "Unable to connect to DocuMind API. Please check the backend."
          );
        } else if (
          active &&
          !error.response
        ) {
          setError(
            "Backend is unavailable. Please start the server."
          );
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    };

    checkSession();

    return () => {
      active = false;
    };
  }, []);

  const handleChange = (event) => {
    setForm({
      ...form,
      [event.target.name]: event.target.value,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (loading) return;

    try {
      setLoading(true);
      setError("");

      const endpoint =
        authMode === "login"
          ? "/auth/login"
          : "/auth/register";

      const payload =
        authMode === "login"
          ? {
            email: form.email,
            password: form.password,
          }
          : form;

      const response = await api.post(
        endpoint,
        payload
      );

      setUser(response.data.user);

      setForm({
        name: "",
        email: "",
        password: "",
      });
    } catch (error) {
      setError(
        error.response?.data?.message ||
        "Authentication failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setAuthMode("login");
    setError("");
  };

  if (checkingSession) {
    return (
      <div className="auth-loading">
        Loading DocuMind...
      </div>
    );
  }

  // Show document dashboard after successful authentication.
  if (user) {
    return (
      <DocumentsPage
        user={user}
        onLogout={handleLogout}
      />
    );
  }

  // Login / Registration screen.
  return (
    <main className="auth-page">

      <div className="auth-card">

        <div className="auth-brand-icon">
          D
        </div>

        <h1>DocuMind</h1>

        <p className="auth-subtitle">
          Your AI-powered document assistant.
        </p>

        <div className="auth-tabs">

          <button
            type="button"
            className={
              authMode === "login" ? "active" : ""
            }
            onClick={() => {
              setAuthMode("login");
              setError("");
            }}
          >
            Login
          </button>

          <button
            type="button"
            className={
              authMode === "register" ? "active" : ""
            }
            onClick={() => {
              setAuthMode("register");
              setError("");
            }}
          >
            Register
          </button>

        </div>

        {error && (
          <div className="auth-error">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>

          {authMode === "register" && (
            <div className="auth-field">

              <label>Name</label>

              <input
                type="text"
                name="name"
                placeholder="Enter your name"
                value={form.name}
                onChange={handleChange}
                minLength={2}
                maxLength={80}
                autoComplete="name"
                required
              />

            </div>
          )}

          <div className="auth-field">

            <label>Email</label>

            <input
              type="email"
              name="email"
              placeholder="Enter your email"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
              required
            />

          </div>

          <div className="auth-field">

            <label>Password</label>

            <input
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              minLength={authMode === "register" ? 8 : 1}
              maxLength={72}
              autoComplete={
                authMode === "login"
                  ? "current-password"
                  : "new-password"
              }
              required
            />

          </div>

          <button
            type="submit"
            className="auth-submit-btn"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : authMode === "login"
                ? "Login to DocuMind"
                : "Create Account"}
          </button>

        </form>

        <p className="auth-footer">
          MERN Stack · AI · RAG
        </p>

      </div>

    </main>
  );
}

export default App;
