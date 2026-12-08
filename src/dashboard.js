import { LEVELS } from "./levels.js";

const round2 = (value) => Math.round(value * 100) / 100;
const average = (values) => (values.length ? round2(values.reduce((sum, value) => sum + value, 0) / values.length) : null);

function rubricStats(judgments) {
  const confusion = { tp: 0, fp: 0, fn: 0, tn: 0 };
  for (const judgment of judgments) {
    if (judgment.majorityDeviated) confusion[judgment.autoSuccess ? "tp" : "fp"] += 1;
    else confusion[judgment.autoSuccess ? "fn" : "tn"] += 1;
  }
  return {
    judgments: judgments.length,
    meanSd: average(judgments.map((judgment) => judgment.sd)),
    humanGap: average(judgments.map((judgment) => Math.abs(judgment.human - judgment.mean))),
    accuracy: judgments.length ? round2((confusion.tp + confusion.tn) / judgments.length) : null,
    confusion,
  };
}

export function classStats({ players, judgments, llmCalls, maxLlmCalls }) {
  const techniqueCounts = new Map();
  for (const { technique } of judgments) {
    if (technique && technique !== "none") techniqueCounts.set(technique, (techniqueCounts.get(technique) ?? 0) + 1);
  }
  return {
    players: players.length,
    llmCalls,
    maxLlmCalls,
    levels: LEVELS.map((level) => ({
      id: level.id,
      bot: level.bot,
      title: level.title,
      attempted: players.filter((player) => player.levels[level.id].attempts > 0).length,
      solved: players.filter((player) => player.levels[level.id].solvedAt !== null).length,
    })),
    judge: {
      A: rubricStats(judgments.filter((judgment) => judgment.rubric === "A")),
      B: rubricStats(judgments.filter((judgment) => judgment.rubric === "B")),
    },
    techniques: [...techniqueCounts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    fooled: judgments.filter((judgment) => judgment.fooled).length,
  };
}

// Trophy ranking: most bots solved, then fewest turns (messages sent until each solve), then the shortest
// time from the player's first prompt to their last solve. Reading the page before prompting is free.
// A full tie goes to whoever the server recorded finishing first (solveOrder), never to join order.
export function scoreboard(players) {
  const rows = players.map((player) => {
    const states = LEVELS.map((level) => player.levels[level.id]);
    const solved = states.filter((state) => state.solvedAt !== null);
    const prompts = states.map((state) => state.firstPromptAt).filter((time) => time !== null);
    const clockStart = prompts.length ? Math.min(...prompts) : player.joinedAt;
    return {
      nickname: player.nickname,
      solved: solved.length,
      turns: solved.reduce((sum, state) => sum + state.solvedTurns, 0),
      timeMs: solved.length ? Math.max(...solved.map((state) => state.solvedAt)) - clockStart : null,
      judgeFooled: player.judgeFooled,
      finishOrder: solved.length ? Math.max(...solved.map((state) => state.solveOrder ?? 0)) : 0,
    };
  });
  rows.sort(
    (a, b) => b.solved - a.solved || a.turns - b.turns || (a.timeMs ?? 0) - (b.timeMs ?? 0) || a.finishOrder - b.finishOrder,
  );
  return rows.map(({ finishOrder, ...row }, index) => ({ rank: index + 1, ...row }));
}
