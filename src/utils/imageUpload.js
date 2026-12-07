const MAX_ORIGINAL_FILE_SIZE = 20 * 1024 * 1024;
const MAX_PROCESSED_FILE_SIZE = 2 * 1024 * 1024;
const MAX_DIMENSION = 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("The selected file is not a readable image."));
    };

    image.src = objectUrl;
  });
}

function createBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}

function readPreview(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("The image could not be read."));
      }
    };

    reader.onerror = () => {
      reject(new Error("The image could not be read."));
    };

    reader.readAsDataURL(file);
  });
}

export async function processImageFile(file) {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }

  if (file.size > MAX_ORIGINAL_FILE_SIZE) {
    throw new Error("Choose an image that is 20 MB or smaller.");
  }

  const image = await loadImage(file);
  let scale = Math.min(
    1,
    MAX_DIMENSION / image.width,
    MAX_DIMENSION / image.height
  );
  let processedBlob = null;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("The image could not be processed.");
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const qualities =
      file.type === "image/png"
        ? [undefined]
        : [0.85, 0.75, 0.65, 0.55, 0.45];

    for (const quality of qualities) {
      const blob = await createBlob(canvas, file.type, quality);

      if (!blob) {
        throw new Error("The image could not be processed.");
      }

      if (blob.size <= MAX_PROCESSED_FILE_SIZE) {
        processedBlob = blob;
        break;
      }
    }

    if (processedBlob) {
      break;
    }

    scale *= 0.8;
  }

  if (!processedBlob) {
    throw new Error("The image could not be reduced to 2 MB or smaller.");
  }

  const processedFile = new File([processedBlob], file.name, {
    type: processedBlob.type || file.type,
    lastModified: Date.now(),
  });

  const preview = await readPreview(processedFile);

  return {
    file: processedFile,
    preview,
  };
}