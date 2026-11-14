/**
 * Selection Manager
 * Handles object selection, grouping, and selection-related operations
 * 
 * @module editor/core/selection
 */

// ============================================================================
// Configuration
// ============================================================================

const SELECTION_CONFIG = {
  // Enable selection
  ENABLED: true,
  
  // Selection color
  SELECTION_COLOR: 'rgba(66, 133, 244, 0.3)',
  SELECTION_BORDER_COLOR: '#4285f4',
  SELECTION_BORDER_WIDTH: 2,
  
  // Selection corner color
  SELECTION_CORNER_COLOR: '#4285f4',
  SELECTION_CORNER_SIZE: 12,
  
  // Multi-selection color
  MULTI_SELECTION_COLOR: 'rgba(66, 133, 244, 0.2)',
  
  // Selection padding
  SELECTION_PADDING: 5,
  
  // Enable selection box
  ENABLE_SELECTION_BOX: true,
  SELECTION_BOX_COLOR: 'rgba(66, 133, 244, 0.1)',
  SELECTION_BOX_BORDER: '1px dashed #4285f4',
  
  // Enable selection with Ctrl/Cmd
  ENABLE_CTRL_SELECTION: true,
  
  // Enable selection with Shift
  ENABLE_SHIFT_SELECTION: true,
  
  // Maximum number of selected items
  MAX_SELECTED_ITEMS: 1000,
  
  // Enable selection history
  ENABLE_SELECTION_HISTORY: true,
  MAX_SELECTION_HISTORY: 20
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let selectedObjects = [];
let selectionHistory = [];
let historyIndex = -1;
let isSelecting = false;
let selectionBox = null;
let selectionStart = null;
let listeners = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize selection manager
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initSelection(canvasInstance) {
  canvas = canvasInstance;
  selectedObjects = [];
  selectionHistory = [];
  historyIndex = -1;
  
  // Set up event listeners
  setupEventListeners();
  
  // Configure canvas selection
  configureCanvasSelection();
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas) return;

  // Mouse events
  canvas.on('mouse:down', handleMouseDown);
  canvas.on('mouse:move', handleMouseMove);
  canvas.on('mouse:up', handleMouseUp);
  
  // Selection events
  canvas.on('selection:created', handleSelectionCreated);
  canvas.on('selection:updated', handleSelectionUpdated);
  canvas.on('selection:cleared', handleSelectionCleared);
  
  // Object events
  canvas.on('object:selected', handleObjectSelected);
  canvas.on('object:modified', handleObjectModified);
}

/**
 * Configure canvas selection
 */
function configureCanvasSelection() {
  if (!canvas) return;

  canvas.selection = SELECTION_CONFIG.ENABLED;
  canvas.selectionColor = SELECTION_CONFIG.SELECTION_COLOR;
  canvas.selectionBorderColor = SELECTION_CONFIG.SELECTION_BORDER_COLOR;
  canvas.selectionLineWidth = SELECTION_CONFIG.SELECTION_BORDER_WIDTH;
  canvas.selectionCornerColor = SELECTION_CONFIG.SELECTION_CORNER_COLOR;
  canvas.selectionCornerSize = SELECTION_CONFIG.SELECTION_CORNER_SIZE;
  canvas.selectionPadding = SELECTION_CONFIG.SELECTION_PADDING;
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle mouse down
 * @param {Event} e - Event
 */
function handleMouseDown(e) {
  if (!canvas || !SELECTION_CONFIG.ENABLED) return;

  const pointer = canvas.getPointer(e.e);
  const target = canvas.findTarget(pointer);

  // Check if we should start a selection box
  if (!target || e.e.ctrlKey || e.e.metaKey || e.e.shiftKey) {
    startSelectionBox(pointer);
  }
}

/**
 * Handle mouse move
 * @param {Event} e - Event
 */
function handleMouseMove(e) {
  if (!canvas || !isSelecting || !selectionBox) return;

  const pointer = canvas.getPointer(e.e);
  updateSelectionBox(pointer);
}

/**
 * Handle mouse up
 * @param {Event} e - Event
 */
function handleMouseUp(e) {
  if (!canvas || !isSelecting) return;

  const pointer = canvas.getPointer(e.e);
  endSelectionBox(pointer, e.e);
}

/**
 * Handle selection created
 * @param {Event} e - Event
 */
function handleSelectionCreated(e) {
  if (!canvas) return;

  const selection = e.selected || [];
  updateSelectedObjects(selection);
  saveToHistory();
  notifyListeners();
}

/**
 * Handle selection updated
 * @param {Event} e - Event
 */
function handleSelectionUpdated(e) {
  if (!canvas) return;

  const selection = e.selected || [];
  updateSelectedObjects(selection);
  saveToHistory();
  notifyListeners();
}

/**
 * Handle selection cleared
 * @param {Event} e - Event
 */
function handleSelectionCleared(e) {
  if (!canvas) return;

  updateSelectedObjects([]);
  saveToHistory();
  notifyListeners();
}

/**
 * Handle object selected
 * @param {Event} e - Event
 */
function handleObjectSelected(e) {
  if (!canvas) return;

  const target = e.target;
  if (target) {
    updateSelectedObjects([target]);
    saveToHistory();
    notifyListeners();
  }
}

/**
 * Handle object modified
 * @param {Event} e - Event
 */
function handleObjectModified(e) {
  // Object was modified, update selection
  if (e.target) {
    notifyListeners();
  }
}

// ============================================================================
// Selection Box
// ============================================================================

/**
 * Start selection box
 * @param {Object} pointer - Pointer position
 */
function startSelectionBox(pointer) {
  if (!canvas || !SELECTION_CONFIG.ENABLE_SELECTION_BOX) return;

  isSelecting = true;
  selectionStart = { x: pointer.x, y: pointer.y };
  
  // Create selection box
  selectionBox = new fabric.Rect({
    left: pointer.x,
    top: pointer.y,
    width: 0,
    height: 0,
    fill: SELECTION_CONFIG.SELECTION_BOX_COLOR,
    stroke: SELECTION_CONFIG.SELECTION_BOX_BORDER,
    strokeWidth: 1,
    selectable: false,
    evented: false,
    hasControls: false,
    hasBorders: false
  });
  
  canvas.add(selectionBox);
  canvas.renderAll();
}

/**
 * Update selection box
 * @param {Object} pointer - Pointer position
 */
function updateSelectionBox(pointer) {
  if (!canvas || !selectionBox || !selectionStart) return;

  const width = pointer.x - selectionStart.x;
  const height = pointer.y - selectionStart.y;

  selectionBox.set({
    left: Math.min(selectionStart.x, pointer.x),
    top: Math.min(selectionStart.y, pointer.y),
    width: Math.abs(width),
    height: Math.abs(height)
  });

  canvas.renderAll();
}

/**
 * End selection box
 * @param {Object} pointer - Pointer position
 * @param {Event} e - Original event
 */
function endSelectionBox(pointer, e) {
  if (!canvas || !selectionBox || !selectionStart) return;

  isSelecting = false;
  
  // Get all objects in selection box
  const objects = getObjectsInBox(selectionBox);
  
  // Handle selection based on modifier keys
  if (e.ctrlKey || e.metaKey) {
    // Toggle selection
    toggleSelection(objects);
  } else if (e.shiftKey) {
    // Add to selection
    addToSelection(objects);
  } else {
    // Replace selection
    setSelection(objects);
  }
  
  // Remove selection box
  canvas.remove(selectionBox);
  selectionBox = null;
  selectionStart = null;
  
  canvas.renderAll();
  saveToHistory();
  notifyListeners();
}

/**
 * Get objects in selection box
 * @param {fabric.Rect} box - Selection box
 * @returns {Array} Objects in box
 */
function getObjectsInBox(box) {
  if (!canvas) return [];

  const objects = [];
  const boxRect = box.getBoundingRect();

  canvas.forEachObject(obj => {
    if (obj.selectable && obj.evented) {
      const objRect = obj.getBoundingRect();
      
      // Check if object intersects with box
      if (rectanglesIntersect(boxRect, objRect)) {
        objects.push(obj);
      }
    }
  });

  return objects;
}

/**
 * Check if two rectangles intersect
 * @param {Object} rect1 - First rectangle
 * @param {Object} rect2 - Second rectangle
 * @returns {boolean} True if rectangles intersect
 */
function rectanglesIntersect(rect1, rect2) {
  return !(
    rect1.left > rect2.left + rect2.width ||
    rect1.left + rect1.width < rect2.left ||
    rect1.top > rect2.top + rect2.height ||
    rect1.top + rect1.height < rect2.top
  );
}

// ============================================================================
// Selection Operations
// ============================================================================

/**
 * Set selection
 * @param {Array|fabric.Object} objects - Objects to select
 */
function setSelection(objects) {
  if (!canvas) return;

  if (!Array.isArray(objects)) {
    objects = [objects];
  }

  // Filter out invalid objects
  objects = objects.filter(obj => obj && obj.selectable !== false);

  // Limit selection size
  if (objects.length > SELECTION_CONFIG.MAX_SELECTED_ITEMS) {
    objects = objects.slice(0, SELECTION_CONFIG.MAX_SELECTED_ITEMS);
  }

  // Clear current selection
  canvas.discardActiveObject();
  
  // Select new objects
  if (objects.length === 1) {
    canvas.setActiveObject(objects[0]);
  } else if (objects.length > 1) {
    const selection = new fabric.ActiveSelection(objects, { canvas });
    canvas.setActiveObject(selection);
  }

  updateSelectedObjects(objects);
  canvas.renderAll();
}

/**
 * Add to selection
 * @param {Array|fabric.Object} objects - Objects to add
 */
function addToSelection(objects) {
  if (!canvas) return;

  if (!Array.isArray(objects)) {
    objects = [objects];
  }

  // Filter out invalid objects
  objects = objects.filter(obj => obj && obj.selectable !== false);

  const currentSelection = getSelectedObjects();
  const newSelection = [...currentSelection, ...objects];

  // Remove duplicates
  const uniqueSelection = newSelection.filter((obj, index, self) => 
    self.indexOf(obj) === index
  );

  setSelection(uniqueSelection);
}

/**
 * Remove from selection
 * @param {Array|fabric.Object} objects - Objects to remove
 */
function removeFromSelection(objects) {
  if (!canvas) return;

  if (!Array.isArray(objects)) {
    objects = [objects];
  }

  const currentSelection = getSelectedObjects();
  const newSelection = currentSelection.filter(obj => !objects.includes(obj));

  setSelection(newSelection);
}

/**
 * Toggle selection
 * @param {Array|fabric.Object} objects - Objects to toggle
 */
function toggleSelection(objects) {
  if (!canvas) return;

  if (!Array.isArray(objects)) {
    objects = [objects];
  }

  const currentSelection = getSelectedObjects();
  const newSelection = [...currentSelection];

  objects.forEach(obj => {
    const index = newSelection.indexOf(obj);
    if (index === -1) {
      newSelection.push(obj);
    } else {
      newSelection.splice(index, 1);
    }
  });

  setSelection(newSelection);
}

/**
 * Clear selection
 */
function clearSelection() {
  if (!canvas) return;

  canvas.discardActiveObject();
  updateSelectedObjects([]);
  canvas.renderAll();
}

/**
 * Select all objects
 */
function selectAll() {
  if (!canvas) return;

  const objects = [];
  canvas.forEachObject(obj => {
    if (obj.selectable !== false) {
      objects.push(obj);
    }
  });

  setSelection(objects);
}

/**
 * Invert selection
 */
function invertSelection() {
  if (!canvas) return;

  const allObjects = [];
  canvas.forEachObject(obj => {
    if (obj.selectable !== false) {
      allObjects.push(obj);
    }
  });

  const currentSelection = getSelectedObjects();
  const newSelection = allObjects.filter(obj => !currentSelection.includes(obj));

  setSelection(newSelection);
}

// ============================================================================
// Selection State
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
 * Get selected object IDs
 * @returns {Array} Selected object IDs
 */
function getSelectedIds() {
  return selectedObjects.map(obj => obj.id || obj.name || obj);
}

/**
 * Get first selected object
 * @returns {fabric.Object|null} First selected object
 */
function getFirstSelected() {
  const selection = getSelectedObjects();
  return selection.length > 0 ? selection[0] : null;
}

/**
 * Get last selected object
 * @returns {fabric.Object|null} Last selected object
 */
function getLastSelected() {
  const selection = getSelectedObjects();
  return selection.length > 0 ? selection[selection.length - 1] : null;
}

/**
 * Get number of selected objects
 * @returns {number} Number of selected objects
 */
function getSelectionCount() {
  return getSelectedObjects().length;
}

/**
 * Check if object is selected
 * @param {fabric.Object} obj - Object to check
 * @returns {boolean} True if object is selected
 */
function isSelected(obj) {
  const selection = getSelectedObjects();
  return selection.includes(obj);
}

/**
 * Check if selection is empty
 * @returns {boolean} True if selection is empty
 */
function isSelectionEmpty() {
  return getSelectedObjects().length === 0;
}

/**
 * Check if multiple objects are selected
 * @returns {boolean} True if multiple objects are selected
 */
function isMultiSelection() {
  return getSelectedObjects().length > 1;
}

// ============================================================================
// Selection History
// ============================================================================

/**
 * Save current selection to history
 */
function saveToHistory() {
  if (!SELECTION_CONFIG.ENABLE_SELECTION_HISTORY) return;

  const currentSelection = getSelectedObjects().map(obj => obj.id || obj.name || obj);

  // If we're not at the end of history, truncate future states
  if (historyIndex < selectionHistory.length - 1) {
    selectionHistory = selectionHistory.slice(0, historyIndex + 1);
  }

  // Add new state
  selectionHistory.push([...currentSelection]);
  historyIndex = selectionHistory.length - 1;

  // Limit history size
  if (selectionHistory.length > SELECTION_CONFIG.MAX_SELECTION_HISTORY) {
    selectionHistory.shift();
    historyIndex--;
  }
}

/**
 * Restore previous selection
 * @returns {boolean} True if successful
 */
function restorePreviousSelection() {
  if (!SELECTION_CONFIG.ENABLE_SELECTION_HISTORY) return false;
  if (historyIndex <= 0) return false;

  historyIndex--;
  const previousSelection = selectionHistory[historyIndex];
  
  if (previousSelection) {
    // Find objects by ID
    const objects = [];
    if (canvas) {
      canvas.forEachObject(obj => {
        const id = obj.id || obj.name || obj;
        if (previousSelection.includes(id)) {
          objects.push(obj);
        }
      });
    }
    
    setSelection(objects);
    return true;
  }

  return false;
}

/**
 * Restore next selection
 * @returns {boolean} True if successful
 */
function restoreNextSelection() {
  if (!SELECTION_CONFIG.ENABLE_SELECTION_HISTORY) return false;
  if (historyIndex >= selectionHistory.length - 1) return false;

  historyIndex++;
  const nextSelection = selectionHistory[historyIndex];
  
  if (nextSelection) {
    // Find objects by ID
    const objects = [];
    if (canvas) {
      canvas.forEachObject(obj => {
        const id = obj.id || obj.name || obj;
        if (nextSelection.includes(id)) {
          objects.push(obj);
        }
      });
    }
    
    setSelection(objects);
    return true;
  }

  return false;
}

/**
 * Get selection history
 * @returns {Array} Selection history
 */
function getSelectionHistory() {
  return selectionHistory.map(selection => [...selection]);
}

/**
 * Clear selection history
 */
function clearSelectionHistory() {
  selectionHistory = [];
  historyIndex = -1;
}

// ============================================================================
// Selection Grouping
// ============================================================================

/**
 * Group selected objects
 * @returns {fabric.Group|null} Group or null
 */
function groupSelection() {
  if (!canvas) return null;

  const selection = getSelectedObjects();
  
  if (selection.length < 2) {
    return null;
  }

  const group = new fabric.Group(selection, {
    selectable: true,
    evented: true,
    hasControls: true,
    hasBorders: true
  });

  canvas.remove(...selection);
  canvas.add(group);
  canvas.setActiveObject(group);
  canvas.renderAll();

  return group;
}

/**
 * Ungroup selected group
 * @returns {Array} Ungrouped objects
 */
function ungroupSelection() {
  if (!canvas) return [];

  const activeObject = canvas.getActiveObject();
  
  if (!activeObject || activeObject.type !== 'group') {
    return [];
  }

  const objects = activeObject.getObjects();
  canvas.remove(activeObject);
  canvas.add(...objects);
  canvas.setActiveObject(new fabric.ActiveSelection(objects, { canvas }));
  canvas.renderAll();

  return objects;
}

/**
 * Check if selection can be grouped
 * @returns {boolean} True if selection can be grouped
 */
function canGroupSelection() {
  return getSelectedObjects().length >= 2;
}

/**
 * Check if selection can be ungrouped
 * @returns {boolean} True if selection can be ungrouped
 */
function canUngroupSelection() {
  const activeObject = canvas ? canvas.getActiveObject() : null;
  return activeObject && activeObject.type === 'group';
}

// ============================================================================
// Selection Alignment
// ============================================================================

/**
 * Align selected objects
 * @param {string} alignment - Alignment type (left, center, right, top, middle, bottom)
 */
function alignSelection(alignment) {
  const selection = getSelectedObjects();
  
  if (selection.length < 2) return;

  // Get bounding box of selection
  const bounds = getSelectionBounds(selection);

  selection.forEach(obj => {
    switch (alignment) {
      case 'left':
        obj.set({ left: bounds.left });
        break;
      case 'center':
        obj.set({ left: bounds.left + (bounds.width - obj.width * obj.scaleX) / 2 });
        break;
      case 'right':
        obj.set({ left: bounds.left + bounds.width - obj.width * obj.scaleX });
        break;
      case 'top':
        obj.set({ top: bounds.top });
        break;
      case 'middle':
        obj.set({ top: bounds.top + (bounds.height - obj.height * obj.scaleY) / 2 });
        break;
      case 'bottom':
        obj.set({ top: bounds.top + bounds.height - obj.height * obj.scaleY });
        break;
    }
  });

  if (canvas) {
    canvas.renderAll();
  }
}

/**
 * Distribute selected objects
 * @param {string} distribution - Distribution type (horizontal, vertical)
 */
function distributeSelection(distribution) {
  const selection = getSelectedObjects();
  
  if (selection.length < 3) return;

  // Sort objects
  const sorted = [...selection].sort((a, b) => {
    if (distribution === 'horizontal') {
      return (a.left || 0) - (b.left || 0);
    }
    return (a.top || 0) - (b.top || 0);
  });

  // Get bounds
  const bounds = getSelectionBounds(sorted);
  const totalWidth = distribution === 'horizontal' ? bounds.width : bounds.height;
  const gap = totalWidth / (sorted.length - 1);

  // Distribute objects
  sorted.forEach((obj, index) => {
    if (distribution === 'horizontal') {
      const newLeft = bounds.left + index * gap;
      obj.set({ left: newLeft });
    } else {
      const newTop = bounds.top + index * gap;
      obj.set({ top: newTop });
    }
  });

  if (canvas) {
    canvas.renderAll();
  }
}

/**
 * Get selection bounds
 * @param {Array} objects - Objects to get bounds for
 * @returns {Object} Bounds object
 */
function getSelectionBounds(objects) {
  if (objects.length === 0) {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  objects.forEach(obj => {
    const objLeft = (obj.left || 0) - (obj.width * obj.scaleX || 0) / 2;
    const objTop = (obj.top || 0) - (obj.height * obj.scaleY || 0) / 2;
    const objRight = objLeft + (obj.width * obj.scaleX || 0);
    const objBottom = objTop + (obj.height * obj.scaleY || 0);

    left = Math.min(left, objLeft);
    top = Math.min(top, objTop);
    right = Math.max(right, objRight);
    bottom = Math.max(bottom, objBottom);
  });

  return {
    left,
    top,
    width: right - left,
    height: bottom - top
  };
}

// ============================================================================
// Selection Ordering
// ============================================================================

/**
 * Bring selected objects to front
 */
function bringToFront() {
  const selection = getSelectedObjects();
  
  if (canvas) {
    selection.forEach(obj => obj.bringToFront());
    canvas.renderAll();
  }
}

/**
 * Send selected objects to back
 */
function sendToBack() {
  const selection = getSelectedObjects();
  
  if (canvas) {
    selection.forEach(obj => obj.sendToBack());
    canvas.renderAll();
  }
}

/**
 * Bring selected objects forward
 */
function bringForward() {
  const selection = getSelectedObjects();
  
  if (canvas) {
    selection.forEach(obj => obj.bringForward());
    canvas.renderAll();
  }
}

/**
 * Send selected objects backward
 */
function sendBackward() {
  const selection = getSelectedObjects();
  
  if (canvas) {
    selection.forEach(obj => obj.sendBackwards());
    canvas.renderAll();
  }
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Update selected objects array
 * @param {Array} objects - New selected objects
 */
function updateSelectedObjects(objects) {
  selectedObjects = [...objects];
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
// Event Listeners
// ============================================================================

/**
 * Add a selection change listener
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
 * Remove a selection change listener
 * @param {Function} listener - Listener function
 */
function removeListener(listener) {
  const index = listeners.indexOf(listener);
  if (index !== -1) {
    listeners.splice(index, 1);
  }
}

/**
 * Notify all listeners of selection change
 */
function notifyListeners() {
  const selection = getSelectedObjects();
  const ids = getSelectedIds();
  
  listeners.forEach(listener => {
    try {
      listener(selection, ids);
    } catch (error) {
      console.error('Error in selection listener:', error);
    }
  });
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up selection manager
 */
function cleanup() {
  if (canvas) {
    canvas.off('mouse:down', handleMouseDown);
    canvas.off('mouse:move', handleMouseMove);
    canvas.off('mouse:up', handleMouseUp);
    canvas.off('selection:created', handleSelectionCreated);
    canvas.off('selection:updated', handleSelectionUpdated);
    canvas.off('selection:cleared', handleSelectionCleared);
    canvas.off('object:selected', handleObjectSelected);
    canvas.off('object:modified', handleObjectModified);
  }

  canvas = null;
  selectedObjects = [];
  selectionHistory = [];
  historyIndex = -1;
  isSelecting = false;
  selectionBox = null;
  selectionStart = null;
  listeners = [];
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  SELECTION_CONFIG,
  
  // Initialization
  initSelection,
  setupEventListeners,
  configureCanvasSelection,
  
  // Selection operations
  setSelection,
  addToSelection,
  removeFromSelection,
  toggleSelection,
  clearSelection,
  selectAll,
  invertSelection,
  
  // Selection state
  getSelectedObjects,
  getSelectedIds,
  getFirstSelected,
  getLastSelected,
  getSelectionCount,
  isSelected,
  isSelectionEmpty,
  isMultiSelection,
  
  // Selection history
  saveToHistory,
  restorePreviousSelection,
  restoreNextSelection,
  getSelectionHistory,
  clearSelectionHistory,
  
  // Selection grouping
  groupSelection,
  ungroupSelection,
  canGroupSelection,
  canUngroupSelection,
  
  // Selection alignment
  alignSelection,
  distributeSelection,
  getSelectionBounds,
  
  // Selection ordering
  bringToFront,
  sendToBack,
  bringForward,
  sendBackward,
  
  // Event listeners
  addListener,
  removeListener,
  
  // Cleanup
  cleanup
};
