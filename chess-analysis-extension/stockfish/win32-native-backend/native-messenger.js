/**
 * Native Messaging Manifest for Stockfish Integration
 * This file defines the manifest for native messaging communication with Stockfish 19
 */

// Native Messaging Manifest
const manifest = require('./native-messenger.json');

// Write manifest to file
const fs = require('fs');
const path = require('path');

const manifestPath = path.join(__dirname, '..', '..', '..', 'native-runtime', 'native-messenger.json');
fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

console.log('Stockfish Native Messaging Manifest created successfully');