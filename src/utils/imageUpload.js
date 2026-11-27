
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const MAX_DIMENSION = 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function processImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      reject(new Error("Choose a JPEG, PNG, or WebP image."));
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      reject(new Error("The image must be 2 MB or smaller."));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);

      const scale = Math.min(
        1,
        MAX_DIMENSION / image.width,
        MAX_DIMENSION / image.height
      );
      const canvas = document.createElement("canvas");

      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);

      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("The image could not be processed."));
            return;
          }

          if (blob.size > MAX_FILE_SIZE) {
            reject(new Error("The processed image is still over 2 MB."));
            return;
          }

          const reader = new FileReader();

          reader.onload = () => resolve(reader.result);
          reader.onerror = () =>
            reject(new Error("The image could not be read."));

          reader.readAsDataURL(blob);
        },
        file.type,
        file.type === "image/png" ? undefined : 0.85
      );
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("The selected file is not a readable image."));
    };

    image.src = objectUrl;
  });
}