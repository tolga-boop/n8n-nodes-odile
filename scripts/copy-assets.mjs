import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('dist/nodes/OdileDirect', { recursive: true });
copyFileSync('nodes/OdileDirect/odile.svg', 'dist/nodes/OdileDirect/odile.svg');
