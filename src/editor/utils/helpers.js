/**
 * Helper Functions
 * Common utility functions for the editor
 * 
 * @module editor/utils/helpers
 */

// ============================================================================
// Math Utilities
// ============================================================================

/**
 * Clamp a value between min and max
 * @param {number} value - Value to clamp
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @returns {number} Clamped value
 */
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Linear interpolation between two values
 * @param {number} start - Start value
 * @param {number} end - End value
 * @param {number} t - Interpolation factor (0-1)
 * @returns {number} Interpolated value
 */
function lerp(start, end, t) {
  return start + (end - start) * t;
}

/**
 * Check if a value is between min and max
 * @param {number} value - Value to check
 * @param {number} min - Minimum value
 * @param {number} max - Maximum value
 * @returns {boolean} True if value is between min and max
 */
function isBetween(value, min, max) {
  return value >= min && value <= max;
}

/**
 * Round to nearest multiple
 * @param {number} value - Value to round
 * @param {number} multiple - Multiple to round to
 * @returns {number} Rounded value
 */
function roundToMultiple(value, multiple) {
  return Math.round(value / multiple) * multiple;
}

/**
 * Calculate distance between two points
 * @param {number} x1 - X coordinate of first point
 * @param {number} y1 - Y coordinate of first point
 * @param {number} x2 - X coordinate of second point
 * @param {number} y2 - Y coordinate of second point
 * @returns {number} Distance between points
 */
function distance(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Calculate angle between two points (in radians)
 * @param {number} x1 - X coordinate of first point
 * @param {number} y1 - Y coordinate of first point
 * @param {number} x2 - X coordinate of second point
 * @param {number} y2 - Y coordinate of second point
 * @returns {number} Angle in radians
 */
function angle(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

/**
 * Convert degrees to radians
 * @param {number} degrees - Angle in degrees
 * @returns {number} Angle in radians
 */
function degreesToRadians(degrees) {
  return degrees * (Math.PI / 180);
}

/**
 * Convert radians to degrees
 * @param {number} radians - Angle in radians
 * @returns {number} Angle in degrees
 */
function radiansToDegrees(radians) {
  return radians * (180 / Math.PI);
}

// ============================================================================
// Color Utilities
// ============================================================================

/**
 * Parse a color string (hex, rgb, rgba, named)
 * @param {string} color - Color string
 * @returns {Object} Parsed color object
 */
function parseColor(color) {
  if (!color) return { r: 0, g: 0, b: 0, a: 1 };

  // Handle named colors
  const namedColors = {
    'transparent': { r: 0, g: 0, b: 0, a: 0 },
    'black': { r: 0, g: 0, b: 0, a: 1 },
    'white': { r: 255, g: 255, b: 255, a: 1 },
    'red': { r: 255, g: 0, b: 0, a: 1 },
    'green': { r: 0, g: 255, b: 0, a: 1 },
    'blue': { r: 0, g: 0, b: 255, a: 1 },
    'yellow': { r: 255, g: 255, b: 0, a: 1 },
    'cyan': { r: 0, g: 255, b: 255, a: 1 },
    'magenta': { r: 255, g: 0, b: 255, a: 1 },
    'gray': { r: 128, g: 128, b: 128, a: 1 },
    'grey': { r: 128, g: 128, b: 128, a: 1 },
    'silver': { r: 192, g: 192, b: 192, a: 1 }
  };

  const lowerColor = color.toLowerCase();
  if (namedColors[lowerColor]) {
    return { ...namedColors[lowerColor] };
  }

  // Handle hex colors
  if (color.startsWith('#')) {
    return parseHexColor(color);
  }

  // Handle rgb/rgba
  if (color.startsWith('rgb')) {
    return parseRgbColor(color);
  }

  // Handle hsl/hsla
  if (color.startsWith('hsl')) {
    return parseHslColor(color);
  }

  // Default to black
  return { r: 0, g: 0, b: 0, a: 1 };
}

/**
 * Parse hex color
 * @param {string} hex - Hex color string
 * @returns {Object} Parsed color object
 */
function parseHexColor(hex) {
  // Remove #
  hex = hex.slice(1);

  let r, g, b, a = 1;

  if (hex.length === 3) {
    // #rgb
    r = parseInt(hex[0] + hex[0], 16);
    g = parseInt(hex[1] + hex[1], 16);
    b = parseInt(hex[2] + hex[2], 16);
  } else if (hex.length === 4) {
    // #rgba
    r = parseInt(hex[0] + hex[0], 16);
    g = parseInt(hex[1] + hex[1], 16);
    b = parseInt(hex[2] + hex[2], 16);
    a = parseInt(hex[3] + hex[3], 16) / 255;
  } else if (hex.length === 6) {
    // #rrggbb
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
  } else if (hex.length === 8) {
    // #rrggbbaa
    r = parseInt(hex.slice(0, 2), 16);
    g = parseInt(hex.slice(2, 4), 16);
    b = parseInt(hex.slice(4, 6), 16);
    a = parseInt(hex.slice(6, 8), 16) / 255;
  } else {
    // Invalid hex
    return { r: 0, g: 0, b: 0, a: 1 };
  }

  return { r, g, b, a };
}

/**
 * Parse RGB color
 * @param {string} rgb - RGB color string
 * @returns {Object} Parsed color object
 */
function parseRgbColor(rgb) {
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
  
  if (!match) {
    return { r: 0, g: 0, b: 0, a: 1 };
  }

  const r = parseInt(match[1], 10);
  const g = parseInt(match[2], 10);
  const b = parseInt(match[3], 10);
  const a = match[4] ? parseFloat(match[4]) : 1;

  return { r, g, b, a };
}

/**
 * Parse HSL color
 * @param {string} hsl - HSL color string
 * @returns {Object} Parsed color object
 */
function parseHslColor(hsl) {
  const match = hsl.match(/hsla?\((\d+),\s*([\d.]+)%,\s*([\d.]+)%(?:,\s*([\d.]+))?\)/i);
  
  if (!match) {
    return { r: 0, g: 0, b: 0, a: 1 };
  }

  const h = parseInt(match[1], 10);
  const s = parseFloat(match[2]) / 100;
  const l = parseFloat(match[3]) / 100;
  const a = match[4] ? parseFloat(match[4]) : 1;

  return hslToRgb(h, s, l, a);
}

/**
 * Convert HSL to RGB
 * @param {number} h - Hue (0-360)
 * @param {number} s - Saturation (0-1)
 * @param {number} l - Lightness (0-1)
 * @param {number} a - Alpha (0-1)
 * @returns {Object} RGB color object
 */
function hslToRgb(h, s, l, a = 1) {
  let r, g, b;

  if (s === 0) {
    r = g = b = l; // achromatic
  } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    
    r = hue2rgb(p, q, h / 360 + 1/3);
    g = hue2rgb(p, q, h / 360);
    b = hue2rgb(p, q, h / 360 - 1/3);
  }

  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(b * 255),
    a
  };
}

/**
 * Convert RGB to hex
 * @param {number} r - Red (0-255)
 * @param {number} g - Green (0-255)
 * @param {number} b - Blue (0-255)
 * @returns {string} Hex color string
 */
function rgbToHex(r, g, b) {
  r = clamp(Math.round(r), 0, 255);
  g = clamp(Math.round(g), 0, 255);
  b = clamp(Math.round(b), 0, 255);

  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase()}`;
}

/**
 * Convert RGB to string
 * @param {number} r - Red (0-255)
 * @param {number} g - Green (0-255)
 * @param {number} b - Blue (0-255)
 * @param {number} a - Alpha (0-1)
 * @returns {string} RGB/RGBA color string
 */
function rgbToString(r, g, b, a = 1) {
  r = clamp(Math.round(r), 0, 255);
  g = clamp(Math.round(g), 0, 255);
  b = clamp(Math.round(b), 0, 255);
  a = clamp(a, 0, 1);

  if (a === 1) {
    return `rgb(${r}, ${g}, ${b})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Convert color object to hex
 * @param {Object} color - Color object
 * @returns {string} Hex color string
 */
function colorToHex(color) {
  return rgbToHex(color.r, color.g, color.b);
}

/**
 * Convert color object to string
 * @param {Object} color - Color object
 * @returns {string} RGB/RGBA color string
 */
function colorToString(color) {
  return rgbToString(color.r, color.g, color.b, color.a);
}

/**
 * Lighten a color
 * @param {string|Object} color - Color to lighten
 * @param {number} amount - Amount to lighten (0-1)
 * @returns {string} Lightened color
 */
function lighten(color, amount) {
  const parsed = typeof color === 'string' ? parseColor(color) : color;
  const hsl = rgbToHsl(parsed.r, parsed.g, parsed.b);
  hsl.l = clamp(hsl.l + amount, 0, 1);
  const rgb = hslToRgb(hsl.h * 360, hsl.s, hsl.l, parsed.a);
  return colorToHex(rgb);
}

/**
 * Darken a color
 * @param {string|Object} color - Color to darken
 * @param {number} amount - Amount to darken (0-1)
 * @returns {string} Darkened color
 */
function darken(color, amount) {
  const parsed = typeof color === 'string' ? parseColor(color) : color;
  const hsl = rgbToHsl(parsed.r, parsed.g, parsed.b);
  hsl.l = clamp(hsl.l - amount, 0, 1);
  const rgb = hslToRgb(hsl.h * 360, hsl.s, hsl.l, parsed.a);
  return colorToHex(rgb);
}

/**
 * Convert RGB to HSL
 * @param {number} r - Red (0-255)
 * @param {number} g - Green (0-255)
 * @param {number} b - Blue (0-255)
 * @returns {Object} HSL color object
 */
function rgbToHsl(r, g, b) {
  r = r / 255;
  g = g / 255;
  b = b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;

  if (max === min) {
    h = s = 0; // achromatic
  } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    
    h /= 6;
  }

  return { h, s, l };
}

// ============================================================================
// String Utilities
// ============================================================================

/**
 * Generate a unique ID
 * @param {string} prefix - ID prefix
 * @returns {string} Unique ID
 */
function generateId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Generate a random string
 * @param {number} length - Length of string
 * @returns {string} Random string
 */
function randomString(length = 8) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  
  return result;
}

/**
 * Capitalize first letter of string
 * @param {string} str - String to capitalize
 * @returns {string} Capitalized string
 */
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Convert to camel case
 * @param {string} str - String to convert
 * @returns {string} Camel case string
 */
function toCamelCase(str) {
  return str.replace(/[-_\s]+(.)?/g, (_, c) => c ? c.toUpperCase() : '');
}

/**
 * Convert to kebab case
 * @param {string} str - String to convert
 * @returns {string} Kebab case string
 */
function toKebabCase(str) {
  return str.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
}

/**
 * Convert to snake case
 * @param {string} str - String to convert
 * @returns {string} Snake case string
 */
function toSnakeCase(str) {
  return str.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
}

/**
 * Truncate string
 * @param {string} str - String to truncate
 * @param {number} length - Maximum length
 * @param {string} suffix - Suffix to add
 * @returns {string} Truncated string
 */
function truncate(str, length, suffix = '...') {
  if (!str || str.length <= length) return str;
  return str.slice(0, length) + suffix;
}

/**
 * Escape HTML
 * @param {string} str - String to escape
 * @returns {string} Escaped string
 */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Unescape HTML
 * @param {string} str - String to unescape
 * @returns {string} Unescaped string
 */
function unescapeHtml(str) {
  const div = document.createElement('div');
  div.innerHTML = str;
  return div.textContent;
}

// ============================================================================
// Array Utilities
// ============================================================================

/**
 * Check if array is empty
 * @param {Array} arr - Array to check
 * @returns {boolean} True if array is empty
 */
function isEmpty(arr) {
  return !arr || arr.length === 0;
}

/**
 * Get last element of array
 * @param {Array} arr - Array
 * @returns {*} Last element
 */
function last(arr) {
  return arr[arr.length - 1];
}

/**
 * Get first element of array
 * @param {Array} arr - Array
 * @returns {*} First element
 */
function first(arr) {
  return arr[0];
}

/**
 * Remove element from array
 * @param {Array} arr - Array
 * @param {*} element - Element to remove
 * @returns {Array} New array without element
 */
function remove(arr, element) {
  return arr.filter(item => item !== element);
}

/**
 * Toggle element in array
 * @param {Array} arr - Array
 * @param {*} element - Element to toggle
 * @returns {Array} New array with element toggled
 */
function toggle(arr, element) {
  const index = arr.indexOf(element);
  if (index === -1) {
    return [...arr, element];
  }
  return arr.filter(item => item !== element);
}

/**
 * Check if element is in array
 * @param {Array} arr - Array
 * @param {*} element - Element to check
 * @returns {boolean} True if element is in array
 */
function includes(arr, element) {
  return arr.indexOf(element) !== -1;
}

/**
 * Get unique elements from array
 * @param {Array} arr - Array
 * @returns {Array} Array of unique elements
 */
function unique(arr) {
  return [...new Set(arr)];
}

/**
 * Flatten array
 * @param {Array} arr - Array to flatten
 * @returns {Array} Flattened array
 */
function flatten(arr) {
  return arr.reduce((acc, val) => 
    Array.isArray(val) ? acc.concat(flatten(val)) : acc.concat(val), []);
}

/**
 * Chunk array into smaller arrays
 * @param {Array} arr - Array to chunk
 * @param {number} size - Chunk size
 * @returns {Array} Array of chunks
 */
function chunk(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

// ============================================================================
// Object Utilities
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
 * @param {...Object} sources - Source objects
 * @returns {Object} Merged object
 */
function deepMerge(target, ...sources) {
  const output = { ...target };

  sources.forEach(source => {
    if (!source || typeof source !== 'object') return;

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
  });

  return output;
}

/**
 * Pick properties from object
 * @param {Object} obj - Source object
 * @param {Array} keys - Keys to pick
 * @returns {Object} Object with picked properties
 */
function pick(obj, keys) {
  const result = {};
  keys.forEach(key => {
    if (obj && obj.hasOwnProperty(key)) {
      result[key] = obj[key];
    }
  });
  return result;
}

/**
 * Omit properties from object
 * @param {Object} obj - Source object
 * @param {Array} keys - Keys to omit
 * @returns {Object} Object without omitted properties
 */
function omit(obj, keys) {
  const result = { ...obj };
  keys.forEach(key => {
    delete result[key];
  });
  return result;
}

/**
 * Check if object is empty
 * @param {Object} obj - Object to check
 * @returns {boolean} True if object is empty
 */
function isObjectEmpty(obj) {
  return !obj || Object.keys(obj).length === 0;
}

/**
 * Get object keys
 * @param {Object} obj - Object
 * @returns {Array} Array of keys
 */
function keys(obj) {
  return obj ? Object.keys(obj) : [];
}

/**
 * Get object values
 * @param {Object} obj - Object
 * @returns {Array} Array of values
 */
function values(obj) {
  return obj ? Object.values(obj) : [];
}

/**
 * Get object entries
 * @param {Object} obj - Object
 * @returns {Array} Array of entries
 */
function entries(obj) {
  return obj ? Object.entries(obj) : [];
}

// ============================================================================
// Function Utilities
// ============================================================================

/**
 * Debounce a function
 * @param {Function} func - Function to debounce
 * @param {number} delay - Delay in milliseconds
 * @returns {Function} Debounced function
 */
function debounce(func, delay) {
  let timeoutId;

  return function(...args) {
    const context = this;
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(context, args), delay);
  };
}

/**
 * Throttle a function
 * @param {Function} func - Function to throttle
 * @param {number} limit - Limit in milliseconds
 * @returns {Function} Throttled function
 */
function throttle(func, limit) {
  let inThrottle = false;

  return function(...args) {
    const context = this;
    if (!inThrottle) {
      func.apply(context, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

/**
 * Memoize a function
 * @param {Function} func - Function to memoize
 * @returns {Function} Memoized function
 */
function memoize(func) {
  const cache = new Map();

  return function(...args) {
    const key = JSON.stringify(args);
    if (cache.has(key)) {
      return cache.get(key);
    }
    const result = func.apply(this, args);
    cache.set(key, result);
    return result;
  };
}

/**
 * Compose functions
 * @param {...Function} fns - Functions to compose
 * @returns {Function} Composed function
 */
function compose(...fns) {
  return function(...args) {
    return fns.reduceRight((acc, fn) => fn(acc), args[0]);
  };
}

/**
 * Pipe functions
 * @param {...Function} fns - Functions to pipe
 * @returns {Function} Piped function
 */
function pipe(...fns) {
  return function(...args) {
    return fns.reduce((acc, fn) => fn(acc), args[0]);
  };
}

// ============================================================================
// DOM Utilities
// ============================================================================

/**
 * Check if element has class
 * @param {HTMLElement} element - Element
 * @param {string} className - Class name
 * @returns {boolean} True if element has class
 */
function hasClass(element, className) {
  if (!element) return false;
  return element.classList.contains(className);
}

/**
 * Add class to element
 * @param {HTMLElement} element - Element
 * @param {string} className - Class name
 */
function addClass(element, className) {
  if (element) {
    element.classList.add(className);
  }
}

/**
 * Remove class from element
 * @param {HTMLElement} element - Element
 * @param {string} className - Class name
 */
function removeClass(element, className) {
  if (element) {
    element.classList.remove(className);
  }
}

/**
 * Toggle class on element
 * @param {HTMLElement} element - Element
 * @param {string} className - Class name
 */
function toggleClass(element, className) {
  if (element) {
    element.classList.toggle(className);
  }
}

/**
 * Set style on element
 * @param {HTMLElement} element - Element
 * @param {Object} styles - Styles to set
 */
function setStyle(element, styles) {
  if (element) {
    Object.assign(element.style, styles);
  }
}

/**
 * Get style from element
 * @param {HTMLElement} element - Element
 * @param {string} property - Property name
 * @returns {string} Style value
 */
function getStyle(element, property) {
  if (!element) return '';
  return window.getComputedStyle(element)[property];
}

/**
 * Create element
 * @param {string} tag - Tag name
 * @param {Object} options - Element options
 * @returns {HTMLElement} Created element
 */
function createElement(tag, options = {}) {
  const element = document.createElement(tag);
  
  if (options.className) {
    element.className = options.className;
  }
  if (options.id) {
    element.id = options.id;
  }
  if (options.text) {
    element.textContent = options.text;
  }
  if (options.html) {
    element.innerHTML = options.html;
  }
  if (options.style) {
    setStyle(element, options.style);
  }
  if (options.attributes) {
    Object.entries(options.attributes).forEach(([key, value]) => {
      element.setAttribute(key, value);
    });
  }
  if (options.events) {
    Object.entries(options.events).forEach(([event, handler]) => {
      element.addEventListener(event, handler);
    });
  }
  
  return element;
}

/**
 * Query selector
 * @param {string} selector - Selector
 * @param {HTMLElement} parent - Parent element
 * @returns {HTMLElement|null} First matching element
 */
function querySelector(selector, parent = document) {
  return parent.querySelector(selector);
}

/**
 * Query selector all
 * @param {string} selector - Selector
 * @param {HTMLElement} parent - Parent element
 * @returns {NodeList} All matching elements
 */
function querySelectorAll(selector, parent = document) {
  return parent.querySelectorAll(selector);
}

// ============================================================================
// Event Utilities
// ============================================================================

/**
 * Add event listener
 * @param {HTMLElement} element - Element
 * @param {string} event - Event name
 * @param {Function} handler - Event handler
 * @param {Object} options - Event options
 * @returns {Function} Function to remove listener
 */
function on(element, event, handler, options) {
  if (element) {
    element.addEventListener(event, handler, options);
    return () => element.removeEventListener(event, handler, options);
  }
  return () => {};
}

/**
 * Remove event listener
 * @param {HTMLElement} element - Element
 * @param {string} event - Event name
 * @param {Function} handler - Event handler
 */
function off(element, event, handler) {
  if (element) {
    element.removeEventListener(event, handler);
  }
}

/**
 * Trigger event
 * @param {HTMLElement} element - Element
 * @param {string} event - Event name
 * @param {Object} detail - Event detail
 */
function trigger(element, event, detail) {
  if (element) {
    const evt = new CustomEvent(event, { detail });
    element.dispatchEvent(evt);
  }
}

/**
 * Stop event propagation
 * @param {Event} e - Event
 */
function stopPropagation(e) {
  if (e) {
    e.stopPropagation();
  }
}

/**
 * Prevent default
 * @param {Event} e - Event
 */
function preventDefault(e) {
  if (e) {
    e.preventDefault();
  }
}

/**
 * Stop event
 * @param {Event} e - Event
 */
function stopEvent(e) {
  stopPropagation(e);
  preventDefault(e);
}

// ============================================================================
// Browser Utilities
// ============================================================================

/**
 * Check if running in browser
 * @returns {boolean} True if running in browser
 */
function isBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/**
 * Check if touch device
 * @returns {boolean} True if touch device
 */
function isTouchDevice() {
  return isBrowser() && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

/**
 * Check if mobile device
 * @returns {boolean} True if mobile device
 */
function isMobileDevice() {
  return isBrowser() && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

/**
 * Get viewport dimensions
 * @returns {Object} Viewport dimensions
 */
function getViewportDimensions() {
  if (!isBrowser()) return { width: 0, height: 0 };
  return {
    width: window.innerWidth,
    height: window.innerHeight
  };
}

/**
 * Get scroll position
 * @returns {Object} Scroll position
 */
function getScrollPosition() {
  if (!isBrowser()) return { x: 0, y: 0 };
  return {
    x: window.pageXOffset || document.documentElement.scrollLeft,
    y: window.pageYOffset || document.documentElement.scrollTop
  };
}

/**
 * Scroll to position
 * @param {number} x - X coordinate
 * @param {number} y - Y coordinate
 * @param {Object} options - Scroll options
 */
function scrollTo(x, y, options = {}) {
  if (isBrowser()) {
    window.scrollTo(x, y, options);
  }
}

/**
 * Scroll to element
 * @param {HTMLElement} element - Element to scroll to
 * @param {Object} options - Scroll options
 */
function scrollToElement(element, options = {}) {
  if (element && isBrowser()) {
    element.scrollIntoView(options);
  }
}

// ============================================================================
// Storage Utilities
// ============================================================================

/**
 * Get local storage item
 * @param {string} key - Key
 * @returns {*} Stored value
 */
function getLocalStorage(key) {
  if (!isBrowser()) return null;
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Set local storage item
 * @param {string} key - Key
 * @param {*} value - Value to store
 */
function setLocalStorage(key, value) {
  if (!isBrowser()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    // Ignore
  }
}

/**
 * Remove local storage item
 * @param {string} key - Key
 */
function removeLocalStorage(key) {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(key);
  } catch (e) {
    // Ignore
  }
}

/**
 * Clear local storage
 */
function clearLocalStorage() {
  if (!isBrowser()) return;
  try {
    localStorage.clear();
  } catch (e) {
    // Ignore
  }
}

// ============================================================================
// Exports
// ============================================================================

module.exports = {
  // Math
  clamp,
  lerp,
  isBetween,
  roundToMultiple,
  distance,
  angle,
  degreesToRadians,
  radiansToDegrees,

  // Color
  parseColor,
  parseHexColor,
  parseRgbColor,
  parseHslColor,
  hslToRgb,
  rgbToHex,
  rgbToString,
  colorToHex,
  colorToString,
  lighten,
  darken,
  rgbToHsl,

  // String
  generateId,
  randomString,
  capitalize,
  toCamelCase,
  toKebabCase,
  toSnakeCase,
  truncate,
  escapeHtml,
  unescapeHtml,

  // Array
  isEmpty,
  last,
  first,
  remove,
  toggle,
  includes,
  unique,
  flatten,
  chunk,

  // Object
  deepClone,
  deepMerge,
  pick,
  omit,
  isObjectEmpty,
  keys,
  values,
  entries,

  // Function
  debounce,
  throttle,
  memoize,
  compose,
  pipe,

  // DOM
  hasClass,
  addClass,
  removeClass,
  toggleClass,
  setStyle,
  getStyle,
  createElement,
  querySelector,
  querySelectorAll,

  // Event
  on,
  off,
  trigger,
  stopPropagation,
  preventDefault,
  stopEvent,

  // Browser
  isBrowser,
  isTouchDevice,
  isMobileDevice,
  getViewportDimensions,
  getScrollPosition,
  scrollTo,
  scrollToElement,

  // Storage
  getLocalStorage,
  setLocalStorage,
  removeLocalStorage,
  clearLocalStorage
};
