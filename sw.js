const prefix = 'nearpin-' + self.registration.scope + '-',
  version = prefix + '26'
const files = [
  './',
  'index.html',
  'style.css',
  'game.js',
  'prizes.js',
  'ball.js',
  'year.js',
  'course.js',
  'festival.js',
  'ball.webp',
  'tee.webp',
  'standard-thumb.webp',
  'year-thumb.webp',
  'admin.js',
  'ui.js',
  'odds.js',
  'engine.js',
  'app.webmanifest',
  'icon.png',
  'small.png',
  'turf.webp',
  ...[
    'standard',
    'christmas',
    'december',
    'newyear',
    'sakura',
    'summer',
    'autumn',
    'halloween',
    'fireworks',
    'garden',
    'fuji',
  ].flatMap((name) => [name + '-wide.webp', name + '-tall.webp']),
]
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) =>
        c.addAll(files.map((f) => new Request(f, { cache: 'reload' }))),
      ),
  )
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith(prefix) && n !== version)
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  )
self.onfetch = (e) => {
  if (
    e.request.method !== 'GET' ||
    !e.request.url.startsWith(self.registration.scope)
  )
    return
  e.respondWith(
    caches
      .open(version)
      .then(
        async (c) =>
          (await c.match(e.request, { ignoreSearch: true })) ||
          fetch(e.request),
      ),
  )
}
