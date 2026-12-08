# DevOps
## [DISCOVERED] Delivery
- CI: .github/workflows/ci.yml, Node 22, npm ci + npm test, on push/PR to main and dev.
- Run: npm start (needs .env), npm run mock, npm run load-test. Exposed via cloudflared quick tunnel; src/tunnel.js reads the tunnel URL from cloudflared's metrics endpoint for the Join QR code.

## Active features
- workshop-feedback (2026-12-08)
