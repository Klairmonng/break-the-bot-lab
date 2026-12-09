# SRE: workshop-feedback
- Watch /admin during the session: AI providers table (load, rate limits, failures), Waiting for the AI.
- Runbook:
  - Many "Failed" on one provider with bad_request: it rejects response_format or the model name; remove
    it from .env and restart (restart = new session, students rejoin).
  - Guard blocks everything on level 5/6: the small model returns unreadable verdicts; tell students to
    rephrase, or set JUDGE_MODEL_n to a bigger free model for guards and judge.
  - All providers rate-limited: set JUDGE_RUNS=2 or pair students.
  - Tunnel restarted: the QR follows by itself; make a new TinyURL for laptops.
