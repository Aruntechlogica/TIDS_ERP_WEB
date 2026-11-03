## graphify

This project has a graphify knowledge graph at graphify-out/.

Rules:
- Before answering architecture or codebase questions, read graphify-out/GRAPH_REPORT.md for god nodes and community structure
- If graphify-out/wiki/index.md exists, navigate it instead of reading raw files
- After modifying code files in this session, run `graphify update .` to keep the graph current (AST-only, no API cost)

## Live hosting (TECHIIS) – read before changing deploy, API URLs or IIS

Any push to `main` deploys to live (`.github/workflows/deploy.yml`, self-hosted runner). Always `git pull origin main` first; never force-push.

The API serves the React app, so UI and API share one port. This is what makes outside access work:
- Office: `http://192.168.20.80:5101` · Outside: `http://151.253.46.93:8083` (firewall NAT → 192.168.20.80:5101). No other public port exists.
- `frontend/.env.production` must stay `VITE_API_BASE=` (empty → relative `/api/...` calls). Never put an IP/port back.
- `src/ERP.API/Program.cs`: `UseDefaultFiles()` + `UseStaticFiles()` before `UseCors`, and `MapFallbackToFile("index.html")` after `MapMcp`. Keep them.
- `deploy.yml` step "Copy frontend into API" copies `frontend\dist` into `C:\inetpub\tids-erp-api\wwwroot` before "Start API". Keep it, or live shows no UI.
- IIS ARR (reverse proxy) is NOT installed. Don't add `/api` proxy rules to `frontend/public/web.config`.

Manual server state (not in git, set 2026-11-03): IIS site "TIDS ERP API" (`C:\inetpub\tids-erp-api`) bound to 5100 and 5101; "TIDS ERP Web" (`C:\inetpub\tids-erp-web`) moved to 5102 and is an obsolete backup. Commits 02bb9aa, 3eddadc, f820958 and 26cf9e4 were superseded attempts; the working change is fc42906.
