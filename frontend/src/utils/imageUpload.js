/**
 * Compress an uploaded image file in the browser and return it as a
 * base64 data URI, ready to store inside the MongoDB document.
 *
 * Longest edge is resized to `maxEdge` px and re-encoded as JPEG
 * (PNG stays PNG only if small enough after resize), keeping typical
 * product photos around 30–80KB — comfortably inside the 1mb body limit.
 *
 * Throws an Error with a friendly message if the file is not an image.
 */
const MAX_EDGE = 900;
const MAX_BYTES = 450 * 1024; // ~450KB safety net after compression

export const compressImage = (file) =>
  new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith("image/")) {
      return reject(new Error("Please choose an image file (PNG, JPG, WebP...)."));
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file. Try another one."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file does not look like a valid image."));
      img.onload = () => {
        // Resize: longest edge -> MAX_EDGE
        const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff"; // flatten PNG transparency onto white
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.82;
        let dataUri = canvas.toDataURL("image/jpeg", quality);

        // Step down quality until we fit the budget
        while (dataUri.length > MAX_BYTES && quality > 0.4) {
          quality -= 0.12;
          dataUri = canvas.toDataURL("image/jpeg", quality);
        }

        if (dataUri.length > MAX_BYTES) {
          return reject(new Error("Image is too large even after compression. Try a smaller one."));
        }

        resolve(dataUri);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
