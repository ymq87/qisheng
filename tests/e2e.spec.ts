import { expect, test, type Page } from "@playwright/test";

const unique = Date.now().toString(36);
const listenerEmail = `listener-${unique}@qisheng.test`;
const listenerPassword = "ListenerPass123";
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "admin@qisheng.test";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "QishengAdmin2026!";

async function register(page: Page, email: string, name: string) {
  await page.goto("/register");
  await page.locator('input[name="displayName"]').fill(name);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(listenerPassword);
  await page.locator('input[name="confirmPassword"]').fill(listenerPassword);
  await page.locator('form.auth-form button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 20_000 });
  await page.waitForLoadState("networkidle");
}

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('form.auth-form button[type="submit"]').click();
  await page.waitForLoadState("networkidle");
}

test("访客可浏览作品；后台与管理 API 会挡住普通账号", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("调成你喜欢的");
  await expect(page.locator(".home-section .works-grid .work-card")).toHaveCount(8);
  await expect(page.getByRole("link", { name: "管理后台" })).toHaveCount(0);

  await page.goto("/works/QS-0001");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("雨夜慢车");
  await expect(page.getByRole("button", { name: /播放/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /播放 站台候车/ }).click();
  await expect(page.locator(".toast")).toContainText("登录后即可开始收听");
  await page.waitForURL(/\/login\?next=/);

  const adminApiStatus = await page.request.get("/api/admin/works");
  expect(adminApiStatus.status()).toBe(401);
  await page.goto("/admin");
  await page.waitForURL(/\/login\?next=%2Fadmin/);
  expect(pageErrors).toEqual([]);
});

test("普通用户注册、收听、收藏、进度、历史与权限隔离", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await register(page, listenerEmail, "浏览器听众");
  await expect(page.locator(".sidebar-user")).toContainText("浏览器听众");
  await expect(page.locator(".sidebar").getByRole("link", { name: "管理后台" })).toHaveCount(0);

  // 普通用户调用管理员接口必须得到 403，而不是只在前端隐藏入口。
  const forbiddenApi = await page.request.post("/api/admin/works", {
    data: { title: "越权创建", circle: "普通用户", description: "不应成功" },
  });
  expect(forbiddenApi.status()).toBe(403);
  await page.goto("/admin");
  await page.waitForURL("**/forbidden");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("只对站长开放");

  await page.goto("/works/QS-0001");
  await page.evaluate(() => window.localStorage.removeItem("qisheng:player-prefs"));
  await page.locator(".favorite-button").first().click();
  await expect(page.locator(".favorite-button").first()).toContainText("已收藏");
  await expect(page.locator(".favorite-button").first()).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "播放全部" }).click();
  await expect(page.locator(".player-bar")).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => {
    const audio = document.querySelector<HTMLAudioElement>("audio.audio-engine");
    return Boolean(audio && !audio.paused && audio.currentTime > 0.4 && audio.readyState >= 2);
  }, undefined, { timeout: 20_000 });
  const firstTime = await page.evaluate(() => document.querySelector<HTMLAudioElement>("audio.audio-engine")?.currentTime ?? 0);
  expect(firstTime).toBeGreaterThan(0.4);
  await expect(page.locator(".track-row.is-active")).toContainText("站台候车");

  // 倍速与播放队列抽屉
  await page.getByRole("button", { name: "播放速度" }).click();
  await page.getByRole("menuitemradio", { name: /1\.25x/ }).click();
  await page.waitForFunction(() => document.querySelector<HTMLAudioElement>("audio.audio-engine")?.playbackRate === 1.25);
  await page.getByRole("button", { name: /打开播放队列/ }).click();
  await expect(page.getByRole("dialog", { name: "播放队列" })).toBeVisible();
  await expect(page.locator(".queue-item")).toHaveCount(2);
  await page.getByRole("button", { name: "关闭播放队列" }).last().click();

  // 切换音轨并暂停，等待进度同步，再刷新页面验证断点续听与历史。
  await page.getByRole("button", { name: "播放 车窗上的雨" }).click();
  await expect(page.locator(".track-row.is-active")).toContainText("车窗上的雨", { timeout: 15_000 });
  await page.waitForFunction(() => {
    const audio = document.querySelector<HTMLAudioElement>("audio.audio-engine");
    return Boolean(audio && !audio.paused && audio.currentTime > 1.2);
  }, undefined, { timeout: 20_000 });
  await page.locator(".player-play-btn").click();
  await page.waitForTimeout(800);

  await page.goto("/history");
  await expect(page.locator(".history-row").first()).toContainText("车窗上的雨");
  await expect(page.locator(".history-row").first()).toContainText("继续");
  await page.screenshot({ path: "test-results/history.png" });
  await page.locator(".history-row").first().click();
  await page.waitForFunction(() => {
    const audio = document.querySelector<HTMLAudioElement>("audio.audio-engine");
    return Boolean(audio && !audio.paused && audio.currentTime > 1);
  }, undefined, { timeout: 20_000 });
  const resumed = await page.evaluate(() => document.querySelector<HTMLAudioElement>("audio.audio-engine")?.currentTime ?? 0);
  expect(resumed).toBeGreaterThan(1);
  await page.locator(".player-play-btn").click();

  await page.goto("/favorites");
  await expect(page.locator(".work-card")).toHaveCount(1);
  await expect(page.locator(".work-card")).toContainText("雨夜慢车");

  await page.goto("/account");
  await expect(page.locator(".account-hero")).toContainText("普通听众");
  await expect(page.locator(".account-stat-card--wide")).toContainText("今日收听额度");
  await page.locator(".account-hero-actions").getByRole("button", { name: "退出登录" }).click();
  await page.waitForURL("**/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".sidebar-user")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("管理员通过后台上传封面与音轨、发布、下架并删除作品", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("dialog", (dialog) => void dialog.accept());
  const title = `验收声景 ${unique}`;
  await login(page, adminEmail, adminPassword);
  await page.waitForURL("**/admin", { timeout: 20_000 });
  await page.goto("/admin/works/new");
  await page.locator("input[placeholder='例如：雨夜慢车']").fill(title);
  await page.locator("input[placeholder='例如：拾雨声场']").fill("自动验收声场");
  await page.locator("textarea").fill("由自动化浏览器创建的验收作品，用来确认真实上传、草稿、发布与删除流程。");
  await page.locator("input[placeholder='雨夜，白噪音，助眠']").fill("验收，自动化");
  await page.locator("input[placeholder='拾雨声场，林屿']").fill("测试声优");

  await page.locator('input[type="file"][accept*="image"]').setInputFiles("tests/fixtures/test-cover.png");
  await page.locator('input[type="file"][accept*="audio"]').setInputFiles("public/demo/audio/sea-bookshop-01.mp3");
  await expect(page.locator(".editor-track-row")).toContainText("sea-bookshop-01");
  await expect(page.locator(".editor-track-row")).toContainText("待上传");

  await page.getByRole("button", { name: "保存草稿并上传" }).click();
  await page.waitForURL(/\/admin\/works\/QS-[A-Z0-9]{6}$/, { timeout: 40_000 });
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".editor-title-row")).toContainText("草稿");
  await expect(page.locator(".editor-cover-preview img")).toBeVisible();
  await expect(page.locator(".editor-track-row")).toContainText("已保存");

  await page.getByRole("button", { name: "发布作品" }).first().click();
  await expect(page.locator(".editor-title-row")).toContainText("已发布", { timeout: 20_000 });
  const workId = page.url().split("/").pop() as string;
  await page.goto(`/works/${workId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.locator(".track-row")).toHaveCount(1);
  await expect(page.locator(".work-hero")).toContainText("自动验收声场");

  await page.goto(`/admin/works/${workId}`);
  await page.getByRole("button", { name: "撤回为草稿" }).click();
  await expect(page.locator(".editor-title-row")).toContainText("草稿", { timeout: 15_000 });
  await page.goto(`/works/${workId}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("没有录下来");

  // 删除作品（编辑页 DANGER ZONE），回到列表确认已消失。
  await page.goto(`/admin/works/${workId}`);
  await page.locator(".editor-danger-card").getByRole("button", { name: "删除" }).click();
  await page.waitForURL("**/admin/works", { timeout: 20_000 });
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".admin-table")).not.toContainText(title);

  // 管理员可以管理用户、看到系统概览，打开设置页并保存。
  await page.goto("/admin/users");
  await expect(page.getByRole("heading", { name: "用户管理" })).toBeVisible();
  await expect(page.locator(".admin-users-table")).toContainText("浏览器听众");
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "额度与访问策略" })).toBeVisible();
  await expect(page.getByRole("button", { name: "设置已是最新" })).toBeDisabled();
  await page.goto("/admin");
  await page.screenshot({ path: "test-results/admin-dashboard.png" });
  expect(pageErrors).toEqual([]);
});
