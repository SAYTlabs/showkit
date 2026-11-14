/**
 * Import Tools
 * Handles import of content from various formats
 * 
 * @module editor/tools/import
 */

// ============================================================================
// Configuration
// ============================================================================

const IMPORT_CONFIG = {
  // Enable import
  ENABLED: true,
  
  // Default import options
  DEFAULT_OPTIONS: {
    // Image options
    image: {
      selectable: true,
      evented: true,
      hasControls: true,
      hasBorders: true
    },
    
    // SVG options
    svg: {
      selectable: true,
      evented: true,
      hasControls: true,
      hasBorders: true
    },
    
    // JSON options
    json: {
      selectable: true,
      evented: true,
      hasControls: true,
      hasBorders: true
    }
  },
  
  // Import formats
  FORMATS: ['image', 'svg', 'json'],
  
  // Maximum file size (MB)
  MAX_FILE_SIZE: 10,
  
  // Maximum dimensions
  MAX_DIMENSIONS: {
    width: 5000,
    height: 5000
  },
  
  // Enable import progress events
  ENABLE_PROGRESS: true,
  
  // Enable drag and drop import
  ENABLE_DRAG_DROP: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let listeners = [];
let isImporting = false;
let dropZone = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize import tools
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initImport(canvasInstance) {
  canvas = canvasInstance;
  
  // Set up drag and drop if enabled
  if (IMPORT_CONFIG.ENABLE_DRAG_DROP) {
    setupDragAndDrop();
  }
}

/**
 * Set up drag and drop
 */
function setupDragAndDrop() {
  if (typeof document === 'undefined') return;

  // Create drop zone
  dropZone = document.createElement('div');
  dropZone.style.cssText = `
    position: fixed;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 9999;
  `;
  
  // Add event listeners
  dropZone.addEventListener('dragover', handleDragOver);
  dropZone.addEventListener('dragenter', handleDragEnter);
  dropZone.addEventListener('dragleave', handleDragLeave);
  dropZone.addEventListener('drop', handleDrop);
  
  document.body.appendChild(dropZone);
}

/**
 * Remove drag and drop
 */
function removeDragAndDrop() {
  if (dropZone) {
    dropZone.removeEventListener('dragover', handleDragOver);
    dropZone.removeEventListener('dragenter', handleDragEnter);
    dropZone.removeEventListener('dragleave', handleDragLeave);
    dropZone.removeEventListener('drop', handleDrop);
    dropZone.remove();
    dropZone = null;
  }
}

// ============================================================================
// Import Functions
// ============================================================================

/**
 * Import from file
 * @param {File} file - File to import
 * @param {Object} options - Import options
 * @param {Function} callback - Callback function
 * @returns {Promise<Array>} Imported objects
 */
async function importFromFile(file, options = {}, callback) {
  if (!canvas || !IMPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Import is disabled or canvas is not initialized'));
  }

  isImporting = true;
  notifyProgress('start', { file: file.name });

  try {
    // Validate file
    const validation = validateFile(file);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    // Determine format
    const format = getFormatFromFile(file);
    
    if (!format) {
      throw new Error('Unsupported file format');
    }

    // Import based on format
    const objects = await importFile(file, format, options);
    
    notifyProgress('complete', { file: file.name, format, objects });
    
    if (callback) {
      callback(null, objects);
    }
    
    return objects;
  } catch (error) {
    notifyProgress('error', { file: file.name, error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isImporting = false;
  }
}

/**
 * Import from URL
 * @param {string} url - URL to import from
 * @param {Object} options - Import options
 * @param {Function} callback - Callback function
 * @returns {Promise<Array>} Imported objects
 */
async function importFromURL(url, options = {}, callback) {
  if (!canvas || !IMPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Import is disabled or canvas is not initialized'));
  }

  isImporting = true;
  notifyProgress('start', { url });

  try {
    // Determine format from URL
    const format = getFormatFromURL(url);
    
    if (!format) {
      throw new Error('Unsupported URL format');
    }

    // Import based on format
    const objects = await importURL(url, format, options);
    
    notifyProgress('complete', { url, format, objects });
    
    if (callback) {
      callback(null, objects);
    }
    
    return objects;
  } catch (error) {
    notifyProgress('error', { url, error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isImporting = false;
  }
}

/**
 * Import from data URL
 * @param {string} dataURL - Data URL to import
 * @param {Object} options - Import options
 * @param {Function} callback - Callback function
 * @returns {Promise<Array>} Imported objects
 */
async function importFromDataURL(dataURL, options = {}, callback) {
  if (!canvas || !IMPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Import is disabled or canvas is not initialized'));
  }

  isImporting = true;
  notifyProgress('start', { dataURL: dataURL.substring(0, 50) + '...' });

  try {
    // Determine format from data URL
    const format = getFormatFromDataURL(dataURL);
    
    if (!format) {
      throw new Error('Unsupported data URL format');
    }

    // Import based on format
    const objects = await importDataURL(dataURL, format, options);
    
    notifyProgress('complete', { dataURL: dataURL.substring(0, 50) + '...', format, objects });
    
    if (callback) {
      callback(null, objects);
    }
    
    return objects;
  } catch (error) {
    notifyProgress('error', { dataURL: dataURL.substring(0, 50) + '...', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isImporting = false;
  }
}

/**
 * Import from JSON
 * @param {Object|string} json - JSON to import
 * @param {Object} options - Import options
 * @param {Function} callback - Callback function
 * @returns {Promise<Array>} Imported objects
 */
async function importFromJSON(json, options = {}, callback) {
  if (!canvas || !IMPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Import is disabled or canvas is not initialized'));
  }

  isImporting = true;
  notifyProgress('start', { type: 'json' });

  try {
    // Parse JSON if it's a string
    if (typeof json === 'string') {
      json = JSON.parse(json);
    }

    const objects = await importJSON(json, options);
    
    notifyProgress('complete', { type: 'json', objects });
    
    if (callback) {
      callback(null, objects);
    }
    
    return objects;
  } catch (error) {
    notifyProgress('error', { type: 'json', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isImporting = false;
  }
}

// ============================================================================
// Import Implementation
// ============================================================================

/**
 * Import file
 * @param {File} file - File to import
 * @param {string} format - Format
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importFile(file, format, options) {
  switch (format) {
    case 'image':
      return importImageFile(file, options);
    case 'svg':
      return importSVGFile(file, options);
    case 'json':
      return importJSONFile(file, options);
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

/**
 * Import URL
 * @param {string} url - URL to import
 * @param {string} format - Format
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importURL(url, format, options) {
  switch (format) {
    case 'image':
      return importImageURL(url, options);
    case 'svg':
      return importSVGURL(url, options);
    case 'json':
      return importJSONURL(url, options);
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

/**
 * Import data URL
 * @param {string} dataURL - Data URL to import
 * @param {string} format - Format
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importDataURL(dataURL, format, options) {
  switch (format) {
    case 'image':
      return importImageDataURL(dataURL, options);
    case 'svg':
      return importSVGDataURL(dataURL, options);
    case 'json':
      return importJSONDataURL(dataURL, options);
    default:
      throw new Error(`Unsupported format: ${format}`);
  }
}

// ============================================================================
// Image Import
// ============================================================================

/**
 * Import image file
 * @param {File} file - Image file
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported image objects
 */
async function importImageFile(file, options = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      importImageDataURL(e.target.result, options)
        .then(objects => resolve(objects))
        .catch(error => reject(error));
    };
    
    reader.onerror = (e) => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsDataURL(file);
  });
}

/**
 * Import image URL
 * @param {string} url - Image URL
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported image objects
 */
async function importImageURL(url, options = {}) {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const dataURL = URL.createObjectURL(blob);
    return await importImageDataURL(dataURL, options);
  } catch (error) {
    throw new Error(`Failed to load image from URL: ${error.message}`);
  }
}

/**
 * Import image data URL
 * @param {string} dataURL - Image data URL
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported image objects
 */
async function importImageDataURL(dataURL, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      const img = new Image();
      
      img.onload = () => {
        try {
          // Check dimensions
          if (img.width > IMPORT_CONFIG.MAX_DIMENSIONS.width ||
              img.height > IMPORT_CONFIG.MAX_DIMENSIONS.height) {
            throw new Error(`Image dimensions exceed maximum: ${IMPORT_CONFIG.MAX_DIMENSIONS.width}x${IMPORT_CONFIG.MAX_DIMENSIONS.height}`);
          }

          // Create fabric image
          const fabricImg = new fabric.Image(img, {
            ...IMPORT_CONFIG.DEFAULT_OPTIONS.image,
            ...options
          });

          // Add to canvas
          if (canvas) {
            canvas.add(fabricImg);
            canvas.renderAll();
          }

          resolve([fabricImg]);
        } catch (error) {
          reject(error);
        }
      };
      
      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };
      
      img.src = dataURL;
    } catch (error) {
      reject(error);
    }
  });
}

// ============================================================================
// SVG Import
// ============================================================================

/**
 * Import SVG file
 * @param {File} file - SVG file
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported SVG objects
 */
async function importSVGFile(file, options = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      importSVGDataURL(e.target.result, options)
        .then(objects => resolve(objects))
        .catch(error => reject(error));
    };
    
    reader.onerror = (e) => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsText(file);
  });
}

/**
 * Import SVG URL
 * @param {string} url - SVG URL
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported SVG objects
 */
async function importSVGURL(url, options = {}) {
  try {
    const response = await fetch(url);
    const svg = await response.text();
    return await importSVGString(svg, options);
  } catch (error) {
    throw new Error(`Failed to load SVG from URL: ${error.message}`);
  }
}

/**
 * Import SVG data URL
 * @param {string} dataURL - SVG data URL
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported SVG objects
 */
async function importSVGDataURL(dataURL, options = {}) {
  // Extract SVG from data URL
  const svg = dataURL.replace(/^data:image\/svg\+xml;base64,/, '');
  return await importSVGString(svg, options);
}

/**
 * Import SVG string
 * @param {string} svg - SVG string
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported SVG objects
 */
async function importSVGString(svg, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      fabric.loadSVGFromString(svg, (objects, options) => {
        try {
          // Apply default options
          const objectsWithDefaults = objects.map(obj => {
            return new fabric.Object({
              ...obj,
              ...IMPORT_CONFIG.DEFAULT_OPTIONS.svg,
              ...options
            });
          });

          // Add to canvas
          if (canvas) {
            canvas.add(...objectsWithDefaults);
            canvas.renderAll();
          }

          resolve(objectsWithDefaults);
        } catch (error) {
          reject(error);
        }
      }, options);
    } catch (error) {
      reject(error);
    }
  });
}

// ============================================================================
// JSON Import
// ============================================================================

/**
 * Import JSON file
 * @param {File} file - JSON file
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importJSONFile(file, options = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (e) => {
      try {
        const json = JSON.parse(e.target.result);
        importJSON(json, options)
          .then(objects => resolve(objects))
          .catch(error => reject(error));
      } catch (error) {
        reject(new Error('Failed to parse JSON'));
      }
    };
    
    reader.onerror = (e) => {
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsText(file);
  });
}

/**
 * Import JSON URL
 * @param {string} url - JSON URL
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importJSONURL(url, options = {}) {
  try {
    const response = await fetch(url);
    const json = await response.json();
    return await importJSON(json, options);
  } catch (error) {
    throw new Error(`Failed to load JSON from URL: ${error.message}`);
  }
}

/**
 * Import JSON data URL
 * @param {string} dataURL - JSON data URL
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importJSONDataURL(dataURL, options = {}) {
  // Extract JSON from data URL
  const json = dataURL.replace(/^data:application\/json;base64,/, '');
  return await importJSONString(json, options);
}

/**
 * Import JSON string
 * @param {string} json - JSON string
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importJSONString(json, options = {}) {
  try {
    const parsed = JSON.parse(json);
    return await importJSON(parsed, options);
  } catch (error) {
    throw new Error('Failed to parse JSON');
  }
}

/**
 * Import JSON
 * @param {Object} json - JSON to import
 * @param {Object} options - Import options
 * @returns {Promise<Array>} Imported objects
 */
async function importJSON(json, options = {}) {
  return new Promise((resolve, reject) => {
    try {
      // Check if it's a Fabric.js JSON
      if (json.objects) {
        // Load from Fabric.js JSON
        canvas.loadFromJSON(json, () => {
          const objects = [];
          
          // Get all objects from canvas
          canvas.forEachObject(obj => {
            objects.push(obj);
          });
          
          resolve(objects);
        }, (err) => {
          reject(new Error(`Failed to load JSON: ${err}`));
        });
      } else {
        // Assume it's an array of objects
        const objects = [];
        
        (json.objects || json).forEach(obj => {
          const fabricObj = fabric.util.object.clone(obj);
          objects.push(fabricObj);
        });
        
        // Add to canvas
        if (canvas) {
          canvas.add(...objects);
          canvas.renderAll();
        }
        
        resolve(objects);
      }
    } catch (error) {
      reject(error);
    }
  });
}

// ============================================================================
// Validation
// ============================================================================

/**
 * Validate file
 * @param {File} file - File to validate
 * @returns {Object} Validation result
 */
function validateFile(file) {
  // Check file size
  if (file.size > IMPORT_CONFIG.MAX_FILE_SIZE * 1024 * 1024) {
    return {
      valid: false,
      error: `File size exceeds maximum: ${IMPORT_CONFIG.MAX_FILE_SIZE}MB`
    };
  }

  // Check file type
  const format = getFormatFromFile(file);
  if (!format) {
    return {
      valid: false,
      error: 'Unsupported file type'
    };
  }

  return { valid: true };
}

// ============================================================================
// Format Detection
// ============================================================================

/**
 * Get format from file
 * @param {File} file - File
 * @returns {string|null} Format or null
 */
function getFormatFromFile(file) {
  const name = file.name.toLowerCase();
  
  if (name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg') || 
      name.endsWith('.gif') || name.endsWith('.webp') || name.endsWith('.bmp')) {
    return 'image';
  }
  
  if (name.endsWith('.svg')) {
    return 'svg';
  }
  
  if (name.endsWith('.json')) {
    return 'json';
  }
  
  // Check MIME type
  if (file.type.startsWith('image/')) {
    return 'image';
  }
  
  if (file.type === 'image/svg+xml') {
    return 'svg';
  }
  
  if (file.type === 'application/json') {
    return 'json';
  }
  
  return null;
}

/**
 * Get format from URL
 * @param {string} url - URL
 * @returns {string|null} Format or null
 */
function getFormatFromURL(url) {
  const lowerUrl = url.toLowerCase();
  
  if (lowerUrl.endsWith('.png') || lowerUrl.endsWith('.jpg') || lowerUrl.endsWith('.jpeg') || 
      lowerUrl.endsWith('.gif') || lowerUrl.endsWith('.webp') || lowerUrl.endsWith('.bmp')) {
    return 'image';
  }
  
  if (lowerUrl.endsWith('.svg')) {
    return 'svg';
  }
  
  if (lowerUrl.endsWith('.json')) {
    return 'json';
  }
  
  return null;
}

/**
 * Get format from data URL
 * @param {string} dataURL - Data URL
 * @returns {string|null} Format or null
 */
function getFormatFromDataURL(dataURL) {
  if (dataURL.startsWith('data:image/')) {
    return 'image';
  }
  
  if (dataURL.startsWith('data:image/svg+xml')) {
    return 'svg';
  }
  
  if (dataURL.startsWith('data:application/json')) {
    return 'json';
  }
  
  return null;
}

// ============================================================================
// Drag and Drop Handlers
// ============================================================================

/**
 * Handle drag over
 * @param {Event} e - Event
 */
function handleDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
}

/**
 * Handle drag enter
 * @param {Event} e - Event
 */
function handleDragEnter(e) {
  e.preventDefault();
  
  // Add visual feedback
  if (dropZone) {
    dropZone.style.backgroundColor = 'rgba(66, 133, 244, 0.1)';
  }
}

/**
 * Handle drag leave
 * @param {Event} e - Event
 */
function handleDragLeave(e) {
  e.preventDefault();
  
  // Remove visual feedback
  if (dropZone) {
    dropZone.style.backgroundColor = '';
  }
}

/**
 * Handle drop
 * @param {Event} e - Event
 */
async function handleDrop(e) {
  e.preventDefault();
  
  // Remove visual feedback
  if (dropZone) {
    dropZone.style.backgroundColor = '';
  }

  // Get files
  const files = e.dataTransfer.files;
  
  if (files.length === 0) return;

  // Import each file
  for (const file of files) {
    try {
      await importFromFile(file);
    } catch (error) {
      console.error(`Failed to import ${file.name}:`, error);
    }
  }
}

// ============================================================================
// Import State
// ============================================================================

/**
 * Check if currently importing
 * @returns {boolean} True if importing
 */
function isCurrentlyImporting() {
  return isImporting;
}

/**
 * Get supported formats
 * @returns {Array} Supported formats
 */
function getSupportedFormats() {
  return [...IMPORT_CONFIG.FORMATS];
}

/**
 * Check if format is supported
 * @param {string} format - Format to check
 * @returns {boolean} True if supported
 */
function isFormatSupported(format) {
  return IMPORT_CONFIG.FORMATS.includes(format);
}

// ============================================================================
// File Picker
// ============================================================================

/**
 * Open file picker
 * @param {Object} options - Picker options
 * @param {Function} callback - Callback function
 * @returns {Promise<Array>} Imported objects
 */
async function openFilePicker(options = {}, callback) {
  if (typeof window === 'undefined' || !window.showOpenFilePicker) {
    // Fallback to input element
    return openFilePickerFallback(options, callback);
  }

  try {
    const handle = await window.showOpenFilePicker({
      types: [
        {
          description: 'Images',
          accept: {
            'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp']
          }
        },
        {
          description: 'SVG Files',
          accept: {
            'image/svg+xml': ['.svg']
          }
        },
        {
          description: 'JSON Files',
          accept: {
            'application/json': ['.json']
          }
        }
      ],
      multiple: true,
      ...options
    });

    const files = await Promise.all(
      handle.map(fileHandle => fileHandle.getFile())
    );

    const objects = [];
    for (const file of files) {
      const imported = await importFromFile(file, options);
      objects.push(...imported);
    }

    if (callback) {
      callback(null, objects);
    }

    return objects;
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error('Error opening file picker:', error);
    }
    if (callback) {
      callback(error);
    }
    return [];
  }
}

/**
 * Open file picker fallback
 * @param {Object} options - Picker options
 * @param {Function} callback - Callback function
 * @returns {Promise<Array>} Imported objects
 */
async function openFilePickerFallback(options = {}, callback) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Document is not available'));
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.json';
    input.multiple = true;
    
    input.onchange = async (e) => {
      const files = Array.from(e.target.files);
      
      try {
        const objects = [];
        for (const file of files) {
          const imported = await importFromFile(file, options);
          objects.push(...imported);
        }
        
        if (callback) {
          callback(null, objects);
        }
        
        resolve(objects);
      } catch (error) {
        if (callback) {
          callback(error);
        }
        reject(error);
      }
    };
    
    input.click();
  });
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add an import listener
 * @param {Function} listener - Listener function
 * @returns {Function} Function to remove listener
 */
function addListener(listener) {
  listeners.push(listener);
  
  // Return function to remove listener
  return () => {
    const index = listeners.indexOf(listener);
    if (index !== -1) {
      listeners.splice(index, 1);
    }
  };
}

/**
 * Remove an import listener
 * @param {Function} listener - Listener function
 */
function removeListener(listener) {
  const index = listeners.indexOf(listener);
  if (index !== -1) {
    listeners.splice(index, 1);
  }
}

/**
 * Notify progress
 * @param {string} type - Progress type
 * @param {Object} data - Progress data
 */
function notifyProgress(type, data) {
  if (!IMPORT_CONFIG.ENABLE_PROGRESS) return;

  listeners.forEach(listener => {
    try {
      listener(type, data);
    } catch (error) {
      console.error('Error in import listener:', error);
    }
  });
}

// ============================================================================
// Utility Functions
// ============================================================================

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
// Cleanup
// ============================================================================

/**
 * Clean up import tools
 */
function cleanup() {
  removeDragAndDrop();
  canvas = null;
  listeners = [];
  isImporting = false;
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  IMPORT_CONFIG,
  
  // Initialization
  initImport,
  setupDragAndDrop,
  removeDragAndDrop,
  
  // Import functions
  importFromFile,
  importFromURL,
  importFromDataURL,
  importFromJSON,
  
  // File picker
  openFilePicker,
  
  // Import state
  isCurrentlyImporting,
  getSupportedFormats,
  isFormatSupported,
  
  // Event listeners
  addListener,
  removeListener,
  
  // Cleanup
  cleanup
};
