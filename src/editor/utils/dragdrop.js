/**
 * Drag & Drop Utility
 * Handles drag and drop functionality for the editor
 * 
 * @module editor/utils/dragdrop
 */

// ============================================================================
// Configuration
// ============================================================================

const DRAGDROP_CONFIG = {
  // Drag start threshold (pixels)
  DRAG_THRESHOLD: 5,
  
  // Visual feedback
  SHOW_DROP_ZONE: true,
  DROP_ZONE_COLOR: 'rgba(66, 133, 244, 0.2)',
  DROP_ZONE_BORDER: '2px dashed #4285f4',
  
  // Drag preview
  SHOW_PREVIEW: true,
  PREVIEW_OPACITY: 0.7,
  
  // Snap to grid during drag
  SNAP_DURING_DRAG: false,
  
  // Module offset from cursor
  CURSOR_OFFSET: { x: 10, y: 10 }
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let palette = null;
let currentDrag = null;
let dragStartPosition = null;
let isDragging = false;
let dropZoneIndicator = null;
let previewObject = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize drag & drop utility
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 * @param {HTMLElement} paletteElement - Palette element
 */
function initDragDrop(canvasInstance, paletteElement) {
  canvas = canvasInstance;
  palette = paletteElement;
  
  // Set up event listeners
  setupPaletteListeners();
  setupCanvasListeners();
}

/**
 * Set up palette event listeners
 */
function setupPaletteListeners() {
  if (!palette) return;

  // Drag start on palette items
  palette.addEventListener('dragstart', handleDragStart);
  
  // Drag end
  palette.addEventListener('dragend', handleDragEnd);
}

/**
 * Set up canvas event listeners
 */
function setupCanvasListeners() {
  if (!canvas) return;

  // Drag over
  canvas.on('dragover', handleDragOver);
  
  // Drag enter
  canvas.on('dragenter', handleDragEnter);
  
  // Drag leave
  canvas.on('dragleave', handleDragLeave);
  
  // Drop
  canvas.on('drop', handleDrop);
  
  // Mouse move for preview
  canvas.on('mouse:move', handleMouseMove);
}

// ============================================================================
// Palette Setup
// ============================================================================

/**
 * Set up a palette item for drag & drop
 * @param {HTMLElement} element - Palette item element
 * @param {string} moduleType - Module type
 * @param {Object} moduleData - Module data
 */
function setupPaletteItem(element, moduleType, moduleData = {}) {
  // Set draggable
  element.draggable = true;
  
  // Store module type
  element.dataset.moduleType = moduleType;
  
  // Store module data
  if (moduleData) {
    element.dataset.moduleData = JSON.stringify(moduleData);
  }
  
  // Add drag start handler
  element.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', moduleType);
    e.dataTransfer.effectAllowed = 'copy';
    
    // Store module type in current drag
    currentDrag = {
      moduleType,
      moduleData,
      startX: e.clientX,
      startY: e.clientY
    };
    
    // Create preview
    createDragPreview(moduleType);
    
    // Set drag start position
    dragStartPosition = { x: e.clientX, y: e.clientY };
    isDragging = true;
  });
  
  // Add drag end handler
  element.addEventListener('dragend', () => {
    currentDrag = null;
    dragStartPosition = null;
    isDragging = false;
    
    // Remove preview
    removeDragPreview();
    
    // Remove drop zone indicator
    removeDropZoneIndicator();
  });
}

/**
 * Create a palette from module types
 * @param {HTMLElement} container - Container element
 * @param {Array} moduleTypes - Array of module types
 */
function createPalette(container, moduleTypes) {
  palette = container;
  
  moduleTypes.forEach(moduleType => {
    const element = document.createElement('div');
    element.className = 'palette-module';
    element.textContent = moduleType;
    element.style.cssText = `
      padding: 10px;
      margin: 5px;
      background: #f0f0f0;
      border: 1px solid #ccc;
      border-radius: 4px;
      cursor: grab;
      user-select: none;
    `;
    
    setupPaletteItem(element, moduleType);
    container.appendChild(element);
  });
}

// ============================================================================
// Canvas Drop Zone
// ============================================================================

/**
 * Set up canvas as drop zone
 * @param {HTMLElement} canvasElement - Canvas element
 */
function setupDropZone(canvasElement) {
  // Prevent default drag behavior
  canvasElement.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  
  // Handle drop
  canvasElement.addEventListener('drop', (e) => {
    e.preventDefault();
    handleDrop(e);
  });
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle drag start
 * @param {Event} e - Event
 */
function handleDragStart(e) {
  if (!e.target || !e.target.dataset.moduleType) return;

  const moduleType = e.target.dataset.moduleType;
  const moduleData = e.target.dataset.moduleData 
    ? JSON.parse(e.target.dataset.moduleData) 
    : {};

  currentDrag = {
    moduleType,
    moduleData,
    startX: e.clientX,
    startY: e.clientY
  };

  dragStartPosition = { x: e.clientX, y: e.clientY };
  isDragging = true;

  // Set drag data
  e.dataTransfer.setData('text/plain', moduleType);
  e.dataTransfer.effectAllowed = 'copy';

  // Create preview
  createDragPreview(moduleType);
}

/**
 * Handle drag end
 * @param {Event} e - Event
 */
function handleDragEnd(e) {
  currentDrag = null;
  dragStartPosition = null;
  isDragging = false;
  
  // Remove preview
  removeDragPreview();
  
  // Remove drop zone indicator
  removeDropZoneIndicator();
}

/**
 * Handle drag over
 * @param {Event} e - Event
 */
function handleDragOver(e) {
  if (!e.e) return;

  e.e.preventDefault();
  e.e.dataTransfer.dropEffect = 'copy';

  // Show drop zone indicator
  if (DRAGDROP_CONFIG.SHOW_DROP_ZONE) {
    showDropZoneIndicator(e.e);
  }
}

/**
 * Handle drag enter
 * @param {Event} e - Event
 */
function handleDragEnter(e) {
  if (!e.e) return;

  e.e.preventDefault();
  
  // Show drop zone indicator
  if (DRAGDROP_CONFIG.SHOW_DROP_ZONE) {
    showDropZoneIndicator(e.e);
  }
}

/**
 * Handle drag leave
 * @param {Event} e - Event
 */
function handleDragLeave(e) {
  // Remove drop zone indicator
  removeDropZoneIndicator();
}

/**
 * Handle drop
 * @param {Event} e - Event
 */
function handleDrop(e) {
  if (!canvas || !currentDrag) return;

  e.e.preventDefault();

  // Get drop position
  const pointer = canvas.getPointer(e.e);
  const x = pointer.x;
  const y = pointer.y;

  // Create module at drop position
  if (window.editorModules) {
    window.editorModules.addModule(currentDrag.moduleType, x, y, {
      properties: currentDrag.moduleData
    });
  }

  // Clean up
  currentDrag = null;
  dragStartPosition = null;
  isDragging = false;
  
  // Remove preview
  removeDragPreview();
  
  // Remove drop zone indicator
  removeDropZoneIndicator();

  if (window.editorEvents) {
    window.editorEvents.emit('module:dropped', {
      moduleType: currentDrag?.moduleType,
      x, y
    });
  }
}

/**
 * Handle mouse move
 * @param {Event} e - Event
 */
function handleMouseMove(e) {
  if (!canvas || !isDragging || !currentDrag) return;

  // Update preview position
  updateDragPreview(e);
}

// ============================================================================
// Drag Preview
// ============================================================================

/**
 * Create drag preview
 * @param {string} moduleType - Module type
 */
function createDragPreview(moduleType) {
  if (!canvas || !DRAGDROP_CONFIG.SHOW_PREVIEW) return;

  // Create a temporary fabric object for preview
  const preview = window.editorModules?.createFabricModule(moduleType, {
    x: 0,
    y: 0,
    properties: currentDrag?.moduleData || {}
  });

  if (!preview) return;

  // Configure preview
  preview.set({
    opacity: DRAGDROP_CONFIG.PREVIEW_OPACITY,
    selectable: false,
    evented: false,
    hasControls: false,
    hasBorders: false
  });

  // Store preview
  previewObject = preview;
  
  // Add to canvas
  canvas.add(preview);
  canvas.renderAll();
}

/**
 * Update drag preview position
 * @param {Event} e - Event
 */
function updateDragPreview(e) {
  if (!canvas || !previewObject || !e.e) return;

  const pointer = canvas.getPointer(e.e);
  
  // Apply cursor offset
  const x = pointer.x - DRAGDROP_CONFIG.CURSOR_OFFSET.x;
  const y = pointer.y - DRAGDROP_CONFIG.CURSOR_OFFSET.y;

  // Apply snapping if enabled
  if (DRAGDROP_CONFIG.SNAP_DURING_DRAG && window.editorSnapping) {
    const snapPos = window.editorSnapping.calculateSnapPosition(
      previewObject,
      { x, y }
    );
    previewObject.set({ left: snapPos.x, top: snapPos.y });
  } else {
    previewObject.set({ left: x, top: y });
  }

  canvas.renderAll();
}

/**
 * Remove drag preview
 */
function removeDragPreview() {
  if (!canvas || !previewObject) return;

  canvas.remove(previewObject);
  previewObject = null;
  canvas.renderAll();
}

// ============================================================================
// Drop Zone Indicator
// ============================================================================

/**
 * Show drop zone indicator
 * @param {Event} e - Event
 */
function showDropZoneIndicator(e) {
  if (!canvas || !DRAGDROP_CONFIG.SHOW_DROP_ZONE) return;

  // Remove existing indicator
  removeDropZoneIndicator();

  // Get canvas element
  const canvasElement = canvas.getElement();
  if (!canvasElement) return;

  // Create indicator
  const indicator = document.createElement('div');
  indicator.style.cssText = `
    position: absolute;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    background: ${DRAGDROP_CONFIG.DROP_ZONE_COLOR};
    border: ${DRAGDROP_CONFIG.DROP_ZONE_BORDER};
    border-radius: 4px;
    pointer-events: none;
    z-index: 1000;
  `;

  // Position indicator over canvas
  const rect = canvasElement.getBoundingClientRect();
  indicator.style.left = `${rect.left}px`;
  indicator.style.top = `${rect.top}px`;
  indicator.style.width = `${rect.width}px`;
  indicator.style.height = `${rect.height}px`;

  // Add to body
  document.body.appendChild(indicator);
  dropZoneIndicator = indicator;
}

/**
 * Remove drop zone indicator
 */
function removeDropZoneIndicator() {
  if (dropZoneIndicator) {
    dropZoneIndicator.remove();
    dropZoneIndicator = null;
  }
}

// ============================================================================
// Module Drag & Drop on Canvas
// ============================================================================

/**
 * Enable module drag & drop on canvas
 */
function enableModuleDragDrop() {
  if (!canvas) return;

  // Set up mouse event listeners for module dragging
  canvas.on('mouse:down', handleModuleMouseDown);
  canvas.on('mouse:move', handleModuleMouseMove);
  canvas.on('mouse:up', handleModuleMouseUp);
}

/**
 * Handle mouse down on module
 * @param {Event} e - Event
 */
function handleModuleMouseDown(e) {
  if (!canvas || !e.target || !e.target.selectable) return;

  const obj = e.target;
  const pointer = canvas.getPointer(e.e);

  // Check if this is a drag start (not just a click)
  if (e.e.button === 0 && !e.e.ctrlKey && !e.e.metaKey && !e.e.shiftKey) {
    // Store drag start info
    currentDrag = {
      object: obj,
      startX: pointer.x,
      startY: pointer.y,
      offsetX: obj.left - pointer.x,
      offsetY: obj.top - pointer.y
    };
    
    dragStartPosition = { x: pointer.x, y: pointer.y };
    isDragging = false;
  }
}

/**
 * Handle mouse move on module
 * @param {Event} e - Event
 */
function handleModuleMouseMove(e) {
  if (!canvas || !currentDrag || !currentDrag.object) return;

  const pointer = canvas.getPointer(e.e);
  const obj = currentDrag.object;

  // Check if we've moved enough to start dragging
  const dx = pointer.x - currentDrag.startX;
  const dy = pointer.y - currentDrag.startY;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (!isDragging && distance > DRAGDROP_CONFIG.DRAG_THRESHOLD) {
    isDragging = true;
    
    // Set up for dragging
    obj.set({
      selectable: false,
      evented: false
    });
    
    // Bring to front
    obj.bringToFront();
    canvas.renderAll();
  }

  if (isDragging) {
    // Calculate new position
    let x = pointer.x + currentDrag.offsetX;
    let y = pointer.y + currentDrag.offsetY;

    // Apply snapping if enabled
    if (DRAGDROP_CONFIG.SNAP_DURING_DRAG && window.editorSnapping) {
      const snapPos = window.editorSnapping.calculateSnapPosition(obj, { x, y });
      x = snapPos.x;
      y = snapPos.y;
    }

    // Move object
    obj.set({ left: x, top: y });
    canvas.renderAll();
  }
}

/**
 * Handle mouse up on module
 * @param {Event} e - Event
 */
function handleModuleMouseUp(e) {
  if (!canvas || !currentDrag || !currentDrag.object) return;

  const obj = currentDrag.object;

  if (isDragging) {
    // End dragging
    obj.set({
      selectable: true,
      evented: true
    });
    
    // Select the object
    canvas.setActiveObject(obj);
    canvas.renderAll();
  } else {
    // This was a click, not a drag
    // Handle selection
    if (e.e.ctrlKey || e.e.metaKey) {
      // Toggle selection
      const activeObjects = canvas.getActiveObjects();
      const isSelected = activeObjects.includes(obj);
      
      if (isSelected) {
        // Remove from selection
        const newSelection = activeObjects.filter(o => o !== obj);
        if (newSelection.length > 0) {
          const activeSelection = new fabric.ActiveSelection(newSelection, {
            canvas: canvas
          });
          canvas.setActiveObject(activeSelection);
        } else {
          canvas.discardActiveObject();
        }
      } else {
        // Add to selection
        const activeSelection = new fabric.ActiveSelection(
          [...activeObjects, obj],
          { canvas: canvas }
        );
        canvas.setActiveObject(activeSelection);
      }
    } else if (e.e.shiftKey) {
      // Add to selection
      const activeObjects = canvas.getActiveObjects();
      const activeSelection = new fabric.ActiveSelection(
        [...activeObjects, obj],
        { canvas: canvas }
      );
      canvas.setActiveObject(activeSelection);
    } else {
      // Replace selection
      canvas.setActiveObject(obj);
    }
  }

  // Clean up
  currentDrag = null;
  dragStartPosition = null;
  isDragging = false;
  canvas.renderAll();
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get drag & drop configuration
 * @returns {Object} Drag & drop configuration
 */
function getDragDropConfig() {
  return { ...DRAGDROP_CONFIG };
}

/**
 * Set drag & drop configuration
 * @param {Object} config - New configuration
 */
function setDragDropConfig(config) {
  Object.assign(DRAGDROP_CONFIG, config);
}

/**
 * Check if currently dragging
 * @returns {boolean} True if currently dragging
 */
function isCurrentlyDragging() {
  return isDragging;
}

/**
 * Get current drag information
 * @returns {Object|null} Current drag info or null
 */
function getCurrentDrag() {
  return currentDrag ? { ...currentDrag } : null;
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up drag & drop utility
 */
function cleanup() {
  if (palette) {
    palette.removeEventListener('dragstart', handleDragStart);
    palette.removeEventListener('dragend', handleDragEnd);
  }

  if (canvas) {
    canvas.off('dragover', handleDragOver);
    canvas.off('dragenter', handleDragEnter);
    canvas.off('dragleave', handleDragLeave);
    canvas.off('drop', handleDrop);
    canvas.off('mouse:move', handleMouseMove);
    canvas.off('mouse:down', handleModuleMouseDown);
    canvas.off('mouse:move', handleModuleMouseMove);
    canvas.off('mouse:up', handleModuleMouseUp);
  }

  currentDrag = null;
  dragStartPosition = null;
  isDragging = false;
  palette = null;
  canvas = null;
  
  removeDragPreview();
  removeDropZoneIndicator();
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Initialization
  initDragDrop,
  
  // Configuration
  DRAGDROP_CONFIG,
  getDragDropConfig,
  setDragDropConfig,
  
  // Palette
  setupPaletteItem,
  createPalette,
  setupDropZone,
  
  // State
  isCurrentlyDragging,
  getCurrentDrag,
  
  // Utility
  enableModuleDragDrop,
  
  // Cleanup
  cleanup
};
