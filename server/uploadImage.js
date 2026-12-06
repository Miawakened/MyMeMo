
const multer = require("multer");
const { ApiError } = require("./middleware");

const allowedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/octet-stream"
]);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 0,
    parts: 1,
  },
  fileFilter: (req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      return callback(
        new ApiError(
          400,
          "INVALID_IMAGE_TYPE",
          "Choose a JPEG, PNG, or WebP image."
        )
      );
    }

    callback(null, true);
  },
});

function receiveSingleImage(req, res, next) {
  imageUpload.single("image")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const message =
        error.code === "LIMIT_FILE_SIZE"
          ? "The image must be 2 MB or smaller."
          : "Upload one image at a time.";

      return next(new ApiError(400, "INVALID_IMAGE_UPLOAD", message));
    }

    if (error) {
      return next(error);
    }

    if (!req.file) {
      return next(
        new ApiError(400, "IMAGE_REQUIRED", "Choose an image to upload.")
      );
    }

    next();
  });
}

module.exports = receiveSingleImage;