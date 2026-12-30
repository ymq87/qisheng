import test, { before } from "node:test";
import assert from "node:assert/strict";

process.env.STORAGE_DRIVER = "s3";
process.env.FILEBASE_BUCKET = "qisheng-test-bucket";
process.env.FILEBASE_KEY = "test-access-key";
process.env.FILEBASE_SECRET = "test-secret-key";
process.env.FILEBASE_ENDPOINT = "https://s3.filebase.io";
process.env.FILEBASE_REGION = "auto";

let storage: typeof import("../lib/storage");

before(async () => {
  storage = await import("../lib/storage");
});

test("Filebase 上传预签名使用 S3 兼容端点和受限 Content-Type", async () => {
  const target = await storage.createUploadTarget({
    workId: "QS-ABC234",
    kind: "audio",
    key: "audio/QS-ABC234/11111111-2222-3333-4444-555555555555.mp3",
    contentType: "audio/mpeg",
  });
  assert.equal(target.driver, "s3");
  assert.deepEqual(target.headers, { "Content-Type": "audio/mpeg" });
  const url = new URL(target.url);
  assert.equal(url.protocol, "https:");
  assert.match(url.hostname, /s3\.filebase\.io$/);
  assert.match(url.pathname, /QS-ABC234\/11111111-2222-3333-4444-555555555555\.mp3$/);
  assert.ok(url.searchParams.get("X-Amz-Signature"));
  assert.equal(url.searchParams.get("X-Amz-Expires"), "600");
});

test("Filebase 播放地址为限时 GET，内置演示音频仍走本地凭证", async () => {
  const playback = await storage.createPlaybackUrl("audio/QS-ABC234/11111111-2222-3333-4444-555555555555.mp3", 3600);
  assert.ok(playback);
  const url = new URL(playback);
  assert.equal(url.searchParams.get("X-Amz-Expires"), "3600");
  assert.equal(await storage.createPlaybackUrl("demo/audio/rain-night-01.mp3", 3600), null);
  const cover = await storage.createAssetUrl("covers/QS-ABC234/22222222-3333-4444-5555-666666666666.webp");
  assert.ok(cover && new URL(cover).searchParams.get("X-Amz-Signature"));
  assert.equal(await storage.createAssetUrl("demo/covers/rain-night.svg"), "/demo/covers/rain-night.svg");
});
