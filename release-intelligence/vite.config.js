import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { execSync } from "child_process";
import { existsSync } from "fs";
import { resolve } from "path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  const KEY_PATH = env.VITE_GCP_KEY || resolve("gcp-key.json");

  let cachedToken = null;
  let tokenExpiry = 0;

  function getToken() {
    if (Date.now() < tokenExpiry) return cachedToken;
    if (!existsSync(KEY_PATH)) throw new Error(`GCP key not found at ${KEY_PATH}`);
    execSync(`gcloud auth activate-service-account --key-file="${KEY_PATH}"`, { stdio: "pipe" });
    cachedToken = execSync("gcloud auth print-access-token").toString().trim();
    tokenExpiry = Date.now() + 50 * 60 * 1000;
    return cachedToken;
  }

  function bbAuth() {
    const u = env.VITE_BITBUCKET_USERNAME;
    const p = env.VITE_BITBUCKET_APP_PASSWORD;
    if (!u || !p) throw new Error("VITE_BITBUCKET_USERNAME and VITE_BITBUCKET_APP_PASSWORD must be set in .env");
    return "Basic " + Buffer.from(`${u}:${p}`).toString("base64");
  }

  const apiPort = env.PORT || '5174';
  return {
    plugins: [
      react(),
      {
        name: "gcp-proxy",
        configureServer(server) {
          server.middlewares.use("/api/gcp/proxy", async (req, res) => {
            if (req.method !== "POST") {
              res.statusCode = 405;
              res.end("Method not allowed");
              return;
            }
            try {
              let body = "";
              for await (const chunk of req) body += chunk;
              const { url, method = "GET", requestBody } = JSON.parse(body);

              const token = getToken();
              const fetchOpts = {
                method,
                headers: { Authorization: `Bearer ${token}` },
              };
              if (requestBody) {
                fetchOpts.headers["Content-Type"] = "application/json";
                fetchOpts.body = JSON.stringify(requestBody);
              }
              const response = await fetch(url, fetchOpts);
              const text = await response.text();
              let data;
              try { data = JSON.parse(text); } catch { data = text; }

              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(data));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message }));
            }
          });

          server.middlewares.use("/api/bitbucket/raw", async (req, res) => {
            if (req.method !== "GET") {
              res.statusCode = 405;
              res.end("Method not allowed");
              return;
            }
            try {
              const url = `https://api.bitbucket.org/2.0/repositories/fyndna-engineering${req.url.replace("/api/bitbucket/raw", "")}`;
              const auth = bbAuth();
              const response = await fetch(url, {
                headers: { Authorization: auth },
              });
              const text = await response.text();
              res.setHeader("Content-Type", "text/plain");
              res.end(text);
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message }));
            }
          });

          server.middlewares.use("/api/bitbucket/commit", async (req, res) => {
            if (req.method !== "POST") {
              res.statusCode = 405;
              res.end("Method not allowed");
              return;
            }
            try {
              let body = "";
              for await (const chunk of req) body += chunk;
              const { repo, branch, message, files } = JSON.parse(body);

              const auth = bbAuth();
              const formData = new FormData();
              formData.append("branch", branch);
              formData.append("message", message);
              for (const [path, content] of Object.entries(files)) {
                formData.append(path, new Blob([content], { type: "text/plain" }));
              }

              const url = `https://api.bitbucket.org/2.0/repositories/fyndna-engineering/${repo}/src`;
              const response = await fetch(url, {
                method: "POST",
                headers: { Authorization: auth },
                body: formData,
              });
              const result = await response.json();
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(result));
            } catch (err) {
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err.message }));
            }
          });
        },
      },
    ],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: `http://localhost:${apiPort}`,
          changeOrigin: true,
        },
      },
    },
  };
});
