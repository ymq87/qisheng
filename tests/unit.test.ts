import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDuration,
  formatLongDuration,
  parseList,
  sanitizeNextPath,
} from "../lib/utils";
import { hashPassword, verifyPassword, sha256 } from "../lib/password";
import { parseSettingsInput, parseWorkInput, parseUploadRequest } from "../lib/validation";

test("时间与格式化工具", () => {
  assert.equal(formatDuration(0), "00:00");
  assert.equal(formatDuration(59), "00:59");
  assert.equal(formatDuration(3725), "1:02:05");
  assert.equal(formatLongDuration(90), "1 分 30 秒");
  assert.equal(formatLongDuration(3600), "1 小时");
  assert.equal(formatLongDuration(5480), "1 小时 31 分");
});

test("站内跳转路径不能是开放重定向", () => {
  assert.equal(sanitizeNextPath("/works?q=雨夜"), "/works?q=雨夜");
  assert.equal(sanitizeNextPath("//evil.example"), "/");
  assert.equal(sanitizeNextPath("https://evil.example"), "/");
  assert.equal(sanitizeNextPath("/\\evil"), "/");
  assert.equal(sanitizeNextPath(null, "/login"), "/login");
});

test("标签解析会去重并遵守数量上限", () => {
  assert.deepEqual(parseList("雨夜，雨夜, 助眠、白噪音", 3), ["雨夜", "助眠", "白噪音"]);
  assert.deepEqual(parseList("a,b,c,d", 2), ["a", "b"]);
  assert.deepEqual(parseList("  , ，  "), []);
});

test("scrypt 密码哈希与校验", async () => {
  const hash = await hashPassword("CorrectHorse123");
  assert.match(hash, /^scrypt\$16384\$8\$1\$/);
  assert.equal(await verifyPassword("CorrectHorse123", hash), true);
  assert.equal(await verifyPassword("WrongHorse123", hash), false);
  assert.equal(await verifyPassword("CorrectHorse123", "not-a-valid-hash"), false);
  assert.equal(sha256("qisheng").length, 64);
});

test("作品表单校验与默认值", () => {
  const parsed = parseWorkInput({
    title: "  夜航  ",
    circle: "栖声测试社",
    description: "一段用于测试的声音。",
    language: "zh-CN",
    maturity: "all",
    isFeatured: true,
    tags: "夜晚，氛围，夜晚",
    performers: ["甲", "乙"],
  });
  assert.equal(parsed.title, "夜航");
  assert.equal(parsed.isFeatured, true);
  assert.deepEqual(parsed.tags, ["夜晚", "氛围"]);
  assert.deepEqual(parsed.performers, ["甲", "乙"]);
  assert.throws(() => parseWorkInput({ title: "", circle: "x" }), /作品标题/);
  assert.throws(() => parseWorkInput({ title: "x", circle: "x", language: "xx-XX" }), /语言/);
  assert.throws(() => parseWorkInput({ title: "x", circle: "x", maturity: "secret" }), /分级/);
});

test("上传预签名参数校验", () => {
  const audio = parseUploadRequest({ workId: "QS-ABC234", kind: "audio", contentType: "audio/mpeg", sizeBytes: 1000 });
  assert.equal(audio.kind, "audio");
  assert.throws(
    () => parseUploadRequest({ workId: "QS-ABC234", kind: "audio", contentType: "text/html", sizeBytes: 10 }),
    /音频仅支持/,
  );
  assert.throws(
    () => parseUploadRequest({ workId: "../bad", kind: "cover", contentType: "image/png", sizeBytes: 10 }),
    /作品编号/,
  );
  assert.throws(
    () => parseUploadRequest({ workId: "QS-ABC234", kind: "cover", contentType: "image/svg+xml", sizeBytes: 10 }),
    /封面仅支持/,
  );
});

test("管理员额度设置校验", () => {
  const settings = parseSettingsInput({
    dailyListeningMinutes: 90,
    maxConcurrentStreams: 2,
    monthlyTrafficGB: 7.5,
    registrationEnabled: true,
  });
  assert.equal(settings.monthlyTrafficGB, 7.5);
  assert.throws(
    () => parseSettingsInput({ dailyListeningMinutes: 1, maxConcurrentStreams: 2, monthlyTrafficGB: 7, registrationEnabled: true }),
    /每日收听时长/,
  );
  assert.throws(
    () => parseSettingsInput({ dailyListeningMinutes: 90, maxConcurrentStreams: 9, monthlyTrafficGB: 7, registrationEnabled: true }),
    /同时播放数/,
  );
});
