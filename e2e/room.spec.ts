import { expect, test } from "@playwright/test";

test("two contexts: create, join, ready, start, roll, pause and reconnect", async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  await pageA.addInitScript(() => {
    try {
      window.localStorage.setItem(
        "dmk.profile",
        JSON.stringify({ name: "রহিম", token: "rickshaw" }),
      );
    } catch {
      // Ignore storage errors.
    }
  });
  await pageB.addInitScript(() => {
    try {
      window.localStorage.setItem("dmk.profile", JSON.stringify({ name: "নাদিয়া", token: "boat" }));
    } catch {
      // Ignore storage errors.
    }
  });

  // Host creates a room and lands in the lobby.
  await pageA.goto("/r/new");
  await pageA.waitForURL(/\/r\/[A-Z0-9]{3}-[A-Z0-9]{3}$/, { timeout: 20_000 });
  const roomUrl = pageA.url();
  const code = (await pageA.getByTestId("lobby-code").innerText()).trim();
  expect(code).toMatch(/^[A-Z0-9]{3}-[A-Z0-9]{3}$/);
  await expect(pageA.getByRole("heading", { name: "বন্ধুদের জন্য টেবিল সাজান" })).toBeVisible();

  // Guest opens the invite link, joins with the saved guest name and gets ready.
  await pageB.goto(roomUrl);
  const joinCard = pageB.getByTestId("room-join");
  await expect(joinCard).toBeVisible();
  await expect(pageB.getByLabel("খেলার নাম")).toHaveValue("নাদিয়া");
  await joinCard.getByRole("button", { name: /রুমে যোগ দিন/ }).click();
  await expect(pageB.getByRole("heading", { name: "বন্ধুদের জন্য টেবিল সাজান" })).toBeVisible();
  await pageB.getByRole("button", { name: /আমি প্রস্তুত/ }).click();

  const startButton = pageA.getByRole("button", { name: /খেলা শুরু করুন/ });
  await expect(startButton).toBeEnabled({ timeout: 10_000 });
  await startButton.click();

  // Both contexts see the live table.
  await expect(pageA.getByTestId("game-table")).toBeVisible();
  await expect(pageB.getByTestId("game-table")).toBeVisible();
  await expect(pageA.getByRole("gridcell")).toHaveCount(40);

  // The shuffled turn order can start with either human; find whose turn it is.
  const pages = [pageA, pageB];
  let roller: { page: typeof pageA; button: ReturnType<typeof pageA.getByRole> } | null = null;
  for (let attempt = 0; attempt < 60 && !roller; attempt += 1) {
    for (const page of pages) {
      const dock = page.getByTestId("action-dock");
      if ((await dock.getAttribute("aria-busy")) === "true") continue;
      const roll = dock.getByRole("button", { name: "ছক্কা ঘোরান" });
      if ((await roll.count()) > 0 && (await roll.first().isEnabled())) {
        roller = { page, button: roll.first() };
        break;
      }
    }
    if (!roller) await pageA.waitForTimeout(150);
  }
  expect(roller).not.toBeNull();
  const otherPage = roller!.page === pageA ? pageB : pageA;

  await roller!.button.click();
  await expect(roller!.page.getByTestId("event-feed")).toContainText(/ছক্কা ঘুরিয়ে/);
  await expect(otherPage.getByTestId("event-feed")).toContainText(/ছক্কা ঘুরিয়ে/);

  // Host pauses and resumes; both contexts see the pause state.
  await pageA.getByTestId("host-pause").click();
  await expect(pageB.getByTestId("action-dock")).toContainText("খেলা থামানো আছে");
  await expect(pageA.getByTestId("host-resume")).toBeVisible();
  await pageA.getByTestId("host-resume").click();
  await expect(pageB.getByTestId("action-dock")).not.toContainText("খেলা থামানো আছে");
  await expect(pageA.getByTestId("host-pause")).toBeVisible();

  // Guest reloads: the stored seat token resumes the table without the join form.
  await pageB.reload();
  await expect(pageB.getByTestId("game-table")).toBeVisible({ timeout: 20_000 });
  await expect(pageB.getByTestId("room-join")).toHaveCount(0);
  await expect(pageB.getByTestId("reconnect-banner")).toHaveCount(0);

  await contextA.close();
  await contextB.close();
});
