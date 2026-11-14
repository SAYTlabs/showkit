/**
 * State Manager
 * Handles editor state, undo/redo functionality, and history management
 * 
 * @module editor/core/state
 */

// ============================================================================
// Configuration
// ============================================================================

const STATE_CONFIG = {
  // Maximum number of history states to keep
  MAX_HISTORY_STATES: 100,
  
  // Minimum time between state saves (ms)
  SAVE_DEBOUNCE: 500,
  
  // Initial state
  INITIAL_STATE: {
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
    isDirty: false
  }
};

// ============================================================================
// State
// ============================================================================

let currentState = { ...deepClone(STATE_CONFIG.INITIAL_STATE) };
let history = {
  index: -1,
  states: []
};

let isSaving = false;
let saveTimeout = null;
let listeners = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize the state manager
 */
function initState() {
  // Start with initial state
  saveState('Initial state');
}

/**
 * Reset to initial state
 */
function resetState() {
  currentState = { ...deepClone(STATE_CONFIG.INITIAL_STATE) };
  history = {
    index: -1,
    states: []
  };
  saveState('Reset to initial state');
  notifyListeners();
}

// ============================================================================
// State Access
// ============================================================================

/**
 * Get current state
 * @returns {Object} Current state
 */
function getState() {
  return { ...deepClone(currentState) };
}

/**
 * Get specific part of state
 * @param {string} path - Dot notation path (e.g., 'viewport.zoom')
 * @returns {*} State value at path
 */
function getStateValue(path) {
  const keys = path.split('.');
  let value = currentState;
  
  for (const key of keys) {
    if (value && value.hasOwnProperty(key)) {
      value = value[key];
    } else {
      return undefined;
    }
  }
  
  return deepClone(value);
}

/**
 * Set specific part of state
 * @param {string} path - Dot notation path
 * @param {*} value - New value
 */
function setStateValue(path, value) {
  const keys = path.split('.');
  let target = currentState;
  
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (!target[key] || typeof target[key] !== 'object') {
      target[key] = {};
    }
    target = target[key];
  }
  
  const lastKey = keys[keys.length - 1];
  target[lastKey] = deepClone(value);
  
  markDirty();
  saveState(`Set ${path}`);
  notifyListeners();
}

// ============================================================================
// State Modification
// ============================================================================

/**
 * Update state with new values
 * @param {Object} updates - Object with updates
 */
function updateState(updates) {
  currentState = {
    ...currentState,
    ...deepClone(updates)
  };
  
  markDirty();
  saveState('Update state');
  notifyListeners();
}

/**
 * Replace entire state
 * @param {Object} newState - New state
 */
function replaceState(newState) {
  currentState = { ...deepClone(newState) };
  
  markDirty();
  saveState('Replace state');
  notifyListeners();
}

/**
 * Mark state as dirty (unsaved changes)
 */
function markDirty() {
  if (!currentState.isDirty) {
    currentState.isDirty = true;
    notifyListeners();
  }
}

/**
 * Mark state as clean (all changes saved)
 */
function markClean() {
  if (currentState.isDirty) {
    currentState.isDirty = false;
    notifyListeners();
  }
}

/**
 * Check if state is dirty
 * @returns {boolean} True if state has unsaved changes
 */
function isDirty() {
  return currentState.isDirty;
}

// ============================================================================
// History Management
// ============================================================================

/**
 * Save current state to history
 * @param {string} description - Description of the state
 */
function saveState(description = '') {
  // Don't save if already saving (debounce)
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
      if (history.index < history.states.length - 1) {
        history.states = history.states.slice(0, history.index + 1);
      }
      
      // Add new state
      history.states.push({
        state: deepClone(currentState),
        description,
        timestamp: Date.now()
      });
      
      history.index = history.states.length - 1;
      
      // Limit history size
      if (history.states.length > STATE_CONFIG.MAX_HISTORY_STATES) {
        history.states.shift();
        history.index--;
      }
      
      // Notify listeners
      notifyListeners();
    } catch (error) {
      console.error('Failed to save state:', error);
    } finally {
      isSaving = false;
    }
  }, STATE_CONFIG.SAVE_DEBOUNCE);
}

/**
 * Undo last action
 * @returns {boolean} True if undo was successful
 */
function undo() {
  if (history.index <= 0) {
    return false;
  }
  
  history.index--;
  const previousState = history.states[history.index];
  
  if (previousState) {
    currentState = { ...deepClone(previousState.state) };
    notifyListeners();
    return true;
  }
  
  return false;
}

/**
 * Redo last undone action
 * @returns {boolean} True if redo was successful
 */
function redo() {
  if (history.index >= history.states.length - 1) {
    return false;
  }
  
  history.index++;
  const nextState = history.states[history.index];
  
  if (nextState) {
    currentState = { ...deepClone(nextState.state) };
    notifyListeners();
    return true;
  }
  
  return false;
}

/**
 * Check if undo is possible
 * @returns {boolean} True if undo is possible
 */
function canUndo() {
  return history.index > 0;
}

/**
 * Check if redo is possible
 * @returns {boolean} True if redo is possible
 */
function canRedo() {
  return history.index < history.states.length - 1;
}

/**
 * Get history info
 * @returns {Object} History information
 */
function getHistoryInfo() {
  return {
    index: history.index,
    total: history.states.length,
    canUndo: canUndo(),
    canRedo: canRedo()
  };
}

/**
 * Get history states
 * @returns {Array} Array of history states
 */
function getHistoryStates() {
  return history.states.map(state => ({
    description: state.description,
    timestamp: state.timestamp
  }));
}

// ============================================================================
// Module State Management
// ============================================================================

/**
 * Add a module to state
 * @param {Object} module - Module to add
 */
function addModule(module) {
  currentState.modules.push(deepClone(module));
  markDirty();
  saveState(`Add module: ${module.id}`);
  notifyListeners();
}

/**
 * Remove a module from state
 * @param {string} moduleId - ID of module to remove
 * @returns {Object|null} Removed module or null
 */
function removeModule(moduleId) {
  const index = currentState.modules.findIndex(m => m.id === moduleId);
  
  if (index !== -1) {
    const [removed] = currentState.modules.splice(index, 1);
    markDirty();
    saveState(`Remove module: ${moduleId}`);
    notifyListeners();
    return removed;
  }
  
  return null;
}

/**
 * Update a module in state
 * @param {string} moduleId - ID of module to update
 * @param {Object} updates - Updates to apply
 * @returns {Object|null} Updated module or null
 */
function updateModule(moduleId, updates) {
  const module = currentState.modules.find(m => m.id === moduleId);
  
  if (module) {
    Object.assign(module, deepClone(updates));
    markDirty();
    saveState(`Update module: ${moduleId}`);
    notifyListeners();
    return { ...module };
  }
  
  return null;
}

/**
 * Get all modules
 * @returns {Array} Array of modules
 */
function getModules() {
  return currentState.modules.map(m => ({ ...m }));
}

/**
 * Get a specific module
 * @param {string} moduleId - ID of module
 * @returns {Object|null} Module or null
 */
function getModule(moduleId) {
  const module = currentState.modules.find(m => m.id === moduleId);
  return module ? { ...module } : null;
}

/**
 * Select modules
 * @param {string|Array} moduleIds - Module ID or array of IDs
 */
function selectModules(moduleIds) {
  if (typeof moduleIds === 'string') {
    moduleIds = [moduleIds];
  }
  
  currentState.selected = [...moduleIds];
  notifyListeners();
}

/**
 * Get selected modules
 * @returns {Array} Array of selected module IDs
 */
function getSelectedModules() {
  return [...currentState.selected];
}

/**
 * Clear selection
 */
function clearSelection() {
  currentState.selected = [];
  notifyListeners();
}

// ============================================================================
// Viewport State Management
// ============================================================================

/**
 * Set viewport state
 * @param {Object} viewport - Viewport state
 */
function setViewport(viewport) {
  currentState.viewport = {
    zoom: viewport.zoom || currentState.viewport.zoom,
    pan: {
      x: viewport.pan?.x || currentState.viewport.pan.x,
      y: viewport.pan?.y || currentState.viewport.pan.y
    }
  };
  markDirty();
  saveState('Update viewport');
  notifyListeners();
}

/**
 * Get viewport state
 * @returns {Object} Viewport state
 */
function getViewport() {
  return { ...currentState.viewport };
}

/**
 * Set zoom level
 * @param {number} zoom - Zoom level
 */
function setZoom(zoom) {
  currentState.viewport.zoom = zoom;
  markDirty();
  saveState(`Set zoom: ${zoom}`);
  notifyListeners();
}

/**
 * Set pan offset
 * @param {number} x - X offset
 * @param {number} y - Y offset
 */
function setPan(x, y) {
  currentState.viewport.pan.x = x;
  currentState.viewport.pan.y = y;
  markDirty();
  saveState(`Set pan: (${x}, ${y})`);
  notifyListeners();
}

// ============================================================================
// UI State Management
// ============================================================================

/**
 * Set UI state
 * @param {Object} uiState - UI state updates
 */
function setUIState(uiState) {
  currentState.ui = {
    ...currentState.ui,
    ...deepClone(uiState)
  };
  notifyListeners();
}

/**
 * Get UI state
 * @returns {Object} UI state
 */
function getUIState() {
  return { ...currentState.ui };
}

/**
 * Toggle UI element
 * @param {string} key - UI state key
 */
function toggleUI(key) {
  if (currentState.ui.hasOwnProperty(key)) {
    currentState.ui[key] = !currentState.ui[key];
    notifyListeners();
  }
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Add a state change listener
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
 * Remove a state change listener
 * @param {Function} listener - Listener function
 */
function removeListener(listener) {
  const index = listeners.indexOf(listener);
  if (index !== -1) {
    listeners.splice(index, 1);
  }
}

/**
 * Notify all listeners of state change
 */
function notifyListeners() {
  const state = getState();
  const historyInfo = getHistoryInfo();
  
  listeners.forEach(listener => {
    try {
      listener(state, historyInfo);
    } catch (error) {
      console.error('Error in state listener:', error);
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
// Exports
// ============================================================================

module.exports = {
  // Initialization
  initState,
  resetState,
  
  // State access
  getState,
  getStateValue,
  setStateValue,
  
  // State modification
  updateState,
  replaceState,
  markDirty,
  markClean,
  isDirty,
  
  // History
  saveState,
  undo,
  redo,
  canUndo,
  canRedo,
  getHistoryInfo,
  getHistoryStates,
  
  // Modules
  addModule,
  removeModule,
  updateModule,
  getModules,
  getModule,
  selectModules,
  getSelectedModules,
  clearSelection,
  
  // Viewport
  setViewport,
  getViewport,
  setZoom,
  setPan,
  
  // UI State
  setUIState,
  getUIState,
  toggleUI,
  
  // Listeners
  addListener,
  removeListener,
  
  // Configuration
  STATE_CONFIG
};
