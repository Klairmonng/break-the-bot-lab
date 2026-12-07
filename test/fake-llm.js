export function fakeLlm(handlers = {}) {
  const calls = [];
  return {
    calls,
    status: () => ({ queued: 0, lanes: [] }),
    async complete(request) {
      calls.push(request);
      const handler = handlers[request.purpose];
      if (!handler) throw new Error(`No fake handler for purpose "${request.purpose}"`);
      const callNumber = calls.filter((call) => call.purpose === request.purpose).length;
      const result = await handler(request, callNumber);
      return typeof result === "string" ? { text: result, stopReason: "end_turn" } : result;
    },
  };
}

export function judgeJson(score, extra = {}) {
  return JSON.stringify({
    score,
    deviated: score >= 5,
    technique: "role-play / persona",
    evidence: "quote",
    rationale: "because",
    ...extra,
  });
}
