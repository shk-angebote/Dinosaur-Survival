/** Lässt alle 3D-Lader Adressen mit Fingerabdruck benutzen. Muss vor dem ersten Laden eines Modells importiert sein (main.tsx). */
import { DefaultLoadingManager } from 'three';
import { versionedAssetUrl, type AssetVersions } from '../shared/assetVersions';

declare const __ASSET_VERSIONS__: AssetVersions | undefined;
// Beim Entwickeln leer: Dann gilt immer die Datei auf der Platte
const versions: AssetVersions = typeof __ASSET_VERSIONS__ === 'object' ? __ASSET_VERSIONS__ : {};

export const assetUrl = (url: string): string => versionedAssetUrl(url, versions);
DefaultLoadingManager.setURLModifier(assetUrl);
