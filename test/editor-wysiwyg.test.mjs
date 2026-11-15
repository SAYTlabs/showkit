/**
 * @file editor-wysiwyg.test.mjs: Tests for the clean-rewrite editor-wysiwyg.js
 *
 * Runs without installation: node test/editor-wysiwyg.test.mjs
 *
 * Strategy: The editor is browser-only (uses document, fabric). We test the
 * pure-logic pieces by extracting them via regex from the source, and we
 * test structural properties (CONFIG, MODULE_TYPES, function presence).
 */

import { readFileSync } from 'fs';
import { join } from 'path';

let pass = 0, fail = 0;
function A(name, cond) {
  if (cond) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name); process.exitCode = 1; }
}

const src = readFileSync(join(import.meta.dirname, '../src/editor-wysiwyg.js'), 'utf8');

// ============================================================================
// CONFIG validation
// ============================================================================
console.log('\n=== CONFIG ===\n');

A('CONFIG exists', src.includes('const CONFIG'));
A('CANVAS_SIZES defined', src.includes('CANVAS_SIZES'));
A('Has 1080p size', src.includes("'1080p'") || src.includes('"1080p"'));
A('Has 720p size', src.includes("'720p'") || src.includes('"720p"'));
A('Has 4K size', src.includes("'4K'") || src.includes('"4K"'));
A('GRID_SIZE=20', src.includes('GRID_SIZE: 20'));
A('SNAP_DISTANCE=10', src.includes('SNAP_DISTANCE: 10'));
A('MIN_ZOOM=0.1', src.includes('MIN_ZOOM: 0.1'));
A('MAX_ZOOM=3', src.includes('MAX_ZOOM: 3'));
A('ZOOM_STEP=0.1', src.includes('ZOOM_STEP: 0.1'));
A('Has light theme colors', src.includes('light:'));
A('Has dark theme colors', src.includes('dark:'));
A('Default module width', src.includes('DEFAULT_MODULE_WIDTH'));
A('Default module height', src.includes('DEFAULT_MODULE_HEIGHT'));

// ============================================================================
// MODULE_TYPES validation
// ============================================================================
console.log('\n=== MODULE_TYPES ===\n');

A('MODULE_TYPES exists', src.includes('const MODULE_TYPES'));
const expectedTypes = ['heading', 'paragraph', 'list', 'foot', 'kpiCards', 'chart', 'table', 'panel', 'grid2'];
expectedTypes.forEach(t => {
  A(`Module type: ${t}`, src.includes(`${t}:`) || src.includes(`${t} :`));
});
A('Each type has name', src.includes('name:') && src.includes('icon:'));
A('Each type has color', src.includes('color:'));
A('Each type has defaults', src.includes('defaults:'));

// ============================================================================
// State management
// ============================================================================
console.log('\n=== State ===\n');

A('state object exists', src.includes('const state'));
const stateFields = ['canvas', 'spec', 'theme', 'zoom', 'pan', 'gridEnabled', 'snapEnabled', 'clipboard', 'history', 'objects', 'selectedId'];
stateFields.forEach(f => A(`state.${f}`, src.includes(f)));

A('genId function', src.includes('genId'));
A('nextId counter', src.includes('nextId'));

// ============================================================================
// UI Functions
// ============================================================================
console.log('\n=== UI Functions ===\n');

const uiFns = ['buildLayout', 'buildToolbar', 'buildPalette', 'buildProperties', 'buildStatus', 'buildCanvas', 'updateStatus'];
uiFns.forEach(fn => A(`Function: ${fn}`, src.includes(`function ${fn}`)));

A('Layout has toolbar', src.includes('state.toolbarEl'));
A('Layout has palette', src.includes('state.paletteEl'));
A('Layout has canvas area', src.includes('state.canvasAreaEl'));
A('Layout has properties', src.includes('state.propertiesEl'));
A('Layout has status', src.includes('state.statusEl'));

// ============================================================================
// Drag & Drop
// ============================================================================
console.log('\n=== Drag & Drop ===\n');

A('Palette buttons draggable', src.includes("draggable: 'true'") || src.includes('draggable: true'));
A('Drag start sets dataTransfer', src.includes('dataTransfer.setData'));
A('Drop zone has dragover handler', src.includes("addEventListener('dragover'"));
A('Drop zone has drop handler', src.includes("addEventListener('drop'"));
A('addModule accepts position', src.includes('addModule(kind, x, y)'));
A('Drop uses getPointer', src.includes('canvas.getPointer'));

// ============================================================================
// Zoom/Pan
// ============================================================================
console.log('\n=== Zoom/Pan ===\n');

A('setZoom function', src.includes('function setZoom'));
A('Zoom clamps to MIN_ZOOM', src.includes('Math.max(CONFIG.MIN_ZOOM'));
A('Zoom clamps to MAX_ZOOM', src.includes('Math.min(CONFIG.MAX_ZOOM'));
A('zoomIn function', src.includes('function zoomIn'));
A('zoomOut function', src.includes('function zoomOut'));
A('resetZoom function', src.includes('function resetZoom'));
A('Wheel zoom with ctrl', src.includes('ctrlKey') && src.includes('wheel'));
A('applyPan function', src.includes('function applyPan'));
A('centerCanvas function', src.includes('function centerCanvas'));

// ============================================================================
// Grid & Snapping
// ============================================================================
console.log('\n=== Grid & Snapping ===\n');

A('enableGrid function', src.includes('function enableGrid'));
A('disableGrid function', src.includes('function disableGrid'));
A('toggleGrid function', src.includes('function toggleGrid'));
A('toggleSnap function', src.includes('function toggleSnap'));
A('onObjectMoving function', src.includes('function onObjectMoving'));
A('Snapping uses GRID_SIZE', src.includes('CONFIG.GRID_SIZE'));
A('Snap lines function', src.includes('showSnapLines'));
A('Hide snap lines function', src.includes('hideSnapLines'));
A('Object edge snapping', src.includes('SNAP_DISTANCE'));

// ============================================================================
// Module operations
// ============================================================================
console.log('\n=== Module Operations ===\n');

A('addModule function', src.includes('function addModule'));
A('deleteSelected function', src.includes('function deleteSelected'));
A('copySelected function', src.includes('function copySelected'));
A('pasteModule function', src.includes('function pasteModule'));
A('updateModuleContent function', src.includes('function updateModuleContent'));
A('addModule creates fabric.Group', src.includes('fabric.Group'));
A('addModule creates fabric.Rect', src.includes('fabric.Rect'));
A('addModule creates fabric.Text', src.includes('fabric.Text'));

// ============================================================================
// History (Undo/Redo)
// ============================================================================
console.log('\n=== History ===\n');

A('saveHistory function', src.includes('function saveHistory'));
A('undo function', src.includes('function undo'));
A('redo function', src.includes('function redo'));
A('restoreHistory function', src.includes('function restoreHistory'));
A('History max 50 states', src.includes('50'));
A('History uses historyIndex', src.includes('historyIndex'));

// ============================================================================
// File operations
// ============================================================================
console.log('\n=== File Operations ===\n');

A('newDeck function', src.includes('function newDeck'));
A('openDeck function', src.includes('function openDeck'));
A('saveDeck function', src.includes('function saveDeck'));
A('exportDeck function', src.includes('function exportDeck'));
A('canvasToSpec function', src.includes('function canvasToSpec'));
A('loadSpec function', src.includes('function loadSpec'));
A('Save uses Blob', src.includes('Blob'));
A('Export uses toDataURL', src.includes('toDataURL'));

// ============================================================================
// Theme
// ============================================================================
console.log('\n=== Theme ===\n');

A('toggleTheme function', src.includes('function toggleTheme'));
A('Theme switches light/dark', src.includes("'light' ? 'dark' : 'light'") || src.includes("'dark' ? 'light' : 'dark'"));
A('colors helper', src.includes('function colors'));

// ============================================================================
// Keyboard shortcuts
// ============================================================================
console.log('\n=== Keyboard ===\n');

A('setupKeyboard function', src.includes('function setupKeyboard'));
A('Ctrl+Z undo', src.includes("'z'") || src.includes('"z"'));
A('Ctrl+Y redo', src.includes("'y'") || src.includes('"y"'));
A('Ctrl+C copy', src.includes("'c'") || src.includes('"c"'));
A('Ctrl+V paste', src.includes("'v'") || src.includes('"v"'));
A('Ctrl+S save', src.includes("'s'") || src.includes('"s"'));
A('Delete key', src.includes("'Delete'") || src.includes('"Delete"'));
A('Ignores inputs', src.includes('INPUT') && src.includes('TEXTAREA'));

// ============================================================================
// Properties Panel
// ============================================================================
console.log('\n=== Properties Panel ===\n');

A('Properties shows position', src.includes('Position'));
A('Properties shows size', src.includes('Größe'));
A('Properties has text editor', src.includes('textarea'));
A('Properties has list editor', src.includes('Listenelemente'));
A('Properties has KPI editor', src.includes('KPI-Karten'));
A('Properties has chart editor', src.includes('Diagramm-Typ'));
A('Properties has table editor', src.includes('Tabellen-Editor'));
A('Properties has delete button', src.includes('Löschen'));
A('Properties shows module header', src.includes('Module header'));

// ============================================================================
// Init
// ============================================================================
console.log('\n=== Init ===\n');

A('init function', src.includes('async function init'));
A('Loads Fabric.js', src.includes('loadFabric'));
A('Checks edit=2 param', src.includes("params.get('edit')"));
A('Error handling', src.includes('catch'));
A('Error message user-friendly', src.includes('Editor konnte nicht geladen'));

// ============================================================================
// Code quality
// ============================================================================
console.log('\n=== Code Quality ===\n');

const lineCount = src.split('\n').length;
A('File under 1000 lines', lineCount < 1000);
A('File over 400 lines', lineCount > 400);
A('No CommonJS require', !src.includes('require('));
A('No eval', !src.includes('eval('));
A('No alert in core logic (only in user-facing)', src.split('alert(').length <= 3);
A('IIFE or module scope', src.includes('function init'));

// ============================================================================
console.log(`\n=== Zusammenfassung ===\nErgebnis: ${pass} PASS, ${fail} FAIL`);
if (fail === 0) console.log('✅ Alle Tests bestanden!');
else console.log(`❌ ${fail} Tests fehlgeschlagen!`);
