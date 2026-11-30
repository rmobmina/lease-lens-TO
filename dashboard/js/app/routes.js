// Hash routes: reading the address and building the comparison link (pure, no DOM state).

// Split location.hash into its route, up to two path arguments and the query string.
export function parseHash(hash = location.hash) {
  const h = hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const [route = '', arg, arg2] = path.split('/');
  return { route, arg: arg ? decodeURIComponent(arg) : undefined, arg2: arg2 ? decodeURIComponent(arg2) : undefined, query };
}

// The comparison link for zero, one or two buildings.
export const compareHash = (a, b) => `#/compare${a ? `/${encodeURIComponent(a)}${b ? `/${encodeURIComponent(b)}` : ''}` : ''}`;
