/**
 * @file ui-components.test.mjs: Tests für UI-Komponenten
 * Läuft ohne Installation: node test/ui-components.test.mjs
 * 
 * Getestete Komponenten:
 * - Alle UI-Komponenten Dateien existieren
 * - Alle Module haben die richtige Struktur
 */

import './mock.js';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

let passCount = 0, failCount = 0;

function A(name, cond) {
  if (cond) { passCount++; console.log('PASS  ' + name); }
  else { failCount++; console.log('FAIL  ' + name); process.exitCode = 1; }
}

// ============================================================================
// Test File Existence
// ============================================================================

console.log('\n=== UI Components File Existence Tests ===\n');

// Test that all component files exist
const components = [
  'notification',
  'palette', 
  'properties',
  'toolbar',
  'status-bar',
  'context-menu',
  'modal'
];

components.forEach(component => {
  const filePath = join(__dirname, '../src/editor/components', `${component}.js`);
  A(`File exists: src/editor/components/${component}.js`, existsSync(filePath));
});

// Test UI manager
A('File exists: src/editor/ui/ui-manager.js', 
  existsSync(join(__dirname, '../src/editor/ui/ui-manager.js')));

// Test editor
A('File exists: src/editor/editor.js', 
  existsSync(join(__dirname, '../src/editor/editor.js')));

// Test core modules
const coreModules = [
  'canvas',
  'state',
  'spec',
  'modules',
  'history',
  'keyboard',
  'clipboard',
  'selection'
];

coreModules.forEach(module => {
  const filePath = join(__dirname, '../src/editor/core', `${module}.js`);
  A(`File exists: src/editor/core/${module}.js`, existsSync(filePath));
});

// Test utils
const utils = [
  'snapping',
  'zoom',
  'dragdrop',
  'helpers'
];

utils.forEach(util => {
  const filePath = join(__dirname, '../src/editor/utils', `${util}.js`);
  A(`File exists: src/editor/utils/${util}.js`, existsSync(filePath));
});

// Test tools
const tools = [
  'align',
  'arrange',
  'export',
  'import'
];

tools.forEach(tool => {
  const filePath = join(__dirname, '../src/editor/tools', `${tool}.js`);
  A(`File exists: src/editor/tools/${tool}.js`, existsSync(filePath));
});

// ============================================================================
// Test File Content - Basic Structure
// ============================================================================

console.log('\n=== UI Components Basic Structure Tests ===\n');

// Test Notification component
const notificationContent = readFileSync(
  join(__dirname, '../src/editor/components/notification.js'), 'utf8'
);
A('Notification: has NOTIFICATION_CONFIG', notificationContent.includes('NOTIFICATION_CONFIG'));
A('Notification: has module.exports', notificationContent.includes('module.exports'));

// Test Palette component
const paletteContent = readFileSync(
  join(__dirname, '../src/editor/components/palette.js'), 'utf8'
);
A('Palette: has PALETTE_CONFIG', paletteContent.includes('PALETTE_CONFIG'));
A('Palette: has module.exports', paletteContent.includes('module.exports'));

// Test Properties component
const propertiesContent = readFileSync(
  join(__dirname, '../src/editor/components/properties.js'), 'utf8'
);
A('Properties: has PROPERTIES_CONFIG', propertiesContent.includes('PROPERTIES_CONFIG'));
A('Properties: has module.exports', propertiesContent.includes('module.exports'));

// Test Toolbar component
const toolbarContent = readFileSync(
  join(__dirname, '../src/editor/components/toolbar.js'), 'utf8'
);
A('Toolbar: has TOOLBAR_CONFIG', toolbarContent.includes('TOOLBAR_CONFIG'));
A('Toolbar: has module.exports', toolbarContent.includes('module.exports'));

// Test Status Bar component
const statusBarContent = readFileSync(
  join(__dirname, '../src/editor/components/status-bar.js'), 'utf8'
);
A('Status Bar: has STATUS_BAR_CONFIG', statusBarContent.includes('STATUS_BAR_CONFIG'));
A('Status Bar: has module.exports', statusBarContent.includes('module.exports'));

// Test Context Menu component
const contextMenuContent = readFileSync(
  join(__dirname, '../src/editor/components/context-menu.js'), 'utf8'
);
A('Context Menu: has CONTEXT_MENU_CONFIG', contextMenuContent.includes('CONTEXT_MENU_CONFIG'));
A('Context Menu: has module.exports', contextMenuContent.includes('module.exports'));

// Test Modal component
const modalContent = readFileSync(
  join(__dirname, '../src/editor/components/modal.js'), 'utf8'
);
A('Modal: has MODAL_CONFIG', modalContent.includes('MODAL_CONFIG'));
A('Modal: has module.exports', modalContent.includes('module.exports'));

// ============================================================================
// Test UI Manager Structure
// ============================================================================

console.log('\n=== UI Manager Structure Tests ===\n');

const uiManagerContent = readFileSync(
  join(__dirname, '../src/editor/ui/ui-manager.js'), 'utf8'
);

A('UI Manager: has UI_CONFIG', uiManagerContent.includes('UI_CONFIG'));
A('UI Manager: has module.exports', uiManagerContent.includes('module.exports'));

// Check that all components are initialized
A('UI Manager: initializes palette', uiManagerContent.includes('palette'));
A('UI Manager: initializes properties', uiManagerContent.includes('properties'));
A('UI Manager: initializes toolbar', uiManagerContent.includes('toolbar'));
A('UI Manager: initializes statusBar', uiManagerContent.includes('statusBar'));
A('UI Manager: initializes contextMenu', uiManagerContent.includes('contextMenu'));
A('UI Manager: initializes modal', uiManagerContent.includes('modal'));
A('UI Manager: initializes notification', uiManagerContent.includes('notification'));

// ============================================================================
// Test Editor Structure
// ============================================================================

console.log('\n=== Editor Structure Tests ===\n');

const editorContent = readFileSync(
  join(__dirname, '../src/editor/editor.js'), 'utf8'
);

A('Editor: has EDITOR_CONFIG', editorContent.includes('EDITOR_CONFIG'));
A('Editor: has module.exports', editorContent.includes('module.exports'));

// Check that editor initializes all modules
A('Editor: initializes core modules', editorContent.includes('initCoreModules'));
A('Editor: initializes UI modules', editorContent.includes('initUIModules'));
A('Editor: initializes tools', editorContent.includes('initTools'));
A('Editor: initializes utils', editorContent.includes('initUtils'));

// ============================================================================
// Test Core Modules Structure
// ============================================================================

console.log('\n=== Core Modules Structure Tests ===\n');

// Test Canvas module
const canvasContent = readFileSync(
  join(__dirname, '../src/editor/core/canvas.js'), 'utf8'
);
A('Canvas: has CANVAS_CONFIG', canvasContent.includes('CANVAS_CONFIG'));
A('Canvas: has module.exports', canvasContent.includes('module.exports'));

// Test State module
const stateContent = readFileSync(
  join(__dirname, '../src/editor/core/state.js'), 'utf8'
);
A('State: has STATE_CONFIG', stateContent.includes('STATE_CONFIG'));
A('State: has module.exports', stateContent.includes('module.exports'));

// Test SPEC module
const specContent = readFileSync(
  join(__dirname, '../src/editor/core/spec.js'), 'utf8'
);
A('SPEC: has SPEC_CONFIG', specContent.includes('SPEC_CONFIG'));
A('SPEC: has module.exports', specContent.includes('module.exports'));

// Test Modules module
const modulesContent = readFileSync(
  join(__dirname, '../src/editor/core/modules.js'), 'utf8'
);
A('Modules: has MODULE_CONFIG', modulesContent.includes('MODULE_CONFIG'));
A('Modules: has module.exports', modulesContent.includes('module.exports'));

// ============================================================================
// Test Utils Structure
// ============================================================================

console.log('\n=== Utils Structure Tests ===\n');

// Test Snapping
const snappingContent = readFileSync(
  join(__dirname, '../src/editor/utils/snapping.js'), 'utf8'
);
A('Snapping: has SNAPPING_CONFIG', snappingContent.includes('SNAPPING_CONFIG'));
A('Snapping: has module.exports', snappingContent.includes('module.exports'));

// Test Zoom
const zoomContent = readFileSync(
  join(__dirname, '../src/editor/utils/zoom.js'), 'utf8'
);
A('Zoom: has ZOOM_CONFIG', zoomContent.includes('ZOOM_CONFIG'));
A('Zoom: has module.exports', zoomContent.includes('module.exports'));

// Test DragDrop
const dragdropContent = readFileSync(
  join(__dirname, '../src/editor/utils/dragdrop.js'), 'utf8'
);
A('DragDrop: has DRAGDROP_CONFIG', dragdropContent.includes('DRAGDROP_CONFIG'));
A('DragDrop: has module.exports', dragdropContent.includes('module.exports'));

// Test Helpers
const helpersContent = readFileSync(
  join(__dirname, '../src/editor/utils/helpers.js'), 'utf8'
);
A('Helpers: has module.exports', helpersContent.includes('module.exports'));

// ============================================================================
// Test Tools Structure
// ============================================================================

console.log('\n=== Tools Structure Tests ===\n');

// Test Align
const alignContent = readFileSync(
  join(__dirname, '../src/editor/tools/align.js'), 'utf8'
);
A('Align: has ALIGN_CONFIG', alignContent.includes('ALIGN_CONFIG'));
A('Align: has module.exports', alignContent.includes('module.exports'));

// Test Arrange
const arrangeContent = readFileSync(
  join(__dirname, '../src/editor/tools/arrange.js'), 'utf8'
);
A('Arrange: has ARRANGE_CONFIG', arrangeContent.includes('ARRANGE_CONFIG'));
A('Arrange: has module.exports', arrangeContent.includes('module.exports'));

// Test Export
const exportContent = readFileSync(
  join(__dirname, '../src/editor/tools/export.js'), 'utf8'
);
A('Export: has EXPORT_CONFIG', exportContent.includes('EXPORT_CONFIG'));
A('Export: has module.exports', exportContent.includes('module.exports'));

// Test Import
const importContent = readFileSync(
  join(__dirname, '../src/editor/tools/import.js'), 'utf8'
);
A('Import: has IMPORT_CONFIG', importContent.includes('IMPORT_CONFIG'));
A('Import: has module.exports', importContent.includes('module.exports'));

// ============================================================================
// Test Entry Point
// ============================================================================

console.log('\n=== Entry Point Tests ===\n');

const editorWysiwygContent = readFileSync(
  join(__dirname, '../src/editor-wysiwyg.js'), 'utf8'
);

A('Entry point: has Fabric.js loader', editorWysiwygContent.includes('loadFabric'));
A('Entry point: has init function', editorWysiwygContent.includes('async function init'));
A('Entry point: has auto-initialization', editorWysiwygContent.includes("params.get('edit') === '2'"));
A('Entry point: has backward compatibility', editorWysiwygContent.includes('window.SHOWKIT_SPEC'));

// ============================================================================
// Test No Duplicate Requires
// ============================================================================

console.log('\n=== No Duplicate Requires Tests ===\n');

// Check that files don't have duplicate require statements
const filesToCheck = [
  '../src/editor/components/context-menu.js',
  '../src/editor/components/toolbar.js',
  '../src/editor/components/palette.js'
];

filesToCheck.forEach(file => {
  const content = readFileSync(join(__dirname, file), 'utf8');
  const requireMatches = content.match(/require\(/g);
  if (requireMatches) {
    // Count unique requires
    const requireStatements = content.match(/const [a-zA-Z]+ = require\(/g) || [];
    const uniqueRequires = new Set(requireStatements);
    A(`No duplicate top-level requires in ${file}`, requireStatements.length === uniqueRequires.size);
  }
});

// ============================================================================
// Summary
// ============================================================================

console.log('\n' + '='.repeat(50));
console.log(`UI Components Tests: ${passCount} passed, ${failCount} failed`);
console.log('='.repeat(50) + '\n');

if (failCount > 0) {
  process.exit(1);
}
