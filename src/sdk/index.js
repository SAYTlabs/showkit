/**
 * @file src/sdk/index.js: Oeffentlicher Einstiegspunkt fuer `showkit/sdk`.
 * Bietet Fluent Builder (`createDeck` / `deck`), semantische Layouts,
 * Smart Auto-Repair & Pre-Flight Linter, maschinenlesbaren Katalog,
 * JSON Schema, System-Prompt-Generator & Visual-Verify (Playwright PNG).
 */

export {
  createDeck,
  deck,
  DeckBuilder,
  TopicBuilder,
  SlideBuilder
} from './builder.js';

export {
  LAYOUT_PRESETS,
  STAGE_W,
  STAGE_H,
  resolveLayoutPresetId,
  clampBoxToStage,
  applySemanticLayout
} from './layouts.js';

export {
  normalizeSpec,
  validateAndLint,
  suggestClosest
} from './repair.js';

export {
  getCatalog,
  getJsonSchema,
  getSystemPrompt
} from './catalog.js';

export {
  renderSlidePreviews
} from './visual.js';

export {
  hasSpecImports,
  resolveSpecImports,
  loadSpecFromFile
} from '../spec-imports.js';

export {
  extractZipEntries,
  parseXlsxBuffer,
  extractXlsxSheetTable,
  parsePptxBuffer
} from '../import-ooxml.js';
