/**
 * 3D-Modelle dauerhaft auf dem Gerät behalten: Die Adresse trägt einen Fingerabdruck des Inhalts (`?v=…`).
 * Gleicher Inhalt = gleiche Adresse = kein neuer Download, auch nach einem Update. Siehe docs/handy-leistung.md.
 */
export type AssetVersions = Record<string, string>;

/** Hängt den Fingerabdruck an. Unbekannte Adressen (auch blob: und data:) bleiben, wie sie sind. */
export function versionedAssetUrl(url: string, versions: AssetVersions): string {
  if (/^(blob|data):/.test(url)) return url;
  const bare = url.split(/[?#]/)[0];
  const at = bare.startsWith('assets/') ? 0 : bare.indexOf('/assets/') + 1;
  const version = versions[bare.slice(at)];
  return version ? `${bare}?v=${version}` : url;
}

/**
 * Kopfzeile Cache-Control für eine Datei aus dist/, null = Voreinstellung (jedes Mal nachfragen).
 * Der Fingerabdruck muss stimmen: Sonst würde ein noch offenes altes Spiel die neue Datei unter der alten Adresse behalten.
 */
export function assetCacheControl(file: string, version: unknown, versions: AssetVersions): string | null {
  const bundled = /^assets\/[^/]+-[\w-]{8}\.\w+$/.test(file); // Vite schreibt den Fingerabdruck in den Namen
  return bundled || (Boolean(version) && versions[file] === version) ? 'public, max-age=31536000, immutable' : null;
}
