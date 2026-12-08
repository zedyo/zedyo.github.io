/*
 * Ablösung des alten Service Workers von Quest Vault Reborn.
 *
 * Diese Datei liegt NUR auf der alten Adresse (zedyo.github.io/quest-vault-reborn/sw.js).
 * Installierte PWAs fragen beim Start ihren Service Worker neu ab, bekommen diese Datei
 * statt des alten Workbox-Workers und räumen damit auf:
 *   1. alte App-Caches löschen. Auf zedyo.github.io teilen sich alle Project Sites eine
 *      Origin, deshalb nur: Workbox-Caches mit /quest-vault-reborn/ im Namen und den Cache
 *      game-assets nur dann, wenn mindestens ein Eintrag von raw.githubusercontent.com
 *      stammt (das waren die Spielbilder der alten App). Alle anderen Caches bleiben.
 *   2. offene Fenster übernehmen (clients.claim), auch solche, die der alte Worker nicht
 *      kontrolliert hat, sonst ließe sich ihre Adresse nicht wechseln,
 *   3. sich selbst abmelden,
 *   4. jedes Fenster im eigenen Scope neu laden, mit dem zusätzlichen Parameter umzug=1.
 *      Die geänderte Adresse umgeht eine noch frische alte index.html im HTTP-Cache
 *      (GitHub Pages liefert HTML mit max-age=600). Vorhandene Parameter und Anker
 *      bleiben, die Umzugsseite entfernt den Parameter wieder. Trägt die Adresse schon
 *      einen umzug-Parameter, wird nicht noch einmal navigiert (keine Schleife).
 * Jeder Schritt fängt seine Fehler ab, der Worker wirft nie.
 * Es gibt bewusst keinen fetch-Handler: jede Anfrage geht direkt ans Netz.
 */
'use strict';

var BILDER_HERKUNFT = 'https://raw.githubusercontent.com/';

self.addEventListener('install', function () {
  self.skipWaiting();
});

// true, wenn mindestens ein Eintrag im Cache von raw.githubusercontent.com stammt.
function stammtVonAlterApp(name) {
  return caches.open(name)
    .then(function (cache) { return cache.keys(); })
    .then(function (anfragen) {
      return anfragen.some(function (anfrage) {
        return typeof anfrage.url === 'string' && anfrage.url.indexOf(BILDER_HERKUNFT) === 0;
      });
    })
    .catch(function () { return false; });
}

function cacheLoeschen(name) {
  return caches.delete(name).catch(function () { return false; });
}

function alteCachesLoeschen() {
  return caches.keys().then(function (namen) {
    return Promise.all(namen.map(function (name) {
      if (name.indexOf('/quest-vault-reborn/') !== -1) {
        return cacheLoeschen(name);
      }
      if (name === 'game-assets') {
        return stammtVonAlterApp(name).then(function (alt) {
          return alt ? cacheLoeschen(name) : false;
        });
      }
      return false;
    }));
  });
}

function fensterUebernehmen() {
  return self.clients.claim();
}

// Neue Adresse mit umzug=1 oder null, wenn das Fenster nicht navigiert werden soll
// (außerhalb des eigenen Scopes, schon mit umzug-Parameter, unlesbare Adresse).
function umzugAdresse(href, scope) {
  try {
    if (typeof href !== 'string' || href.indexOf(scope) !== 0) return null;
    var url = new URL(href);
    if (url.searchParams.has('umzug')) return null;
    // Anhängen statt searchParams.set, damit die vorhandene Suche unverändert bleibt.
    url.search = url.search ? url.search + '&umzug=1' : '?umzug=1';
    return url.href;
  } catch (e) {
    return null;
  }
}

function fensterNeuLaden() {
  var scope = self.registration.scope;
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (fenster) {
    return Promise.all(fenster.map(function (client) {
      var ziel = umzugAdresse(client.url, scope);
      if (!ziel) return null;
      try {
        return Promise.resolve(client.navigate(ziel)).catch(function () { return null; });
      } catch (e) {
        return null;
      }
    }));
  });
}

self.addEventListener('activate', function (event) {
  // Die Kette beginnt mit Promise.resolve(), damit auch ein synchroner Fehler in
  // alteCachesLoeschen (etwa caches.keys wirft) nur diesen Schritt überspringt.
  event.waitUntil(
    Promise.resolve()
      .then(alteCachesLoeschen)
      .catch(function () { return null; })
      .then(fensterUebernehmen)
      .catch(function () { return null; })
      .then(function () {
        return self.registration.unregister().catch(function () { return false; });
      })
      .catch(function () { return false; })
      .then(fensterNeuLaden)
      .catch(function () { return null; })
  );
});
