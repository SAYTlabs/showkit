/**
 * SPEC Manager
 * Handles SPEC (ShowKit Presentation Specification) import/export
 * 
 * @module editor/core/spec
 */

// ============================================================================
// Configuration
// ============================================================================

const SPEC_CONFIG = {
  // Current SPEC version
  VERSION: '1.0.0',
  
  // Supported SPEC versions
  SUPPORTED_VERSIONS: ['1.0.0', '0.9.0'],
  
  // Default SPEC structure
  DEFAULT_SPEC: {
    version: '1.0.0',
    metadata: {
      title: 'Untitled Presentation',
      author: '',
      created: '',
      modified: ''
    },
    themes: [],
    slides: []
  }
};

// ============================================================================
// Module Type Mappings
// ============================================================================

/**
 * Maps legacy module types to new types
 */
const LEGACY_MODULE_MAP = {
  'title': 'heading',
  'text': 'paragraph',
  'kpi': 'kpiCards'
};

/**
 * Module type configurations
 */
const MODULE_TYPES = {
  // Text modules
  heading: {
    type: 'text',
    defaultProperties: {
      text: 'Heading',
      level: 1,
      color: '#000000',
      fontSize: 24,
      fontFamily: 'Arial'
    }
  },
  paragraph: {
    type: 'text',
    defaultProperties: {
      text: 'Paragraph text',
      color: '#000000',
      fontSize: 16,
      fontFamily: 'Arial',
      lineHeight: 1.5
    }
  },
  list: {
    type: 'text',
    defaultProperties: {
      items: ['Item 1', 'Item 2', 'Item 3'],
      color: '#000000',
      fontSize: 16,
      fontFamily: 'Arial'
    }
  },
  foot: {
    type: 'text',
    defaultProperties: {
      text: 'Footer text',
      color: '#666666',
      fontSize: 12,
      fontFamily: 'Arial'
    }
  },
  
  // Data modules
  kpiCards: {
    type: 'data',
    defaultProperties: {
      cards: []
    }
  },
  chart: {
    type: 'data',
    defaultProperties: {
      chartType: 'gauge',
      data: {},
      colors: [],
      options: {}
    }
  },
  table: {
    type: 'data',
    defaultProperties: {
      columns: [],
      rows: [],
      header: true,
      cellPadding: 5,
      cellColor: '#ffffff'
    }
  },
  
  // Layout modules
  panel: {
    type: 'layout',
    defaultProperties: {
      backgroundColor: '#ffffff',
      borderColor: '#cccccc',
      borderWidth: 1,
      padding: 10
    }
  },
  grid2: {
    type: 'layout',
    defaultProperties: {
      gap: 10,
      columnWidths: ['50%', '50%'],
      backgroundColor: 'transparent'
    }
  }
};

// ============================================================================
// Validation
// ============================================================================

/**
 * Validate SPEC version
 * @param {string} version - SPEC version
 * @returns {boolean} True if version is supported
 */
function isVersionSupported(version) {
  return SPEC_CONFIG.SUPPORTED_VERSIONS.includes(version);
}

/**
 * Validate SPEC structure
 * @param {Object} spec - SPEC to validate
 * @returns {Object} Validation result
 */
function validateSPEC(spec) {
  const errors = [];
  const warnings = [];
  
  if (!spec) {
    return { valid: false, errors: ['SPEC is null or undefined'] };
  }
  
  // Check version
  if (!spec.version) {
    errors.push('Missing version');
  } else if (!isVersionSupported(spec.version)) {
    warnings.push(`Unsupported version: ${spec.version}. Supported: ${SPEC_CONFIG.SUPPORTED_VERSIONS.join(', ')}`);
  }
  
  // Check metadata
  if (!spec.metadata) {
    warnings.push('Missing metadata');
  } else {
    if (!spec.metadata.title) {
      warnings.push('Missing title in metadata');
    }
  }
  
  // Check themes
  if (!spec.themes || !Array.isArray(spec.themes)) {
    warnings.push('Themes should be an array');
  } else {
    spec.themes.forEach((theme, index) => {
      if (!theme.id) {
        errors.push(`Theme ${index} missing id`);
      }
      if (!theme.name) {
        warnings.push(`Theme ${index} missing name`);
      }
    });
  }
  
  // Check slides
  if (!spec.slides || !Array.isArray(spec.slides)) {
    errors.push('Slides must be an array');
  } else {
    spec.slides.forEach((slide, slideIndex) => {
      if (!slide.id) {
        errors.push(`Slide ${slideIndex} missing id`);
      }
      
      if (!slide.modules || !Array.isArray(slide.modules)) {
        warnings.push(`Slide ${slideIndex} missing modules array`);
        return;
      }
      
      slide.modules.forEach((module, moduleIndex) => {
        const result = validateModule(module);
        if (!result.valid) {
          result.errors.forEach(error => {
            errors.push(`Slide ${slideIndex}, Module ${moduleIndex}: ${error}`);
          });
        }
        result.warnings.forEach(warning => {
          warnings.push(`Slide ${slideIndex}, Module ${moduleIndex}: ${warning}`);
        });
      });
    });
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Validate a module
 * @param {Object} module - Module to validate
 * @returns {Object} Validation result
 */
function validateModule(module) {
  const errors = [];
  const warnings = [];
  
  if (!module) {
    return { valid: false, errors: ['Module is null or undefined'] };
  }
  
  // Check kind
  if (!module.kind) {
    errors.push('Missing kind');
  } else {
    // Check if kind is valid
    const normalizedKind = LEGACY_MODULE_MAP[module.kind] || module.kind;
    if (!MODULE_TYPES[normalizedKind]) {
      warnings.push(`Unknown module kind: ${module.kind}`);
    }
  }
  
  // Check position
  if (module.x === undefined) {
    warnings.push('Missing x position');
  }
  if (module.y === undefined) {
    warnings.push('Missing y position');
  }
  
  // Check dimensions
  if (module.width === undefined) {
    warnings.push('Missing width');
  }
  if (module.height === undefined) {
    warnings.push('Missing height');
  }
  
  // Check cfg/properties
  if (!module.cfg && !module.properties) {
    warnings.push('Missing cfg or properties');
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

// ============================================================================
// Conversion Functions
// ============================================================================

/**
 * Normalize module kind (convert legacy types)
 * @param {string} kind - Module kind
 * @returns {string} Normalized kind
 */
function normalizeModuleKind(kind) {
  return LEGACY_MODULE_MAP[kind] || kind;
}

/**
 * Convert legacy module format to new format
 * @param {Object} legacyModule - Legacy module
 * @returns {Object} Normalized module
 */
function convertLegacyModule(legacyModule) {
  const normalized = { ...legacyModule };
  
  // Normalize kind
  if (normalized.kind) {
    normalized.kind = normalizeModuleKind(normalized.kind);
  }
  
  // Convert cfg to properties if needed
  if (normalized.cfg && !normalized.properties) {
    normalized.properties = { ...normalized.cfg };
    delete normalized.cfg;
  }
  
  // Ensure required fields
  if (normalized.x === undefined) normalized.x = 0;
  if (normalized.y === undefined) normalized.y = 0;
  if (normalized.width === undefined) normalized.width = 100;
  if (normalized.height === undefined) normalized.height = 50;
  
  // Add default properties based on kind
  const moduleType = MODULE_TYPES[normalized.kind];
  if (moduleType && moduleType.defaultProperties) {
    normalized.properties = {
      ...moduleType.defaultProperties,
      ...(normalized.properties || {})
    };
  }
  
  return normalized;
}

/**
 * Convert new module format to SPEC format
 * @param {Object} module - Internal module
 * @returns {Object} SPEC module
 */
function convertToSPECModule(module) {
  const specModule = { ...module };
  
  // Remove internal fields
  delete specModule.fabricObject;
  delete specModule.selected;
  delete specModule.hovered;
  
  // Convert properties back to cfg for compatibility
  if (specModule.properties && !specModule.cfg) {
    specModule.cfg = { ...specModule.properties };
    delete specModule.properties;
  }
  
  return specModule;
}

// ============================================================================
// Import Functions
// ============================================================================

/**
 * Import SPEC from JSON string
 * @param {string} jsonString - JSON string
 * @returns {Object} Import result
 */
function importFromJSON(jsonString) {
  try {
    const spec = JSON.parse(jsonString);
    return importSPEC(spec);
  } catch (error) {
    return {
      success: false,
      error: `Invalid JSON: ${error.message}`,
      spec: null
    };
  }
}

/**
 * Import SPEC from object
 * @param {Object} spec - SPEC object
 * @returns {Object} Import result
 */
function importSPEC(spec) {
  // Validate
  const validation = validateSPEC(spec);
  if (!validation.valid) {
    return {
      success: false,
      error: `Invalid SPEC: ${validation.errors.join(', ')}`,
      warnings: validation.warnings,
      spec: null
    };
  }
  
  // Normalize
  const normalized = normalizeSPEC(spec);
  
  return {
    success: true,
    warnings: validation.warnings,
    spec: normalized
  };
}

/**
 * Normalize SPEC (convert legacy formats, add defaults)
 * @param {Object} spec - SPEC to normalize
 * @returns {Object} Normalized SPEC
 */
function normalizeSPEC(spec) {
  const normalized = { ...spec };
  
  // Ensure version
  if (!normalized.version) {
    normalized.version = SPEC_CONFIG.VERSION;
  }
  
  // Ensure metadata
  if (!normalized.metadata) {
    normalized.metadata = { ...SPEC_CONFIG.DEFAULT_SPEC.metadata };
  } else {
    normalized.metadata = {
      ...SPEC_CONFIG.DEFAULT_SPEC.metadata,
      ...normalized.metadata
    };
  }
  
  // Ensure themes
  if (!normalized.themes || !Array.isArray(normalized.themes)) {
    normalized.themes = [];
  }
  
  // Ensure slides
  if (!normalized.slides || !Array.isArray(normalized.slides)) {
    normalized.slides = [];
  } else {
    normalized.slides = normalized.slides.map((slide, index) => {
      return normalizeSlide(slide, index);
    });
  }
  
  return normalized;
}

/**
 * Normalize a slide
 * @param {Object} slide - Slide to normalize
 * @param {number} index - Slide index
 * @returns {Object} Normalized slide
 */
function normalizeSlide(slide, index) {
  const normalized = { ...slide };
  
  // Ensure ID
  if (!normalized.id) {
    normalized.id = `slide-${index + 1}`;
  }
  
  // Ensure theme
  if (!normalized.theme) {
    normalized.theme = 'default';
  }
  
  // Normalize modules
  if (!normalized.modules || !Array.isArray(normalized.modules)) {
    normalized.modules = [];
  } else {
    normalized.modules = normalized.modules.map(module => {
      return convertLegacyModule(module);
    });
  }
  
  return normalized;
}

// ============================================================================
// Export Functions
// ============================================================================

/**
 * Export SPEC to JSON string
 * @param {Object} spec - SPEC to export
 * @param {Object} options - Export options
 * @returns {string} JSON string
 */
function exportToJSON(spec, options = {}) {
  const normalized = denormalizeSPEC(spec);
  return JSON.stringify(normalized, null, options.pretty ? 2 : 0);
}

/**
 * Export SPEC to object (for internal use)
 * @param {Object} spec - SPEC to export
 * @returns {Object} Normalized SPEC
 */
function exportSPEC(spec) {
  return denormalizeSPEC(spec);
}

/**
 * Denormalize SPEC (convert internal format to export format)
 * @param {Object} spec - SPEC to denormalize
 * @returns {Object} Denormalized SPEC
 */
function denormalizeSPEC(spec) {
  const denormalized = { ...spec };
  
  // Convert slides
  if (denormalized.slides && Array.isArray(denormalized.slides)) {
    denormalized.slides = denormalized.slides.map(slide => {
      return denormalizeSlide(slide);
    });
  }
  
  return denormalized;
}

/**
 * Denormalize a slide
 * @param {Object} slide - Slide to denormalize
 * @returns {Object} Denormalized slide
 */
function denormalizeSlide(slide) {
  const denormalized = { ...slide };
  
  // Convert modules
  if (denormalized.modules && Array.isArray(denormalized.modules)) {
    denormalized.modules = denormalized.modules.map(module => {
      return convertToSPECModule(module);
    });
  }
  
  return denormalized;
}

// ============================================================================
// Editor State Conversion
// ============================================================================

/**
 * Convert editor state to SPEC
 * @param {Object} editorState - Editor state
 * @returns {Object} SPEC
 */
function editorStateToSPEC(editorState) {
  const spec = { ...SPEC_CONFIG.DEFAULT_SPEC };
  
  // Set metadata
  spec.metadata.title = editorState.metadata?.title || 'Untitled Presentation';
  spec.metadata.author = editorState.metadata?.author || '';
  spec.metadata.created = editorState.metadata?.created || new Date().toISOString();
  spec.metadata.modified = new Date().toISOString();
  
  // Convert modules to slides
  // For now, assume all modules are on a single slide
  // In the future, this will support multiple slides
  const slide = {
    id: 'slide-1',
    theme: 'default',
    modules: editorState.modules.map(module => {
      return {
        id: module.id,
        kind: module.kind,
        x: module.x,
        y: module.y,
        width: module.width,
        height: module.height,
        properties: module.properties || {}
      };
    })
  };
  
  spec.slides = [slide];
  
  return spec;
}

/**
 * Convert SPEC to editor state
 * @param {Object} spec - SPEC
 * @returns {Object} Editor state
 */
function specToEditorState(spec) {
  const normalized = normalizeSPEC(spec);
  const editorState = {
    modules: [],
    viewport: {
      zoom: 1.0,
      pan: { x: 0, y: 0 }
    },
    selected: [],
    ui: {
      paletteOpen: true,
      propertiesOpen: true,
      snappingEnabled: true,
      currentTool: 'select'
    },
    isDirty: false,
    metadata: {
      title: normalized.metadata?.title || 'Untitled Presentation',
      author: normalized.metadata?.author || '',
      created: normalized.metadata?.created || '',
      modified: normalized.metadata?.modified || ''
    }
  };
  
  // Convert slides to modules
  // For now, only use the first slide
  // In the future, this will support multiple slides
  if (normalized.slides && normalized.slides.length > 0) {
    const slide = normalized.slides[0];
    editorState.modules = slide.modules.map(module => {
      return {
        id: module.id || generateId(),
        kind: module.kind || 'paragraph',
        x: module.x || 0,
        y: module.y || 0,
        width: module.width || 100,
        height: module.height || 50,
        properties: module.properties || module.cfg || {}
      };
    });
  }
  
  return editorState;
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Generate a unique ID
 * @returns {string} Unique ID
 */
function generateId() {
  return `module-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create a new empty SPEC
 * @returns {Object} Empty SPEC
 */
function createEmptySPEC() {
  return { ...deepClone(SPEC_CONFIG.DEFAULT_SPEC) };
}

/**
 * Create a new empty slide
 * @returns {Object} Empty slide
 */
function createEmptySlide() {
  return {
    id: generateId(),
    theme: 'default',
    modules: []
  };
}

/**
 * Deep clone an object
 * @param {*} obj - Object to clone
 * @returns {*} Cloned object
 */
function deepClone(obj) {
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(item => deepClone(item));
  }
  
  if (obj instanceof Date) {
    return new Date(obj);
  }
  
  const cloned = {};
  for (const key in obj) {
    if (obj.hasOwnProperty(key)) {
      cloned[key] = deepClone(obj[key]);
    }
  }
  
  return cloned;
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  SPEC_CONFIG,
  MODULE_TYPES,
  LEGACY_MODULE_MAP,
  
  // Validation
  isVersionSupported,
  validateSPEC,
  validateModule,
  
  // Conversion
  normalizeModuleKind,
  convertLegacyModule,
  convertToSPECModule,
  
  // Import
  importFromJSON,
  importSPEC,
  normalizeSPEC,
  normalizeSlide,
  
  // Export
  exportToJSON,
  exportSPEC,
  denormalizeSPEC,
  denormalizeSlide,
  
  // Editor State Conversion
  editorStateToSPEC,
  specToEditorState,
  
  // Utility
  createEmptySPEC,
  createEmptySlide,
  generateId,
  deepClone
};
