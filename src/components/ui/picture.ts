/** A map file's base64 picture as a URL; a PNG says so, anything else is a JPEG. */
export function pictureURL(data: string): string {
  return `data:image/${data.startsWith("iVBOR") ? "png" : "jpeg"};base64,${data}`;
}
