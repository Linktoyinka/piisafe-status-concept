/**
 * Incident page URL. The public site uses no base; the console's sandbox
 * preview renders the same pages under /console/preview.
 */
export function incidentHref(id: string, base = ""): string {
  return `${base}/incidents/${id}`;
}
