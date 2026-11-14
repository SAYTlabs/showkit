/**
 * Main Editor
 * Central editor class that integrates all components
 * 
 * @module editor/editor
 */

// ============================================================================
// Configuration
// ============================================================================

const EDITOR_CONFIG = {
  // Editor version
  VERSION: '2.0.0',
  
  // Enable editor
  ENABLED: true,
  
  // Editor name
  NAME: 'Showkit WYSIWYG Editor',
  
  // Default canvas size
  CANVAS_WIDTH: 1200,
  CANVAS_HEIGHT: 800,
  
  // Default canvas background
  CANVAS_BACKGROUND: '#ffffff',
  
  // Enable grid
  ENABLE_GRID: true,
  
  // Grid size
  GRID_SIZE: 20,
  
  // Grid color
  GRID_COLOR: '#f0f0f0',
  
  // Enable snapping
  ENABLE_SNAPPING: true,
  
  // Enable zoom
  ENABLE_ZOOM: true,
  
  // Enable pan
  ENABLE_PAN: true,
  
  // Enable keyboard shortcuts
  ENABLE_KEYBOARD: true,
  
  // Enable context menu
  ENABLE_CONTEXT_MENU: true,
  
  // Enable status bar
  ENABLE_STATUS_BAR: true,
  
  // Enable toolbar
  ENABLE_TOOLBAR: true,
  
  // Enable palette
  ENABLE_PALETTE: true,
  
  // Enable properties
  ENABLE_PROPERTIES: true,
  
  // Enable notifications
  ENABLE_NOTIFICATIONS: true,
  
  // Enable history
  ENABLE_HISTORY: true,
  
  // Maximum history states
  MAX_HISTORY_STATES: 100,
  
  // Enable auto-save
  ENABLE_AUTO_SAVE: false,
  
  // Auto-save interval (ms)
  AUTO_SAVE_INTERVAL: 30000,
  
  // Enable touch support
  ENABLE_TOUCH: true,
  
  // Enable drag and drop
  ENABLE_DRAG_DROP: true,
  
  // Enable copy/paste
  ENABLE_COPY_PASTE: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let editorElement = null;
let isInitialized = false;
let isReady = false;
let spec = null;
let currentFile = null;
let autoSaveTimer = null;

// Component instances
let canvasInstance = null;
let stateInstance = null;
let specInstance = null;
let modulesInstance = null;
let historyInstance = null;
let keyboardInstance = null;
let clipboardInstance = null;
let selectionInstance = null;
let zoomInstance = null;
let snappingInstance = null;
let dragdropInstance = null;
let helpersInstance = null;
let alignInstance = null;
let arrangeInstance = null;
let exportInstance = null;
let importInstance = null;
let paletteInstance = null;
let propertiesInstance = null;
let toolbarInstance = null;
let statusBarInstance = null;
let contextMenuInstance = null;
let modalInstance = null;
let notificationInstance = null;
let uiManagerInstance = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize editor
 * @param {Object} options - Editor options
 * @returns {Promise} Initialization promise
 */
async function init(options = {}) {
  if (isInitialized) {
    console.warn('Editor is already initialized');
    return Promise.resolve();
  }

  // Merge options
  const mergedOptions = { ...EDITOR_CONFIG, ...options };
  
  // Create editor element
  createEditorElement(mergedOptions);
  
  // Initialize Fabric.js canvas
  await initCanvas(mergedOptions);
  
  // Initialize core modules
  await initCoreModules(mergedOptions);
  
  // Initialize UI modules
  await initUIModules(mergedOptions);
  
  // Initialize tools
  await initTools(mergedOptions);
  
  // Initialize utils
  await initUtils(mergedOptions);
  
  // Set up event listeners
  setupEventListeners(mergedOptions);
  
  // Set up auto-save
  if (mergedOptions.ENABLE_AUTO_SAVE) {
    setupAutoSave(mergedOptions);
  }
  
  isInitialized = true;
  isReady = true;
  
  console.log('Editor initialized');
  
  // Show notification
  showNotification('Editor ready', { type: 'success', duration: 2000 });
  
  return Promise.resolve();
}

/**
 * Create editor element
 * @param {Object} options - Editor options
 */
function createEditorElement(options) {
  if (typeof document === 'undefined') return;

  // Create editor container
  editorElement = document.createElement('div');
  editorElement.id = 'showkit-editor';
  editorElement.className = 'showkit-editor';
  
  // Set styles
  editorElement.style.cssText = `
    position: relative;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background-color: ${options.BACKGROUND_COLOR || '#f5f5f5'};
  `;
  
  // Create canvas container
  const canvasContainer = document.createElement('div');
  canvasContainer.id = 'showkit-canvas-container';
  canvasContainer.className = 'showkit-canvas-container';
  canvasContainer.style.cssText = `
    position: relative;
    flex: 1;
    overflow: hidden;
  `;
  
  // Create canvas element
  const canvasEl = document.createElement('canvas');
  canvasEl.id = 'showkit-canvas';
  canvasEl.className = 'showkit-canvas';
  canvasEl.width = options.CANVAS_WIDTH || EDITOR_CONFIG.CANVAS_WIDTH;
  canvasEl.height = options.CANVAS_HEIGHT || EDITOR_CONFIG.CANVAS_HEIGHT;
  canvasEl.style.cssText = `
    background-color: ${options.CANVAS_BACKGROUND || EDITOR_CONFIG.CANVAS_BACKGROUND};
  `;
  
  canvasContainer.appendChild(canvasEl);
  editorElement.appendChild(canvasContainer);
  
  // Add to document
  document.body.appendChild(editorElement);
  
  // Store canvas element
  canvas = canvasEl;
}

/**
 * Initialize Fabric.js canvas
 * @param {Object} options - Editor options
 * @returns {Promise}
 */
async function initCanvas(options) {
  return new Promise((resolve, reject) => {
    try {
      // Check if Fabric.js is loaded
      if (typeof fabric === 'undefined') {
        // Load Fabric.js from CDN
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
        script.onload = () => {
          createFabricCanvas(options);
          resolve();
        };
        script.onerror = () => {
          reject(new Error('Failed to load Fabric.js'));
        };
        document.head.appendChild(script);
      } else {
        createFabricCanvas(options);
        resolve();
      }
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Create Fabric.js canvas
 * @param {Object} options - Editor options
 */
function createFabricCanvas(options) {
  // Create Fabric.js canvas
  canvasInstance = new fabric.Canvas('showkit-canvas', {
    width: options.CANVAS_WIDTH || EDITOR_CONFIG.CANVAS_WIDTH,
    height: options.CANVAS_HEIGHT || EDITOR_CONFIG.CANVAS_HEIGHT,
    backgroundColor: options.CANVAS_BACKGROUND || EDITOR_CONFIG.CANVAS_BACKGROUND,
    selection: true,
    preserveObjectStacking: true
  });
  
  // Enable grid if configured
  if (options.ENABLE_GRID) {
    enableGrid();
  }
  
  // Enable snapping if configured
  if (options.ENABLE_SNAPPING) {
    enableSnapping();
  }
  
  // Enable zoom if configured
  if (options.ENABLE_ZOOM) {
    enableZoom();
  }
  
  // Enable pan if configured
  if (options.ENABLE_PAN) {
    enablePan();
  }
  
  // Enable keyboard if configured
  if (options.ENABLE_KEYBOARD) {
    enableKeyboard();
  }
  
  // Enable drag and drop if configured
  if (options.ENABLE_DRAG_DROP) {
    enableDragDrop();
  }
  
  // Enable copy/paste if configured
  if (options.ENABLE_COPY_PASTE) {
    enableCopyPaste();
  }
  
  // Enable touch if configured
  if (options.ENABLE_TOUCH) {
    enableTouch();
  }
  
  console.log('Fabric.js canvas created');
}

/**
 * Initialize core modules
 * @param {Object} options - Editor options
 * @returns {Promise}
 */
async function initCoreModules(options) {
  return new Promise((resolve) => {
    try {
      // Initialize state
      const state = require('./core/state');
      state.init(canvasInstance);
      stateInstance = state;
      
      // Initialize spec
      const spec = require('./core/spec');
      spec.init(canvasInstance);
      specInstance = spec;
      
      // Initialize modules
      const modules = require('./core/modules');
      modules.init(canvasInstance);
      modulesInstance = modules;
      
      // Initialize history
      const history = require('./core/history');
      history.init(canvasInstance, { maxStates: options.MAX_HISTORY_STATES });
      historyInstance = history;
      
      // Initialize keyboard
      const keyboard = require('./core/keyboard');
      keyboard.init(canvasInstance);
      keyboardInstance = keyboard;
      
      // Initialize clipboard
      const clipboard = require('./core/clipboard');
      clipboard.init(canvasInstance);
      clipboardInstance = clipboard;
      
      // Initialize selection
      const selection = require('./core/selection');
      selection.init(canvasInstance);
      selectionInstance = selection;
      
      console.log('Core modules initialized');
      resolve();
    } catch (error) {
      console.error('Failed to initialize core modules:', error);
      resolve();
    }
  });
}

/**
 * Initialize UI modules
 * @param {Object} options - Editor options
 * @returns {Promise}
 */
async function initUIModules(options) {
  return new Promise((resolve) => {
    try {
      // Initialize UI manager
      const uiManager = require('./ui/ui-manager');
      uiManager.initUI(canvasInstance);
      uiManagerInstance = uiManager;
      
      // Initialize palette
      const palette = require('./components/palette');
      palette.init(canvasInstance);
      paletteInstance = palette;
      
      // Initialize properties
      const properties = require('./components/properties');
      properties.init(canvasInstance);
      propertiesInstance = properties;
      
      // Initialize toolbar
      const toolbar = require('./components/toolbar');
      toolbar.init(canvasInstance);
      toolbarInstance = toolbar;
      
      // Initialize status bar
      const statusBar = require('./components/status-bar');
      statusBar.init(canvasInstance);
      statusBarInstance = statusBar;
      
      // Initialize context menu
      const contextMenu = require('./components/context-menu');
      contextMenu.init(canvasInstance);
      contextMenuInstance = contextMenu;
      
      // Initialize modal
      const modal = require('./components/modal');
      modal.init(canvasInstance);
      modalInstance = modal;
      
      // Initialize notification
      const notification = require('./components/notification');
      notification.init(canvasInstance);
      notificationInstance = notification;
      
      console.log('UI modules initialized');
      resolve();
    } catch (error) {
      console.error('Failed to initialize UI modules:', error);
      resolve();
    }
  });
}

/**
 * Initialize tools
 * @param {Object} options - Editor options
 * @returns {Promise}
 */
async function initTools(options) {
  return new Promise((resolve) => {
    try {
      // Initialize align
      const align = require('./tools/align');
      align.init(canvasInstance);
      alignInstance = align;
      
      // Initialize arrange
      const arrange = require('./tools/arrange');
      arrange.init(canvasInstance);
      arrangeInstance = arrange;
      
      // Initialize export
      const exportTools = require('./tools/export');
      exportTools.init(canvasInstance);
      exportInstance = exportTools;
      
      // Initialize import
      const importTools = require('./tools/import');
      importTools.init(canvasInstance);
      importInstance = importTools;
      
      console.log('Tools initialized');
      resolve();
    } catch (error) {
      console.error('Failed to initialize tools:', error);
      resolve();
    }
  });
}

/**
 * Initialize utils
 * @param {Object} options - Editor options
 * @returns {Promise}
 */
async function initUtils(options) {
  return new Promise((resolve) => {
    try {
      // Initialize zoom
      const zoom = require('./utils/zoom');
      zoom.init(canvasInstance);
      zoomInstance = zoom;
      
      // Initialize snapping
      const snapping = require('./utils/snapping');
      snapping.init(canvasInstance);
      snappingInstance = snapping;
      
      // Initialize dragdrop
      const dragdrop = require('./utils/dragdrop');
      dragdrop.init(canvasInstance);
      dragdropInstance = dragdrop;
      
      // Initialize helpers
      const helpers = require('./utils/helpers');
      helpers.init(canvasInstance);
      helpersInstance = helpers;
      
      console.log('Utils initialized');
      resolve();
    } catch (error) {
      console.error('Failed to initialize utils:', error);
      resolve();
    }
  });
}

// ============================================================================
// Feature Enablers
// ============================================================================

/**
 * Enable grid
 */
function enableGrid() {
  if (!canvasInstance) return;
  
  // Create grid pattern
  const gridSize = EDITOR_CONFIG.GRID_SIZE;
  const gridColor = EDITOR_CONFIG.GRID_COLOR;
  
  // Create grid background
  const gridPattern = new fabric.Pattern({
    source: createGridCanvas(gridSize, gridColor),
    repeat: 'repeat'
  });
  
  canvasInstance.setBackgroundColor(gridPattern, () => {
    canvasInstance.renderAll();
  });
}

/**
 * Create grid canvas
 * @param {number} size - Grid size
 * @param {string} color - Grid color
 * @returns {HTMLCanvasElement} Grid canvas
 */
function createGridCanvas(size, color) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  
  const ctx = canvas.getContext('2d');
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, 0);
  ctx.lineTo(size, size);
  ctx.lineTo(0, size);
  ctx.closePath();
  ctx.stroke();
  
  return canvas;
}

/**
 * Enable snapping
 */
function enableSnapping() {
  if (!canvasInstance || !snappingInstance) return;
  
  snappingInstance.enableSnapping();
}

/**
 * Enable zoom
 */
function enableZoom() {
  if (!canvasInstance || !zoomInstance) return;
  
  zoomInstance.enableZoom();
}

/**
 * Enable pan
 */
function enablePan() {
  if (!canvasInstance) return;
  
  // Enable pan with middle mouse button or space + drag
  canvasInstance.on('mouse:down', (e) => {
    if (e.e && (e.e.button === 1 || e.e.key === ' ')) {
      canvasInstance.setCursor('grab');
      canvasInstance.isDragging = true;
      canvasInstance.lastPosX = e.e.clientX;
      canvasInstance.lastPosY = e.e.clientY;
    }
  });
  
  canvasInstance.on('mouse:move', (e) => {
    if (canvasInstance.isDragging) {
      const deltaX = e.e.clientX - canvasInstance.lastPosX;
      const deltaY = e.e.clientY - canvasInstance.lastPosY;
      
      const viewportTransform = canvasInstance.viewportTransform;
      viewportTransform[4] += deltaX;
      viewportTransform[5] += deltaY;
      
      canvasInstance.setViewportTransform(viewportTransform);
      canvasInstance.renderAll();
      
      canvasInstance.lastPosX = e.e.clientX;
      canvasInstance.lastPosY = e.e.clientY;
    }
  });
  
  canvasInstance.on('mouse:up', () => {
    canvasInstance.isDragging = false;
    canvasInstance.setCursor('default');
  });
}

/**
 * Enable keyboard
 */
function enableKeyboard() {
  if (!canvasInstance || !keyboardInstance) return;
  
  keyboardInstance.enableKeyboard();
}

/**
 * Enable drag and drop
 */
function enableDragDrop() {
  if (!canvasInstance || !dragdropInstance) return;
  
  dragdropInstance.enableDragDrop();
}

/**
 * Enable copy/paste
 */
function enableCopyPaste() {
  if (!canvasInstance || !clipboardInstance) return;
  
  clipboardInstance.enableClipboard();
}

/**
 * Enable touch
 */
function enableTouch() {
  if (!canvasInstance) return;
  
  // Enable touch events
  canvasInstance.on('touch:gesture', (e) => {
    // Handle pinch to zoom
    if (e.e && e.e.touches && e.e.touches.length === 2) {
      const touch1 = e.e.touches[0];
      const touch2 = e.e.touches[1];
      
      const dx = touch2.clientX - touch1.clientX;
      const dy = touch2.clientY - touch1.clientY;
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      // Store initial distance
      if (!canvasInstance.initialDistance) {
        canvasInstance.initialDistance = distance;
        canvasInstance.initialZoom = canvasInstance.getZoom();
      }
      
      // Calculate zoom
      const zoom = canvasInstance.initialZoom * (distance / canvasInstance.initialDistance);
      canvasInstance.setZoom(zoom);
      canvasInstance.renderAll();
    }
  });
  
  canvasInstance.on('touch:end', () => {
    canvasInstance.initialDistance = null;
    canvasInstance.initialZoom = null;
  });
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Set up event listeners
 * @param {Object} options - Editor options
 */
function setupEventListeners(options) {
  if (!canvasInstance) return;
  
  // Canvas selection change
  canvasInstance.on('selection:created', handleSelectionChange);
  canvasInstance.on('selection:updated', handleSelectionChange);
  canvasInstance.on('selection:cleared', handleSelectionCleared);
  
  // Canvas object events
  canvasInstance.on('object:added', handleObjectAdded);
  canvasInstance.on('object:removed', handleObjectRemoved);
  canvasInstance.on('object:modified', handleObjectModified);
  
  // Canvas mouse events
  canvasInstance.on('mouse:down', handleMouseDown);
  canvasInstance.on('mouse:up', handleMouseUp);
  
  // Canvas zoom/pan events
  canvasInstance.on('mouse:wheel', handleMouseWheel);
  
  // Keyboard events
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', handleKeyDown);
  }
  
  // Window resize
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleResize);
  }
}

/**
 * Handle selection change
 * @param {Event} e - Event
 */
function handleSelectionChange(e) {
  if (propertiesInstance && propertiesInstance.updateSelection) {
    propertiesInstance.updateSelection(e.selected);
  }
  
  if (toolbarInstance && toolbarInstance.updateSelection) {
    toolbarInstance.updateSelection(e.selected);
  }
  
  if (statusBarInstance && statusBarInstance.updateSelection) {
    statusBarInstance.updateSelection(e.selected);
  }
}

/**
 * Handle selection cleared
 * @param {Event} e - Event
 */
function handleSelectionCleared(e) {
  if (propertiesInstance && propertiesInstance.clearSelection) {
    propertiesInstance.clearSelection();
  }
  
  if (toolbarInstance && toolbarInstance.clearSelection) {
    toolbarInstance.clearSelection();
  }
  
  if (statusBarInstance && statusBarInstance.clearSelection) {
    statusBarInstance.clearSelection();
  }
}

/**
 * Handle object added
 * @param {Event} e - Event
 */
function handleObjectAdded(e) {
  if (statusBarInstance && statusBarInstance.updateObjectCount) {
    statusBarInstance.updateObjectCount();
  }
  
  // Add to history
  if (historyInstance && historyInstance.addState) {
    historyInstance.addState();
  }
}

/**
 * Handle object removed
 * @param {Event} e - Event
 */
function handleObjectRemoved(e) {
  if (statusBarInstance && statusBarInstance.updateObjectCount) {
    statusBarInstance.updateObjectCount();
  }
  
  // Add to history
  if (historyInstance && historyInstance.addState) {
    historyInstance.addState();
  }
}

/**
 * Handle object modified
 * @param {Event} e - Event
 */
function handleObjectModified(e) {
  if (propertiesInstance && propertiesInstance.updateObject) {
    propertiesInstance.updateObject(e.target);
  }
  
  // Add to history
  if (historyInstance && historyInstance.addState) {
    historyInstance.addState();
  }
}

/**
 * Handle mouse down
 * @param {Event} e - Event
 */
function handleMouseDown(e) {
  if (contextMenuInstance && contextMenuInstance.hide) {
    contextMenuInstance.hide();
  }
}

/**
 * Handle mouse up
 * @param {Event} e - Event
 */
function handleMouseUp(e) {
  // Check for right-click
  if (e.e && e.e.button === 2) {
    if (contextMenuInstance && contextMenuInstance.show) {
      contextMenuInstance.show(e);
    }
  }
}

/**
 * Handle mouse wheel
 * @param {Event} e - Event
 */
function handleMouseWheel(e) {
  if (statusBarInstance && statusBarInstance.updateZoom) {
    statusBarInstance.updateZoom();
  }
}

/**
 * Handle key down
 * @param {Event} e - Event
 */
function handleKeyDown(e) {
  // Handle global keyboard shortcuts
  switch (e.key) {
    case 'Escape':
      if (modalInstance && modalInstance.hide) {
        modalInstance.hide();
      }
      if (contextMenuInstance && contextMenuInstance.hide) {
        contextMenuInstance.hide();
      }
      break;
    
    case 's':
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        save();
      }
      break;
    
    case 'o':
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        open();
      }
      break;
    
    case 'z':
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (historyInstance && historyInstance.undo) {
          historyInstance.undo();
        }
      }
      break;
    
    case 'y':
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (historyInstance && historyInstance.redo) {
          historyInstance.redo();
        }
      }
      break;
  }
}

/**
 * Handle window resize
 * @param {Event} e - Event
 */
function handleResize(e) {
  // Update layout on resize
  if (uiManagerInstance && uiManagerInstance.updateLayout) {
    uiManagerInstance.updateLayout();
  }
}

// ============================================================================
// Auto-Save
// ============================================================================

/**
 * Set up auto-save
 * @param {Object} options - Editor options
 */
function setupAutoSave(options) {
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer);
  }
  
  autoSaveTimer = setInterval(() => {
    if (currentFile) {
      saveToFile(currentFile);
    } else {
      save();
    }
  }, options.AUTO_SAVE_INTERVAL || EDITOR_CONFIG.AUTO_SAVE_INTERVAL);
}

// ============================================================================
// File Operations
// ============================================================================

/**
 * Create new document
 */
function newDocument() {
  if (!canvasInstance) return;
  
  // Clear canvas
  canvasInstance.clear();
  
  // Reset state
  spec = null;
  currentFile = null;
  
  // Update UI
  if (propertiesInstance && propertiesInstance.clear) {
    propertiesInstance.clear();
  }
  
  if (statusBarInstance && statusBarInstance.updateFileName) {
    statusBarInstance.updateFileName('Untitled');
  }
  
  showNotification('New document created', { type: 'success' });
}

/**
 * Open file
 * @param {string} file - File path or URL
 * @returns {Promise}
 */
async function open(file) {
  if (!canvasInstance) return Promise.reject(new Error('Canvas not initialized'));
  
  try {
    if (importInstance && importInstance.openFile) {
      await importInstance.openFile(file);
      currentFile = file;
      
      if (statusBarInstance && statusBarInstance.updateFileName) {
        statusBarInstance.updateFileName(file);
      }
      
      showNotification(`Opened: ${file}`, { type: 'success' });
    }
    
    return Promise.resolve();
  } catch (error) {
    showNotification(`Failed to open: ${error.message}`, { type: 'error' });
    return Promise.reject(error);
  }
}

/**
 * Save to current file
 * @returns {Promise}
 */
async function save() {
  if (!canvasInstance) return Promise.reject(new Error('Canvas not initialized'));
  
  try {
    if (exportInstance && exportInstance.saveToFile) {
      const json = canvasInstance.toJSON();
      await exportInstance.saveToFile(JSON.stringify(json, null, 2), currentFile || 'untitled.json', 'application/json');
      
      showNotification('Document saved', { type: 'success' });
    }
    
    return Promise.resolve();
  } catch (error) {
    showNotification(`Failed to save: ${error.message}`, { type: 'error' });
    return Promise.reject(error);
  }
}

/**
 * Save to file
 * @param {string} file - File path
 * @returns {Promise}
 */
async function saveToFile(file) {
  currentFile = file;
  return save();
}

/**
 * Export document
 * @param {string} format - Export format (png, jpeg, svg, pdf, json)
 * @returns {Promise}
 */
async function exportDocument(format) {
  if (!canvasInstance || !exportInstance) return Promise.reject(new Error('Canvas or export not initialized'));
  
  try {
    switch (format.toLowerCase()) {
      case 'png':
        const png = await exportInstance.exportToPNG();
        exportInstance.download(png, `export-${new Date().toISOString().slice(0, 10)}.png`, 'image/png');
        break;
      case 'jpeg':
        const jpeg = await exportInstance.exportToJPEG();
        exportInstance.download(jpeg, `export-${new Date().toISOString().slice(0, 10)}.jpg`, 'image/jpeg');
        break;
      case 'svg':
        const svg = await exportInstance.exportToSVG();
        exportInstance.download(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, `export-${new Date().toISOString().slice(0, 10)}.svg`, 'image/svg+xml');
        break;
      case 'pdf':
        const pdf = await exportInstance.exportToPDF();
        exportInstance.download(pdf, `export-${new Date().toISOString().slice(0, 10)}.pdf`, 'application/pdf');
        break;
      case 'json':
        const json = canvasInstance.toJSON();
        exportInstance.download(JSON.stringify(json, null, 2), `export-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
        break;
      default:
        throw new Error(`Unsupported export format: ${format}`);
    }
    
    showNotification(`Exported as ${format}`, { type: 'success' });
    return Promise.resolve();
  } catch (error) {
    showNotification(`Failed to export: ${error.message}`, { type: 'error' });
    return Promise.reject(error);
  }
}

// ============================================================================
// SPEC Operations
// ============================================================================

/**
 * Load from SPEC
 * @param {Object} specData - SPEC data
 * @returns {Promise}
 */
async function loadFromSPEC(specData) {
  if (!canvasInstance || !specInstance) return Promise.reject(new Error('Canvas or spec not initialized'));
  
  try {
    spec = specData;
    await specInstance.loadFromSPEC(specData);
    
    showNotification('SPEC loaded', { type: 'success' });
    return Promise.resolve();
  } catch (error) {
    showNotification(`Failed to load SPEC: ${error.message}`, { type: 'error' });
    return Promise.reject(error);
  }
}

/**
 * Save to SPEC
 * @returns {Promise<Object>}
 */
async function saveToSPEC() {
  if (!canvasInstance || !specInstance) return Promise.reject(new Error('Canvas or spec not initialized'));
  
  try {
    spec = await specInstance.saveToSPEC();
    return Promise.resolve(spec);
  } catch (error) {
    showNotification(`Failed to save SPEC: ${error.message}`, { type: 'error' });
    return Promise.reject(error);
  }
}

/**
 * Get current SPEC
 * @returns {Object}
 */
function getSPEC() {
  return spec;
}

// ============================================================================
// Module Operations
// ============================================================================

/**
 * Add module
 * @param {string} moduleId - Module ID
 * @param {number} x - X position
 * @param {number} y - Y position
 * @returns {Object} Created module
 */
function addModule(moduleId, x, y) {
  if (!canvasInstance || !modulesInstance) return null;
  
  try {
    const module = modulesInstance.createModule(moduleId, x, y);
    canvasInstance.add(module);
    canvasInstance.renderAll();
    
    showNotification(`Added module: ${moduleId}`, { type: 'info' });
    return module;
  } catch (error) {
    showNotification(`Failed to add module: ${error.message}`, { type: 'error' });
    return null;
  }
}

/**
 * Remove module
 * @param {Object} module - Module to remove
 */
function removeModule(module) {
  if (!canvasInstance) return;
  
  try {
    canvasInstance.remove(module);
    canvasInstance.renderAll();
    
    showNotification('Module removed', { type: 'info' });
  } catch (error) {
    showNotification(`Failed to remove module: ${error.message}`, { type: 'error' });
  }
}

/**
 * Update module
 * @param {Object} module - Module to update
 * @param {Object} properties - Properties to update
 */
function updateModule(module, properties) {
  if (!canvasInstance || !module) return;
  
  try {
    Object.assign(module, properties);
    canvasInstance.renderAll();
    
    showNotification('Module updated', { type: 'info' });
  } catch (error) {
    showNotification(`Failed to update module: ${error.message}`, { type: 'error' });
  }
}

// ============================================================================
// UI Operations
// ============================================================================

/**
 * Show notification
 * @param {string} message - Notification message
 * @param {Object} options - Notification options
 */
function showNotification(message, options = {}) {
  if (notificationInstance && notificationInstance.show) {
    notificationInstance.show(message, options);
  } else {
    console.log(`Notification: ${message}`);
  }
}

/**
 * Show modal
 * @param {string} title - Modal title
 * @param {string|HTMLElement} content - Modal content
 * @param {Object} options - Modal options
 * @returns {Promise}
 */
function showModal(title, content, options = {}) {
  if (modalInstance && modalInstance.show) {
    return modalInstance.show(title, content, options);
  }
  return Promise.resolve();
}

/**
 * Show context menu
 * @param {Event} e - Event
 * @param {Array} items - Menu items
 */
function showContextMenu(e, items) {
  if (contextMenuInstance && contextMenuInstance.show) {
    contextMenuInstance.show(e, items);
  }
}

/**
 * Toggle UI visibility
 */
function toggleUI() {
  if (uiManagerInstance && uiManagerInstance.toggleAllComponents) {
    uiManagerInstance.toggleAllComponents();
  }
}

/**
 * Show/hide palette
 * @param {boolean} show - Whether to show
 */
function showPalette(show) {
  if (paletteInstance) {
    if (show && paletteInstance.show) {
      paletteInstance.show();
    } else if (!show && paletteInstance.hide) {
      paletteInstance.hide();
    }
  }
}

/**
 * Show/hide properties
 * @param {boolean} show - Whether to show
 */
function showProperties(show) {
  if (propertiesInstance) {
    if (show && propertiesInstance.show) {
      propertiesInstance.show();
    } else if (!show && propertiesInstance.hide) {
      propertiesInstance.hide();
    }
  }
}

/**
 * Show/hide toolbar
 * @param {boolean} show - Whether to show
 */
function showToolbar(show) {
  if (toolbarInstance) {
    if (show && toolbarInstance.show) {
      toolbarInstance.show();
    } else if (!show && toolbarInstance.hide) {
      toolbarInstance.hide();
    }
  }
}

/**
 * Show/hide status bar
 * @param {boolean} show - Whether to show
 */
function showStatusBar(show) {
  if (statusBarInstance) {
    if (show && statusBarInstance.show) {
      statusBarInstance.show();
    } else if (!show && statusBarInstance.hide) {
      statusBarInstance.hide();
    }
  }
}

// ============================================================================
// Editor State
// ============================================================================

/**
 * Check if editor is initialized
 * @returns {boolean}
 */
function isEditorInitialized() {
  return isInitialized;
}

/**
 * Check if editor is ready
 * @returns {boolean}
 */
function isEditorReady() {
  return isReady;
}

/**
 * Get editor configuration
 * @returns {Object}
 */
function getEditorConfig() {
  return { ...EDITOR_CONFIG };
}

/**
 * Get canvas
 * @returns {fabric.Canvas}
 */
function getCanvas() {
  return canvasInstance;
}

/**
 * Get editor element
 * @returns {HTMLElement}
 */
function getEditorElement() {
  return editorElement;
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up editor
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Clear auto-save timer
  if (autoSaveTimer) {
    clearInterval(autoSaveTimer);
    autoSaveTimer = null;
  }
  
  // Clean up components
  if (canvasInstance) {
    canvasInstance.dispose();
    canvasInstance = null;
  }
  
  // Clean up UI manager
  if (uiManagerInstance && uiManagerInstance.cleanup) {
    uiManagerInstance.cleanup();
  }
  
  // Clean up all instances
  stateInstance = null;
  specInstance = null;
  modulesInstance = null;
  historyInstance = null;
  keyboardInstance = null;
  clipboardInstance = null;
  selectionInstance = null;
  zoomInstance = null;
  snappingInstance = null;
  dragdropInstance = null;
  helpersInstance = null;
  alignInstance = null;
  arrangeInstance = null;
  exportInstance = null;
  importInstance = null;
  paletteInstance = null;
  propertiesInstance = null;
  toolbarInstance = null;
  statusBarInstance = null;
  contextMenuInstance = null;
  modalInstance = null;
  notificationInstance = null;
  uiManagerInstance = null;
  
  // Remove editor element
  if (editorElement) {
    editorElement.remove();
    editorElement = null;
  }
  
  canvas = null;
  spec = null;
  currentFile = null;
  isInitialized = false;
  isReady = false;
  
  console.log('Editor cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  EDITOR_CONFIG,
  
  // Initialization
  init,
  
  // File operations
  newDocument,
  open,
  save,
  saveToFile,
  exportDocument,
  
  // SPEC operations
  loadFromSPEC,
  saveToSPEC,
  getSPEC,
  
  // Module operations
  addModule,
  removeModule,
  updateModule,
  
  // UI operations
  showNotification,
  showModal,
  showContextMenu,
  toggleUI,
  showPalette,
  showProperties,
  showToolbar,
  showStatusBar,
  
  // Editor state
  isEditorInitialized,
  isEditorReady,
  getEditorConfig,
  getCanvas,
  getEditorElement,
  
  // Cleanup
  cleanup
};
