/*
 * Sent with every answer: by the Worker for what it answers itself, and by public/_headers, which must say the same, for the plain files.
 * Nobody may show the site inside another page, and a page may load and run only the site's own files. Scripts and styles written into
 * the page are allowed, because the pages are built with them; 'wasm-unsafe-eval' is for the unpacking of the 3D models.
 */
export const SAFE: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Strict-Transport-Security": "max-age=15552000",
};
