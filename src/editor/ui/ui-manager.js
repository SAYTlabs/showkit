/**
 * UI Manager
 * Central manager for all UI components
 * 
 * @module editor/ui/ui-manager
 */

// ============================================================================
// Configuration
// ============================================================================

const UI_CONFIG = {
  // Enable UI
  ENABLED: true,
  
  // UI Components
  COMPONENTS: {
    PALETTE: 'palette',
    PROPERTIES: 'properties',
    TOOLBAR: 'toolbar',
    STATUS_BAR: 'statusBar',
    CONTEXT_MENU: 'contextMenu',
    MODAL: 'modal',
    NOTIFICATION: 'notification'
  },
  
  // UI Layout
  LAYOUT: {
    PALETTE_POSITION: 'left',
    PROPERTIES_POSITION: 'right',
    TOOLBAR_POSITION: 'top',
    STATUS_BAR_POSITION: 'bottom'
  },
  
  // UI Theme
  THEME: {
    PRIMARY_COLOR: '#3498db',
    SECONDARY_COLOR: '#2ecc71',
    BACKGROUND_COLOR: '#f5f5f5',
    TEXT_COLOR: '#333333',
    BORDER_COLOR: '#dddddd',
    HOVER_COLOR: '#f0f0f0',
    ACTIVE_COLOR: '#e0e0e0'
  },
  
  // UI Sizes
  SIZES: {
    PALETTE_WIDTH: 250,
    PROPERTIES_WIDTH: 300,
    TOOLBAR_HEIGHT: 50,
    STATUS_BAR_HEIGHT: 30,
    ICON_SIZE: 24,
    BUTTON_SIZE: 36
  },
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 200
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let components = {};
let isInitialized = false;
let isVisible = true;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize UI manager
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function initUI(canvasInstance) {
  if (isInitialized) {
    console.warn('UI Manager is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Initialize components
  initComponents();
  
  // Set up event listeners
  setupEventListeners();
  
  isInitialized = true;
  console.log('UI Manager initialized');
}

/**
 * Initialize all UI components
 */
function initComponents() {
  // Initialize palette
  const palette = require('../components/palette');
  palette.init(canvas);
  components[UI_CONFIG.COMPONENTS.PALETTE] = palette;
  
  // Initialize properties
  const properties = require('../components/properties');
  properties.init(canvas);
  components[UI_CONFIG.COMPONENTS.PROPERTIES] = properties;
  
  // Initialize toolbar
  const toolbar = require('../components/toolbar');
  toolbar.init(canvas);
  components[UI_CONFIG.COMPONENTS.TOOLBAR] = toolbar;
  
  // Initialize status bar
  const statusBar = require('../components/status-bar');
  statusBar.init(canvas);
  components[UI_CONFIG.COMPONENTS.STATUS_BAR] = statusBar;
  
  // Initialize context menu
  const contextMenu = require('../components/context-menu');
  contextMenu.init(canvas);
  components[UI_CONFIG.COMPONENTS.CONTEXT_MENU] = contextMenu;
  
  // Initialize modal
  const modal = require('../components/modal');
  modal.init(canvas);
  components[UI_CONFIG.COMPONENTS.MODAL] = modal;
  
  // Initialize notification
  const notification = require('../components/notification');
  notification.init(canvas);
  components[UI_CONFIG.COMPONENTS.NOTIFICATION] = notification;
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas) return;
  
  // Canvas selection change
  canvas.on('selection:created', handleSelectionChange);
  canvas.on('selection:updated', handleSelectionChange);
  canvas.on('selection:cleared', handleSelectionCleared);
  
  // Canvas object events
  canvas.on('object:added', handleObjectAdded);
  canvas.on('object:removed', handleObjectRemoved);
  canvas.on('object:modified', handleObjectModified);
  
  // Canvas mouse events
  canvas.on('mouse:down', handleMouseDown);
  canvas.on('mouse:up', handleMouseUp);
  
  // Canvas zoom/pan events
  canvas.on('mouse:wheel', handleMouseWheel);
  
  // Keyboard events
  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', handleKeyDown);
  }
  
  // Window resize
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', handleResize);
  }
}

// ============================================================================
// Component Management
// ============================================================================

/**
 * Get a UI component
 * @param {string} componentName - Component name
 * @returns {Object|null} Component or null
 */
function getComponent(componentName) {
  return components[componentName] || null;
}

/**
 * Show a UI component
 * @param {string} componentName - Component name
 */
function showComponent(componentName) {
  const component = getComponent(componentName);
  if (component && component.show) {
    component.show();
  }
}

/**
 * Hide a UI component
 * @param {string} componentName - Component name
 */
function hideComponent(componentName) {
  const component = getComponent(componentName);
  if (component && component.hide) {
    component.hide();
  }
}

/**
 * Toggle a UI component
 * @param {string} componentName - Component name
 */
function toggleComponent(componentName) {
  const component = getComponent(componentName);
  if (component && component.toggle) {
    component.toggle();
  }
}

/**
 * Show all UI components
 */
function showAllComponents() {
  Object.keys(components).forEach(componentName => {
    showComponent(componentName);
  });
  isVisible = true;
}

/**
 * Hide all UI components
 */
function hideAllComponents() {
  Object.keys(components).forEach(componentName => {
    hideComponent(componentName);
  });
  isVisible = false;
}

/**
 * Toggle all UI components
 */
function toggleAllComponents() {
  if (isVisible) {
    hideAllComponents();
  } else {
    showAllComponents();
  }
}

// ============================================================================
// UI Layout
// ============================================================================

/**
 * Update UI layout
 */
function updateLayout() {
  if (!isInitialized) return;
  
  // Update palette position
  const palette = getComponent(UI_CONFIG.COMPONENTS.PALETTE);
  if (palette && palette.setPosition) {
    palette.setPosition(UI_CONFIG.LAYOUT.PALETTE_POSITION);
  }
  
  // Update properties position
  const properties = getComponent(UI_CONFIG.COMPONENTS.PROPERTIES);
  if (properties && properties.setPosition) {
    properties.setPosition(UI_CONFIG.LAYOUT.PROPERTIES_POSITION);
  }
  
  // Update toolbar position
  const toolbar = getComponent(UI_CONFIG.COMPONENTS.TOOLBAR);
  if (toolbar && toolbar.setPosition) {
    toolbar.setPosition(UI_CONFIG.LAYOUT.TOOLBAR_POSITION);
  }
  
  // Update status bar position
  const statusBar = getComponent(UI_CONFIG.COMPONENTS.STATUS_BAR);
  if (statusBar && statusBar.setPosition) {
    statusBar.setPosition(UI_CONFIG.LAYOUT.STATUS_BAR_POSITION);
  }
}

/**
 * Set layout configuration
 * @param {Object} layout - Layout configuration
 */
function setLayout(layout) {
  UI_CONFIG.LAYOUT = { ...UI_CONFIG.LAYOUT, ...layout };
  updateLayout();
}

/**
 * Set theme configuration
 * @param {Object} theme - Theme configuration
 */
function setTheme(theme) {
  UI_CONFIG.THEME = { ...UI_CONFIG.THEME, ...theme };
  
  // Update all components with new theme
  Object.values(components).forEach(component => {
    if (component && component.setTheme) {
      component.setTheme(UI_CONFIG.THEME);
    }
  });
}

/**
 * Set size configuration
 * @param {Object} sizes - Size configuration
 */
function setSizes(sizes) {
  UI_CONFIG.SIZES = { ...UI_CONFIG.SIZES, ...sizes };
  
  // Update all components with new sizes
  Object.values(components).forEach(component => {
    if (component && component.setSizes) {
      component.setSizes(UI_CONFIG.SIZES);
    }
  });
}

// ============================================================================
// UI State
// ============================================================================

/**
 * Check if UI is initialized
 * @returns {boolean} True if initialized
 */
function isUIInitialized() {
  return isInitialized;
}

/**
 * Check if UI is visible
 * @returns {boolean} True if visible
 */
function isUIVisible() {
  return isVisible;
}

/**
 * Get UI configuration
 * @returns {Object} UI configuration
 */
function getUIConfig() {
  return { ...UI_CONFIG };
}

// ============================================================================
// Event Handlers
// ============================================================================

/**
 * Handle selection change
 * @param {Event} e - Event
 */
function handleSelectionChange(e) {
  const properties = getComponent(UI_CONFIG.COMPONENTS.PROPERTIES);
  if (properties && properties.updateSelection) {
    properties.updateSelection(e.selected);
  }
  
  const toolbar = getComponent(UI_CONFIG.COMPONENTS.TOOLBAR);
  if (toolbar && toolbar.updateSelection) {
    toolbar.updateSelection(e.selected);
  }
  
  const statusBar = getComponent(UI_CONFIG.COMPONENTS.STATUS_BAR);
  if (statusBar && statusBar.updateSelection) {
    statusBar.updateSelection(e.selected);
  }
}

/**
 * Handle selection cleared
 * @param {Event} e - Event
 */
function handleSelectionCleared(e) {
  const properties = getComponent(UI_CONFIG.COMPONENTS.PROPERTIES);
  if (properties && properties.clearSelection) {
    properties.clearSelection();
  }
  
  const toolbar = getComponent(UI_CONFIG.COMPONENTS.TOOLBAR);
  if (toolbar && toolbar.clearSelection) {
    toolbar.clearSelection();
  }
  
  const statusBar = getComponent(UI_CONFIG.COMPONENTS.STATUS_BAR);
  if (statusBar && statusBar.clearSelection) {
    statusBar.clearSelection();
  }
}

/**
 * Handle object added
 * @param {Event} e - Event
 */
function handleObjectAdded(e) {
  const statusBar = getComponent(UI_CONFIG.COMPONENTS.STATUS_BAR);
  if (statusBar && statusBar.updateObjectCount) {
    statusBar.updateObjectCount();
  }
}

/**
 * Handle object removed
 * @param {Event} e - Event
 */
function handleObjectRemoved(e) {
  const statusBar = getComponent(UI_CONFIG.COMPONENTS.STATUS_BAR);
  if (statusBar && statusBar.updateObjectCount) {
    statusBar.updateObjectCount();
  }
}

/**
 * Handle object modified
 * @param {Event} e - Event
 */
function handleObjectModified(e) {
  const properties = getComponent(UI_CONFIG.COMPONENTS.PROPERTIES);
  if (properties && properties.updateObject) {
    properties.updateObject(e.target);
  }
}

/**
 * Handle mouse down
 * @param {Event} e - Event
 */
function handleMouseDown(e) {
  const contextMenu = getComponent(UI_CONFIG.COMPONENTS.CONTEXT_MENU);
  if (contextMenu && contextMenu.hide) {
    contextMenu.hide();
  }
}

/**
 * Handle mouse up
 * @param {Event} e - Event
 */
function handleMouseUp(e) {
  // Check for right-click
  if (e.e && e.e.button === 3) {
    const contextMenu = getComponent(UI_CONFIG.COMPONENTS.CONTEXT_MENU);
    if (contextMenu && contextMenu.show) {
      contextMenu.show(e);
    }
  }
}

/**
 * Handle mouse wheel
 * @param {Event} e - Event
 */
function handleMouseWheel(e) {
  const statusBar = getComponent(UI_CONFIG.COMPONENTS.STATUS_BAR);
  if (statusBar && statusBar.updateZoom) {
    statusBar.updateZoom();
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
      const modal = getComponent(UI_CONFIG.COMPONENTS.MODAL);
      if (modal && modal.hide) {
        modal.hide();
      }
      const contextMenu = getComponent(UI_CONFIG.COMPONENTS.CONTEXT_MENU);
      if (contextMenu && contextMenu.hide) {
        contextMenu.hide();
      }
      break;
      
    case 'F1':
      // Show help
      break;
      
    case 'F12':
      // Toggle UI
      toggleAllComponents();
      break;
  }
}

/**
 * Handle window resize
 * @param {Event} e - Event
 */
function handleResize(e) {
  // Update layout on resize
  updateLayout();
}

// ============================================================================
// UI Actions
// ============================================================================

/**
 * Show notification
 * @param {string} message - Notification message
 * @param {Object} options - Notification options
 */
function showNotification(message, options = {}) {
  const notification = getComponent(UI_CONFIG.COMPONENTS.NOTIFICATION);
  if (notification && notification.show) {
    notification.show(message, options);
  }
}

/**
 * Show modal
 * @param {string} title - Modal title
 * @param {string|HTMLElement} content - Modal content
 * @param {Object} options - Modal options
 * @returns {Promise} Modal result
 */
function showModal(title, content, options = {}) {
  const modal = getComponent(UI_CONFIG.COMPONENTS.MODAL);
  if (modal && modal.show) {
    return modal.show(title, content, options);
  }
  return Promise.resolve();
}

/**
 * Show context menu
 * @param {Event} e - Event
 * @param {Array} items - Menu items
 */
function showContextMenu(e, items) {
  const contextMenu = getComponent(UI_CONFIG.COMPONENTS.CONTEXT_MENU);
  if (contextMenu && contextMenu.show) {
    contextMenu.show(e, items);
  }
}

/**
 * Update UI
 */
function updateUI() {
  if (!isInitialized) return;
  
  // Update all components
  Object.values(components).forEach(component => {
    if (component && component.update) {
      component.update();
    }
  });
}

/**
 * Refresh UI
 */
function refreshUI() {
  if (!isInitialized) return;
  
  // Refresh all components
  Object.values(components).forEach(component => {
    if (component && component.refresh) {
      component.refresh();
    }
  });
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up UI manager
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Clean up event listeners
  if (canvas) {
    canvas.off('selection:created', handleSelectionChange);
    canvas.off('selection:updated', handleSelectionChange);
    canvas.off('selection:cleared', handleSelectionCleared);
    canvas.off('object:added', handleObjectAdded);
    canvas.off('object:removed', handleObjectRemoved);
    canvas.off('object:modified', handleObjectModified);
    canvas.off('mouse:down', handleMouseDown);
    canvas.off('mouse:up', handleMouseUp);
    canvas.off('mouse:wheel', handleMouseWheel);
  }
  
  if (typeof document !== 'undefined') {
    document.removeEventListener('keydown', handleKeyDown);
  }
  
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', handleResize);
  }
  
  // Clean up components
  Object.values(components).forEach(component => {
    if (component && component.cleanup) {
      component.cleanup();
    }
  });
  
  components = {};
  canvas = null;
  isInitialized = false;
  isVisible = true;
  
  console.log('UI Manager cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  UI_CONFIG,
  
  // Initialization
  initUI,
  
  // Component management
  getComponent,
  showComponent,
  hideComponent,
  toggleComponent,
  showAllComponents,
  hideAllComponents,
  toggleAllComponents,
  
  // UI layout
  updateLayout,
  setLayout,
  setTheme,
  setSizes,
  
  // UI state
  isUIInitialized,
  isUIVisible,
  getUIConfig,
  
  // UI actions
  showNotification,
  showModal,
  showContextMenu,
  updateUI,
  refreshUI,
  
  // Cleanup
  cleanup
};
