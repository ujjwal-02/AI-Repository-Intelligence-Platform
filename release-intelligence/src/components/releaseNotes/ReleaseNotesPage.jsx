import { useEffect, useState } from "react";
import { useTheme } from "@mui/material";
import { api } from "../../api";
import RepoSelector from "../RepoSelector";
import BranchesPanel from "../BranchesPanel";
import JiraPanel from "../JiraPanel";
import "./releaseNotesUI.css";

export default function ReleaseNotesPage() {
  const theme = useTheme();
  const [repos, setRepos] = useState({
    loading: true,
    error: null,
    list: [],
    workspace: "",
  });
  const [selectedSlug, setSelectedSlug] = useState(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme.palette.mode === "dark");
  }, [theme.palette.mode]);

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
    <div className="app" style={{ padding: "32px 0 64px" }}>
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