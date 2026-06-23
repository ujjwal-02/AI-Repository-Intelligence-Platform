import { useEffect, useState } from "react";
import { api } from "./api";
import RepoSelector from "./components/RepoSelector";
import BranchesPanel from "./components/BranchesPanel";
import JiraPanel from "./components/JiraPanel";
import "./App.css";

function App() {
  const [repos, setRepos] = useState({
    loading: true,
    error: null,
    list: [],
    workspace: "",
  });
  const [selectedSlug, setSelectedSlug] = useState(null);
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("theme");
    if (saved) return saved === "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    let cancelled = false;
    api
      .repos()
      .then(
        (data) =>
          !cancelled &&
          setRepos({
            loading: false,
            error: null,
            list: data.repos || [],
            workspace: data.workspace || "",
          }),
      )
      .catch(
        (err) =>
          !cancelled &&
          setRepos({
            loading: false,
            error: err.message,
            list: [],
            workspace: "",
          }),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>Release Intelligence</h1>
          <p className="subtitle">
            Live view of branches and issues across{" "}
            {repos.workspace || "…"}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      
          <button
            className="theme-toggle"
            onClick={() => setDark((d) => !d)}
            aria-label="Toggle theme"
          >
            {dark ? "☀️" : "🌙"}
          </button>
        </div>
      </header>
        <main className="grid">
          {repos.loading ? (
            <div className="panel loader-panel">
              <span className="loader" />
              <span className="muted">Loading repositories…</span>
            </div>
          ) : (
            <>
              <RepoSelector
                repos={repos.list}
                value={selectedSlug}
                onChange={setSelectedSlug}
                loading={false}
                error={repos.error}
              />
              <BranchesPanel slug={selectedSlug} />
            </>
          )}
          {/* <JiraPanel /> */}
        </main>
      
    </div>
  );
}

export default App;
