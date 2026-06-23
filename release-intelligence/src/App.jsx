import React, { useState, useMemo } from "react";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { ThemeModeContext, createAppTheme } from "./constants/designSystem";
import TopNav from "./components/common/TopNav";
import CBBuilderPage from "./components/builder/CBBuilderPage";
import ReleaseNotesPage from "./components/releaseNotes/ReleaseNotesPage";

export default function App() {
  const [mode, setMode] = useState("light");
  const [page, setPage] = useState("builder");

  const themeMode = useMemo(() => ({
    mode,
    toggleMode: () => setMode(m => m === "light" ? "dark" : "light"),
  }), [mode]);

  const theme = useMemo(() => createAppTheme(mode), [mode]);

  return (
    <ThemeModeContext.Provider value={themeMode}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
          <TopNav page={page} setPage={setPage} />
          <div style={{ flex: 1, maxWidth: 1200, width: "100%", margin: "0 auto", padding: "0 20px" }}>
            {page === "builder" ? <CBBuilderPage /> : <ReleaseNotesPage />}
          </div>
        </div>
      </ThemeProvider>
    </ThemeModeContext.Provider>
  );
}
