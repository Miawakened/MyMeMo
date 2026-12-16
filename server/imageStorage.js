const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const { ApiError } = require("./middleware");
const config = require("./config");
const { r2Ms } = require("./runtimeLimits");

const uploadDirectory = path.join(__dirname, "uploads");
const storageMode = config.imageStorage;

if (!["local", "r2"].includes(storageMode)) {
  throw new Error('IMAGE_STORAGE must be either "local" or "r2".');
}

let r2Client = null;

if (storageMode === "r2") {
  const missingSettings = [
    ["R2_ACCOUNT_ID", config.r2AccountId],
    ["R2_BUCKET_NAME", config.r2BucketName],
    ["R2_ACCESS_KEY_ID", config.r2AccessKeyId],
    ["R2_SECRET_ACCESS_KEY", config.r2SecretAccessKey],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missingSettings.length > 0) {
    throw new Error(`Missing R2 settings: ${missingSettings.join(", ")}`);
  }

  r2Client = new S3Client({
    region: "auto",
    maxAttempts: 1,
    endpoint: `https://${config.r2AccountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.r2AccessKeyId,
      secretAccessKey: config.r2SecretAccessKey,
    },
  });
}

async function sendR2(command, consume = (response) => response) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), r2Ms);
  try {
    const response = await r2Client.send(command, { abortSignal: controller.signal });
    return await consume(response);
  } finally {
    clearTimeout(timer);
  }
}

function detectImageType(buffer) {
  const pngSignature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(pngSignature)) {
    return { mimeType: "image/png", extension: "png" };
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }

  return null;
}

async function saveImage(file) {
  const detectedType = detectImageType(file.buffer);
  const hasGenericMimeType = file.mimetype === "application/octet-stream";

  if (
    !detectedType ||
    (!hasGenericMimeType && detectedType.mimeType !== file.mimetype)
  ) {
    throw new ApiError(
      400,
      "INVALID_IMAGE_CONTENT",
      "The uploaded file is not a valid JPEG, PNG, or WebP image."
    );
  }

  const imageKey = `${crypto.randomUUID()}.${detectedType.extension}`;

  if (storageMode === "r2") {
    await sendR2(
      new PutObjectCommand({
        Bucket: config.r2BucketName,
        Key: imageKey,
        Body: file.buffer,
        ContentType: detectedType.mimeType,
      })
    );
  } else {
    await fs.mkdir(uploadDirectory, { recursive: true });
    const filePath = path.join(uploadDirectory, imageKey);
    await fs.writeFile(filePath, file.buffer, { flag: "wx" });
  }

  return {
    imageKey,
    mimeType: detectedType.mimeType,
  };
}

async function deleteImage(imageKey) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(imageKey || "")) {
    return;
  }

  if (storageMode === "r2") {
    await sendR2(
      new DeleteObjectCommand({
        Bucket: config.r2BucketName,
        Key: imageKey,
      })
    );
  } else {
    await fs.rm(path.join(uploadDirectory, imageKey), { force: true });
  }
}

async function readImage(imageKey) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(imageKey || "")) {
    throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
  }

  let buffer;

  if (storageMode === "r2") {
    try {
      buffer = await sendR2(
        new GetObjectCommand({
          Bucket: config.r2BucketName,
          Key: imageKey,
        }),
        async (response) => Buffer.from(await response.Body.transformToByteArray())
      );
    } catch (error) {
      if (
        error.name === "NoSuchKey" ||
        error.name === "NotFound" ||
        error.$metadata?.httpStatusCode === 404
      ) {
        throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
      }

      throw error;
    }
  } else {
    try {
      buffer = await fs.readFile(path.join(uploadDirectory, imageKey));
    } catch (error) {
      if (error.code === "ENOENT") {
        throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
      }

      throw error;
    }
  }

  const detectedType = detectImageType(buffer);

  if (!detectedType) {
    throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
  }

  return { buffer, mimeType: detectedType.mimeType };
}

module.exports = { saveImage, deleteImage, readImage };
