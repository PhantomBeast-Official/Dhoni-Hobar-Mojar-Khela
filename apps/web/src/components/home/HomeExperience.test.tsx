// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/lib/i18n";
import { Announcer } from "@/components/ui/Announcer";
import { HomeExperience, formatCodeInput } from "./HomeExperience";
import { PROFILE_STORAGE_KEY } from "@/lib/profile";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function renderHome() {
  return render(
    <I18nProvider>
      <Announcer>
        <HomeExperience />
      </Announcer>
    </I18nProvider>,
  );
}

beforeEach(() => {
  push.mockReset();
  window.localStorage.clear();
});

afterEach(cleanup);

describe("Home entry", () => {
  it("shows the brand hero, guest line and entry actions", () => {
    renderHome();
    expect(
      screen.getByRole("heading", { level: 1, name: "ধনী হবার মজার খেলা" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("মজার খেলা, সিরিয়াস লেনদেন।").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/লগইন ছাড়াই খেলুন/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /বন্ধুদের সাথে খেলুন/ }).length).toBeGreaterThan(0);
  });

  it("saves name and token in localStorage", () => {
    renderHome();
    const nameInput = screen.getByLabelText("খেলার নাম");
    fireEvent.change(nameInput, { target: { value: "  রহিম   চৌধুরী " } });
    const saved = JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "{}");
    expect(saved.name).toBe("রহিম চৌধুরী");
    expect(saved.token).toBe("rickshaw");

    fireEvent.click(screen.getByRole("radio", { name: "নৌকা" }));
    const afterToken = JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "{}");
    expect(afterToken.token).toBe("boat");
    expect(screen.getByRole("radio", { name: "নৌকা" })).toBeChecked();
  });

  it("loads a saved profile on mount", async () => {
    window.localStorage.setItem(
      PROFILE_STORAGE_KEY,
      JSON.stringify({ name: "নাদিয়া", token: "tiger" }),
    );
    renderHome();
    await waitFor(() => {
      expect(screen.getByLabelText("খেলার নাম")).toHaveValue("নাদিয়া");
    });
    expect(screen.getByRole("radio", { name: "বাঘ" })).toBeChecked();
  });

  it("blocks a one-letter name and focuses the field", () => {
    renderHome();
    const nameInput = screen.getByLabelText("খেলার নাম");
    fireEvent.change(nameInput, { target: { value: "র" } });
    fireEvent.click(screen.getAllByRole("button", { name: /বন্ধুদের সাথে খেলুন/ })[0]!);
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByText("নামটি ২ থেকে ২৪ অক্ষরের মধ্যে লিখুন।")).toBeInTheDocument();
    expect(nameInput).toHaveFocus();
  });

  it("goes to practice and create-room routes with a default guest name", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: /বটদের সাথে অভ্যাস করুন/ }));
    expect(push).toHaveBeenCalledWith("/play/local");
    push.mockReset();
    fireEvent.click(screen.getByRole("button", { name: "নতুন রুম বানান" }));
    expect(push).toHaveBeenCalledWith("/r/new");
  });

  it("formats room-code input and validates before joining", () => {
    expect(formatCodeInput("abc")).toBe("ABC");
    expect(formatCodeInput("abc-def")).toBe("ABC-DEF");
    expect(formatCodeInput("ab1")).toBe("AB1");

    renderHome();
    const codeInput = screen.getByLabelText("রুম কোড");
    fireEvent.change(codeInput, { target: { value: "abc" } });
    expect(codeInput).toHaveValue("ABC");
    fireEvent.click(screen.getByRole("button", { name: "রুমে যোগ দিন" }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.getAllByText(/রুম কোড ৬ অক্ষরের হতে হবে/).length).toBeGreaterThan(0);

    fireEvent.change(codeInput, { target: { value: "abc-def" } });
    fireEvent.click(screen.getByRole("button", { name: "রুমে যোগ দিন" }));
    expect(push).toHaveBeenCalledWith("/r/ABCDEF");
  });

  it("opens the quick rules sheet and closes it with Esc", () => {
    renderHome();
    fireEvent.click(screen.getByRole("button", { name: "পুরো নিয়ম পড়ুন" }));
    expect(screen.getByRole("dialog", { name: "সংক্ষিপ্ত নিয়ম" })).toBeInTheDocument();
    expect(screen.getByText(/শেষ পর্যন্ত সবচেয়ে বেশি সম্পদ/)).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
