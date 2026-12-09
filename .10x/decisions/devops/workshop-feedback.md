# DevOps: workshop-feedback
- CI unchanged (npm ci + npm test on PRs into dev). PR from feature/workshop-feedback into dev, v0.1.10.
  It also carries the colleague's 6 unmerged commits (v0.1.4-0.1.9 work on top of origin/dev).
- Deploy = the instructor laptop: npm install, .env with 2-3 free providers, npm start, cloudflared
  quick tunnel, TinyURL for the laptop link.
- Rollback: check out the previous commit (35b9bff, v0.1.9) and npm start; no data migration.
