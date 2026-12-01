export function joinBase(base: string, relative: string): string {
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}${relative.replace(/^\//, "")}`;
}

export function stripBase(base: string, pathname: string): string {
  const prefix = base.endsWith("/") ? base.slice(0, -1) : base;
  if (!prefix) return pathname || "/";
  if (pathname === prefix) return "/";
  if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length) || "/";
  return pathname;
}
