
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { ApiError } = require("./middleware");

const uploadDirectory = path.join(__dirname, "uploads");

function detectImageType(buffer) {
  const pngSignature = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ]);

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(pngSignature)
  ) {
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

  await fs.mkdir(uploadDirectory, { recursive: true });

  const imageKey = `${crypto.randomUUID()}.${detectedType.extension}`;
  const filePath = path.join(uploadDirectory, imageKey);

  await fs.writeFile(filePath, file.buffer, { flag: "wx" });

  return {
    imageKey,
    mimeType: detectedType.mimeType,
  };
}

async function deleteImage(imageKey) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(imageKey)) {
    return;
  }

  await fs.rm(path.join(uploadDirectory, imageKey), { force: true });
}

async function readImage(imageKey) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(imageKey || "")) {
    throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
  }

  let buffer;

  try {
    buffer = await fs.readFile(path.join(uploadDirectory, imageKey));
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
    }
    throw error;
  }

  const detectedType = detectImageType(buffer);
  if (!detectedType) {
    throw new ApiError(404, "IMAGE_NOT_FOUND", "Image not found.");
  }

  return { buffer, mimeType: detectedType.mimeType };
}

module.exports = { saveImage, deleteImage, readImage };