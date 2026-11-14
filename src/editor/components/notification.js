/**
 * Notification Component
 * Toast-style notifications for editor
 * 
 * @module editor/components/notification
 */

// ============================================================================
// Configuration
// ============================================================================

const NOTIFICATION_CONFIG = {
  // Enable notifications
  ENABLED: true,
  
  // Notification position
  POSITION: 'top-right',
  
  // Notification margin
  MARGIN: 20,
  
  // Notification padding
  PADDING: 16,
  
  // Notification border radius
  BORDER_RADIUS: 4,
  
  // Notification z-index
  Z_INDEX: 4000,
  
  // Enable animations
  ENABLE_ANIMATIONS: true,
  
  // Animation duration
  ANIMATION_DURATION: 300,
  
  // Default notification duration
  DEFAULT_DURATION: 3000,
  
  // Maximum notifications
  MAX_NOTIFICATIONS: 5,
  
  // Notification types
  TYPES: {
    INFO: 'info',
    SUCCESS: 'success',
    WARNING: 'warning',
    ERROR: 'error'
  },
  
  // Notification colors
  COLORS: {
    info: {
      background: '#e3f2fd',
      color: '#1976d2',
      icon: 'ℹ️'
    },
    success: {
      background: '#e8f5e9',
      color: '#2e7d32',
      icon: '✅'
    },
    warning: {
      background: '#fff3e0',
      color: '#ef6c00',
      icon: '⚠️'
    },
    error: {
      background: '#ffebee',
      color: '#c62828',
      icon: '❌'
    }
  },
  
  // Notification icons
  ICONS: {
    info: 'ℹ️',
    success: '✅',
    warning: '⚠️',
    error: '❌'
  },
  
  // Enable icons
  ENABLE_ICONS: true,
  
  // Enable close button
  ENABLE_CLOSE_BUTTON: true,
  
  // Enable progress bar
  ENABLE_PROGRESS_BAR: true
};

// ============================================================================
// State
// ============================================================================

let canvas = null;
let notificationContainer = null;
let isInitialized = false;
let notifications = [];
let notificationQueue = [];

// ============================================================================
// Initialization
// ============================================================================

/**
 * Initialize notification component
 * @param {fabric.Canvas} canvasInstance - Fabric.js canvas instance
 */
function init(canvasInstance) {
  if (isInitialized) {
    console.warn('Notification is already initialized');
    return;
  }

  canvas = canvasInstance;
  
  // Create notification container
  createNotificationContainer();
  
  isInitialized = true;
  console.log('Notification initialized');
}

/**
 * Create notification container
 */
function createNotificationContainer() {
  if (typeof document === 'undefined') return;

  notificationContainer = document.createElement('div');
  notificationContainer.id = 'showkit-notification-container';
  notificationContainer.className = 'showkit-notification-container';
  
  // Set styles
  updateContainerStyles();
  
  // Add to document
  document.body.appendChild(notificationContainer);
}

// ============================================================================
// Notification Creation
// ============================================================================

/**
 * Show notification
 * @param {string} message - Notification message
 * @param {Object} options - Notification options
 * @returns {Object} Notification object
 */
function show(message, options = {}) {
  if (!isInitialized || !NOTIFICATION_CONFIG.ENABLED) {
    return null;
  }

  // Merge options
  const mergedOptions = {
    type: NOTIFICATION_CONFIG.TYPES.INFO,
    duration: NOTIFICATION_CONFIG.DEFAULT_DURATION,
    title: '',
    icon: null,
    closeButton: NOTIFICATION_CONFIG.ENABLE_CLOSE_BUTTON,
    progressBar: NOTIFICATION_CONFIG.ENABLE_PROGRESS_BAR,
    ...options
  };

  // Create notification
  const notification = createNotification(message, mergedOptions);
  
  // Add to container
  addNotification(notification);
  
  // Start timer
  startNotificationTimer(notification, mergedOptions.duration);
  
  return notification;
}

/**
 * Create notification
 * @param {string} message - Notification message
 * @param {Object} options - Notification options
 * @returns {Object} Notification object
 */
function createNotification(message, options) {
  const notification = {
    id: generateId(),
    message,
    options,
    element: null,
    timer: null,
    progressBar: null,
    progressInterval: null
  };

  // Create element
  notification.element = createNotificationElement(notification);
  
  return notification;
}

/**
 * Create notification element
 * @param {Object} notification - Notification
 * @returns {HTMLElement} Notification element
 */
function createNotificationElement(notification) {
  const element = document.createElement('div');
  element.className = 'showkit-notification';
  element.dataset.notificationId = notification.id;
  
  // Get type config
  const type = notification.options.type;
  const typeConfig = NOTIFICATION_CONFIG.COLORS[type] || NOTIFICATION_CONFIG.COLORS.info;
  
  // Set styles
  element.style.cssText = `
    position: relative;
    padding: ${NOTIFICATION_CONFIG.PADDING}px;
    margin-bottom: ${NOTIFICATION_CONFIG.MARGIN / 2}px;
    background-color: ${typeConfig.background};
    color: ${typeConfig.color};
    border-radius: ${NOTIFICATION_CONFIG.BORDER_RADIUS}px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    display: flex;
    align-items: flex-start;
    min-width: 280px;
    max-width: 400px;
    animation: slideIn ${NOTIFICATION_CONFIG.ANIMATION_DURATION}ms ease-out;
  `;

  // Create icon
  if (NOTIFICATION_CONFIG.ENABLE_ICONS) {
    const icon = document.createElement('div');
    icon.className = 'showkit-notification-icon';
    icon.textContent = notification.options.icon || typeConfig.icon || NOTIFICATION_CONFIG.ICONS[type];
    icon.style.cssText = `
      margin-right: ${NOTIFICATION_CONFIG.PADDING / 2}px;
      font-size: 20px;
    `;
    element.appendChild(icon);
  }

  // Create content
  const content = document.createElement('div');
  content.className = 'showkit-notification-content';
  content.style.cssText = `
    flex: 1;
  `;

  // Create title
  if (notification.options.title) {
    const title = document.createElement('div');
    title.className = 'showkit-notification-title';
    title.textContent = notification.options.title;
    title.style.cssText = `
      font-weight: bold;
      margin-bottom: 4px;
      font-size: 14px;
    `;
    content.appendChild(title);
  }

  // Create message
  const messageElement = document.createElement('div');
  messageElement.className = 'showkit-notification-message';
  messageElement.textContent = notification.message;
  messageElement.style.cssText = `
    font-size: 13px;
    line-height: 1.4;
  `;
  content.appendChild(messageElement);

  element.appendChild(content);

  // Create close button
  if (notification.options.closeButton) {
    const closeButton = document.createElement('button');
    closeButton.className = 'showkit-notification-close';
    closeButton.textContent = '×';
    closeButton.style.cssText = `
      position: absolute;
      top: ${NOTIFICATION_CONFIG.PADDING / 2}px;
      right: ${NOTIFICATION_CONFIG.PADDING / 2}px;
      background: none;
      border: none;
      cursor: pointer;
      font-size: 16px;
      color: ${typeConfig.color};
      opacity: 0.7;
      padding: 0;
      line-height: 1;
    `;
    closeButton.onclick = (e) => {
      e.stopPropagation();
      hide(notification.id);
    };
    element.appendChild(closeButton);
  }

  // Create progress bar
  if (notification.options.progressBar && notification.options.duration > 0) {
    const progressBar = document.createElement('div');
    progressBar.className = 'showkit-notification-progress';
    progressBar.style.cssText = `
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 2px;
      background-color: rgba(0, 0, 0, 0.1);
      border-radius: 0 0 ${NOTIFICATION_CONFIG.BORDER_RADIUS}px ${NOTIFICATION_CONFIG.BORDER_RADIUS}px;
    `;
    
    const progress = document.createElement('div');
    progress.className = 'showkit-notification-progress-bar';
    progress.style.cssText = `
      height: 100%;
      background-color: ${typeConfig.color};
      width: 0%;
      transition: width linear;
    `;
    progressBar.appendChild(progress);
    element.appendChild(progressBar);
    
    notification.progressBar = progress;
  }

  // Add click handler
  element.onclick = () => {
    if (notification.options.onClick) {
      notification.options.onClick(notification);
    }
  };

  return element;
}

// ============================================================================
// Notification Management
// ============================================================================

/**
 * Add notification
 * @param {Object} notification - Notification
 */
function addNotification(notification) {
  if (!notificationContainer) return;

  // Check if we need to queue
  if (notifications.length >= NOTIFICATION_CONFIG.MAX_NOTIFICATIONS) {
    notificationQueue.push(notification);
    return;
  }

  // Add to container
  notificationContainer.appendChild(notification.element);
  notifications.push(notification);

  // Start progress bar animation
  if (notification.progressBar && notification.options.duration > 0) {
    startProgressBar(notification);
  }
}

/**
 * Remove notification
 * @param {string} id - Notification ID
 */
function removeNotification(id) {
  const index = notifications.findIndex(n => n.id === id);
  
  if (index === -1) return;

  const notification = notifications[index];

  // Clear timer
  if (notification.timer) {
    clearTimeout(notification.timer);
    notification.timer = null;
  }

  // Clear progress interval
  if (notification.progressInterval) {
    clearInterval(notification.progressInterval);
    notification.progressInterval = null;
  }

  // Remove from container
  if (notification.element && notificationContainer.contains(notification.element)) {
    notification.element.style.animation = `slideOut ${NOTIFICATION_CONFIG.ANIMATION_DURATION}ms ease-in forwards`;
    
    setTimeout(() => {
      notification.element.remove();
      notifications.splice(index, 1);
      
      // Process queue
      processQueue();
    }, NOTIFICATION_CONFIG.ANIMATION_DURATION);
  } else {
    notifications.splice(index, 1);
    
    // Process queue
    processQueue();
  }
}

/**
 * Process notification queue
 */
function processQueue() {
  if (notificationQueue.length === 0) return;
  
  if (notifications.length < NOTIFICATION_CONFIG.MAX_NOTIFICATIONS) {
    const notification = notificationQueue.shift();
    addNotification(notification);
  }
}

/**
 * Start notification timer
 * @param {Object} notification - Notification
 * @param {number} duration - Duration in milliseconds
 */
function startNotificationTimer(notification, duration) {
  if (duration <= 0) return;

  notification.timer = setTimeout(() => {
    hide(notification.id);
  }, duration);
}

/**
 * Start progress bar
 * @param {Object} notification - Notification
 */
function startProgressBar(notification) {
  if (!notification.progressBar) return;

  const startTime = Date.now();
  const duration = notification.options.duration;

  notification.progressInterval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(100, (elapsed / duration) * 100);
    notification.progressBar.style.width = `${progress}%`;
    
    if (progress >= 100) {
      clearInterval(notification.progressInterval);
      notification.progressInterval = null;
    }
  }, 50);
}

// ============================================================================
// Notification Actions
// ============================================================================

/**
 * Hide notification
 * @param {string} id - Notification ID
 */
function hide(id) {
  removeNotification(id);
}

/**
 * Hide all notifications
 */
function hideAll() {
  notifications.forEach(notification => {
    removeNotification(notification.id);
  });
  
  notificationQueue = [];
}

/**
 * Show info notification
 * @param {string} message - Message
 * @param {Object} options - Options
 * @returns {Object} Notification
 */
function info(message, options = {}) {
  return show(message, { type: NOTIFICATION_CONFIG.TYPES.INFO, ...options });
}

/**
 * Show success notification
 * @param {string} message - Message
 * @param {Object} options - Options
 * @returns {Object} Notification
 */
function success(message, options = {}) {
  return show(message, { type: NOTIFICATION_CONFIG.TYPES.SUCCESS, ...options });
}

/**
 * Show warning notification
 * @param {string} message - Message
 * @param {Object} options - Options
 * @returns {Object} Notification
 */
function warning(message, options = {}) {
  return show(message, { type: NOTIFICATION_CONFIG.TYPES.WARNING, ...options });
}

/**
 * Show error notification
 * @param {string} message - Message
 * @param {Object} options - Options
 * @returns {Object} Notification
 */
function error(message, options = {}) {
  return show(message, { type: NOTIFICATION_CONFIG.TYPES.ERROR, ...options });
}

// ============================================================================
// Notification State
// ============================================================================

/**
 * Check if notification is initialized
 * @returns {boolean} True if initialized
 */
function isNotificationInitialized() {
  return isInitialized;
}

/**
 * Get notification configuration
 * @returns {Object} Notification configuration
 */
function getNotificationConfig() {
  return { ...NOTIFICATION_CONFIG };
}

/**
 * Get active notifications
 * @returns {Array} Active notifications
 */
function getNotifications() {
  return [...notifications];
}

// ============================================================================
// Notification Layout
// ============================================================================

/**
 * Set notification position
 * @param {string} position - Position (top-left, top-right, bottom-left, bottom-right, top-center, bottom-center)
 */
function setPosition(position) {
  NOTIFICATION_CONFIG.POSITION = position;
  updateContainerStyles();
}

/**
 * Update container styles
 */
function updateContainerStyles() {
  if (!notificationContainer) return;

  const styles = {
    position: 'fixed',
    zIndex: NOTIFICATION_CONFIG.Z_INDEX,
    display: 'flex',
    flexDirection: 'column',
    pointerEvents: 'none'
  };

  // Set position-specific styles
  switch (NOTIFICATION_CONFIG.POSITION) {
    case 'top-left':
      styles.top = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.left = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.alignItems = 'flex-start';
      break;
    case 'top-right':
      styles.top = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.right = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.alignItems = 'flex-end';
      break;
    case 'bottom-left':
      styles.bottom = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.left = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.alignItems = 'flex-start';
      break;
    case 'bottom-right':
      styles.bottom = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.right = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.alignItems = 'flex-end';
      break;
    case 'top-center':
      styles.top = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.left = '50%';
      styles.transform = 'translateX(-50%)';
      styles.alignItems = 'center';
      break;
    case 'bottom-center':
      styles.bottom = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.left = '50%';
      styles.transform = 'translateX(-50%)';
      styles.alignItems = 'center';
      break;
    default:
      styles.top = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.right = `${NOTIFICATION_CONFIG.MARGIN}px`;
      styles.alignItems = 'flex-end';
  }

  // Apply styles
  Object.assign(notificationContainer.style, styles);
}

// ============================================================================
// Notification Update
// ============================================================================

/**
 * Update notification
 */
function update() {
  if (!isInitialized) return;

  // Update all notifications
  notifications.forEach(notification => {
    if (notification.progressBar) {
      // Update progress bar
      const elapsed = Date.now() - (notification.startTime || Date.now());
      const progress = Math.min(100, (elapsed / (notification.options.duration || NOTIFICATION_CONFIG.DEFAULT_DURATION)) * 100);
      notification.progressBar.style.width = `${progress}%`;
    }
  });
}

/**
 * Refresh notification
 */
function refresh() {
  if (!isInitialized) return;

  // Recreate notification container
  if (notificationContainer) {
    notificationContainer.remove();
    notificationContainer = null;
  }

  createNotificationContainer();
}

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Generate unique ID
 * @returns {string} Unique ID
 */
function generateId() {
  return `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// ============================================================================
// Cleanup
// ============================================================================

/**
 * Clean up notification
 */
function cleanup() {
  if (!isInitialized) return;

  // Hide all notifications
  hideAll();

  // Remove notification container
  if (notificationContainer) {
    notificationContainer.remove();
    notificationContainer = null;
  }

  canvas = null;
  isInitialized = false;
  notifications = [];
  notificationQueue = [];

  console.log('Notification cleaned up');
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Configuration
  NOTIFICATION_CONFIG,

  // Initialization
  init,

  // Notification actions
  show,
  hide,
  hideAll,
  info,
  success,
  warning,
  error,

  // Notification state
  isNotificationInitialized,
  getNotificationConfig,
  getNotifications,

  // Notification layout
  setPosition,
  updateContainerStyles,

  // Notification update
  update,
  refresh,

  // Cleanup
  cleanup
};
