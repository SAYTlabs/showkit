/**
 * @file editor-wysiwyg-new.js: New modular WYSIWYG editor entry point
 * 
 * This is the new entry point for the WYSIWYG editor that uses the modular structure.
 * It replaces the old monolithic editor-wysiwyg.js file.
 * 
 * Activation: Dev-Server with ?edit=2
 * SPEC is available as window.SHOWKIT_SPEC (injected by dev server)
 * 
 * Fabric.js is loaded dynamically via CDN if not already available.
 */

// ============================================================================
// Check if we should use the new editor
// ============================================================================

// Check URL parameter for edit mode
const urlParams = new URLSearchParams(window.location.search);
const editMode = urlParams.get('edit');

// Only initialize if edit=2 is in the URL
if (editMode !== '2') {
  console.log('WYSIWYG editor not activated (edit=2 not in URL)');
  // Fall back to old editor if it exists
  if (typeof window.__SHOWKIT_EDIT !== 'undefined' && window.__SHOWKIT_EDIT) {
    console.log('Old editor already loaded');
  }
  // Otherwise, just exit
  return;
}

// Mark that we're in edit mode
window.__SHOWKIT_EDIT = true;

// ============================================================================
// Fabric.js Loader
// ============================================================================

let fabricLoaded = false;
const fabricReady = new Promise((resolve, reject) => {
  const checkFabric = () => {
    if (typeof window.fabric !== 'undefined') {
      fabricLoaded = true;
      resolve(window.fabric);
      return true;
    }
    return false;
  };
  
  if (checkFabric()) return;
  
  // Load Fabric.js from CDN
  const script = document.createElement('script');
  script.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
  script.crossOrigin = 'anonymous';
  script.onload = () => {
    if (checkFabric()) return;
    reject(new Error('Fabric.js loaded but window.fabric not available'));
  };
  script.onerror = () => {
    reject(new Error('Failed to load Fabric.js from CDN'));
  };
  document.head.appendChild(script);
});

// ============================================================================
// Initialize Editor
// ============================================================================

async function initEditor() {
  try {
    // Wait for Fabric.js to load
    await fabricReady;
    
    console.log('Fabric.js loaded, initializing editor...');
    
    // Check if SPEC is available
    if (!window.SHOWKIT_SPEC) {
      console.warn('No SPEC found, creating empty document');
      window.SHOWKIT_SPEC = {
        version: '1.0',
        themes: [],
        slides: []
      };
    }
    
    // Initialize the new modular editor
    const editor = require('./editor/editor.js');
    await editor.init({
      ENABLED: true,
      CANVAS_WIDTH: 1200,
      CANVAS_HEIGHT: 800,
      CANVAS_BACKGROUND: '#ffffff',
      ENABLE_GRID: true,
      ENABLE_SNAPPING: true,
      ENABLE_ZOOM: true,
      ENABLE_PAN: true,
      ENABLE_KEYBOARD: true,
      ENABLE_CONTEXT_MENU: true,
      ENABLE_STATUS_BAR: true,
      ENABLE_TOOLBAR: true,
      ENABLE_PALETTE: true,
      ENABLE_PROPERTIES: true,
      ENABLE_NOTIFICATIONS: true,
      ENABLE_HISTORY: true,
      MAX_HISTORY_STATES: 100,
      ENABLE_AUTO_SAVE: false,
      ENABLE_TOUCH: true,
      ENABLE_DRAG_DROP: true,
      ENABLE_COPY_PASTE: true
    });
    
    // Load SPEC into editor
    await editor.loadFromSPEC(window.SHOWKIT_SPEC);
    
    console.log('Editor initialized successfully');
    
    // Store editor reference
    window.__SHOWKIT_EDITOR = editor;
    
    // Show welcome notification
    editor.showNotification('WYSIWYG Editor ready!', { 
      type: 'success', 
      duration: 3000 
    });
    
  } catch (error) {
    console.error('Failed to initialize editor:', error);
    
    // Show error message
    const errorElement = document.createElement('div');
    errorElement.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: #ffebee;
      color: #c62828;
      padding: 20px;
      border-radius: 4px;
      z-index: 9999;
      max-width: 400px;
    `;
    errorElement.textContent = `Failed to initialize editor: ${error.message}`;
    document.body.appendChild(errorElement);
  }
}

// ============================================================================
// Backward Compatibility
// ============================================================================

// Export functions for backward compatibility
window.SHOWKIT = window.SHOWKIT || {};

// Editor functions
window.SHOWKIT.editor = {
  init: initEditor,
  getEditor: () => window.__SHOWKIT_EDITOR,
  isReady: () => window.__SHOWKIT_EDITOR && window.__SHOWKIT_EDITOR.isEditorReady(),
  getCanvas: () => window.__SHOWKIT_EDITOR ? window.__SHOWKIT_EDITOR.getCanvas() : null
};

// ============================================================================
// Auto-Initialize
// ============================================================================

// Auto-initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initEditor);
} else {
  // DOM already loaded
  setTimeout(initEditor, 0);
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  initEditor,
  fabricReady,
  fabricLoaded
};
