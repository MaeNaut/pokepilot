declare const __CHAMPIONS_REVISION__: string;
export const catalogRevision = typeof __CHAMPIONS_REVISION__ === "string" ? __CHAMPIONS_REVISION__ : "";
export function catalogUrl(path: string) {
  return catalogRevision ? path + "?v=" + catalogRevision : path;
}
