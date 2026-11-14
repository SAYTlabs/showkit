/**
 * Status Bar Component
 * Status information display
 * 
 * @module editor/components/status-bar
 */

// ============================================================================
// Configuration
// ============================================================================

const STATUS_BAR_CONFIG = {
  // Enable status bar
  ENABLED: true,
  
  // Status bar position
  POSITION: 'bottom',
  
  // Status bar height
  HEIGHT: 30,
  
  // Status bar background color
  BACKGROUND_COLOR: '#f8f9fa',
  
  // Status bar border color
  BORDER_COLOR: '#dee2e6',
  
  // Status bar border width
  BORDER_WIDTH: 1,
  
  // Status bar border radius
  BORDER_RADIUS: 0,
  
  // Status bar padding
  PADDING: 8,
  
  // Status bar margin
  MARGIN: 0,
  
  // Status bar z-index
  Z_INDEX: 1000,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 200,
  
  // Status bar sections
  SECTIONS: [
    {
      id: 'selection',
      name: 'Selection',
      align: 'left',
      width: '200px'
    },
    {
      id: 'position',
      name: 'Position',
      align: 'left',
      width: '200px'
    },
    {
      id: 'zoom',
      name: 'Zoom',
      align: 'center',
      width: '100px'
    },
    {
      id: 'objects',
      name: 'Objects',
      align: 'center',
      width: '100px'
    },
    {
      id: 'message',
      name: 'Message',
      align: 'right',
      width: 'flex'
    }
  ],
  
  // Status bar colors
  COLORS: {
    PRIMARY: '#3498db',
    SUCCESS: '#2ecc71',
    WARNING: '#f39c12',
    DANGER: '#e74c3c',
    INFO: '#95a5a6'
  }
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let statusBarElement = null;
let isVisible = true;
let isInitialized = false;
let selectedObjects = [];
let zoomLevel = 1;
let objectCount = 0;
let message = '';
let messageTimeout = null;

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize status bar
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Status Bar is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create status bar element
  createStatusBarElement();
  
  // Set up event listeners
  setupEventListeners();
  
  isInitialized = true;
  console.log('Status Bar initialized');
}

/**
 * Create status bar element
 */
function createStatusBarElement() {
  if (typeof document === 'undefined') return;

  statusBarElement = document.createElement('div');
  statusBarElement.id = 'showkit-status-bar';
  statusBarElement.className = 'showkit-status-bar';
  
  // Set styles
  updateStyles();
  
  // Create status bar content
  createStatusBarContent();
  
  // Add to document
  document.body.appendChild(statusBarElement);
}

/**
 * Create status bar content
 */
function createStatusBarContent() {
  if (!statusBarElement) return;
  
  // Clear existing content
  statusBarElement.innerHTML = '';
  
  // Create sections
  const sections = createSections();
  statusBarElement.appendChild(sections);
}

// ============================================================================
// Sections
// ============================================================================

/**
 * Create sections
 * @returns {HTMLElement} Sections element
 */
function createSections() {
  const sections = document.createElement('div');
  sections.className = 'showkit-status-bar-sections';
  sections.style.cssText = `
    display: flex;
    height: 100%;
    width: 100%;
    align-items: center;
  `;
  
  STATUS_BAR_CONFIG.SECTIONS.forEach(section => {
    const sectionElement = createSection(section);
    sections.appendChild(sectionElement);
  });
  
  return sections;
}

/**
 * Create section
 * @param {Object} section - Section
 * @returns {HTMLElement} Section element
 */
function createSection(section) {
  const sectionElement = document.createElement('div');
  sectionElement.className = 'showkit-status-bar-section';
  sectionElement.id = `showkit-status-bar-section-${section.id}`;
  sectionElement.style.cssText = `
    display: flex;
    align-items: center;
    justify-content: ${section.align};
    padding: 0 ${STATUS_BAR_CONFIG.PADDING}px;
    height: 100%;
    ${section.width === 'flex' ? 'flex: 1;' : `width: ${section.width};`}
    overflow: hidden;
    white-space: nowrap;
  `;
  
  // Create content based on section ID
  const content = createSectionContent(section);
  sectionElement.appendChild(content);
  
  return sectionElement;
}

/**
 * Create section content
 * @param {Object} section - Section
 * @returns {HTMLElement} Section content
 */
function createSectionContent(section) {
  const content = document.createElement('div');
  content.className = 'showkit-status-bar-section-content';
  content.style.cssText = `
    display: flex;
    align-items: center;
    height: 100%;
  `;
  
  switch (section.id) {
    case 'selection':
      return createSelectionContent();
    case 'position':
      return createPositionContent();
    case 'zoom':
      return createZoomContent();
    case 'objects':
      return createObjectsContent();
    case 'message':
      return createMessageContent();
    default:
      return content;
  }
}

/**
 * Create selection content
 * @returns {HTMLElement} Selection content
 */
function createSelectionContent() {
  const content = document.createElement('div');
  content.className = 'showkit-status-bar-selection';
  content.style.cssText = `
    display: flex;
    align-items: center;
    height: 100%;
  `;
  
  const label = document.createElement('span');
  label.textContent = 'Selection: ';
  label.style.cssText = `
    margin-right: ${STATUS_BAR_CONFIG.PADDING / 2}px;
    color: ${STATUS_BAR_CONFIG.COLORS.INFO};
    font-size: 12px;
  `;
  content.appendChild(label);
  
  const value = document.createElement('span');
  value.id = 'showkit-status-bar-selection-value';
  value.textContent = getSelectionText();
  value.style.cssText = `
    color: ${STATUS_BAR_CONFIG.COLORS.PRIMARY};
    font-size: 12px;
    font-weight: bold;
  `;
  content.appendChild(value);
  
  return content;
}

/**
 * Create position content
 * @returns {HTMLElement} Position content
 */
function createPositionContent() {
  const content = document.createElement('div');
  content.className = 'showkit-status-bar-position';
  content.style.cssText = `
    display: flex;
    align-items: center;
    height: 100%;
  `;
  
  const label = document.createElement('span');
  label.textContent = 'Position: ';
  label.style.cssText = `
    margin-right: ${STATUS_BAR_CONFIG.PADDING / 2}px;
    color: ${STATUS_BAR_CONFIG.COLORS.INFO};
    font-size: 12px;
  `;
  content.appendChild(label);
  
  const value = document.createElement('span');
  value.id = 'showkit-status-bar-position-value';
  value.textContent = getPositionText();
  value.style.cssText = `
    color: ${STATUS_BAR_CONFIG.COLORS.PRIMARY};
    font-size: 12px;
    font-weight: bold;
  `;
  content.appendChild(value);
  
  return content;
}

/**
 * Create zoom content
 * @returns {HTMLElement} Zoom content
 */
function createZoomContent() {
  const content = document.createElement('div');
  content.className = 'showkit-status-bar-zoom';
  content.style.cssText = `
    display: flex;
    align-items: center;
    height: 100%;
  `;
  
  const label = document.createElement('span');
  label.textContent = 'Zoom: ';
  label.style.cssText = `
    margin-right: ${STATUS_BAR_CONFIG.PADDING / 2}px;
    color: ${STATUS_BAR_CONFIG.COLORS.INFO};
    font-size: 12px;
  `;
  content.appendChild(label);
  
  const value = document.createElement('span');
  value.id = 'showkit-status-bar-zoom-value';
  value.textContent = getZoomText();
  value.style.cssText = `
    color: ${STATUS_BAR_CONFIG.COLORS.PRIMARY};
    font-size: 12px;
    font-weight: bold;
  `;
  content.appendChild(value);
  
  return content;
}

/**
 * Create objects content
 * @returns {HTMLElement} Objects content
 */
function createObjectsContent() {
  const content = document.createElement('div');
  content.className = 'showkit-status-bar-objects';
  content.style.cssText = `
    display: flex;
    align-items: center;
    height: 100%;
  `;
  
  const label = document.createElement('span');
  label.textContent = 'Objects: ';
  label.style.cssText = `
    margin-right: ${STATUS_BAR_CONFIG.PADDING / 2}px;
    color: ${STATUS_BAR_CONFIG.COLORS.INFO};
    font-size: 12px;
  `;
  content.appendChild(label);
  
  const value = document.createElement('span');
  value.id = 'showkit-status-bar-objects-value';
  value.textContent = getObjectsText();
  value.style.cssText = `
    color: ${STATUS_BAR_CONFIG.COLORS.PRIMARY};
    font-size: 12px;
    font-weight: bold;
  `;
  content.appendChild(value);
  
  return content;
}

/**
 * Create message content
 * @returns {HTMLElement} Message content
 */
function createMessageContent() {
  const content = document.createElement('div');
  content.className = 'showkit-status-bar-message';
  content.style.cssText = `
    display: flex;
    align-items: center;
    height: 100%;
    justify-content: flex-end;
  `;
  
  const value = document.createElement('span');
  value.id = 'showkit-status-bar-message-value';
  value.textContent = message;
  value.style.cssText = `
    color: ${STATUS_BAR_CONFIG.COLORS.INFO};
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `;
  content.appendChild(value);
  
  return content;
}

// ============================================================================
// Content Getters
// ============================================================================

/**
 * Get selection text
 * @returns {string} Selection text
 */
function getSelectionText() {
  if (selectedObjects.length === 0) {
    return 'None';
  } else if (selectedObjects.length === 1) {
    const obj = selectedObjects[0];
    return obj.name || obj.type || 'Object';
  } else {
    return `${selectedObjects.length} objects`;
  }
}

/**
 * Get position text
 * @returns {string} Position text
 */
function getPositionText() {
  if (selectedObjects.length === 0) {
    return 'X: 0, Y: 0';
  } else if (selectedObjects.length === 1) {
    const obj = selectedObjects[0];
    return `X: ${Math.round(obj.left)}, Y: ${Math.round(obj.top)}`;
  } else {
    return 'Multiple';
  }
}

/**
 * Get zoom text
 * @returns {string} Zoom text
 */
function getZoomText() {
  return `${Math.round(zoomLevel * 100)}%`;
}

/**
 * Get objects text
 * @returns {string} Objects text
 */
function getObjectsText() {
  return objectCount;
}

// ============================================================================
// Update Methods
// ============================================================================

/**
 * Update selection
 * @param {fabric.Object|Array} selection - Selected object(s)
 */
function updateSelection(selection) {
  if (Array.isArray(selection)) {
    selectedObjects = selection;
  } else if (selection) {
    selectedObjects = [selection];
  } else {
    selectedObjects = [];
  }
  
  updateSelectionText();
  updatePositionText();
}

/**
 * Update selection text
 */
function updateSelectionText() {
  const element = document.getElementById('showkit-status-bar-selection-value');
  if (element) {
    element.textContent = getSelectionText();
  }
}

/**
 * Update position text
 */
function updatePositionText() {
  const element = document.getElementById('showkit-status-bar-position-value');
  if (element) {
    element.textContent = getPositionText();
  }
}

/**
 * Update zoom
 * @param {number} zoom - Zoom level
 */
function updateZoom(zoom) {
  zoomLevel = zoom || 1;
  
  const element = document.getElementById('showkit-status-bar-zoom-value');
  if (element) {
    element.textContent = getZoomText();
  }
}

/**
 * Update zoom from canvas
 */
function updateZoomFromCanvas() {
  if (!canvas) return;
  
  const zoom = canvas.getZoom();
  updateZoom(zoom);
}

/**
 * Update object count
 */
function updateObjectCount() {
  if (!canvas) return;
  
  objectCount = canvas.getObjects().length;
  
  const element = document.getElementById('showkit-status-bar-objects-value');
  if (element) {
    element.textContent = getObjectsText();
  }
}

/**
 * Show message
 * @param {string} msg - Message
 * @param {string} type - Message type (info, success, warning, danger)
 * @param {number} duration - Duration in milliseconds
 */
function showMessage(msg, type = 'info', duration = 3000) {
  message = msg;
  
  // Clear existing timeout
  if (messageTimeout) {
    clearTimeout(messageTimeout);
  }
  
  // Update message element
  const element = document.getElementById('showkit-status-bar-message-value');
  if (element) {
    element.textContent = msg;
    element.style.color = STATUS_BAR_CONFIG.COLORS[type.toUpperCase()] || STATUS_BAR_CONFIG.COLORS.INFO;
  }
  
  // Clear message after duration
  if (duration > 0) {
    messageTimeout = setTimeout(() => {
      clearMessage();
    }, duration);
  }
}

/**
 * Clear message
 */
function clearMessage() {
  message = '';
  
  // Clear timeout
  if (messageTimeout) {
    clearTimeout(messageTimeout);
    messageTimeout = null;
  }
  
  // Update message element
  const element = document.getElementById('showkit-status-bar-message-value');
  if (element) {
    element.textContent = '';
    element.style.color = STATUS_BAR_CONFIG.COLORS.INFO;
  }
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (!canvas) return;
  
  // Canvas selection change
  canvas.on('selection:created', (e) => {
    updateSelection(e.selected);
  });
  
  canvas.on('selection:updated', (e) => {
    updateSelection(e.selected);
  });
  
  canvas.on('selection:cleared', () => {
    updateSelection([]);
  });
  
  // Object modified
  canvas.on('object:modified', (e) => {
    if (selectedObjects.includes(e.target)) {
      updatePositionText();
    }
  });
  
  // Object added/removed
  canvas.on('object:added', () => {
    updateObjectCount();
  });
  
  canvas.on('object:removed', () => {
    updateObjectCount();
  });
  
  // Mouse wheel (zoom)
  canvas.on('mouse:wheel', () => {
    updateZoomFromCanvas();
  });
}

// ============================================================================
// Status Bar Actions
// ============================================================================

/**
 * Show status bar
 */
function show() {
  if (!statusBarElement) return;
  
  statusBarElement.style.display = 'flex';
  isVisible = true;
}

/**
 * Hide status bar
 */
function hide() {
  if (!statusBarElement) return;
  
  statusBarElement.style.display = 'none';
  isVisible = false;
}

/**
 * Toggle status bar
 */
function toggle() {
  if (isVisible) {
    hide();
  } else {
    show();
  }
}

// ============================================================================
// Status Bar State
// ============================================================================

/**
 * Check if status bar is visible
 * @returns {boolean} True if visible
 */
function isStatusBarVisible() {
  return isVisible;
}

/**
 * Check if status bar is initialized
 * @returns {boolean} True if initialized
 */
function isStatusBarInitialized() {
  return isInitialized;
}

/**
 * Get status bar configuration
 * @returns {Object} Status bar configuration
 */
function getStatusBarConfig() {
  return { ...STATUS_BAR_CONFIG };
}

// ============================================================================
// Status Bar Layout
// ============================================================================

/**
 * Set status bar position
 * @param {string} position - Position (top, bottom, left, right)
 */
function setPosition(position) {
  STATUS_BAR_CONFIG.POSITION = position;
  updateStyles();
}

/**
 * Set status bar height
 * @param {number} height - Height
 */
function setHeight(height) {
  STATUS_BAR_CONFIG.HEIGHT = height;
  updateStyles();
}

/**
 * Update status bar styles
 */
function updateStyles() {
  if (!statusBarElement) return;
  
  const styles = {
    position: 'fixed',
    height: `${STATUS_BAR_CONFIG.HEIGHT}px`,
    backgroundColor: STATUS_BAR_CONFIG.BACKGROUND_COLOR,
    border: `${STATUS_BAR_CONFIG.BORDER_WIDTH}px solid ${STATUS_BAR_CONFIG.BORDER_COLOR}`,
    borderRadius: `${STATUS_BAR_CONFIG.BORDER_RADIUS}px`,
    zIndex: STATUS_BAR_CONFIG.Z_INDEX,
    display: 'flex'
  };
  
  // Set position-specific styles
  switch (STATUS_BAR_CONFIG.POSITION) {
    case 'top':
      styles.left = '0';
      styles.right = '0';
      styles.top = `${STATUS_BAR_CONFIG.MARGIN}px`;
      break;
    case 'bottom':
      styles.left = '0';
      styles.right = '0';
      styles.bottom = `${STATUS_BAR_CONFIG.MARGIN}px`;
      break;
    case 'left':
      styles.left = `${STATUS_BAR_CONFIG.MARGIN}px`;
      styles.top = '0';
      styles.bottom = '0';
      styles.width = `${STATUS_BAR_CONFIG.HEIGHT}px`;
      styles.height = 'auto';
      styles.flexDirection = 'column';
      break;
    case 'right':
      styles.right = `${STATUS_BAR_CONFIG.MARGIN}px`;
      styles.top = '0';
      styles.bottom = '0';
      styles.width = `${STATUS_BAR_CONFIG.HEIGHT}px`;
      styles.height = 'auto';
      styles.flexDirection = 'column';
      break;
  }
  
  // Apply styles
  Object.assign(statusBarElement.style, styles);
}

// ============================================================================
// Status Bar Update
// ============================================================================

/**
 * Update status bar
 */
function update() {
  if (!isInitialized) return;
  
  updateSelectionText();
  updatePositionText();
  updateZoomFromCanvas();
  updateObjectCount();
}

/**
 * Refresh status bar
 */
function refresh() {
  if (!isInitialized) return;
  
  // Recreate status bar element
  if (statusBarElement) {
    statusBarElement.remove();
    statusBarElement = null;
  }
  
  createStatusBarElement();
  setupEventListeners();
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up status bar
 */
function cleanup() {
  if (!isInitialized) return;
  
  // Clear timeout
  if (messageTimeout) {
    clearTimeout(messageTimeout);
    messageTimeout = null;
  }
  
  // Remove status bar element
  if (statusBarElement) {
    statusBarElement.remove();
    statusBarElement = null;
  }
  
  canvas = null;
  isVisible = true;
  isInitialized = false;
  selectedObjects = [];
  zoomLevel = 1;
  objectCount = 0;
  message = '';
  
  console.log('Status Bar cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  STATUS_BAR_CONFIG,
  
  // Initialization
  init,
  
  // Status bar actions
  show,
  hide,
  toggle,
  
  // Status bar state
  isStatusBarVisible,
  isStatusBarInitialized,
  getStatusBarConfig,
  
  // Status bar layout
  setPosition,
  setHeight,
  updateStyles,
  
  // Status bar update
  update,
  refresh,
  
  // Update methods
  updateSelection,
  clearSelection: () => updateSelection([]),
  updateZoom,
  updateZoomFromCanvas,
  updateObjectCount,
  showMessage,
  clearMessage,
  
  // Cleanup
  cleanup
};
