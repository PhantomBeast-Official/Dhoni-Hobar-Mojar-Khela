import { expect, test, type Locator, type Page } from "@playwright/test";

async function idle(dock: Locator) {
  await expect(dock).not.toHaveAttribute("aria-busy", "true");
}

async function clickAndWait(page: Page, dock: Locator, button: Locator) {
  await button.click();
  await page.waitForTimeout(120);
  await idle(dock);
}

test("practice: tutorial, first roll, buy land, end turn", async ({ page }) => {
  await page.goto("/play/local");

  const tutorial = page.getByRole("dialog", { name: "খেলার টিউটোরিয়াল" });
  await expect(tutorial).toBeVisible();
  await expect(tutorial).toContainText("ধাপ ১ / ৪");
  for (let step = 0; step < 3; step += 1) {
    await tutorial.getByRole("button", { name: "পরের ধাপ" }).click();
  }
  await expect(tutorial).toContainText("ধাপ ৪ / ৪");
  await tutorial.getByRole("button", { name: /বুঝেছি, খেলি!/ }).click();
  await expect(tutorial).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem("dmk.tutorialDone")))
    .toBe("1");

  await page.getByRole("button", { name: /খেলা শুরু করুন/ }).click();
  const table = page.getByTestId("game-table");
  await expect(table).toBeVisible();
  await expect(page.getByRole("gridcell")).toHaveCount(40);

  const dock = page.getByTestId("action-dock");
  const feed = page.getByTestId("event-feed");
  await expect(dock).toBeVisible();

  let rolled = false;
  let bought = false;

  for (let step = 0; step < 40 && !bought; step += 1) {
    await idle(dock);
    const roll = dock.getByRole("button", { name: "ছক্কা ঘোরান" });
    const buy = dock.getByRole("button", { name: /কিনুন/ });
    const end = dock.getByRole("button", { name: "পালা শেষ করুন" });

    if ((await buy.count()) > 0) {
      expect(rolled).toBe(true);
      expect(await feed.textContent()).toMatch(/ছক্কা ঘুরিয়ে/);
      const seatBefore = await page.getByTestId("player-seat-0").innerText();
      await clickAndWait(page, dock, buy.first());
      await expect(feed).toContainText(/কিনলেন/);
      await expect
        .poll(async () => page.getByTestId("player-seat-0").innerText())
        .not.toBe(seatBefore);
      bought = true;
      break;
    }

    if ((await end.count()) > 0) {
      await clickAndWait(page, dock, end.first());
      continue;
    }

    if ((await roll.count()) > 0) {
      await clickAndWait(page, dock, roll.first());
      rolled = true;
      continue;
    }

    const openAuction = dock.getByRole("button", { name: "নিলামে ডাক দিন" });
    if ((await openAuction.count()) > 0) {
      await openAuction.first().click();
      const auction = page.getByRole("dialog", { name: "নিলাম" });
      await expect(auction).toBeVisible();
      await auction.getByRole("button", { name: "ডাক দেব না" }).click();
      await expect(auction).toBeHidden();
      await page.waitForTimeout(120);
      await idle(dock);
      continue;
    }

    // Any other phase (for example waiting or a bot trade): wait for the dock to settle.
    await page.waitForTimeout(200);
  }

  expect(rolled).toBe(true);
  expect(bought).toBe(true);

  // Finish the turn after buying (extra rolls or auction steps may come first);
  // then the bot takes its turn and the feed shows it.
  let endedTurn = false;
  for (let step = 0; step < 12 && !endedTurn; step += 1) {
    await idle(dock);
    const endAfterBuy = dock.getByRole("button", { name: "পালা শেষ করুন" });
    if ((await endAfterBuy.count()) > 0) {
      await clickAndWait(page, dock, endAfterBuy.first());
      endedTurn = true;
      break;
    }
    const rollAfterBuy = dock.getByRole("button", { name: "ছক্কা ঘোরান" });
    if ((await rollAfterBuy.count()) > 0) {
      await clickAndWait(page, dock, rollAfterBuy.first());
      continue;
    }
    const buyAfterBuy = dock.getByRole("button", { name: /কিনুন/ });
    if ((await buyAfterBuy.count()) > 0) {
      await clickAndWait(page, dock, buyAfterBuy.first());
      continue;
    }
    const openAuction = dock.getByRole("button", { name: "নিলামে ডাক দিন" });
    if ((await openAuction.count()) > 0) {
      await openAuction.first().click();
      const auction = page.getByRole("dialog", { name: "নিলাম" });
      await expect(auction).toBeVisible();
      await auction.getByRole("button", { name: "ডাক দেব না" }).click();
      await expect(auction).toBeHidden();
      await page.waitForTimeout(120);
      continue;
    }
    await page.waitForTimeout(150);
  }
  expect(endedTurn).toBe(true);
  await expect
    .poll(async () => (await feed.textContent()) ?? "", { timeout: 20_000 })
    .toMatch(/করিম/);
});
