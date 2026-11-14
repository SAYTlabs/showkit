/**
 * Export Tools
 * Handles export of canvas content to various formats
 * 
 * @module editor/tools/export
 */

// ============================================================================
// Configuration
// ============================================================================

const EXPORT_CONFIG = {
  // Enable export
  ENABLED: true,
  
  // Default export options
  DEFAULT_OPTIONS: {
    // PNG options
    png: {
      format: 'png',
      quality: 1.0,
      multiplier: 1,
      left: 0,
      top: 0,
      width: null,
      height: null
    },
    
    // JPEG options
    jpeg: {
      format: 'jpeg',
      quality: 0.92,
      multiplier: 1,
      left: 0,
      top: 0,
      width: null,
      height: null
    },
    
    // SVG options
    svg: {
      format: 'svg',
      left: 0,
      top: 0,
      width: null,
      height: null,
      viewBox: null
    },
    
    // PDF options
    pdf: {
      format: 'pdf',
      left: 0,
      top: 0,
      width: null,
      height: null,
      orientation: 'portrait',
      unit: 'mm'
    },
    
    // JSON options
    json: {
      format: 'json',
      pretty: true,
      includeDefaultValues: false
    }
  },
  
  // Export formats
  FORMATS: ['png', 'jpeg', 'svg', 'pdf', 'json'],
  
  // Maximum export dimensions
  MAX_DIMENSIONS: {
    width: 10000,
    height: 10000
  },
  
  // Enable export progress events
  ENABLE_PROGRESS: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let listeners = [];
let isExporting = false;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize export tools
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initExport(canvasInstance) {
  canvas = canvasInstance;
}

// ============================================================================
// Export Functions
// ============================================================================

/**
 * Export canvas to PNG
 * @param {Object} options - Export options
 * @param {Function} callback - Callback function
 * @returns {Promise<string>} PNG data URL
 */
async function exportToPNG(options = {}, callback) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Export is disabled or canvas is not initialized'));
  }

  isExporting = true;
  notifyProgress('start', { format: 'png' });

  try {
    const mergedOptions = { ...EXPORT_CONFIG.DEFAULT_OPTIONS.png, ...options };
    const dataURL = await exportCanvas('png', mergedOptions);
    
    notifyProgress('complete', { format: 'png', dataURL });
    
    if (callback) {
      callback(null, dataURL);
    }
    
    return dataURL;
  } catch (error) {
    notifyProgress('error', { format: 'png', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isExporting = false;
  }
}

/**
 * Export canvas to JPEG
 * @param {Object} options - Export options
 * @param {Function} callback - Callback function
 * @returns {Promise<string>} JPEG data URL
 */
async function exportToJPEG(options = {}, callback) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Export is disabled or canvas is not initialized'));
  }

  isExporting = true;
  notifyProgress('start', { format: 'jpeg' });

  try {
    const mergedOptions = { ...EXPORT_CONFIG.DEFAULT_OPTIONS.jpeg, ...options };
    const dataURL = await exportCanvas('jpeg', mergedOptions);
    
    notifyProgress('complete', { format: 'jpeg', dataURL });
    
    if (callback) {
      callback(null, dataURL);
    }
    
    return dataURL;
  } catch (error) {
    notifyProgress('error', { format: 'jpeg', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isExporting = false;
  }
}

/**
 * Export canvas to SVG
 * @param {Object} options - Export options
 * @param {Function} callback - Callback function
 * @returns {Promise<string>} SVG string
 */
async function exportToSVG(options = {}, callback) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Export is disabled or canvas is not initialized'));
  }

  isExporting = true;
  notifyProgress('start', { format: 'svg' });

  try {
    const mergedOptions = { ...EXPORT_CONFIG.DEFAULT_OPTIONS.svg, ...options };
    const svg = await exportCanvas('svg', mergedOptions);
    
    notifyProgress('complete', { format: 'svg', svg });
    
    if (callback) {
      callback(null, svg);
    }
    
    return svg;
  } catch (error) {
    notifyProgress('error', { format: 'svg', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isExporting = false;
  }
}

/**
 * Export canvas to PDF
 * @param {Object} options - Export options
 * @param {Function} callback - Callback function
 * @returns {Promise<Blob>} PDF blob
 */
async function exportToPDF(options = {}, callback) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Export is disabled or canvas is not initialized'));
  }

  isExporting = true;
  notifyProgress('start', { format: 'pdf' });

  try {
    const mergedOptions = { ...EXPORT_CONFIG.DEFAULT_OPTIONS.pdf, ...options };
    const pdf = await exportCanvas('pdf', mergedOptions);
    
    notifyProgress('complete', { format: 'pdf', pdf });
    
    if (callback) {
      callback(null, pdf);
    }
    
    return pdf;
  } catch (error) {
    notifyProgress('error', { format: 'pdf', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isExporting = false;
  }
}

/**
 * Export canvas to JSON
 * @param {Object} options - Export options
 * @param {Function} callback - Callback function
 * @returns {Promise<string>} JSON string
 */
async function exportToJSON(options = {}, callback) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Export is disabled or canvas is not initialized'));
  }

  isExporting = true;
  notifyProgress('start', { format: 'json' });

  try {
    const mergedOptions = { ...EXPORT_CONFIG.DEFAULT_OPTIONS.json, ...options };
    const json = await exportCanvas('json', mergedOptions);
    
    notifyProgress('complete', { format: 'json', json });
    
    if (callback) {
      callback(null, json);
    }
    
    return json;
  } catch (error) {
    notifyProgress('error', { format: 'json', error });
    if (callback) {
      callback(error);
    }
    throw error;
  } finally {
    isExporting = false;
  }
}

/**
 * Export canvas to specified format
 * @param {string} format - Export format
 * @param {Object} options - Export options
 * @returns {Promise<string|Blob>} Exported data
 */
async function exportCanvas(format, options = {}) {
  if (!canvas) {
    throw new Error('Canvas is not initialized');
  }

  // Validate format
  if (!EXPORT_CONFIG.FORMATS.includes(format)) {
    throw new Error(`Unsupported export format: ${format}`);
  }

  // Validate dimensions
  const { width, height } = options;
  if (width && width > EXPORT_CONFIG.MAX_DIMENSIONS.width) {
    throw new Error(`Width exceeds maximum: ${EXPORT_CONFIG.MAX_DIMENSIONS.width}`);
  }
  if (height && height > EXPORT_CONFIG.MAX_DIMENSIONS.height) {
    throw new Error(`Height exceeds maximum: ${EXPORT_CONFIG.MAX_DIMENSIONS.height}`);
  }

  switch (format) {
    case 'png':
      return exportPNG(options);
    case 'jpeg':
      return exportJPEG(options);
    case 'svg':
      return exportSVG(options);
    case 'pdf':
      return exportPDF(options);
    case 'json':
      return exportJSON(options);
    default:
      throw new Error(`Unsupported export format: ${format}`);
  }
}

/**
 * Export to PNG
 * @param {Object} options - Export options
 * @returns {Promise<string>} PNG data URL
 */
async function exportPNG(options) {
  return new Promise((resolve, reject) => {
    try {
      const { left, top, width, height, multiplier } = options;
      
      // Get export dimensions
      const exportWidth = width || canvas.width;
      const exportHeight = height || canvas.height;
      
      // Create a temporary canvas for export
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = exportWidth * multiplier;
      exportCanvas.height = exportHeight * multiplier;
      
      const ctx = exportCanvas.getContext('2d');
      
      // Set background color
      ctx.fillStyle = canvas.backgroundColor || '#ffffff';
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      
      // Draw canvas content
      const dataURL = canvas.toDataURL({
        format: 'png',
        quality: options.quality || 1.0,
        left: left || 0,
        top: top || 0,
        width: exportWidth,
        height: exportHeight,
        multiplier: multiplier || 1
      });
      
      resolve(dataURL);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Export to JPEG
 * @param {Object} options - Export options
 * @returns {Promise<string>} JPEG data URL
 */
async function exportJPEG(options) {
  return new Promise((resolve, reject) => {
    try {
      const { left, top, width, height, multiplier } = options;
      
      // Get export dimensions
      const exportWidth = width || canvas.width;
      const exportHeight = height || canvas.height;
      
      const dataURL = canvas.toDataURL({
        format: 'jpeg',
        quality: options.quality || 0.92,
        left: left || 0,
        top: top || 0,
        width: exportWidth,
        height: exportHeight,
        multiplier: multiplier || 1
      });
      
      resolve(dataURL);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Export to SVG
 * @param {Object} options - Export options
 * @returns {Promise<string>} SVG string
 */
async function exportSVG(options) {
  return new Promise((resolve, reject) => {
    try {
      const { left, top, width, height, viewBox } = options;
      
      const svg = canvas.toSVG({
        left: left || 0,
        top: top || 0,
        width: width || null,
        height: height || null,
        viewBox: viewBox || null
      });
      
      resolve(svg);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Export to PDF
 * @param {Object} options - Export options
 * @returns {Promise<Blob>} PDF blob
 */
async function exportPDF(options) {
  // Check if jsPDF is available
  if (typeof jsPDF !== 'function') {
    throw new Error('jsPDF library is required for PDF export');
  }

  return new Promise((resolve, reject) => {
    try {
      const { left, top, width, height, orientation, unit } = options;
      
      // Get export dimensions
      const exportWidth = width || canvas.width;
      const exportHeight = height || canvas.height;
      
      // Calculate PDF dimensions
      const pdfWidth = unit === 'mm' ? exportWidth / 3.7795275591 : exportWidth / 72;
      const pdfHeight = unit === 'mm' ? exportHeight / 3.7795275591 : exportHeight / 72;
      
      // Create PDF
      const doc = new jsPDF({
        orientation: orientation || 'portrait',
        unit: unit || 'mm',
        format: [pdfWidth, pdfHeight]
      });
      
      // Get canvas data URL
      const dataURL = canvas.toDataURL({
        format: 'png',
        left: left || 0,
        top: top || 0,
        width: exportWidth,
        height: exportHeight
      });
      
      // Add image to PDF
      doc.addImage(dataURL, 'PNG', 0, 0, pdfWidth, pdfHeight);
      
      // Save PDF
      doc.save('canvas-export.pdf');
      
      // Return blob
      const blob = doc.output('blob');
      resolve(blob);
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Export to JSON
 * @param {Object} options - Export options
 * @returns {Promise<string>} JSON string
 */
async function exportJSON(options) {
  return new Promise((resolve, reject) => {
    try {
      const { pretty, includeDefaultValues } = options;
      
      const json = canvas.toJSON([
        'id',
        'name',
        'left',
        'top',
        'width',
        'height',
        'scaleX',
        'scaleY',
        'angle',
        'opacity',
        'fill',
        'stroke',
        'strokeWidth',
        'type',
        'text',
        'fontSize',
        'fontFamily',
        'fontWeight',
        'textAlign',
        'textBackgroundColor',
        'charSpacing',
        'lineHeight',
        'textDecoration',
        'path',
        'points',
        'src',
        'crossOrigin',
        'filters',
        'shadow',
        'visible',
        'selectable',
        'evented',
        'hasControls',
        'hasBorders',
        'hasRotatingPoint',
        'perPixelTargetFind',
        'lockMovementX',
        'lockMovementY',
        'lockRotation',
        'lockScalingX',
        'lockScalingY',
        'lockUniScaling',
        'flipX',
        'flipY'
      ]);
      
      if (pretty) {
        resolve(JSON.stringify(json, null, 2));
      } else {
        resolve(JSON.stringify(json));
      }
    } catch (error) {
      reject(error);
    }
  });
}

// ============================================================================
// Batch Export
// ============================================================================

/**
 * Export to multiple formats
 * @param {Array} formats - Array of formats
 * @param {Object} options - Export options
 * @param {Function} callback - Callback function
 * @returns {Promise<Object>} Object with exported data for each format
 */
async function exportToMultiple(formats, options = {}, callback) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    return Promise.reject(new Error('Export is disabled or canvas is not initialized'));
  }

  isExporting = true;
  const results = {};
  const errors = {};

  notifyProgress('start', { formats });

  try {
    for (const format of formats) {
      try {
        notifyProgress('formatStart', { format });
        results[format] = await exportCanvas(format, options);
        notifyProgress('formatComplete', { format });
      } catch (error) {
        errors[format] = error;
        notifyProgress('formatError', { format, error });
      }
    }

    notifyProgress('complete', { results, errors });
    
    if (callback) {
      callback(errors, results);
    }
    
    return { results, errors };
  } finally {
    isExporting = false;
  }
}

// ============================================================================
// Export with Selection
// ============================================================================

/**
 * Export selected objects
 * @param {string} format - Export format
 * @param {Object} options - Export options
 * @returns {Promise<string|Blob>} Exported data
 */
async function exportSelection(format, options = {}) {
  if (!canvas || !EXPORT_CONFIG.ENABLED) {
    throw new Error('Export is disabled or canvas is not initialized');
  }

  const selection = getSelectedObjects();
  
  if (selection.length === 0) {
    throw new Error('No objects selected');
  }

  // Create a temporary canvas with only selected objects
  const tempCanvas = document.createElement('canvas');
  const tempFabricCanvas = new fabric.Canvas(tempCanvas);
  
  // Add selected objects to temporary canvas
  selection.forEach(obj => {
    const cloned = deepClone(obj);
    tempFabricCanvas.add(cloned);
  });
  
  // Export temporary canvas
  const result = await exportCanvas.call({ canvas: tempFabricCanvas }, format, options);
  
  // Clean up
  tempFabricCanvas.dispose();
  
  return result;
}

// ============================================================================
// Export Utilities
// ============================================================================

/**
 * Download exported data
 * @param {string|Blob} data - Data to download
 * @param {string} filename - Filename
 * @param {string} mimeType - MIME type
 */
function download(data, filename, mimeType) {
  if (typeof document === 'undefined') {
    console.warn('Cannot download: document is not available');
    return;
  }

  if (typeof data === 'string') {
    // Data URL
    const link = document.createElement('a');
    link.href = data;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } else if (data instanceof Blob) {
    // Blob
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
}

/**
 * Save exported data to file
 * @param {string|Blob} data - Data to save
 * @param {string} filename - Filename
 * @param {string} mimeType - MIME type
 * @returns {Promise<void>}
 */
async function saveToFile(data, filename, mimeType) {
  if (typeof window === 'undefined' || !window.showSaveFilePicker) {
    // Fallback to download
    download(data, filename, mimeType);
    return;
  }

  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: filename,
      types: [{
        description: 'Export Files',
        accept: { [mimeType]: [`.${mimeType.split('/')[1]}`] }
      }]
    });

    const writable = await handle.createWritable();
    
    if (typeof data === 'string') {
      // Convert data URL to blob
      const response = await fetch(data);
      const blob = await response.blob();
      await writable.write(blob);
    } else {
      await writable.write(data);
    }

    await writable.close();
  } catch (error) {
    console.error('Error saving file:', error);
    // Fallback to download
    download(data, filename, mimeType);
  }
}

/**
 * Get export filename
 * @param {string} format - Export format
 * @param {string} prefix - Filename prefix
 * @returns {string} Filename
 */
function getFilename(format, prefix = 'export') {
  const timestamp = new Date().toISOString().slice(0, 10);
  return `${prefix}-${timestamp}.${format}`;
}

/**
 * Get MIME type for format
 * @param {string} format - Export format
 * @returns {string} MIME type
 */
function getMimeType(format) {
  const mimeTypes = {
    png: 'image/png',
    jpeg: 'image/jpeg',
    svg: 'image/svg+xml',
    pdf: 'application/pdf',
    json: 'application/json'
  };
  return mimeTypes[format] || 'application/octet-stream';
}

// ============================================================================
// Export State
// ============================================================================

/**
 * Check if currently exporting
 * @returns {boolean} True if exporting
 */
function isCurrentlyExporting() {
  return isExporting;
}

/**
 * Get supported formats
 * @returns {Array} Supported formats
 */
function getSupportedFormats() {
  return [...EXPORT_CONFIG.FORMATS];
}

/**
 * Check if format is supported
 * @param {string} format - Format to check
 * @returns {boolean} True if supported
 */
function isFormatSupported(format) {
  return EXPORT_CONFIG.FORMATS.includes(format);
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add an export listener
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
 * Remove an export listener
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
  if (!EXPORT_CONFIG.ENABLE_PROGRESS) return;

  listeners.forEach(listener => {
    try {
      listener(type, data);
    } catch (error) {
      console.error('Error in export listener:', error);
    }
  });
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get selected objects
 * @returns {Array} Selected objects
 */
function getSelectedObjects() {
  if (!canvas) return [];

  const activeObject = canvas.getActiveObject();
  
  if (!activeObject) {
    return [];
  }

  if (activeObject.type === 'activeSelection') {
    return activeObject.getObjects();
  }

  return [activeObject];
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
  
  // Handle Fabric.js objects
  if (obj.toObject) {
    return obj.toObject();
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
 * Clean up export tools
 */
function cleanup() {
  canvas = null;
  listeners = [];
  isExporting = false;
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  EXPORT_CONFIG,
  
  // Initialization
  initExport,
  
  // Export functions
  exportToPNG,
  exportToJPEG,
  exportToSVG,
  exportToPDF,
  exportToJSON,
  exportCanvas,
  
  // Batch export
  exportToMultiple,
  
  // Export with selection
  exportSelection,
  
  // Export utilities
  download,
  saveToFile,
  getFilename,
  getMimeType,
  
  // Export state
  isCurrentlyExporting,
  getSupportedFormats,
  isFormatSupported,
  
  // Event listeners
  addListener,
  removeListener,
  
  // Cleanup
  cleanup
};
