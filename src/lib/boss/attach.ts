import type { SentFile } from "./brain-input";

export type Attached = SentFile & { thumb?: string };
export const ATTACH_TYPES = "image/*,application/pdf,.txt,.md,.csv,.json,.html,.css,.js,.ts";

const asUrl = (f: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(String(r.result));
    r.onerror = () => fail(new Error("That file couldn't be read."));
    r.readAsDataURL(f);
  });

function shrink(img: ImageBitmap, most: number, quality: number) {
  const k = Math.min(1, most / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const pen = c.getContext("2d");
  if (pen) {
    // JPEG has no transparency; white keeps logos and screenshots readable.
    pen.fillStyle = "white";
    pen.fillRect(0, 0, c.width, c.height);
    pen.drawImage(img, 0, 0, c.width, c.height);
  }
  return c.toDataURL("image/jpeg", quality);
}

/** Makes a photo or file small enough to send, or says plainly why it can't be. */
export async function prepare(file: File): Promise<Attached> {
  if (file.type.startsWith("image/")) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new Error(`${file.name} isn't a photo I can open.`);
    return {
      name: file.name,
      kind: "image",
      data: shrink(img, 1500, 0.85),
      thumb: shrink(img, 160, 0.7),
    };
  }
  if (file.type === "application/pdf") {
    if (file.size > 4_500_000) throw new Error(`${file.name} is too big. Use a PDF under 4.5 MB.`);
    return { name: file.name, kind: "pdf", data: await asUrl(file) };
  }
  if (file.size > 200_000)
    throw new Error(`${file.name} is too long to read. Keep it under 200 KB.`);
  const text = await file.text();
  if (text.includes("\u0000"))
    throw new Error(`I can't read ${file.name}. Use a photo, PDF or text.`);
  return { name: file.name, kind: "text", data: text };
}
