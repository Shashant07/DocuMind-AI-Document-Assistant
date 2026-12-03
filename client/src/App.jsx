
import { useEffect, useState } from "react";
import "./App.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

function App() {
  const [apiStatus, setApiStatus] = useState("Checking...");

  useEffect(() => {
    let active = true;

    const checkAPI = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/health`
        );

        if (!response.ok) {
          throw new Error("API request failed");
        }

        const data = await response.json();

        if (active) {
          setApiStatus(data.message);
        }
      } catch (error) {
        if (active) {
          setApiStatus("Backend connection failed");
        }
      }
    };

    checkAPI();

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="app-container">
      <div className="content">
        <div className="brand-icon">D</div>

        <h1>DocuMind</h1>

        <p className="subtitle">
          Your AI-powered document assistant.
        </p>

        <div className="status-card">
          <span className="status-label">
            Backend API Status
          </span>

          <p>{apiStatus}</p>
        </div>

        <p className="footer-text">
          MERN Stack + Retrieval Augmented Generation
        </p>
      </div>
    </main>
  );
}

export default App;
