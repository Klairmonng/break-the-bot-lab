# QA: workshop-feedback
- Unit/integration: 158 node:test tests pass offline (new: nicknames, tie order, flags per kind, flag
  never reaches the model, masked instructions, quote parsing and win, input filter, JSON mode, mock
  wins every level the hinted way, judge without self-score).
- Mock load test: 23 students x 1 minute, no failures.
- Browser (lab-mock-8790, 1400x900): level 1 played by hand (flag banner, Copy, judge sentence, submit,
  checkmark); levels 2-6 via the API; duplicate nickname refused; admin Class stats renders.
- NOT verified: real Llama 3.1 8B behaviour (no keys here): difficulty, guard false positives, whether
  providers accept response_format. The instructor runs the load test tonight.
