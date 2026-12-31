import { expect, test, type APIRequestContext } from "@playwright/test";

// The tests share one server and one data folder, so each works with names of its own.
const family = [
  { id: "ana", name: "Ana", kind: "adult", character: "woman-1", earnsStars: true },
  { id: "leo", name: "Leo", kind: "adult", character: "man-1", earnsStars: true },
];

async function setFamily(request: APIRequestContext) {
  expect((await request.put("/api/members", { data: family })).ok()).toBe(true);
}

async function addTodo(request: APIRequestContext, text: string, memberId: string) {
  const made = await request.post("/api/todos", { data: { text, memberId } });
  expect(made.ok()).toBe(true);
}

/** Today in the family's timezone, as month and day. */
function today(): { month: number; day: number } {
  const [month, day] = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "numeric", day: "numeric" })
    .format(new Date())
    .split("/")
    .map(Number);
  return { month: month!, day: day! };
}

test.beforeEach(async ({ page, request }, info) => {
  await setFamily(request);
  // The first-time tutorial is its own test; everywhere else it was already seen.
  if (info.title.includes("tutorial")) return;
  await page.addInitScript(() => window.localStorage.setItem("kinvila.tutorialSeen", "seen"));
  // So is what moved on the menu.
  if (!info.title.includes("what moved")) await page.addInitScript(() => window.localStorage.setItem("kinvila.menuNewsSeen", "seen"));
});

test("shows the first-time tutorial once, step by step, and not again after it is done", async ({ page }) => {
  await page.goto("/");
  const tour = page.getByRole("dialog", { name: "This is your family's farm" });
  await expect(tour).toBeVisible();
  await tour.getByRole("button", { name: "Let's go" }).click();
  for (const title of ["Todos and reminders", "Energy and the star of the day", "The farm grows with the family", "Routines, books and each person", "Birthdays"]) {
    const step = page.getByRole("dialog", { name: title });
    await expect(step).toBeVisible();
    await step.getByRole("button", { name: "Next" }).click();
  }
  await page.getByRole("dialog", { name: "All set! Now it's up to you" }).getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // It can be seen again from Settings.
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "See the tutorial again" }).click();
  await expect(page.getByRole("dialog", { name: "This is your family's farm" })).toBeVisible();
});

test("tells who knew the menu before what moved on it, once", async ({ page }) => {
  await page.goto("/");
  const own = page.getByRole("dialog", { name: "Routines and books are now here" });
  await expect(own).toBeVisible();
  await own.getByRole("button", { name: "Next" }).click();
  await page.getByRole("dialog", { name: "Todos and reminders are now together" }).getByRole("button", { name: "Got it" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("navigation")).toBeVisible();
  // It would show within a second of the page being ready.
  await page.waitForTimeout(1500);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("opens the farm with everyone in the family on it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation")).toBeVisible();
  await expect(page.locator("[data-cast=ana]")).toBeAttached();
  await expect(page.locator("[data-cast=leo]")).toBeAttached();
});

test("ticks off a todo, which stays ticked after a reload", async ({ page, request }) => {
  await addTodo(request, "Water the tomatoes", "ana");
  await page.goto("/");
  await page.getByRole("button", { name: /^Todos/ }).click();
  const box = page.getByRole("checkbox", { name: "Water the tomatoes" });
  await box.click();
  await expect(box).toBeChecked();
  await page.reload();
  await page.getByRole("button", { name: /^Todos/ }).click();
  await expect(page.getByRole("checkbox", { name: "Water the tomatoes" })).toBeChecked();
});

test("a full energy bar earns a star, worn over the head until the day turns", async ({ page, request }) => {
  for (const n of [1, 2, 3, 4]) await addTodo(request, `Leo's chore ${n}`, "leo");
  await page.goto("/");
  await expect(page.locator("[data-star-of=leo]")).toHaveCount(0);
  await page.getByRole("button", { name: /^Todos/ }).click();
  for (const n of [1, 2, 3, 4]) await page.getByRole("checkbox", { name: `Leo's chore ${n}` }).click();
  await expect(page.locator("[data-star-of=leo]")).toBeAttached();
  await page.reload();
  await expect(page.locator("[data-star-of=leo]")).toBeAttached();
});

test("keeps gift ideas with a birthday", async ({ page, request }) => {
  expect((await request.post("/api/birthdays", { data: { name: "Grandma Rosa", ...today() } })).ok()).toBe(true);
  await page.goto("/");
  await page.getByRole("button", { name: /Birthdays/ }).first().click();
  const panel = page.getByRole("region", { name: "Birthdays" });
  await panel.getByRole("button", { name: "Gift ideas for Grandma Rosa" }).click();
  const idea = panel.getByLabel("New gift idea for Grandma Rosa");
  await idea.fill("A blue scarf");
  await idea.press("Enter");
  await expect(panel.getByText("A blue scarf")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Birthdays/ }).first().click();
  await expect(page.getByRole("region", { name: "Birthdays" }).getByRole("button", { name: "Gift ideas for Grandma Rosa (1)" })).toBeVisible();
});

test("switches the language in Settings", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Language").selectOption({ label: "Português" });
  await expect(page.getByRole("button", { name: "Configurações", exact: true })).toBeVisible();
});

test("refuses changes sent from another site", async ({ request }) => {
  const refused = await request.post("/api/todos", { data: { text: "Sneaky" }, headers: { origin: "https://elsewhere.example" } });
  expect(refused.status()).toBe(403);
  expect(await refused.json()).toMatchObject({ code: "cross_site_request" });
});

test("adds a bald man, with a beard color only when he has a beard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Family" }).click();
  await page.getByRole("button", { name: "Add a person" }).click();
  await expect(page.getByRole("radiogroup", { name: "Hair" })).toBeVisible();
  await page.getByRole("radio", { name: "Man, bald with a beard" }).click();
  await expect(page.getByRole("radiogroup", { name: "Beard" })).toBeVisible();
  await page.getByRole("radio", { name: "Man, bald", exact: true }).click();
  await expect(page.getByRole("radiogroup", { name: "Beard" })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "Hair" })).toHaveCount(0);
  await expect(page.getByRole("radiogroup", { name: "Skin" })).toBeVisible();
});

test("imports the chosen birthdays from the calendar", async ({ page }) => {
  await page.route("**/api/settings", (route) =>
    route.fulfill({
      json: { temperatureUnit: "celsius", calendars: [{ id: "fam", name: "Family feed", host: "example.com" }, { id: "work", name: "Work feed", host: "example.com" }] },
    }),
  );
  let asked = "";
  await page.route("**/api/birthdays/from-calendars*", (route) => {
    asked = new URL(route.request().url()).search;
    return route.fulfill({
      json: {
        failed: [],
        birthdays: [
          { name: "Imported Ines", month: 3, day: 4, known: false },
          { name: "Skipped Sam", month: 5, day: 6, known: false },
          { name: "Known Kai", month: 7, day: 8, known: true },
        ],
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /^Birthdays/ }).click();
  await page.getByRole("button", { name: "Import from calendar" }).click();
  await page.getByRole("checkbox", { name: "Work feed" }).uncheck();
  await page.getByRole("button", { name: "Look for birthdays" }).click();
  await expect(page.getByText("1 is already on your list.")).toBeVisible();
  await page.getByRole("checkbox", { name: /Skipped Sam/ }).uncheck();
  await page.getByRole("button", { name: "Add 1 birthday" }).click();
  await expect(page.getByText("1 birthday added.")).toBeVisible();
  await expect(page.getByText("Imported Ines")).toBeVisible();
  await expect(page.getByText("Skipped Sam")).toHaveCount(0);
  expect(asked).toBe("?calendar=fam");
});

test("keeps the buttons clear of a phone's status bar and home bar", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  const phone = await page.context().newCDPSession(page);
  await phone.send("Emulation.setSafeAreaInsetsOverride" as never, { insets: { top: 59, bottom: 34, left: 0, right: 0 } } as never);
  await page.goto("/");
  await page.getByRole("button", { name: /^Todos and reminders/ }).click();
  for (const button of [page.getByRole("button", { name: "Zoom in" }), page.getByRole("button", { name: "Settings" }), page.getByRole("button", { name: "Close panel" })]) {
    const box = (await button.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(59);
    expect(box.y + box.height).toBeLessThanOrEqual(852 - 34);
  }
});

test("has no field small enough for an iPhone to zoom the page into", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/");
  const small = () =>
    page.locator("input:not([type=checkbox]), select, textarea").evaluateAll((all) =>
      all.filter((field) => parseFloat(getComputedStyle(field).fontSize) < 16).map((field) => field.outerHTML),
    );
  let fields = 0;
  const check = async () => {
    fields += await page.locator("input:not([type=checkbox]), select, textarea").count();
    expect(await small()).toEqual([]);
  };
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.locator("select").first()).toBeVisible();
  await check();
  await page.getByRole("button", { name: "Family" }).click();
  await page.getByRole("button", { name: "Add a person" }).click();
  await check();
  await page.getByRole("button", { name: "Close panel" }).click();
  await page.getByRole("button", { name: /^Birthdays/ }).click();
  await page.getByRole("button", { name: "Add birthday" }).click();
  await check();
  expect(fields).toBeGreaterThan(5);
});

test("the face on the menu opens routines and books, and keeps who was chosen", async ({ page, request }) => {
  await setFamily(request);
  for (const [text, memberId] of [["Menu walk", "ana"], ["Menu guitar", "leo"]]) {
    expect((await request.post("/api/routines", { data: { text, punchesToComplete: 10, memberId } })).ok()).toBe(true);
  }
  expect((await request.post("/api/books", { data: { title: "Menu novel", memberId: "leo" } })).ok()).toBe(true);
  await page.goto("/");
  const face = page.getByRole("navigation").getByRole("button").first();
  await expect(face).toHaveAccessibleName(/^Ana's routines and books/);
  await face.click();
  await expect(page.getByText("Menu walk")).toBeVisible();
  await expect(page.getByText("Menu guitar")).toHaveCount(0);

  // Looking at someone else's leaves the menu as it is.
  await page.getByRole("radio", { name: "Leo" }).click();
  await expect(page.getByText("Menu guitar")).toBeVisible();
  await page.getByRole("button", { name: "Books", exact: true }).click();
  await expect(page.getByText("Menu novel")).toBeVisible();
  await expect(face).toHaveAccessibleName(/^Ana's routines and books/);

  await page.getByRole("button", { name: "Keep Leo on this device's menu" }).click();
  await expect(face).toHaveAccessibleName(/^Leo's routines and books/);
  await page.reload();
  await expect(face).toHaveAccessibleName(/^Leo's routines and books/);
});

test("todos and reminders share one button, a tab each", async ({ page, request }) => {
  expect((await request.post("/api/reminders", { data: { text: "Tab plants", everyDays: 3 } })).ok()).toBe(true);
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: /^Todos and reminders/ }).click();
  await expect(page.getByText("Tab plants")).toHaveCount(0);
  await page.getByRole("button", { name: /^Reminders/ }).click();
  await expect(page.getByText("Tab plants")).toBeVisible();
});
