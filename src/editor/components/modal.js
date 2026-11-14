/**
 * Modal Component
 * Modal dialog for editor
 * 
 * @module editor/components/modal
 */

// ============================================================================
// Configuration
// ============================================================================

const MODAL_CONFIG = {
  // Enable modal
  ENABLED: true,
  
  // Modal background color
  BACKGROUND_COLOR: '#ffffff',
  
  // Modal overlay color
  OVERLAY_COLOR: 'rgba(0, 0, 0, 0.5)',
  
  // Modal border color
  BORDER_COLOR: '#dee2e6',
  
  // Modal border width
  BORDER_WIDTH: 1,
  
  // Modal border radius
  BORDER_RADIUS: 8,
  
  // Modal padding
  PADDING: 20,
  
  // Modal margin
  MARGIN: 40,
  
  // Modal z-index
  Z_INDEX: 3000,
  
  // Modal overlay z-index
  OVERLAY_Z_INDEX: 2999,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 200,
  
  // Modal sizes
  SIZES: {
    SMALL: { width: 300, height: 'auto' },
    MEDIUM: { width: 500, height: 'auto' },
    LARGE: { width: 800, height: 'auto' },
    FULL: { width: '90%', height: '90%' }
  },
  
  // Default modal size
  DEFAULT_SIZE: 'MEDIUM',
  
  // Enable close button
  ENABLE_CLOSE_BUTTON: true,
  
  // Enable overlay click to close
  ENABLE_OVERLAY_CLOSE: true,
  
  // Enable escape key to close
  ENABLE_ESCAPE_CLOSE: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let modalElement = null;
let overlayElement = null;
let isVisible = false;
let isInitialized = false;
let resolveCallback = null;
let rejectCallback = null;
let currentOptions = {};

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize modal
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Modal is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create modal elements
  createModalElements();
  
  // Set up event listeners
  setupEventListeners();
  
  isInitialized = true;
  console.log('Modal initialized');
}

/**
 * Create modal elements
 */
function createModalElements() {
  if (typeof document === 'undefined') return;

  // Create overlay
  overlayElement = document.createElement('div');
  overlayElement.id = 'showkit-modal-overlay';
  overlayElement.className = 'showkit-modal-overlay';
  overlayElement.style.cssText = `
    position: fixed;
    left: 0;
    top: 0;
    width: 100%;
    height: 100%;
    background-color: ${MODAL_CONFIG.OVERLAY_COLOR};
    z-index: ${MODAL_CONFIG.OVERLAY_Z_INDEX};
    display: none;
  `;
  document.body.appendChild(overlayElement);

  // Create modal
  modalElement = document.createElement('div');
  modalElement.id = 'showkit-modal';
  modalElement.className = 'showkit-modal';
  modalElement.style.cssText = `
    position: fixed;
    background-color: ${MODAL_CONFIG.BACKGROUND_COLOR};
    border: ${MODAL_CONFIG.BORDER_WIDTH}px solid ${MODAL_CONFIG.BORDER_COLOR};
    border-radius: ${MODAL_CONFIG.BORDER_RADIUS}px;
    z-index: ${MODAL_CONFIG.Z_INDEX};
    display: none;
    max-width: 90vw;
    max-height: 90vh;
    overflow: auto;
  `;
  document.body.appendChild(modalElement);
}

// ============================================================================
// Modal Content
// ============================================================================

/**
 * Create modal content
 * @param {string} title - Modal title
 * @param {string|HTMLElement} content - Modal content
 * @param {Object} options - Modal options
 * @returns {HTMLElement} Modal content element
 */
function createModalContent(title, content, options) {
  const contentElement = document.createElement('div');
  contentElement.className = 'showkit-modal-content';
  contentElement.style.cssText = `
    padding: ${MODAL_CONFIG.PADDING}px;
    width: 100%;
  `;

  // Create header
  if (title || MODAL_CONFIG.ENABLE_CLOSE_BUTTON) {
    const header = createModalHeader(title, options);
    contentElement.appendChild(header);
  }

  // Create body
  const body = createModalBody(content);
  contentElement.appendChild(body);

  // Create footer
  if (options.buttons) {
    const footer = createModalFooter(options);
    contentElement.appendChild(footer);
  }

  return contentElement;
}

/**
 * Create modal header
 * @param {string} title - Modal title
 * @param {Object} options - Modal options
 * @returns {HTMLElement} Modal header element
 */
function createModalHeader(title, options) {
  const header = document.createElement('div');
  header.className = 'showkit-modal-header';
  header.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: ${MODAL_CONFIG.PADDING}px;
    padding-bottom: ${MODAL_CONFIG.PADDING}px;
    border-bottom: 1px solid ${MODAL_CONFIG.BORDER_COLOR};
  `;

  // Create title
  if (title) {
    const titleElement = document.createElement('h2');
    titleElement.className = 'showkit-modal-title';
    titleElement.textContent = title;
    titleElement.style.cssText = `
      margin: 0;
      font-size: 18px;
      font-weight: bold;
      color: #333333;
    `;
    header.appendChild(titleElement);
  }

  // Create close button
  if (MODAL_CONFIG.ENABLE_CLOSE_BUTTON && !options.hideCloseButton) {
    const closeButton = document.createElement('button');
    closeButton.className = 'showkit-modal-close';
    closeButton.textContent = '×';
    closeButton.style.cssText = `
      background: none;
      border: none;
      cursor: pointer;
      font-size: 24px;
      color: #999999;
      padding: 0;
      line-height: 1;
    `;
    closeButton.onclick = hide;
    header.appendChild(closeButton);
  }

  return header;
}

/**
 * Create modal body
 * @param {string|HTMLElement} content - Modal content
 * @returns {HTMLElement} Modal body element
 */
function createModalBody(content) {
  const body = document.createElement('div');
  body.className = 'showkit-modal-body';
  body.style.cssText = `
    margin-bottom: ${MODAL_CONFIG.PADDING}px;
  `;

  // Add content
  if (typeof content === 'string') {
    const contentElement = document.createElement('div');
    contentElement.innerHTML = content;
    body.appendChild(contentElement);
  } else if (content instanceof HTMLElement) {
    body.appendChild(content);
  }

  return body;
}

/**
 * Create modal footer
 * @param {Object} options - Modal options
 * @returns {HTMLElement} Modal footer element
 */
function createModalFooter(options) {
  const footer = document.createElement('div');
  footer.className = 'showkit-modal-footer';
  footer.style.cssText = `
    display: flex;
    justify-content: flex-end;
    gap: ${MODAL_CONFIG.PADDING / 2}px;
    padding-top: ${MODAL_CONFIG.PADDING}px;
    border-top: 1px solid ${MODAL_CONFIG.BORDER_COLOR};
  `;

  // Create buttons
  options.buttons.forEach(button => {
    const buttonElement = createModalButton(button);
    footer.appendChild(buttonElement);
  });

  return footer;
}

/**
 * Create modal button
 * @param {Object} button - Button configuration
 * @returns {HTMLElement} Modal button element
 */
function createModalButton(button) {
  const buttonElement = document.createElement('button');
  buttonElement.className = 'showkit-modal-button';
  buttonElement.textContent = button.text;
  buttonElement.style.cssText = `
    padding: 8px 16px;
    border: 1px solid ${MODAL_CONFIG.BORDER_COLOR};
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    background-color: ${button.type === 'primary' ? '#3498db' : MODAL_CONFIG.BACKGROUND_COLOR};
    color: ${button.type === 'primary' ? '#ffffff' : '#333333'};
  `;

  // Add click handler
  buttonElement.onclick = () => {
    if (button.action) {
      if (button.action === 'close') {
        hide();
      } else if (button.action === 'ok') {
        hide(true);
      } else if (button.action === 'cancel') {
        hide(false);
      } else if (typeof button.action === 'function') {
        button.action();
      }
    }
    
    if (button.close !== false) {
      hide();
    }
  };

  return buttonElement;
}

// ============================================================================
// Modal Actions
// ============================================================================

/**
 * Show modal
 * @param {string} title - Modal title
 * @param {string|HTMLElement} content - Modal content
 * @param {Object} options - Modal options
 * @returns {Promise} Modal result
 */
function show(title, content, options = {}) {
  if (!isInitialized || !modalElement || !overlayElement) {
    return Promise.reject(new Error('Modal is not initialized'));
  }

  // Store options
  currentOptions = { ...MODAL_CONFIG, ...options };

  // Create promise
  return new Promise((resolve, reject) => {
    resolveCallback = resolve;
    rejectCallback = reject;

    // Create content
    const contentElement = createModalContent(title, content, currentOptions);
    modalElement.innerHTML = '';
    modalElement.appendChild(contentElement);

    // Set size
    setSize(currentOptions.size || MODAL_CONFIG.DEFAULT_SIZE);

    // Position modal
    positionModal();

    // Show overlay and modal
    overlayElement.style.display = 'block';
    modalElement.style.display = 'block';
    isVisible = true;

    // Add animation
    if (MODAL_CONFIG.ENABLE_ANIMATIONS) {
      modalElement.style.opacity = '0';
      modalElement.style.transform = 'scale(0.9)';
      
      setTimeout(() => {
        modalElement.style.transition = `all ${MODAL_CONFIG.ANIMATION_DURATION}ms ease`;
        modalElement.style.opacity = '1';
        modalElement.style.transform = 'scale(1)';
      }, 10);
    }

    // Focus first input if available
    const firstInput = modalElement.querySelector('input, textarea, select');
    if (firstInput) {
      firstInput.focus();
    }
  });
}

/**
 * Hide modal
 * @param {*} result - Result to resolve with
 */
function hide(result) {
  if (!isVisible || !modalElement || !overlayElement) return;

  // Hide with animation
  if (MODAL_CONFIG.ENABLE_ANIMATIONS) {
    modalElement.style.opacity = '0';
    modalElement.style.transform = 'scale(0.9)';

    setTimeout(() => {
      modalElement.style.display = 'none';
      overlayElement.style.display = 'none';
      isVisible = false;

      // Clear content
      modalElement.innerHTML = '';

      // Reset styles
      modalElement.style.opacity = '';
      modalElement.style.transform = '';
      modalElement.style.transition = '';

      // Resolve promise
      if (resolveCallback) {
        resolveCallback(result);
        resolveCallback = null;
        rejectCallback = null;
      }
    }, MODAL_CONFIG.ANIMATION_DURATION);
  } else {
    modalElement.style.display = 'none';
    overlayElement.style.display = 'none';
    isVisible = false;

    // Clear content
    modalElement.innerHTML = '';

    // Resolve promise
    if (resolveCallback) {
      resolveCallback(result);
      resolveCallback = null;
      rejectCallback = null;
    }
  }
}

/**
 * Toggle modal
 * @param {string} title - Modal title
 * @param {string|HTMLElement} content - Modal content
 * @param {Object} options - Modal options
 * @returns {Promise} Modal result
 */
function toggle(title, content, options = {}) {
  if (isVisible) {
    hide();
    return Promise.resolve();
  } else {
    return show(title, content, options);
  }
}

// ============================================================================
// Modal Positioning
// ============================================================================

/**
 * Set modal size
 * @param {string|Object} size - Size (SMALL, MEDIUM, LARGE, FULL) or custom object
 */
function setSize(size) {
  if (!modalElement) return;

  let width, height;

  if (typeof size === 'string') {
    const sizeConfig = MODAL_CONFIG.SIZES[size.toUpperCase()] || MODAL_CONFIG.SIZES[MODAL_CONFIG.DEFAULT_SIZE];
    width = sizeConfig.width;
    height = sizeConfig.height;
  } else {
    width = size.width || MODAL_CONFIG.SIZES[MODAL_CONFIG.DEFAULT_SIZE].width;
    height = size.height || MODAL_CONFIG.SIZES[MODAL_CONFIG.DEFAULT_SIZE].height;
  }

  modalElement.style.width = typeof width === 'number' ? `${width}px` : width;
  modalElement.style.height = typeof height === 'number' ? `${height}px` : height;
}

/**
 * Position modal
 */
function positionModal() {
  if (!modalElement) return;

  // Get viewport dimensions
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  // Get modal dimensions
  const modalWidth = modalElement.offsetWidth;
  const modalHeight = modalElement.offsetHeight;

  // Calculate position
  let left = (viewportWidth - modalWidth) / 2;
  let top = (viewportHeight - modalHeight) / 2;

  // Ensure minimum position
  left = Math.max(MODAL_CONFIG.MARGIN, left);
  top = Math.max(MODAL_CONFIG.MARGIN, top);

  // Apply position
  modalElement.style.left = `${left}px`;
  modalElement.style.top = `${top}px`;
}

// ============================================================================
// Modal State
// ============================================================================

/**
 * Check if modal is visible
 * @returns {boolean} True if visible
 */
function isModalVisible() {
  return isVisible;
}

/**
 * Check if modal is initialized
 * @returns {boolean} True if initialized
 */
function isModalInitialized() {
  return isInitialized;
}

/**
 * Get modal configuration
 * @returns {Object} Modal configuration
 */
function getModalConfig() {
  return { ...MODAL_CONFIG };
}

// ============================================================================
// Event Listeners
// ============================================================================

/**
 * Set up event listeners
 */
function setupEventListeners() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  // Overlay click to close
  if (MODAL_CONFIG.ENABLE_OVERLAY_CLOSE) {
    overlayElement.addEventListener('click', () => {
      if (currentOptions.overlayClose !== false) {
        hide();
      }
    });
  }

  // Escape key to close
  if (MODAL_CONFIG.ENABLE_ESCAPE_CLOSE) {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isVisible && currentOptions.escapeClose !== false) {
        hide();
      }
    });
  }

  // Window resize
  window.addEventListener('resize', () => {
    if (isVisible) {
      positionModal();
    }
  });
}

// ============================================================================
// Modal Update
// ============================================================================

/**
 * Update modal
 */
function update() {
  if (!isInitialized) return;

  if (isVisible) {
    positionModal();
  }
}

/**
 * Refresh modal
 */
function refresh() {
  if (!isInitialized) return;

  // Recreate modal elements
  if (modalElement) {
    modalElement.remove();
    modalElement = null;
  }

  if (overlayElement) {
    overlayElement.remove();
    overlayElement = null;
  }

  createModalElements();
  setupEventListeners();
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up modal
 */
function cleanup() {
  if (!isInitialized) return;

  // Hide modal
  hide();

  // Remove modal elements
  if (modalElement) {
    modalElement.remove();
    modalElement = null;
  }

  if (overlayElement) {
    overlayElement.remove();
    overlayElement = null;
  }

  canvas = null;
  isVisible = false;
  isInitialized = false;
  resolveCallback = null;
  rejectCallback = null;
  currentOptions = {};

  console.log('Modal cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  MODAL_CONFIG,

  // Initialization
  init,

  // Modal actions
  show,
  hide,
  toggle,

  // Modal state
  isModalVisible,
  isModalInitialized,
  getModalConfig,

  // Modal layout
  setSize,
  positionModal,
  updateStyles: update,

  // Modal update
  update,
  refresh,

  // Cleanup
  cleanup
};
