export interface AccountInfo {
  id: string;
  userId: string;
  displayName: string;
  createdAt: number;
}

export interface SignupResult {
  account: AccountInfo;
  recoveryCode: string;
}

export interface LoginResult {
  account: AccountInfo;
}

export interface RecoverResult {
  recoveryCode: string;
}

export interface MatchListEntry {
  id: string;
  roomCode: string;
  mode: "private";
  endedAt: number;
  endReason: "last-standing" | "net-worth";
  rounds: number;
  roundLimit: number | null;
  seat: number;
  displayName: string;
  isWinner: boolean;
  bankrupt: boolean;
  finalNetWorth: number;
  finalCash: number;
  playerCount: number;
}

export interface MatchSummary {
  played: number;
  wins: number;
  totalNetWorth: number;
  bestNetWorth: number;
}

export interface MatchPage {
  items: MatchListEntry[];
  nextCursor: string | null;
  summary: MatchSummary;
}

export interface MatchDetailSeat {
  seat: number;
  displayName: string;
  isBot: boolean;
  bankrupt: boolean;
  isWinner: boolean;
  finalCash: number;
  finalNetWorth: number;
  titles: number;
  buildings: number;
  isYou: boolean;
}

export interface MatchDetail {
  id: string;
  roomCode: string;
  mode: "private";
  rulesVersion: string;
  round: number;
  roundLimit: number | null;
  endReason: "last-standing" | "net-worth";
  winnerSeat: number | null;
  startedAt: number | null;
  endedAt: number;
  seats: MatchDetailSeat[];
}

export class AccountApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fields?: Record<string, string>;

  constructor(code: string, status: number, fields?: Record<string, string>) {
    super(code);
    this.name = "AccountApiError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export interface AccountClient {
  signup(input: { userId: string; displayName: string; password: string }): Promise<SignupResult>;
  login(input: { userId: string; password: string }): Promise<LoginResult>;
  me(): Promise<LoginResult>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  recover(input: {
    userId: string;
    recoveryCode: string;
    newPassword: string;
  }): Promise<RecoverResult>;
  deleteAccount(): Promise<void>;
  listMatches(options?: { limit?: number; cursor?: string | null }): Promise<MatchPage>;
  getMatch(matchId: string): Promise<MatchDetail>;
}

export const DEFAULT_REALTIME_URL = "http://localhost:3001";

export function accountsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_ACCOUNTS === "true";
}

interface ApiErrorBody {
  code?: unknown;
  fields?: Record<string, unknown>;
}

async function request<T>(baseUrl: string, path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      credentials: "include",
      cache: "no-store",
      headers: {
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new AccountApiError("NETWORK", 0);
  }

  if (response.status === 204) return undefined as T;

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errorBody = (body ?? {}) as ApiErrorBody;
    const code =
      typeof errorBody.code === "string" && errorBody.code.length > 0
        ? errorBody.code
        : response.status === 401
          ? "UNAUTHENTICATED"
          : "UNKNOWN";
    let fields: Record<string, string> | undefined;
    if (errorBody.fields && typeof errorBody.fields === "object") {
      fields = {};
      for (const [key, value] of Object.entries(errorBody.fields)) {
        if (typeof value === "string") fields[key] = value;
      }
    }
    throw new AccountApiError(code, response.status, fields);
  }

  return body as T;
}

/** Browser client for the account and history HTTP routes. Cookies stay HttpOnly on the API origin. */
export function createAccountClient(
  baseUrl: string = process.env.NEXT_PUBLIC_REALTIME_URL ?? DEFAULT_REALTIME_URL,
): AccountClient {
  const root = baseUrl.replace(/\/+$/, "");
  return {
    async signup(input) {
      return request<SignupResult>(root, "/api/auth/signup", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
    async login(input) {
      return request<LoginResult>(root, "/api/auth/login", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
    async me() {
      return request<LoginResult>(root, "/api/auth/me", { method: "GET" });
    },
    async logout() {
      await request<void>(root, "/api/auth/logout", { method: "POST" });
    },
    async logoutAll() {
      await request<void>(root, "/api/auth/logout-all", { method: "POST" });
    },
    async recover(input) {
      return request<RecoverResult>(root, "/api/auth/recover", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
    async deleteAccount() {
      await request<void>(root, "/api/auth/account", { method: "DELETE" });
    },
    async listMatches(options = {}) {
      const params = new URLSearchParams();
      if (options.limit !== undefined) params.set("limit", String(options.limit));
      if (options.cursor) params.set("cursor", options.cursor);
      const query = params.toString();
      const page = await request<Partial<MatchPage>>(
        root,
        `/api/me/matches${query ? `?${query}` : ""}`,
        { method: "GET" },
      );
      return {
        items: Array.isArray(page.items) ? page.items : [],
        nextCursor: typeof page.nextCursor === "string" ? page.nextCursor : null,
        summary: {
          played: page.summary?.played ?? 0,
          wins: page.summary?.wins ?? 0,
          totalNetWorth: page.summary?.totalNetWorth ?? 0,
          bestNetWorth: page.summary?.bestNetWorth ?? 0,
        },
      };
    },
    async getMatch(matchId) {
      const data = await request<{ match: MatchDetail }>(
        root,
        `/api/me/matches/${encodeURIComponent(matchId)}`,
        { method: "GET" },
      );
      return data.match;
    },
  };
}

/** Shared browser client used when a component does not inject its own client. */
export const defaultAccountClient: AccountClient = createAccountClient();
