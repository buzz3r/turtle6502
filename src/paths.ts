// The site may be served from a sub-path: "/" locally, "/turtle6502/" on
// GitHub Pages. Vite sets BASE_URL from the `base` option.
const BASE = import.meta.env.BASE_URL

/** A link to a page of the site, e.g. url('lessons') or url('?exercise=sos'). */
export const url = (path = '') => BASE + path.replace(/^\//, '')

/** The current page's path without the base and trailing slashes, e.g. "/lessons/indexed". */
export function currentRoute(): string {
  let path = location.pathname
  if (path.startsWith(BASE)) path = '/' + path.slice(BASE.length)
  return path.replace(/\/+$/, '') || '/'
}
