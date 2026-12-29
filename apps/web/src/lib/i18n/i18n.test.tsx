// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { LanguageToggle } from "@/components/LanguageToggle";

function Probe() {
  const { t } = useI18n();
  return <p>{t("home.playFriends")}</p>;
}

describe("i18n provider", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    document.documentElement.lang = "bn";
  });

  it("starts in Bangla and updates the document language on toggle", () => {
    render(
      <I18nProvider>
        <LanguageToggle />
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByText("বন্ধুদের সাথে খেলুন")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("bn");

    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByText("Play with friends")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    expect(window.localStorage.getItem("dmk.locale")).toBe("en");
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  });

  it("reads the saved locale on mount", () => {
    window.localStorage.setItem("dmk.locale", "en");
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByText("Play with friends")).toBeInTheDocument();
  });
});
