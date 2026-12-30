// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { AuthExperience } from "./AuthExperience";
import { MeExperience } from "./MeExperience";
import { HistoryExperience } from "./HistoryExperience";
import {
  AccountApiError,
  accountErrorText,
  createAccountClient,
  fieldIssueText,
  type AccountClient,
  type AccountInfo,
  type MatchDetail,
  type MatchListEntry,
  type MatchPage,
} from "@/lib/account";
import { PROFILE_STORAGE_KEY } from "@/lib/profile";
import { formatDate } from "@/lib/format";

const push = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

const account: AccountInfo = {
  id: "acc-1",
  userId: "rahim_07",
  displayName: "রহিম",
  createdAt: Date.UTC(2026, 0, 15, 10, 0),
};

const entryOne: MatchListEntry = {
  id: "m1",
  roomCode: "ABC-DEF",
  mode: "private",
  endedAt: Date.UTC(2026, 0, 20, 18, 30),
  endReason: "net-worth",
  rounds: 10,
  roundLimit: 10,
  seat: 0,
  displayName: "রহিম",
  isWinner: true,
  bankrupt: false,
  finalNetWorth: 2400,
  finalCash: 800,
  playerCount: 3,
};

const entryTwo: MatchListEntry = {
  id: "m2",
  roomCode: "XYZ-234",
  mode: "private",
  endedAt: Date.UTC(2026, 0, 18, 12, 0),
  endReason: "last-standing",
  rounds: 7,
  roundLimit: null,
  seat: 1,
  displayName: "রহিম",
  isWinner: false,
  bankrupt: true,
  finalNetWorth: 0,
  finalCash: 0,
  playerCount: 2,
};

const entryThree: MatchListEntry = {
  ...entryTwo,
  id: "m3",
  roomCode: "QWE-567",
  isWinner: false,
  bankrupt: false,
  finalNetWorth: 950,
  finalCash: 250,
};

const detail: MatchDetail = {
  id: "m1",
  roomCode: "ABC-DEF",
  mode: "private",
  rulesVersion: "DMK-RULES-1.0.0",
  round: 10,
  roundLimit: 10,
  endReason: "net-worth",
  winnerSeat: 0,
  startedAt: Date.UTC(2026, 0, 20, 18, 0),
  endedAt: Date.UTC(2026, 0, 20, 18, 30),
  seats: [
    {
      seat: 0,
      displayName: "রহিম",
      isBot: false,
      bankrupt: false,
      isWinner: true,
      finalCash: 800,
      finalNetWorth: 2400,
      titles: 5,
      buildings: 2,
      isYou: true,
    },
    {
      seat: 1,
      displayName: "করিম",
      isBot: false,
      bankrupt: true,
      isWinner: false,
      finalCash: 0,
      finalNetWorth: 0,
      titles: 0,
      buildings: 0,
      isYou: false,
    },
  ],
};

function page(overrides: Partial<MatchPage> = {}): MatchPage {
  return {
    items: [entryOne, entryTwo],
    nextCursor: "20",
    summary: { played: 3, wins: 1, totalNetWorth: 5200, bestNetWorth: 2400 },
    ...overrides,
  };
}

function makeClient(overrides: Partial<AccountClient> = {}): AccountClient {
  return {
    signup: vi.fn(),
    login: vi.fn(),
    me: vi.fn().mockRejectedValue(new AccountApiError("UNAUTHENTICATED", 401)),
    logout: vi.fn().mockResolvedValue(undefined),
    logoutAll: vi.fn().mockResolvedValue(undefined),
    recover: vi.fn(),
    deleteAccount: vi.fn().mockResolvedValue(undefined),
    listMatches: vi.fn(),
    getMatch: vi.fn(),
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <I18nProvider>
      <Announcer>{ui}</Announcer>
    </I18nProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  replace.mockReset();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("account HTTP client", () => {
  it("sends cookies, parses pages and turns API errors into typed failures", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const client = createAccountClient("http://api.test/");

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ account }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const login = await client.login({ userId: "rahim_07", password: "goodpass123" });
    expect(login.account.userId).toBe("rahim_07");
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/auth/login");
    expect(init).toMatchObject({ method: "POST", credentials: "include" });

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [entryOne], nextCursor: "20", summary: null }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const list = await client.listMatches({ limit: 20 });
    expect(fetchMock.mock.calls[1]![0]).toBe("http://api.test/api/me/matches?limit=20");
    expect(list.items).toHaveLength(1);
    expect(list.summary).toEqual({ played: 0, wins: 0, totalNetWorth: 0, bestNetWorth: 0 });

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ code: "VALIDATION", fields: { password: "password_length" } }),
        { status: 400, headers: { "content-type": "application/json" } },
      ),
    );
    await expect(
      client.signup({ userId: "rahim_07", displayName: "রহিম", password: "short" }),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      fields: { password: "password_length" },
    });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(client.deleteAccount()).resolves.toBeUndefined();

    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    await expect(client.me()).rejects.toMatchObject({ code: "NETWORK" });
  });

  it("maps error codes and field issues to friendly text", () => {
    expect(accountErrorText(new AccountApiError("INVALID_CREDENTIALS", 401))).toBe(
      "error.account.invalidCredentials",
    );
    expect(
      accountErrorText(new AccountApiError("VALIDATION", 400, { newPassword: "password_common" })),
    ).toBe("error.account.passwordCommon");
    expect(fieldIssueText("user_id_reserved")).toBe("error.account.userIdReserved");
    expect(fieldIssueText("something_else")).toBe("error.account.generic");
    expect(accountErrorText("plain")).toBe("error.account.generic");
  });

  it("formats dates with one digit system", () => {
    expect(formatDate(Date.UTC(2026, 11, 31, 12, 0), "en")).toBe("31/12/2026");
    expect(formatDate(Date.UTC(2026, 11, 31, 12, 0), "bn")).toBe("৩১/১২/২০২৬");
    expect(formatDate("not-a-date", "en")).toBe("");
  });
});

describe("default-off account notice", () => {
  it("shows the notice on login, profile and history pages without calling the API", () => {
    const client = makeClient();
    const { unmount } = renderWithProviders(<AuthExperience enabled={false} client={client} />);
    expect(screen.getByTestId("account-disabled")).toHaveTextContent("অ্যাকাউন্ট এখনো চালু হয়নি");
    expect(screen.getByRole("link", { name: /বটদের সাথে অভ্যাস করুন/ })).toBeInTheDocument();
    unmount();

    const second = renderWithProviders(<MeExperience enabled={false} client={client} />);
    expect(screen.getByTestId("account-disabled")).toBeInTheDocument();
    expect(screen.queryByTestId("guest-profile-card")).not.toBeInTheDocument();
    second.unmount();

    renderWithProviders(<HistoryExperience enabled={false} client={client} />);
    expect(screen.getByTestId("account-disabled")).toBeInTheDocument();
    expect(client.me).not.toHaveBeenCalled();
  });
});

describe("AuthExperience", () => {
  it("validates empty login, shows a friendly error and routes to /me on success", async () => {
    const login = vi.fn().mockRejectedValueOnce(new AccountApiError("INVALID_CREDENTIALS", 401));
    const onAuthenticated = vi.fn();
    const client = makeClient({ login });
    renderWithProviders(
      <AuthExperience enabled client={client} onAuthenticated={onAuthenticated} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /লগইন করুন/ }));
    expect(screen.getByText("ইউজার আইডি লিখুন।")).toBeInTheDocument();
    expect(screen.getByText("পাসওয়ার্ড লিখুন।")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("ইউজার আইডি"), {
      target: { value: "rahim_07" },
    });
    fireEvent.change(screen.getByLabelText("পাসওয়ার্ড"), {
      target: { value: "wrongpass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /লগইন করুন/ }));
    expect(await screen.findByTestId("auth-error")).toHaveTextContent("আইডি বা পাসওয়ার্ড মেলেনি।");
    expect(login).toHaveBeenCalledWith({ userId: "rahim_07", password: "wrongpass123" });

    login.mockResolvedValueOnce({ account });
    fireEvent.click(screen.getByRole("button", { name: /লগইন করুন/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/me"));
    expect(onAuthenticated).toHaveBeenCalledWith(account);
  });

  it("signs up, maps server field errors and shows the recovery code once", async () => {
    const signup = vi
      .fn()
      .mockRejectedValueOnce(
        new AccountApiError("VALIDATION", 400, { password: "password_common" }),
      )
      .mockResolvedValueOnce({ account, recoveryCode: "ABCD2345EFGH" });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const client = makeClient({ signup });
    renderWithProviders(<AuthExperience enabled client={client} />);

    fireEvent.click(screen.getByRole("tab", { name: "নতুন অ্যাকাউন্ট" }));
    expect(screen.getByRole("tab", { name: "নতুন অ্যাকাউন্ট" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.change(screen.getByLabelText("ইউজার আইডি"), { target: { value: "Bad ID" } });
    fireEvent.change(screen.getByLabelText("খেলার নাম"), { target: { value: "র" } });
    fireEvent.change(screen.getByLabelText("পাসওয়ার্ড"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: /অ্যাকাউন্ট খুলুন/ }));
    expect(screen.getByText(/ইউজার আইডি ৪–২০ অক্ষরের/)).toBeInTheDocument();
    expect(screen.getByText("নাম ২–২৪ অক্ষরের হতে হবে।")).toBeInTheDocument();
    expect(screen.getByText("পাসওয়ার্ড ৮–১২৮ অক্ষরের হতে হবে।")).toBeInTheDocument();
    expect(signup).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("ইউজার আইডি"), { target: { value: "rahim_07" } });
    fireEvent.change(screen.getByLabelText("খেলার নাম"), { target: { value: "রহিম" } });
    fireEvent.change(screen.getByLabelText("পাসওয়ার্ড"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /অ্যাকাউন্ট খুলুন/ }));
    expect(await screen.findByText("সহজ পাসওয়ার্ড নেবেন না।")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("পাসওয়ার্ড"), {
      target: { value: "kola_mango_42" },
    });
    fireEvent.click(screen.getByRole("button", { name: /অ্যাকাউন্ট খুলুন/ }));
    expect(await screen.findByTestId("recovery-code")).toHaveTextContent("ABCD2345EFGH");
    expect(screen.getByText(/এই কোড একবারই দেখা যাবে/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /কোড কপি করুন/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("ABCD2345EFGH"));
    expect(screen.getByRole("button", { name: /কপি হয়েছে/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /আমার অ্যাকাউন্টে যান/ }));
    expect(push).toHaveBeenCalledWith("/me");
  });

  it("recovers with a code, shows the new code and returns to login", async () => {
    const recover = vi
      .fn()
      .mockRejectedValueOnce(new AccountApiError("INVALID_RECOVERY", 400))
      .mockResolvedValueOnce({ recoveryCode: "NEWCODE23456" });
    const client = makeClient({ recover });
    renderWithProviders(<AuthExperience enabled client={client} initialMode="recover" />);

    expect(screen.getByRole("tab", { name: "কোড দিয়ে উদ্ধার" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    fireEvent.change(screen.getByLabelText("ইউজার আইডি"), { target: { value: "rahim_07" } });
    fireEvent.change(screen.getByLabelText("রিকভারি কোড"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("নতুন পাসওয়ার্ড"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: /পাসওয়ার্ড বদলান/ }));
    expect(screen.getByText("রিকভারি কোড ৮–৩২ অক্ষরের হতে হবে।")).toBeInTheDocument();
    expect(screen.getByText("পাসওয়ার্ড ৮–১২৮ অক্ষরের হতে হবে।")).toBeInTheDocument();
    expect(recover).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("রিকভারি কোড"), {
      target: { value: "OLDCODE23456" },
    });
    fireEvent.change(screen.getByLabelText("নতুন পাসওয়ার্ড"), {
      target: { value: "new_mango_42" },
    });
    fireEvent.click(screen.getByRole("button", { name: /পাসওয়ার্ড বদলান/ }));
    expect(await screen.findByTestId("auth-error")).toHaveTextContent(
      "ইউজার আইডি বা রিকভারি কোড মেলেনি।",
    );

    fireEvent.click(screen.getByRole("button", { name: /পাসওয়ার্ড বদলান/ }));
    expect(await screen.findByTestId("recovery-code")).toHaveTextContent("NEWCODE23456");
    expect(screen.getByText(/পাসওয়ার্ড বদলানো হয়েছে/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /লগইনে ফিরে যান/ }));
    expect(screen.getByRole("tab", { name: "লগইন" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: /লগইন করুন/ })).toBeInTheDocument();
  });
});

describe("MeExperience", () => {
  it("shows the guest prompt and guest profile settings when logged out", async () => {
    const client = makeClient();
    renderWithProviders(<MeExperience enabled client={client} />);
    expect(await screen.findByTestId("guest-prompt")).toHaveTextContent("আপনি গেস্ট হিসেবে আছেন");
    expect(screen.getByRole("link", { name: /লগইন করুন/ })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: /নতুন অ্যাকাউন্ট খুলুন/ })).toHaveAttribute(
      "href",
      "/login?mode=signup",
    );

    const nameInput = screen.getByLabelText("খেলার নাম");
    fireEvent.change(nameInput, { target: { value: "নাদিয়া" } });
    expect(JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "{}").name).toBe(
      "নাদিয়া",
    );
    fireEvent.click(screen.getByRole("radio", { name: "নৌকা" }));
    expect(screen.getByRole("radio", { name: "নৌকা" })).toBeChecked();
  });

  it("shows the account profile, logs out of one device and of all devices", async () => {
    const client = makeClient({ me: vi.fn().mockResolvedValue({ account }) });
    renderWithProviders(<MeExperience enabled client={client} />);

    expect(await screen.findByTestId("profile-display-name")).toHaveTextContent("রহিম");
    expect(screen.getByTestId("profile-user-id")).toHaveTextContent("@rahim_07");
    expect(screen.getByTestId("account-profile")).toHaveTextContent("যোগ দিয়েছেন");
    expect(screen.getByRole("link", { name: /আমার খেলা দেখুন/ })).toHaveAttribute(
      "href",
      "/me/matches",
    );

    fireEvent.click(screen.getByRole("button", { name: /লগআউট করুন/ }));
    await waitFor(() => expect(client.logout).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("guest-prompt")).toBeInTheDocument();
    expect(screen.getByText("লগআউট হয়েছে।")).toBeInTheDocument();

    // Log back in on a new render and test logout-all.
    cleanup();
    const client2 = makeClient({ me: vi.fn().mockResolvedValue({ account }) });
    renderWithProviders(<MeExperience enabled client={client2} />);
    await screen.findByTestId("profile-display-name");
    fireEvent.click(screen.getByRole("button", { name: /সব ডিভাইস থেকে লগআউট/ }));
    await waitFor(() => expect(client2.logoutAll).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("guest-prompt")).toBeInTheDocument();
  });

  it("requires the exact user ID to delete the account and returns home", async () => {
    const deleteAccount = vi
      .fn()
      .mockRejectedValueOnce(new AccountApiError("NETWORK", 0))
      .mockResolvedValueOnce(undefined);
    const client = makeClient({ me: vi.fn().mockResolvedValue({ account }), deleteAccount });
    renderWithProviders(<MeExperience enabled client={client} />);
    await screen.findByTestId("profile-display-name");

    fireEvent.click(screen.getByRole("button", { name: /অ্যাকাউন্ট মুছুন/ }));
    const dialog = screen.getByRole("dialog", { name: "অ্যাকাউন্ট স্থায়ীভাবে মুছবেন?" });
    const confirm = within(dialog).getByRole("button", { name: /স্থায়ীভাবে মুছুন/ });
    expect(confirm).toBeDisabled();

    const input = within(dialog).getByLabelText("ইউজার আইডি লিখুন");
    fireEvent.change(input, { target: { value: "rahim" } });
    expect(confirm).toBeDisabled();
    fireEvent.change(input, { target: { value: "rahim_07" } });
    expect(confirm).toBeEnabled();

    fireEvent.click(confirm);
    expect(
      await within(dialog).findByText("সার্ভারের সাথে যোগাযোগ করা যাচ্ছে না। আবার চেষ্টা করুন।"),
    ).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(confirm);
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
  });
});

describe("HistoryExperience", () => {
  it("shows the login prompt for guests", async () => {
    const client = makeClient();
    renderWithProviders(<HistoryExperience enabled client={client} />);
    expect(await screen.findByTestId("guest-prompt")).toHaveTextContent("ফলাফল সেভ করতে লগইন করুন");
    expect(client.listMatches).not.toHaveBeenCalled();
  });

  it("shows summary, list, load more and the match detail sheet", async () => {
    const listMatches = vi
      .fn()
      .mockResolvedValueOnce(page())
      .mockResolvedValueOnce(page({ items: [entryThree], nextCursor: null }));
    const getMatch = vi.fn().mockResolvedValue(detail);
    const client = makeClient({
      me: vi.fn().mockResolvedValue({ account }),
      listMatches,
      getMatch,
    });
    renderWithProviders(<HistoryExperience enabled client={client} />);

    await screen.findByTestId("history-list");
    expect(screen.getByTestId("summary-played")).toHaveTextContent("৩");
    expect(screen.getByTestId("summary-wins")).toHaveTextContent("১");
    expect(screen.getByTestId("summary-total-net-worth")).toHaveTextContent("৳৫,২০০");
    expect(screen.getByTestId("summary-best-net-worth")).toHaveTextContent("৳২,৪০০");

    const list = screen.getByTestId("history-list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(list).toHaveTextContent("রুম ABC-DEF");
    expect(list).toHaveTextContent("জিতেছেন");
    expect(list).toHaveTextContent("দেউলিয়া");
    expect(list).toHaveTextContent("সবচেয়ে বেশি সম্পদ");
    expect(list).toHaveTextContent("শেষ পর্যন্ত টিকে ছিলেন");
    expect(list).toHaveTextContent("৳২,৪০০");

    fireEvent.click(screen.getByRole("button", { name: /আরও দেখুন/ }));
    await waitFor(() => expect(listMatches).toHaveBeenCalledTimes(2));
    expect(listMatches).toHaveBeenLastCalledWith({ limit: 20, cursor: "20" });
    await waitFor(() =>
      expect(within(screen.getByTestId("history-list")).getAllByRole("listitem")).toHaveLength(3),
    );
    expect(screen.queryByRole("button", { name: /আরও দেখুন/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "খেলার বিস্তারিত দেখুন: ABC-DEF" }));
    const dialog = screen.getByRole("dialog", { name: "খেলার বিস্তারিত" });
    expect(getMatch).toHaveBeenCalledWith("m1");
    await waitFor(() =>
      expect(within(dialog).getByTestId("detail-room")).toHaveTextContent("ABC-DEF"),
    );
    const seats = within(dialog).getByTestId("detail-seats");
    expect(seats).toHaveTextContent("রহিম");
    expect(seats).toHaveTextContent("আপনি");
    expect(seats).toHaveTextContent("করিম");
    expect(seats).toHaveTextContent("৳২,৪০০");
    expect(seats).toHaveTextContent("জমি ৫");

    fireEvent.click(within(dialog).getByRole("button", { name: "বিস্তারিত বন্ধ করুন" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the empty state and recovers from a load error", async () => {
    const listMatches = vi
      .fn()
      .mockRejectedValueOnce(new AccountApiError("NETWORK", 0))
      .mockResolvedValueOnce(
        page({
          items: [],
          nextCursor: null,
          summary: { played: 0, wins: 0, totalNetWorth: 0, bestNetWorth: 0 },
        }),
      );
    const client = makeClient({
      me: vi.fn().mockResolvedValue({ account }),
      listMatches,
    });
    renderWithProviders(<HistoryExperience enabled client={client} />);

    expect(await screen.findByText(/খেলার খতিয়ান আনা যায়নি/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /আবার চেষ্টা করুন/ }));
    expect(await screen.findByTestId("history-empty")).toHaveTextContent(
      "এখনো কোনো সেভ করা খেলা নেই।",
    );
    expect(screen.getByTestId("summary-played")).toHaveTextContent("০");
  });

  it("shows an error inside the detail sheet and can retry", async () => {
    const getMatch = vi
      .fn()
      .mockRejectedValueOnce(new AccountApiError("NOT_FOUND", 404))
      .mockResolvedValueOnce(detail);
    const client = makeClient({
      me: vi.fn().mockResolvedValue({ account }),
      listMatches: vi.fn().mockResolvedValue(page()),
      getMatch,
    });
    renderWithProviders(<HistoryExperience enabled client={client} />);
    await screen.findByTestId("history-list");
    fireEvent.click(screen.getByRole("button", { name: "খেলার বিস্তারিত দেখুন: ABC-DEF" }));
    const dialog = screen.getByRole("dialog", { name: "খেলার বিস্তারিত" });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("খেলার বিস্তারিত আনা যায়নি।");
    fireEvent.click(within(dialog).getByRole("button", { name: /আবার চেষ্টা করুন/ }));
    await waitFor(() =>
      expect(within(dialog).getByTestId("detail-room")).toHaveTextContent("ABC-DEF"),
    );
  });
});
