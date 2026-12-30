import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { promises as fs } from "node:fs";
import path from "node:path";
import { isDemoKey, localStoragePath, storageDriver } from "./config";

const globalStorage = globalThis as unknown as { __qishengS3?: S3Client };

function requireS3Env() {
  const endpoint = process.env.FILEBASE_ENDPOINT || "https://s3.filebase.io";
  const region = process.env.FILEBASE_REGION || "auto";
  const bucket = process.env.FILEBASE_BUCKET || "";
  const accessKeyId = process.env.FILEBASE_KEY || "";
  const secretAccessKey = process.env.FILEBASE_SECRET || "";
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error("Filebase 尚未配置：请设置 FILEBASE_BUCKET、FILEBASE_KEY、FILEBASE_SECRET");
  }
  return { endpoint, region, bucket, accessKeyId, secretAccessKey };
}

function s3() {
  if (!globalStorage.__qishengS3) {
    const env = requireS3Env();
    globalStorage.__qishengS3 = new S3Client({
      endpoint: env.endpoint,
      region: env.region,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: env.accessKeyId,
        secretAccessKey: env.secretAccessKey,
      },
    });
  }
  return globalStorage.__qishengS3;
}

function bucket() {
  return requireS3Env().bucket;
}

export function assertSafeStorageKey(key: string) {
  if (
    !key ||
    key.length > 240 ||
    key.includes("..") ||
    key.includes("\\") ||
    key.startsWith("/") ||
    !/^(demo|audio|covers)\/[A-Za-z0-9._/-]+$/.test(key)
  ) {
    throw new Error("存储键不合法");
  }
  return key;
}

function storageRoot() {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), localStoragePath());
}

export function localObjectPath(key: string) {
  assertSafeStorageKey(key);
  const root = storageRoot();
  const target = path.resolve(/* turbopackIgnore: true */ root, key);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new Error("存储路径越界");
  }
  return target;
}

export async function putLocalObject(key: string, data: Buffer) {
  const target = localObjectPath(key);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, data);
}

export async function localObjectExists(key: string) {
  try {
    const stat = await fs.stat(localObjectPath(key));
    return stat.isFile() ? stat.size : null;
  } catch {
    return null;
  }
}

export async function createUploadTarget(input: {
  workId: string;
  kind: "audio" | "cover";
  key: string;
  contentType: string;
}) {
  assertSafeStorageKey(input.key);
  if (storageDriver() === "local") {
    const query = new URLSearchParams({ key: input.key, workId: input.workId });
    return {
      driver: "local" as const,
      url: `/api/admin/uploads/local?${query.toString()}`,
      headers: { "Content-Type": input.contentType },
      expiresIn: 600,
    };
  }
  const url = await getSignedUrl(
    s3(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: input.key,
      ContentType: input.contentType,
    }),
    { expiresIn: 600 },
  );
  return {
    driver: "s3" as const,
    url,
    headers: { "Content-Type": input.contentType },
    expiresIn: 600,
  };
}

export async function createAssetUrl(key: string | null | undefined, expiresIn = 6 * 3600) {
  if (!key) return null;
  assertSafeStorageKey(key);
  if (isDemoKey(key)) return `/${key}`;
  if (storageDriver() === "local") return `/api/media/${key}`;
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: Math.min(Math.max(60, expiresIn), 7 * 24 * 3600) },
  );
}

export async function createPlaybackUrl(key: string, expiresIn: number) {
  assertSafeStorageKey(key);
  if (storageDriver() !== "s3" || isDemoKey(key)) return null;
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: Math.min(Math.max(60, expiresIn), 7 * 24 * 3600) },
  );
}

export async function headStorageObject(key: string): Promise<{ sizeBytes: number } | null> {
  assertSafeStorageKey(key);
  if (isDemoKey(key)) {
    try {
      const stat = await fs.stat(path.join(process.cwd(), "public", key.replace(/^demo\//, "demo/")));
      return { sizeBytes: stat.size };
    } catch {
      return null;
    }
  }
  if (storageDriver() === "local") {
    const size = await localObjectExists(key);
    return size === null ? null : { sizeBytes: size };
  }
  try {
    const result = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return { sizeBytes: Number(result.ContentLength ?? 0) };
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (status === 404) return null;
    throw error;
  }
}

export async function deleteStorageObject(key: string | null | undefined) {
  if (!key || isDemoKey(key)) return;
  assertSafeStorageKey(key);
  if (storageDriver() === "local") {
    try {
      await fs.unlink(localObjectPath(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return;
  }
  try {
    await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (status !== 404) throw error;
  }
}

export function storagePublicStatus() {
  return {
    driver: storageDriver(),
    bucket: storageDriver() === "s3" ? process.env.FILEBASE_BUCKET || "未填写" : "本地目录 storage/",
    endpoint: process.env.FILEBASE_ENDPOINT || "https://s3.filebase.io",
  };
}
