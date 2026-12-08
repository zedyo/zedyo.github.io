/*
 * Umzugsseite der alten Adresse (zedyo.github.io/quest-vault-reborn/).
 * Liest nur die erlaubten localStorage-Schlüssel, zeigt was gefunden wurde und
 * erzeugt auf Knopfdruck eine Sicherungsdatei im gemeinsamen Format.
 * Keine Netzwerkzugriffe, keine Weiterleitung, kein Service Worker.
 *
 * Die reinen Teile (sammleEintraege, zaehle, fundText, baueSicherung, dateiName,
 * ohneUmzugParameter) stehen als benannte Funktionen auf oberster Ebene, damit ein
 * Test die Datei in node:vm laden kann. Das DOM verdrahtet allein start().
 */
'use strict';

var FESTE_SCHLUESSEL = ['quest-vault-reborn', 'qvr-sessions', 'qvr-theme', 'qvr-builder-draft'];
var ENTWURF_PRAEFIX = 'qvr-scenario-draft:';
var ALTE_HERKUNFT = 'https://zedyo.github.io';

function erlaubt(schluessel) {
  if (typeof schluessel !== 'string') return false;
  if (schluessel.indexOf('@preview:') !== -1) return false;
  return FESTE_SCHLUESSEL.indexOf(schluessel) !== -1 || schluessel.indexOf(ENTWURF_PRAEFIX) === 0;
}

// Sammelt die erlaubten Einträge aus einem Storage-ähnlichen Objekt
// (length, key(i), getItem(s)). Liefert null, wenn der Speicher fehlt oder gesperrt ist.
function sammleEintraege(storage) {
  if (!storage) return null;
  try {
    var eintraege = {};
    var schluesselListe = [];
    for (var i = 0; i < storage.length; i++) {
      schluesselListe.push(storage.key(i));
    }
    schluesselListe.forEach(function (schluessel) {
      if (!erlaubt(schluessel)) return;
      var wert = storage.getItem(schluessel);
      if (typeof wert === 'string') eintraege[schluessel] = wert;
    });
    return eintraege;
  } catch (e) {
    return null;
  }
}

// Anzahl verschiedener Texte in einer Liste (die App zählt Erweiterungen ohne Doppelte).
function eindeutigeLaenge(roh, feld) {
  try {
    var daten = JSON.parse(roh);
    var liste = daten && daten.state && daten.state[feld];
    if (!Array.isArray(liste)) return 0;
    var gesehen = {};
    var anzahl = 0;
    liste.forEach(function (eintrag) {
      if (typeof eintrag === 'string' && !Object.prototype.hasOwnProperty.call(gesehen, eintrag)) {
        gesehen[eintrag] = true;
        anzahl += 1;
      }
    });
    return anzahl;
  } catch (e) {
    return 0;
  }
}

function listenLaenge(roh, feld) {
  try {
    var daten = JSON.parse(roh);
    var liste = daten && daten.state && daten.state[feld];
    return Array.isArray(liste) ? liste.length : 0;
  } catch (e) {
    return 0;
  }
}

// Wie die neue App: ein Kartenbauer-Entwurf zählt nur mit Feldern oder Markern.
// Die Datei bekommt den Eintrag trotzdem, nur die Anzeige richtet sich danach.
function kartenEntwurfGefuellt(roh) {
  if (typeof roh !== 'string') return false;
  try {
    var entwurf = JSON.parse(roh);
    if (!entwurf || typeof entwurf !== 'object') return false;
    var felder = Array.isArray(entwurf.tiles) ? entwurf.tiles.length : 0;
    var marker = Array.isArray(entwurf.overlays) ? entwurf.overlays.length : 0;
    return felder > 0 || marker > 0;
  } catch (e) {
    return false;
  }
}

function zaehle(eintraege) {
  var spiel = eintraege['quest-vault-reborn'];
  var entwuerfe = Object.keys(eintraege).filter(function (s) {
    return s.indexOf(ENTWURF_PRAEFIX) === 0;
  }).length;
  return {
    quests: spiel ? listenLaenge(spiel, 'quests') : 0,
    kampagnen: eintraege['qvr-sessions'] ? listenLaenge(eintraege['qvr-sessions'], 'sessions') : 0,
    erweiterungen: spiel ? eindeutigeLaenge(spiel, 'ownedExpansionIds') : 0,
    kartenEntwurf: kartenEntwurfGefuellt(eintraege['qvr-builder-draft']),
    szenarioEntwuerfe: entwuerfe,
    theme: Object.prototype.hasOwnProperty.call(eintraege, 'qvr-theme'),
    gesamt: Object.keys(eintraege).length
  };
}

function mehrzahl(n, eins, viele) {
  return n + ' ' + (n === 1 ? eins : viele);
}

function fundText(z) {
  var teile = [];
  if (z.quests > 0) teile.push(mehrzahl(z.quests, 'Quest', 'Quests'));
  if (z.kampagnen > 0) teile.push(mehrzahl(z.kampagnen, 'Kampagne', 'Kampagnen'));
  if (z.erweiterungen > 0) teile.push(mehrzahl(z.erweiterungen, 'Erweiterung', 'Erweiterungen'));
  if (z.kartenEntwurf) teile.push('Kartenbauer-Entwurf');
  if (z.szenarioEntwuerfe > 0) teile.push(mehrzahl(z.szenarioEntwuerfe, 'Szenario-Entwurf', 'Szenario-Entwürfe'));
  if (z.theme) teile.push('Farbthema');
  if (teile.length === 0) teile.push('gespeicherte Einstellungen');
  return 'Auf diesem Gerät gefunden: ' + teile.join(', ') + '.';
}

function zweistellig(n) {
  var s = String(n);
  return s.length < 2 ? '0' + s : s;
}

// Dateiname mit dem lokalen Datum von jetzt.
function dateiName(jetzt) {
  return 'quest-vault-sicherung-' + jetzt.getFullYear() + '-' + zweistellig(jetzt.getMonth() + 1)
    + '-' + zweistellig(jetzt.getDate()) + '.json';
}

// Baut das Sicherungsobjekt im gemeinsamen Format. herkunft ist location.origin.
function baueSicherung(eintraege, jetzt, herkunft) {
  return {
    format: 'quest-vault-reborn-sicherung',
    version: 1,
    erstellt: jetzt.toISOString(),
    quelle: (typeof herkunft === 'string' && herkunft ? herkunft : ALTE_HERKUNFT) + '/quest-vault-reborn/',
    eintraege: eintraege
  };
}

// Liefert die Adresse ohne den Parameter "umzug" (Pfad, Suche, Anker) oder null,
// wenn er nicht vorkommt.
function ohneUmzugParameter(href) {
  try {
    var url = new URL(href);
    if (!url.searchParams.has('umzug')) return null;
    url.searchParams.delete('umzug');
    return url.pathname + url.search + url.hash;
  } catch (e) {
    return null;
  }
}

function lokalerSpeicher() {
  try {
    return window.localStorage;
  } catch (e) {
    return null;
  }
}

function sicherungHerunterladen(statusFeld) {
  var eintraege = sammleEintraege(lokalerSpeicher());
  if (!eintraege) {
    statusFeld.textContent = 'Der Browser erlaubt gerade keinen Zugriff auf die gespeicherten Daten.';
    return;
  }
  try {
    var jetzt = new Date();
    var sicherung = baueSicherung(eintraege, jetzt, location.origin);
    var blob = new Blob([JSON.stringify(sicherung, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = dateiName(jetzt);
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    statusFeld.textContent = 'Die Sicherung wurde erstellt. Spiel sie jetzt unter der neuen Adresse ein.';
  } catch (e) {
    statusFeld.textContent = 'Die Sicherung konnte nicht erstellt werden. Versuch es bitte noch einmal.';
  }
}

function start() {
  var knopf = document.getElementById('sicherung-knopf');
  if (!knopf) return;
  var fund = document.getElementById('fund');
  var schritt = document.getElementById('schritt-sicherung');
  var status = document.getElementById('sicherung-status');
  var wechselTitel = document.getElementById('schritt-wechsel-titel');
  if (!fund || !schritt || !status || !wechselTitel) return;

  // Der Kill-Switch hängt "umzug" an, damit kein HTML aus dem HTTP-Cache kommt.
  // Ohne Neuladen aus der Adresse entfernen.
  var aufgeraeumt = ohneUmzugParameter(location.href);
  if (aufgeraeumt !== null) {
    try {
      history.replaceState(history.state, '', aufgeraeumt);
    } catch (e) {
      /* Adresse bleibt stehen, die Seite funktioniert trotzdem */
    }
  }

  var eintraege = sammleEintraege(lokalerSpeicher());
  fund.hidden = false;

  if (eintraege === null) {
    fund.textContent = 'Dein Browser erlaubt dieser Seite keinen Zugriff auf gespeicherte Daten. '
      + 'Schalte privates Surfen ab oder erlaube Website-Daten. Lade die Seite danach neu.';
    return;
  }

  var z = zaehle(eintraege);
  if (z.gesamt === 0) {
    fund.textContent = 'Auf diesem Gerät ist nichts gespeichert. Du kannst direkt wechseln.';
    return;
  }

  fund.textContent = fundText(z);
  wechselTitel.textContent = 'Schritt 2';
  schritt.hidden = false;
  knopf.disabled = false;
  knopf.addEventListener('click', function () {
    sicherungHerunterladen(status);
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
}
