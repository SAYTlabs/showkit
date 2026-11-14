/**
 * Canvas Manager
 * Handles Fabric.js canvas initialization, resizing, and viewport management
 * 
 * @module editor/core/canvas
 */

// ============================================================================
// Configuration
// ============================================================================

const CANVAS_CONFIG = {
  // Default canvas dimensions (matches typical slide size)
  DEFAULT_WIDTH: 1920,
  DEFAULT_HEIGHT: 1080,
  
  // Background color
  BACKGROUND_COLOR: '#ffffff',
  
  // Selection color
  SELECTION_COLOR: 'rgba(66, 133, 244, 0.3)',
  SELECTION_BORDER_COLOR: '#4285f4',
  SELECTION_BORDER_WIDTH: 2,
  
  // Minimum canvas dimensions
  MIN_WIDTH: 800,
  MIN_HEIGHT: 600
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let container = null;
let isInitialized = false;
let isLoading = false;
let loadCallbacks = [];
let errorCallbacks = [];

// ============================================================================
// Fabric.js Loading
// ============================================================================

/**
 * Load Fabric.js from CDN with local fallback
 * @param {Function} onSuccess - Callback when Fabric.js is loaded
 * @param {Function} onError - Callback when loading fails
 */
function loadFabric(onSuccess, onError) {
  // If already loaded, call success callback immediately
  if (window.fabric && window.fabric.Canvas) {
    onSuccess();
    return;
  }

  // If already loading, add callbacks to queue
  if (isLoading) {
    loadCallbacks.push(onSuccess);
    errorCallbacks.push(onError);
    return;
  }

  isLoading = true;

  // Show loading indicator
  showLoadingIndicator();

  // Try CDN first
  const cdnScript = document.createElement('script');
  cdnScript.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
  cdnScript.onload = () => {
    hideLoadingIndicator();
    isLoading = false;
    onSuccess();
    // Execute queued callbacks
    loadCallbacks.forEach(cb => cb());
    loadCallbacks = [];
  };
  cdnScript.onerror = () => {
    // CDN failed, try local fallback
    const localScript = document.createElement('script');
    localScript.src = '/lib/fabric.min.js';
    localScript.onload = () => {
      hideLoadingIndicator();
      isLoading = false;
      onSuccess();
      loadCallbacks.forEach(cb => cb());
      loadCallbacks = [];
    };
    localScript.onerror = () => {
      hideLoadingIndicator();
      isLoading = false;
      onError(new Error('Failed to load Fabric.js from CDN and local fallback'));
      errorCallbacks.forEach(cb => cb(new Error('Failed to load Fabric.js')));
      errorCallbacks = [];
    };
    document.head.appendChild(localScript);
  };
  document.head.appendChild(cdnScript);
}

/**
 * Show loading indicator
 */
function showLoadingIndicator() {
  const indicator = document.getElementById('fabric-loading-indicator');
  if (indicator) return;

  const div = document.createElement('div');
  div.id = 'fabric-loading-indicator';
  div.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: rgba(0, 0, 0, 0.8);
    color: white;
    padding: 20px 40px;
    border-radius: 8px;
    z-index: 9999;
    font-family: Arial, sans-serif;
    font-size: 16px;
  `;
  div.textContent = 'Loading Fabric.js...';
  
  // Add spinner
  const spinner = document.createElement('div');
  spinner.style.cssText = `
    width: 30px;
    height: 30px;
    border: 3px solid rgba(255, 255, 255, 0.3);
    border-top-color: white;
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin: 20px auto 0;
  `;
  div.appendChild(spinner);
  
  // Add animation style
  const style = document.createElement('style');
  style.textContent = `
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `;
  document.head.appendChild(style);
  
  document.body.appendChild(div);
}

/**
 * Hide loading indicator
 */
function hideLoadingIndicator() {
  const indicator = document.getElementById('fabric-loading-indicator');
  if (indicator) {
    indicator.remove();
  }
}

// ============================================================================
// Canvas Initialization
// ============================================================================

/**
 * Initialize the Fabric.js canvas
 * @param {HTMLElement|string} containerElement - Container element or its ID
 * @param {Object} options - Canvas options
 * @param {Function} callback - Callback when canvas is ready
 */
function initCanvas(containerElement, options = {}, callback = () => {}) {
  // Get container element
  if (typeof containerElement === 'string') {
    container = document.getElementById(containerElement);
  } else {
    container = containerElement;
  }

  if (!container) {
    console.error('Canvas container not found');
    callback(new Error('Container not found'));
    return;
  }

  // Load Fabric.js if not already loaded
  loadFabric(
    () => {
      try {
        // Create canvas
        canvas = new fabric.Canvas(container, {
          width: options.width || CANVAS_CONFIG.DEFAULT_WIDTH,
          height: options.height || CANVAS_CONFIG.DEFAULT_HEIGHT,
          backgroundColor: options.backgroundColor || CANVAS_CONFIG.BACKGROUND_COLOR,
          selectionColor: CANVAS_CONFIG.SELECTION_COLOR,
          selectionBorderColor: CANVAS_CONFIG.SELECTION_BORDER_COLOR,
          selectionLineWidth: CANVAS_CONFIG.SELECTION_BORDER_WIDTH,
          preserveObjectStacking: true,
          skipTargetFind: false
        });

        // Configure canvas
        configureCanvas();

        // Set up event listeners
        setupEventListeners();

        // Set up resize observer
        setupResizeObserver();

        isInitialized = true;
        callback(null, canvas);
      } catch (error) {
        console.error('Failed to initialize canvas:', error);
        callback(error);
      }
    },
    (error) => {
      console.error('Failed to load Fabric.js:', error);
      callback(error);
    }
  );
}

/**
 * Configure canvas settings
 */
function configureCanvas() {
  if (!canvas) return;

  // Enable object caching for better performance
  fabric.Object.prototype.objectCaching = true;

  // Configure selection
  canvas.selection = true;
  canvas.selectionColor = CANVAS_CONFIG.SELECTION_COLOR;
  canvas.selectionBorderColor = CANVAS_CONFIG.SELECTION_BORDER_COLOR;
  canvas.selectionLineWidth = CANVAS_CONFIG.SELECTION_BORDER_WIDTH;

  // Configure controls
  fabric.Object.prototype.transparentCorners = false;
  fabric.Object.prototype.cornerColor = '#4285f4';
  fabric.Object.prototype.cornerSize = 12;
  fabric.Object.prototype.cornerStyle = 'rect';
  fabric.Object.prototype.borderColor = '#4285f4';
  fabric.Object.prototype.borderScaleFactor = 1.5;

  // Configure rotation
  fabric.Object.prototype.hasRotatingPoint = true;
  fabric.Object.prototype.rotatingPointOffset = 30;

  // Configure origin
  fabric.Object.prototype.originX = 'left';
  fabric.Object.prototype.originY = 'top';

  // Configure padding
  fabric.Object.prototype.padding = 5;
}

/**
 * Set up canvas event listeners
 */
function setupEventListeners() {
  if (!canvas) return;

  // Selection events
  canvas.on('selection:created', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('selection:created', e);
    }
  });

  canvas.on('selection:updated', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('selection:updated', e);
    }
  });

  canvas.on('selection:cleared', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('selection:cleared', e);
    }
  });

  // Object events
  canvas.on('object:added', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('object:added', e);
    }
  });

  canvas.on('object:removed', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('object:removed', e);
    }
  });

  canvas.on('object:modified', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('object:modified', e);
    }
  });

  canvas.on('object:moving', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('object:moving', e);
    }
  });

  canvas.on('object:scaling', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('object:scaling', e);
    }
  });

  canvas.on('object:rotating', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('object:rotating', e);
    }
  });

  // Mouse events
  canvas.on('mouse:down', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('mouse:down', e);
    }
  });

  canvas.on('mouse:move', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('mouse:move', e);
    }
  });

  canvas.on('mouse:up', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('mouse:up', e);
    }
  });

  // Touch events
  canvas.on('touch:gesture', (e) => {
    if (window.editorEvents) {
      window.editorEvents.emit('touch:gesture', e);
    }
  });
}

/**
 * Set up resize observer for container
 */
function setupResizeObserver() {
  if (!container || !window.ResizeObserver) return;

  const observer = new ResizeObserver((entries) => {
    for (let entry of entries) {
      const { width, height } = entry.contentRect;
      resizeCanvas(width, height);
    }
  });

  observer.observe(container);

  // Store observer for cleanup
  if (!window._resizeObservers) {
    window._resizeObservers = [];
  }
  window._resizeObservers.push(observer);
}

// ============================================================================
// Canvas Operations
// ============================================================================

/**
 * Get the canvas instance
 * @returns {fabric.Canvas|null} The canvas instance
 */
function getCanvas() {
  return canvas;
}

/**
 * Check if canvas is initialized
 * @returns {boolean} True if canvas is initialized
 */
function isCanvasInitialized() {
  return isInitialized;
}

/**
 * Resize the canvas
 * @param {number} width - New width
 * @param {number} height - New height
 */
function resizeCanvas(width, height) {
  if (!canvas) return;

  // Enforce minimum dimensions
  const newWidth = Math.max(width, CANVAS_CONFIG.MIN_WIDTH);
  const newHeight = Math.max(height, CANVAS_CONFIG.MIN_HEIGHT);

  canvas.setWidth(newWidth);
  canvas.setHeight(newHeight);

  // Re-render
  canvas.renderAll();

  if (window.editorEvents) {
    window.editorEvents.emit('canvas:resized', { width: newWidth, height: newHeight });
  }
}

/**
 * Clear the canvas
 */
function clearCanvas() {
  if (!canvas) return;

  canvas.clear();
  canvas.renderAll();

  if (window.editorEvents) {
    window.editorEvents.emit('canvas:cleared');
  }
}

/**
 * Render all objects on the canvas
 */
function renderAll() {
  if (!canvas) return;
  canvas.renderAll();
}

/**
 * Get canvas dimensions
 * @returns {Object} Canvas dimensions
 */
function getCanvasDimensions() {
  if (!canvas) return { width: 0, height: 0 };
  return {
    width: canvas.getWidth(),
    height: canvas.getHeight()
  };
}

/**
 * Get canvas background color
 * @returns {string} Background color
 */
function getBackgroundColor() {
  if (!canvas) return CANVAS_CONFIG.BACKGROUND_COLOR;
  return canvas.backgroundColor;
}

/**
 * Set canvas background color
 * @param {string} color - New background color
 */
function setBackgroundColor(color) {
  if (!canvas) return;
  canvas.backgroundColor = color;
  canvas.renderAll();
}

// ============================================================================
// Viewport Management
// ============================================================================

let zoomLevel = 1;
let panOffset = { x: 0, y: 0 };

const VIEWPORT_CONFIG = {
  MIN_ZOOM: 0.1,
  MAX_ZOOM: 3.0,
  ZOOM_STEP: 0.1,
  DEFAULT_ZOOM: 1.0
};

/**
 * Set zoom level
 * @param {number} level - Zoom level (0.1 to 3.0)
 * @param {Object} centerPoint - Optional center point for zoom
 */
function setZoom(level, centerPoint = null) {
  if (!canvas) return;

  // Clamp zoom level
  zoomLevel = Math.max(VIEWPORT_CONFIG.MIN_ZOOM, 
                       Math.min(VIEWPORT_CONFIG.MAX_ZOOM, level));

  if (centerPoint) {
    // Zoom centered on a specific point
    const center = canvas.getCenter();
    const point = new fabric.Point(centerPoint.x, centerPoint.y);
    canvas.zoomToPoint(point, zoomLevel);
  } else {
    // Simple zoom
    canvas.setZoom(zoomLevel);
  }

  canvas.renderAll();

  if (window.editorEvents) {
    window.editorEvents.emit('viewport:zoom', { level: zoomLevel });
  }
}

/**
 * Get current zoom level
 * @returns {number} Current zoom level
 */
function getZoom() {
  return zoomLevel;
}

/**
 * Zoom in
 * @param {Object} centerPoint - Optional center point
 */
function zoomIn(centerPoint = null) {
  setZoom(zoomLevel + VIEWPORT_CONFIG.ZOOM_STEP, centerPoint);
}

/**
 * Zoom out
 * @param {Object} centerPoint - Optional center point
 */
function zoomOut(centerPoint = null) {
  setZoom(zoomLevel - VIEWPORT_CONFIG.ZOOM_STEP, centerPoint);
}

/**
 * Reset zoom to default
 */
function resetZoom() {
  setZoom(VIEWPORT_CONFIG.DEFAULT_ZOOM);
  setPan(0, 0);
}

/**
 * Pan the canvas
 * @param {number} dx - Horizontal pan amount
 * @param {number} dy - Vertical pan amount
 */
function pan(dx, dy) {
  if (!canvas) return;

  panOffset.x += dx;
  panOffset.y += dy;

  const vpt = canvas.viewportTransform;
  if (vpt) {
    vpt[4] += dx;
    vpt[5] += dy;
    canvas.setViewportTransform(vpt);
  }

  canvas.renderAll();

  if (window.editorEvents) {
    window.editorEvents.emit('viewport:pan', { x: panOffset.x, y: panOffset.y });
  }
}

/**
 * Set pan offset
 * @param {number} x - Horizontal pan offset
 * @param {number} y - Vertical pan offset
 */
function setPan(x, y) {
  if (!canvas) return;

  panOffset.x = x;
  panOffset.y = y;

  const vpt = canvas.viewportTransform;
  if (vpt) {
    vpt[4] = x;
    vpt[5] = y;
    canvas.setViewportTransform(vpt);
  }

  canvas.renderAll();
}

/**
 * Get pan offset
 * @returns {Object} Pan offset
 */
function getPan() {
  return { ...panOffset };
}

/**
 * Get viewport transformation
 * @returns {Array|null} Viewport transformation matrix
 */
function getViewportTransform() {
  if (!canvas) return null;
  return canvas.viewportTransform ? [...canvas.viewportTransform] : null;
}

/**
 * Set viewport transformation
 * @param {Array} transform - Viewport transformation matrix
 */
function setViewportTransform(transform) {
  if (!canvas) return;
  canvas.setViewportTransform(transform);
  canvas.renderAll();
}

/**
 * Apply zoom and pan to canvas
 */
function applyZoomPan() {
  if (!canvas) return;

  const vpt = [
    zoomLevel, 0, 0, zoomLevel,
    panOffset.x, panOffset.y
  ];
  canvas.setViewportTransform(vpt);
  canvas.renderAll();
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Destroy the canvas and clean up
 */
function destroyCanvas() {
  if (!canvas) return;

  // Remove event listeners
  canvas.off();

  // Clean up resize observers
  if (window._resizeObservers) {
    window._resizeObservers.forEach(observer => observer.disconnect());
    window._resizeObservers = [];
  }

  // Clear canvas
  canvas.dispose();
  canvas = null;
  container = null;
  isInitialized = false;
  zoomLevel = 1;
  panOffset = { x: 0, y: 0 };
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Fabric.js loading
  loadFabric,
  
  // Canvas initialization
  initCanvas,
  getCanvas,
  isCanvasInitialized,
  
  // Canvas operations
  resizeCanvas,
  clearCanvas,
  renderAll,
  getCanvasDimensions,
  getBackgroundColor,
  setBackgroundColor,
  
  // Viewport management
  setZoom,
  getZoom,
  zoomIn,
  zoomOut,
  resetZoom,
  pan,
  setPan,
  getPan,
  getViewportTransform,
  setViewportTransform,
  applyZoomPan,
  
  // Cleanup
  destroyCanvas,
  
  // Configuration
  CANVAS_CONFIG,
  VIEWPORT_CONFIG
};
