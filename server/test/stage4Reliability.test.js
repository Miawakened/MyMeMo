process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test";
process.env.SESSION_SECRET = "synthetic-test-secret-with-32-characters";
process.env.IMAGE_STORAGE = "r2";
process.env.R2_ACCOUNT_ID = "synthetic";
process.env.R2_BUCKET_NAME = "synthetic";
process.env.R2_ACCESS_KEY_ID = "synthetic";
process.env.R2_SECRET_ACCESS_KEY = "synthetic";
process.env.R2_TIMEOUT_MS = "20";
process.env.EMAIL_TIMEOUT_MS = "20";
process.env.EMAIL_PROVIDER = "resend";
process.env.EMAIL_API_KEY = "synthetic";
process.env.EMAIL_FROM = "test@example.test";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const keepAlive = () => setTimeout(() => {}, 200);
const sdkPath = require.resolve("@aws-sdk/client-s3");
let signals = [];
class FakeS3 {
  constructor(options) { assert.equal(options.maxAttempts, 1); }
  async send(command, { abortSignal }) {
    signals.push(abortSignal);
    return new Promise((resolve, reject) => {
      abortSignal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    });
  }
}
class Command { constructor(input) { this.input = input; } }
require.cache[sdkPath] = { id: sdkPath, filename: sdkPath, loaded: true, exports: {
  S3Client: FakeS3, PutObjectCommand: Command, GetObjectCommand: Command, DeleteObjectCommand: Command,
} };
const { saveImage, deleteImage, readImage } = require("../imageStorage");

test("invalid image signatures are rejected before storage", async () => {
  await assert.rejects(saveImage({ mimetype: "image/png", buffer: Buffer.from("invalid") }),
    (error) => error.code === "INVALID_IMAGE_CONTENT");
  assert.equal(signals.length, 0);
});

test("stalled R2 operations receive cancellation without retries", async () => {
  const timer = keepAlive();
  try {
    const key = "00000000-0000-4000-8000-000000000001.png";
    await assert.rejects(saveImage({ mimetype: "image/png", buffer: Buffer.from([137,80,78,71,13,10,26,10]) }), /aborted/);
    await assert.rejects(readImage(key), /aborted/);
    await assert.rejects(deleteImage(key), /aborted/);
    assert.equal(signals.length, 3);
    assert.ok(signals.every((signal) => signal.aborted));
  } finally { clearTimeout(timer); }
});

test("Resend receives an abort signal and makes one request", async () => {
  const originalFetch = global.fetch;
  let calls = 0;
  global.fetch = async (_url, options) => {
    calls++;
    return new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true });
    });
  };
  const timer = keepAlive();
  try {
    const { sendPasswordResetEmail } = require("../emailService");
    await assert.rejects(sendPasswordResetEmail("test@example.test", "https://example.test/reset"));
    assert.equal(calls, 1);
  } finally { clearTimeout(timer); global.fetch = originalFetch; }
});
