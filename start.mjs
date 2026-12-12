// Produktivstart (`npm start`). Läuft über tsx, weil der Server TypeScript ist und Dateien ohne Endung einbindet.
// NODE_ENV wird hier gesetzt statt im npm-Skript, weil `NODE_ENV=production ...` unter Windows nicht funktioniert.
process.env.NODE_ENV = 'production';
await import('./server.ts');
