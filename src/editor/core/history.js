/**
 * History Manager
 * Advanced undo/redo functionality with action tracking and grouping
 * 
 * @module editor/core/history
 */

// ============================================================================
// Configuration
// ============================================================================

const HISTORY_CONFIG = {
  // Maximum number of history states to keep
  MAX_STATES: 100,
  
  // Maximum number of grouped actions per state
  MAX_GROUPED_ACTIONS: 50,
  
  // Time threshold for grouping actions (ms)
  GROUP_THRESHOLD: 500,
  
  // Minimum time between state saves (ms)
  SAVE_DEBOUNCE: 100,
  
  // Enable action grouping
  GROUP_ACTIONS: true,
  
  // Enable state compression
  COMPRESS_STATES: true,
  
  // Actions that should not be grouped
  UNGROUPABLE_ACTIONS: ['delete', 'create', 'import', 'clear']
};

// ============================================================================
// State
// ============================================================================

let states = [];
let currentIndex = -1;
let isSaving = false;
let saveTimeout = null;
let groupTimeout = null;
let currentGroup = null;
let listeners = [];

// ============================================================================
// Action Types
// ============================================================================

const ACTION_TYPES = {
  // Module actions
  CREATE_MODULE: 'create_module',
  UPDATE_MODULE: 'update_module',
  DELETE_MODULE: 'delete_module',
  DUPLICATE_MODULE: 'duplicate_module',
  MOVE_MODULE: 'move_module',
  RESIZE_MODULE: 'resize_module',
  
  // Selection actions
  SELECT: 'select',
  DESELECT: 'deselect',
  
  // Viewport actions
  ZOOM: 'zoom',
  PAN: 'pan',
  RESET_VIEWPORT: 'reset_viewport',
  
  // Property actions
  SET_PROPERTY: 'set_property',
  SET_PROPERTIES: 'set_properties',
  
  // Group actions
  GROUP_START: 'group_start',
  GROUP_END: 'group_end',
  
  // Bulk actions
  BULK_UPDATE: 'bulk_update',
  IMPORT: 'import',
  CLEAR: 'clear',
  
  // Other
  CUSTOM: 'custom'
};

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize history manager
 */
function initHistory() {
  // Start with empty history
  clearHistory();
}

/**
 * Clear all history
 */
function clearHistory() {
  states = [];
  currentIndex = -1;
  currentGroup = null;
  
  if (groupTimeout) {
    clearTimeout(groupTimeout);
    groupTimeout = null;
  }
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  
  isSaving = false;
  notifyListeners();
}

/**
 * Reset history with initial state
 * @param {Object} initialState - Initial state
 */
function resetHistory(initialState) {
  clearHistory();
  pushState(initialState, 'Initial state');
}

// ============================================================================
// State Management
// ============================================================================

/**
 * Push a new state to history
 * @param {Object} state - State to save
 * @param {string} description - Description of the state
 * @param {boolean} skipGroup - Skip action grouping
 */
function pushState(state, description = '', skipGroup = false) {
  // Don't push if already saving (debounce)
  if (isSaving) return;
  
  // Clear any pending save
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  
  // Debounce rapid saves
  saveTimeout = setTimeout(() => {
    isSaving = true;
    
    try {
      // If we're not at the end of history, truncate future states
      if (currentIndex < states.length - 1) {
        states = states.slice(0, currentIndex + 1);
      }
      
      // Compress state if enabled
      const compressedState = HISTORY_CONFIG.COMPRESS_STATES 
        ? compressState(state) 
        : deepClone(state);
      
      // Add new state
      states.push({
        state: compressedState,
        description,
        timestamp: Date.now(),
        actions: currentGroup ? [...currentGroup.actions] : []
      });
      
      currentIndex = states.length - 1;
      
      // Limit history size
      if (states.length > HISTORY_CONFIG.MAX_STATES) {
        states.shift();
        currentIndex--;
      }
      
      // End current group
      endGroup();
      
      // Notify listeners
      notifyListeners();
    } catch (error) {
      console.error('Failed to push state:', error);
    } finally {
      isSaving = false;
    }
  }, HISTORY_CONFIG.SAVE_DEBOUNCE);
}

/**
 * Get current state
 * @returns {Object|null} Current state or null
 */
function getCurrentState() {
  if (currentIndex === -1 || currentIndex >= states.length) {
    return null;
  }
  return decompressState(states[currentIndex].state);
}

/**
 * Get state at specific index
 * @param {number} index - State index
 * @returns {Object|null} State at index or null
 */
function getStateAt(index) {
  if (index < 0 || index >= states.length) {
    return null;
  }
  return decompressState(states[index].state);
}

/**
 * Get all states
 * @returns {Array} Array of all states
 */
function getAllStates() {
  return states.map(state => ({
    description: state.description,
    timestamp: state.timestamp,
    actions: state.actions
  }));
}

// ============================================================================
// Navigation
// ============================================================================

/**
 * Go to previous state (undo)
 * @returns {Object|null} Previous state or null
 */
function undo() {
  if (currentIndex <= 0) {
    return null;
  }
  
  currentIndex--;
  endGroup();
  notifyListeners();
  
  return getCurrentState();
}

/**
 * Go to next state (redo)
 * @returns {Object|null} Next state or null
 */
function redo() {
  if (currentIndex >= states.length - 1) {
    return null;
  }
  
  currentIndex++;
  notifyListeners();
  
  return getCurrentState();
}

/**
 * Go to specific state
 * @param {number} index - State index
 * @returns {Object|null} State at index or null
 */
function goTo(index) {
  if (index < 0 || index >= states.length) {
    return null;
  }
  
  currentIndex = index;
  endGroup();
  notifyListeners();
  
  return getCurrentState();
}

/**
 * Check if undo is possible
 * @returns {boolean} True if undo is possible
 */
function canUndo() {
  return currentIndex > 0;
}

/**
 * Check if redo is possible
 * @returns {boolean} True if redo is possible
 */
function canRedo() {
  return currentIndex < states.length - 1;
}

/**
 * Get history info
 * @returns {Object} History information
 */
function getHistoryInfo() {
  return {
    index: currentIndex,
    total: states.length,
    canUndo: canUndo(),
    canRedo: canRedo(),
    currentDescription: currentIndex >= 0 ? states[currentIndex].description : '',
    currentTimestamp: currentIndex >= 0 ? states[currentIndex].timestamp : 0
  };
}

// ============================================================================
// Action Recording
// ============================================================================

/**
 * Record an action
 * @param {string} type - Action type
 * @param {Object} data - Action data
 * @param {string} description - Action description
 */
function recordAction(type, data = {}, description = '') {
  const action = {
    type,
    data,
    description,
    timestamp: Date.now()
  };
  
  // Check if we should start a new group
  if (HISTORY_CONFIG.GROUP_ACTIONS && !currentGroup) {
    startGroup();
  }
  
  // Add action to current group
  if (currentGroup) {
    currentGroup.actions.push(action);
    
    // Check if we should end the group
    if (currentGroup.actions.length >= HISTORY_CONFIG.MAX_GROUPED_ACTIONS) {
      endGroup();
    }
  }
}

/**
 * Record multiple actions
 * @param {Array} actions - Array of actions
 */
function recordActions(actions) {
  actions.forEach(action => {
    recordAction(action.type, action.data, action.description);
  });
}

// ============================================================================
// Action Grouping
// ============================================================================

/**
 * Start a new action group
 */
function startGroup() {
  // End any existing group
  endGroup();
  
  currentGroup = {
    actions: [],
    startTime: Date.now()
  };
  
  // Set timeout to automatically end group
  groupTimeout = setTimeout(() => {
    endGroup();
  }, HISTORY_CONFIG.GROUP_THRESHOLD);
}

/**
 * End current action group
 */
function endGroup() {
  if (groupTimeout) {
    clearTimeout(groupTimeout);
    groupTimeout = null;
  }
  
  currentGroup = null;
}

/**
 * Check if currently in a group
 * @returns {boolean} True if in a group
 */
function isInGroup() {
  return currentGroup !== null;
}

/**
 * Get current group actions
 * @returns {Array} Current group actions
 */
function getCurrentGroupActions() {
  return currentGroup ? [...currentGroup.actions] : [];
}

// ============================================================================
// Convenience Methods
// ============================================================================

/**
 * Record module creation
 * @param {Object} module - Created module
 */
function recordCreateModule(module) {
  recordAction(ACTION_TYPES.CREATE_MODULE, { module }, `Create module: ${module.id}`);
}

/**
 * Record module update
 * @param {string} moduleId - Module ID
 * @param {Object} oldModule - Old module state
 * @param {Object} newModule - New module state
 */
function recordUpdateModule(moduleId, oldModule, newModule) {
  recordAction(ACTION_TYPES.UPDATE_MODULE, {
    moduleId,
    oldModule,
    newModule,
    changes: getChanges(oldModule, newModule)
  }, `Update module: ${moduleId}`);
}

/**
 * Record module deletion
 * @param {string} moduleId - Module ID
 * @param {Object} module - Deleted module
 */
function recordDeleteModule(moduleId, module) {
  recordAction(ACTION_TYPES.DELETE_MODULE, { moduleId, module }, `Delete module: ${moduleId}`);
}

/**
 * Record module move
 * @param {string} moduleId - Module ID
 * @param {number} oldX - Old X position
 * @param {number} oldY - Old Y position
 * @param {number} newX - New X position
 * @param {number} newY - New Y position
 */
function recordMoveModule(moduleId, oldX, oldY, newX, newY) {
  recordAction(ACTION_TYPES.MOVE_MODULE, {
    moduleId,
    oldPosition: { x: oldX, y: oldY },
    newPosition: { x: newX, y: newY },
    delta: { x: newX - oldX, y: newY - oldY }
  }, `Move module: ${moduleId}`);
}

/**
 * Record module resize
 * @param {string} moduleId - Module ID
 * @param {number} oldWidth - Old width
 * @param {number} oldHeight - Old height
 * @param {number} newWidth - New width
 * @param {number} newHeight - New height
 */
function recordResizeModule(moduleId, oldWidth, oldHeight, newWidth, newHeight) {
  recordAction(ACTION_TYPES.RESIZE_MODULE, {
    moduleId,
    oldSize: { width: oldWidth, height: oldHeight },
    newSize: { width: newWidth, height: newHeight },
    delta: { width: newWidth - oldWidth, height: newHeight - oldHeight }
  }, `Resize module: ${moduleId}`);
}

/**
 * Record selection change
 * @param {Array} oldSelection - Old selection
 * @param {Array} newSelection - New selection
 */
function recordSelection(oldSelection, newSelection) {
  recordAction(ACTION_TYPES.SELECT, {
    oldSelection,
    newSelection,
    changes: getChanges(oldSelection, newSelection)
  }, 'Change selection');
}

/**
 * Record zoom change
 * @param {number} oldZoom - Old zoom level
 * @param {number} newZoom - New zoom level
 */
function recordZoom(oldZoom, newZoom) {
  recordAction(ACTION_TYPES.ZOOM, {
    oldZoom,
    newZoom,
    delta: newZoom - oldZoom
  }, `Zoom: ${newZoom}`);
}

/**
 * Record pan change
 * @param {number} oldX - Old X pan
 * @param {number} oldY - Old Y pan
 * @param {number} newX - New X pan
 * @param {number} newY - New Y pan
 */
function recordPan(oldX, oldY, newX, newY) {
  recordAction(ACTION_TYPES.PAN, {
    oldPan: { x: oldX, y: oldY },
    newPan: { x: newX, y: newY },
    delta: { x: newX - oldX, y: newY - oldY }
  }, `Pan: (${newX}, ${newY})`);
}

/**
 * Record property change
 * @param {string} moduleId - Module ID
 * @param {string} property - Property name
 * @param {*} oldValue - Old value
 * @param {*} newValue - New value
 */
function recordPropertyChange(moduleId, property, oldValue, newValue) {
  recordAction(ACTION_TYPES.SET_PROPERTY, {
    moduleId,
    property,
    oldValue,
    newValue
  }, `Set property: ${moduleId}.${property}`);
}

/**
 * Record bulk update
 * @param {Array} updates - Array of updates
 */
function recordBulkUpdate(updates) {
  recordAction(ACTION_TYPES.BULK_UPDATE, { updates }, 'Bulk update');
}

// ============================================================================
// State Compression
// ============================================================================

/**
 * Compress state for storage
 * @param {Object} state - State to compress
 * @returns {Object} Compressed state
 */
function compressState(state) {
  if (!HISTORY_CONFIG.COMPRESS_STATES) {
    return deepClone(state);
  }
  
  const compressed = { ...state };
  
  // Compress modules
  if (compressed.modules) {
    compressed.modules = compressed.modules.map(module => {
      const compressedModule = { ...module };
      
      // Remove temporary properties
      delete compressedModule._fabricObject;
      delete compressedModule._selected;
      delete compressedModule._hovered;
      
      // Compress properties
      if (compressedModule.properties) {
        compressedModule.properties = compressProperties(compressedModule.properties);
      }
      
      return compressedModule;
    });
  }
  
  // Compress viewport
  if (compressed.viewport) {
    compressed.viewport = {
      zoom: parseFloat(compressed.viewport.zoom.toFixed(4)),
      pan: {
        x: parseFloat(compressed.viewport.pan.x.toFixed(2)),
        y: parseFloat(compressed.viewport.pan.y.toFixed(2))
      }
    };
  }
  
  return compressed;
}

/**
 * Decompress state
 * @param {Object} compressedState - Compressed state
 * @returns {Object} Decompressed state
 */
function decompressState(compressedState) {
  if (!HISTORY_CONFIG.COMPRESS_STATES) {
    return deepClone(compressedState);
  }
  
  const state = { ...compressedState };
  
  // Decompress modules
  if (state.modules) {
    state.modules = state.modules.map(module => {
      const decompressedModule = { ...module };
      
      // Decompress properties
      if (decompressedModule.properties) {
        decompressedModule.properties = decompressProperties(decompressedModule.properties);
      }
      
      return decompressedModule;
    });
  }
  
  return state;
}

/**
 * Compress properties
 * @param {Object} properties - Properties to compress
 * @returns {Object} Compressed properties
 */
function compressProperties(properties) {
  const compressed = { ...properties };
  
  // Remove undefined and null values
  Object.keys(compressed).forEach(key => {
    if (compressed[key] === undefined || compressed[key] === null) {
      delete compressed[key];
    }
  });
  
  return compressed;
}

/**
 * Decompress properties
 * @param {Object} compressedProperties - Compressed properties
 * @returns {Object} Decompressed properties
 */
function decompressProperties(compressedProperties) {
  return { ...compressedProperties };
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Get differences between two objects
 * @param {Object} oldObj - Old object
 * @param {Object} newObj - New object
 * @returns {Object} Differences
 */
function getChanges(oldObj, newObj) {
  const changes = {};
  
  if (!oldObj || !newObj) {
    return changes;
  }
  
  const allKeys = new Set([
    ...Object.keys(oldObj || {}),
    ...Object.keys(newObj || {})
  ]);
  
  allKeys.forEach(key => {
    const oldValue = oldObj[key];
    const newValue = newObj[key];
    
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      changes[key] = {
        old: oldValue,
        new: newValue
      };
    }
  });
  
  return changes;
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

/**
 * Deep merge objects
 * @param {Object} target - Target object
 * @param {Object} source - Source object
 * @returns {Object} Merged object
 */
function deepMerge(target, source) {
  const output = { ...target };
  
  for (const key in source) {
    if (source.hasOwnProperty(key)) {
      if (source[key] && typeof source[key] === 'object' && 
          !Array.isArray(source[key])) {
        output[key] = deepMerge(output[key] || {}, source[key]);
      } else {
        output[key] = deepClone(source[key]);
      }
    }
  }
  
  return output;
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add a history change listener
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
 * Remove a history change listener
 * @param {Function} listener - Listener function
 */
function removeListener(listener) {
  const index = listeners.indexOf(listener);
  if (index !== -1) {
    listeners.splice(index, 1);
  }
}

/**
 * Notify all listeners of history change
 */
function notifyListeners() {
  const info = getHistoryInfo();
  const state = getCurrentState();
  
  listeners.forEach(listener => {
    try {
      listener(state, info);
    } catch (error) {
      console.error('Error in history listener:', error);
    }
  });
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  HISTORY_CONFIG,
  ACTION_TYPES,
  
  // Initialization
  initHistory,
  clearHistory,
  resetHistory,
  
  // State management
  pushState,
  getCurrentState,
  getStateAt,
  getAllStates,
  
  // Navigation
  undo,
  redo,
  goTo,
  canUndo,
  canRedo,
  getHistoryInfo,
  
  // Action recording
  recordAction,
  recordActions,
  
  // Action grouping
  startGroup,
  endGroup,
  isInGroup,
  getCurrentGroupActions,
  
  // Convenience methods
  recordCreateModule,
  recordUpdateModule,
  recordDeleteModule,
  recordMoveModule,
  recordResizeModule,
  recordSelection,
  recordZoom,
  recordPan,
  recordPropertyChange,
  recordBulkUpdate,
  
  // State compression
  compressState,
  decompressState,
  
  // Listeners
  addListener,
  removeListener
};
