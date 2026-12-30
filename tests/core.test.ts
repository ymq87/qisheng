import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import path from "node:path";

process.env.LOCAL_DB_PATH = `test-data/core-${process.pid}.db`;
process.env.LOCAL_STORAGE_DIR = `test-data/storage-${process.pid}`;
process.env.SEED_DEMO = "true";
process.env.BOOTSTRAP_ADMIN_EMAIL = "core-admin@qisheng.test";
process.env.BOOTSTRAP_ADMIN_PASSWORD = "CoreAdminPass123";
process.env.BOOTSTRAP_ADMIN_NAME = "核心测试站长";
process.env.ALLOW_REGISTRATION = "true";
process.env.STORAGE_DRIVER = "local";
delete process.env.TURSO_DATABASE_URL;

let db: Awaited<ReturnType<typeof import("../lib/db").ensureDb>>;
let adminId = "";
let createdWorkId = "";
const storageDir = path.resolve(process.cwd(), process.env.LOCAL_STORAGE_DIR);

async function load() {
  const [dbModule, authModule, catalogModule, adminModule, playbackModule, settingsModule, storageModule, passwordModule, userModule] =
    await Promise.all([
      import("../lib/db"),
      import("../lib/auth"),
      import("../lib/catalog"),
      import("../lib/admin"),
      import("../lib/playback"),
      import("../lib/settings"),
      import("../lib/storage"),
      import("../lib/password"),
      import("../lib/users"),
    ]);
  return { dbModule, authModule, catalogModule, adminModule, playbackModule, settingsModule, storageModule, passwordModule, userModule };
}

async function createUser(email: string, displayName: string) {
  const { hashPassword } = await load().then((m) => m.passwordModule);
  const now = Date.now();
  const id = `usr_${crypto.randomUUID().replace(/-/g, "")}`;
  await db.execute({
    sql: `INSERT INTO users(id, email, display_name, password_hash, role, status, created_at, updated_at)
      VALUES(?, ?, ?, ?, 'user', 'active', ?, ?)`,
    args: [id, email, displayName, await hashPassword("ListenerPass123"), now, now],
  });
  return id;
}

before(async () => {
  const modules = await load();
  db = await modules.dbModule.ensureDb();
  const result = await db.execute({ sql: "SELECT id FROM users WHERE email = ?", args: ["core-admin@qisheng.test"] });
  adminId = String(result.rows[0]?.id ?? "");
});

after(async () => {
  const { dbModule } = await load();
  await dbModule.resetDbForTests();
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await fs.rm(path.resolve(process.cwd(), "test-data"), { recursive: true, force: true });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
});

test("首次初始化会创建管理员与 8 部原创演示作品", async () => {
  assert.match(adminId, /^usr_/);
  assert.match(createdWorkId || "QS-", /^QS-/);
  const { catalogModule, userModule } = await load();
  const stats = await catalogModule.getCatalogStats(false);
  assert.deepEqual(stats, { works: 8, tracks: 16, creators: 7, duration: 473 });
  const users = await userModule.listAdminUsers("core-admin");
  assert.equal(users.length, 1);
  assert.equal(users[0].role, "admin");
  assert.equal(users[0].status, "active");
});

test("搜索、标签、排序与成人内容门控", async () => {
  const { catalogModule } = await load();
  const search = await catalogModule.listPublicWorks({ q: "雨夜", includeAdult: false });
  assert.ok(search.items.some((item) => item.id === "QS-0001"));
  const tag = await catalogModule.listPublicWorks({ tag: "阅读" });
  assert.equal(tag.items.length, 1);
  assert.equal(tag.items[0].id, "QS-0003");
  const creator = await catalogModule.listPublicWorks({ creator: "纸页电台" });
  assert.equal(creator.total, 2);
  const popular = await catalogModule.listPublicWorks({ sort: "popular" });
  assert.equal(popular.items[0].id, "QS-0001");
  const page = await catalogModule.listPublicWorks({ pageSize: 3, page: 2 });
  assert.equal(page.items.length, 3);
  assert.equal(page.pages, 3);
  const discover = await catalogModule.getDiscoverData(false);
  assert.equal(discover.creators[0].name, "纸页电台");
  assert.ok(discover.tags.some((item) => item.name === "助眠"));
});

test("收藏会在添加与移除之间正确切换，并只对已发布作品生效", async () => {
  const { catalogModule } = await load();
  const userId = await createUser("favorite@qisheng.test", "收藏测试");
  const added = await catalogModule.toggleFavorite(userId, "QS-0001", false);
  assert.deepEqual(added, { favorited: true, count: 1 });
  const favorites = await catalogModule.listPublicWorks({ favoritesOnly: true, userId });
  assert.equal(favorites.total, 1);
  assert.equal(favorites.items[0].isFavorited, true);
  const detail = await catalogModule.getPublicWork("QS-0001", { userId });
  assert.equal(detail?.favoriteCount, 1);
  assert.equal(detail?.isFavorited, true);
  const removed = await catalogModule.toggleFavorite(userId, "QS-0001", false);
  assert.deepEqual(removed, { favorited: false, count: 0 });
  await assert.rejects(catalogModule.toggleFavorite(userId, "QS-MISSING", false), /不存在/);
});

test("管理员可以创建草稿、上传封面与音轨、发布、撤回并删除", async () => {
  const { adminModule, catalogModule, storageModule, userModule } = await load();
  const input = {
    title: "单元测试声景",
    circle: "自动化声场",
    description: "这是一段用于核心流程测试的声音记录。",
    language: "zh-CN",
    maturity: "all" as const,
    isFeatured: false,
    tags: ["测试", "自动化"],
    performers: ["测试声优"],
  };
  createdWorkId = await adminModule.createDraftWork(input, adminId);
  assert.match(createdWorkId, /^QS-[A-Z0-9]{6}$/);
  await assert.rejects(adminModule.updateWorkMetadata(createdWorkId, input, "published"), /封面/);
  const title = "单元测试声景";
  let publicPage = await catalogModule.listPublicWorks({ q: title });
  assert.equal(publicPage.total, 0);

  const coverKey = `covers/${createdWorkId}/test-cover.png`;
  await storageModule.putLocalObject(coverKey, Buffer.alloc(512, 7));
  const cover = await adminModule.attachCover(createdWorkId, {
    key: coverKey,
    contentType: "image/png",
    sizeBytes: 512,
  });
  assert.equal(cover.coverUrl, `/api/media/${coverKey}`);
  await assert.rejects(adminModule.updateWorkMetadata(createdWorkId, input, "published"), /音轨/);

  const audioKey = `audio/${createdWorkId}/test-audio.mp3`;
  await storageModule.putLocalObject(audioKey, Buffer.alloc(4096, 4));
  const track = await adminModule.addTrack(createdWorkId, {
    key: audioKey,
    title: "第一段测试",
    contentType: "audio/mpeg",
    sizeBytes: 4096,
    durationSeconds: 18,
  });
  assert.equal(track.durationSeconds, 18);
  await adminModule.updateWorkMetadata(createdWorkId, input, "published");
  const work = await catalogModule.getPublicWork(createdWorkId);
  assert.equal(work?.title, title);
  assert.equal(work?.tracks.length, 1);
  assert.equal(work?.tracks[0].title, "第一段测试");
  publicPage = await catalogModule.listPublicWorks({ q: title });
  assert.equal(publicPage.total, 1);

  await assert.rejects(adminModule.deleteTrack(track.id), /至少需要保留 1 首音轨/);
  await adminModule.updateWorkMetadata(createdWorkId, input, "draft");
  await adminModule.deleteTrack(track.id);
  assert.equal(await storageModule.headStorageObject(audioKey), null);
  const afterDraft = await catalogModule.getPublicWork(createdWorkId);
  assert.equal(afterDraft, null);
  await adminModule.deleteWork(createdWorkId);
  assert.equal(await storageModule.headStorageObject(coverKey), null);
  const finalList = await adminModule.listAdminWorks();
  assert.equal(finalList.some((item) => item.id === createdWorkId), false);
  void userModule;
});

test("播放凭证复用不会重复扣额度，并发与每日额度会拦截异常流量", async () => {
  const { adminModule, playbackModule, settingsModule } = await load();
  assert.equal(adminModule !== undefined, true);
  assert.equal(settingsModule !== undefined, true);
  const userId = await createUser("quota@qisheng.test", "额度测试");
  const first = await playbackModule.startPlayback(userId, "trk_qs-0001_1");
  assert.equal(first.quota.usedSeconds, 28);
  assert.equal(first.quota.remainingSeconds, 90 * 60 - 28);
  assert.match(first.url, /^\/api\/playback\/stream\?ticket=/);
  const reused = await playbackModule.startPlayback(userId, "trk_qs-0001_1");
  assert.equal(reused.sessionId, first.sessionId);
  assert.equal(reused.quota.usedSeconds, 28);
  const second = await playbackModule.startPlayback(userId, "trk_qs-0001_2");
  assert.equal(second.quota.usedSeconds, 60);
  await assert.rejects(
    playbackModule.startPlayback(userId, "trk_qs-0002_1"),
    (error: unknown) => (error as { code?: string }).code === "CONCURRENCY_LIMIT",
  );
  await playbackModule.releasePlayback(userId, first.sessionId);
  const third = await playbackModule.startPlayback(userId, "trk_qs-0002_1");
  assert.equal(third.quota.usedSeconds, 90);
  const ticketInfo = await playbackModule.getLocalStreamTicket(new URL(third.url, "http://localhost").searchParams.get("ticket") ?? "");
  assert.equal(ticketInfo?.title, "潮水漫过礁石");
  await playbackModule.releasePlayback(userId, third.sessionId);
  await playbackModule.releasePlayback(userId, second.sessionId);

  const quotaUser = await createUser("daily@qisheng.test", "每日额度");
  await settingsModule.saveSettings({
    dailyListeningMinutes: 5,
    maxConcurrentStreams: 4,
    monthlyTrafficGB: 7.5,
    registrationEnabled: true,
  });
  const trackIds = ["trk_qs-0001_1", "trk_qs-0001_2", "trk_qs-0002_1", "trk_qs-0002_2"];
  let blocked = false;
  let lastSession = "";
  for (let i = 0; i < 20; i += 1) {
    try {
      const result = await playbackModule.startPlayback(quotaUser, trackIds[i % trackIds.length]);
      lastSession = result.sessionId;
      await playbackModule.releasePlayback(quotaUser, result.sessionId);
    } catch (error) {
      assert.equal((error as { code?: string }).code, "DAILY_LIMIT");
      blocked = true;
      break;
    }
  }
  assert.equal(blocked, true);
  assert.ok(lastSession);
  const summary = await playbackModule.getUserAccountSummary(quotaUser);
  assert.ok(summary.todaySeconds <= 300);
  await settingsModule.saveSettings({
    dailyListeningMinutes: 90,
    maxConcurrentStreams: 2,
    monthlyTrafficGB: 0.5,
    registrationEnabled: true,
  });
  const { monthKey } = await import("../lib/utils");
  const effectiveSettings = await settingsModule.getSettings();
  const budget = settingsModule.monthlyTrafficBytes(effectiveSettings);
  await db.execute({
    sql: `INSERT INTO monthly_usage(month, bytes_reserved, sessions_count, updated_at)
      VALUES(?, ?, 0, ?)
      ON CONFLICT(month) DO UPDATE SET bytes_reserved = excluded.bytes_reserved, updated_at = excluded.updated_at`,
    args: [monthKey(), budget - 1000, Date.now()],
  });
  const trafficUser = await createUser("traffic@qisheng.test", "流量额度");
  await assert.rejects(
    playbackModule.startPlayback(trafficUser, "trk_qs-0003_1"),
    (error: unknown) => (error as { code?: string }).code === "MONTHLY_TRAFFIC_LIMIT",
  );
});

test("后台用户管理保护当前账号与最后一名管理员", async () => {
  const { userModule } = await load();
  const target = await createUser("managed@qisheng.test", "被管理用户");
  await assert.rejects(
    userModule.updateUserByAdmin(adminId, adminId, { status: "suspended" }),
    (error: unknown) => (error as { code?: string }).code === "SELF_MODIFICATION",
  );
  await assert.rejects(
    userModule.updateUserByAdmin(adminId, adminId, { role: "user" }),
    (error: unknown) => (error as { code?: string }).code === "SELF_MODIFICATION",
  );
  const suspended = await userModule.updateUserByAdmin(adminId, target, { status: "suspended" });
  assert.equal(suspended.status, "suspended");
  const restored = await userModule.updateUserByAdmin(adminId, target, { status: "active" });
  assert.equal(restored.status, "active");
  const promoted = await userModule.updateUserByAdmin(adminId, target, { role: "admin" });
  assert.equal(promoted.role, "admin");
  await assert.rejects(
    userModule.updateUserByAdmin(adminId, target, { role: "unknown" }),
    (error: unknown) => (error as { code?: string }).code === "VALIDATION_ERROR",
  );
});

void storageDir;
