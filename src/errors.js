export class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "UserError";
    this.status = status;
  }
}

export class LlmError extends Error {
  constructor(kind, message, { retryAfterMs } = {}) {
    super(message);
    this.name = "LlmError";
    this.kind = kind;
    this.retryAfterMs = retryAfterMs;
  }
}
