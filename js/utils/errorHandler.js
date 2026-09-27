/**
 * Eternal Sundari - Centralized Error Handling Module
 * Standardizes application-wide exceptions, logging, and user notifications.
 */

export class AppError extends Error {
  /**
   * @param {string} message - Human-readable error message.
   * @param {string} code - Machine-readable error code (e.g. 'PRODUCT_NOT_FOUND', 'VALIDATION_ERROR').
   * @param {number} status - HTTP-like status code (e.g. 400, 404, 500).
   * @param {Object} details - Additional contextual metadata for debugging.
   */
  constructor(message, code = 'INTERNAL_ERROR', status = 500, details = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

class ErrorHandler {
  constructor() {
    this.subscribers = new Set();
  }

  /**
   * Register a listener for UI alerts (e.g., Toast notifications)
   * @param {Function} callback - Function receiving { message, code, status, details }
   */
  subscribe(callback) {
    if (typeof callback === 'function') {
      this.subscribers.add(callback);
    }
    return () => this.subscribers.delete(callback);
  }

  /**
   * Handle an error centrally
   * @param {Error|AppError|string} error - The error caught
   * @param {string} context - Execution context (e.g. 'ProductStore.loadProducts')
   * @param {boolean} notifyUser - Whether to notify the UI subscriber
   */
  handle(error, context = 'App', notifyUser = true) {
    const normalizedError = error instanceof AppError
      ? error
      : new AppError(
          typeof error === 'string' ? error : error?.message || 'An unexpected error occurred.',
          'UNEXPECTED_ERROR',
          500,
          { originalError: error }
        );

    // Development & Audit Log
    console.error(`[${normalizedError.timestamp}] [${context}] [${normalizedError.code}]:`, {
      message: normalizedError.message,
      status: normalizedError.status,
      details: normalizedError.details,
      stack: normalizedError.stack
    });

    if (notifyUser) {
      this.notify(normalizedError);
    }

    return normalizedError;
  }

  /**
   * Notify registered UI subscribers (e.g., Toast or Alert Banner)
   * @param {AppError} error
   */
  notify(error) {
    this.subscribers.forEach((callback) => {
      try {
        callback({
          message: error.message,
          code: error.code,
          status: error.status,
          details: error.details
        });
      } catch (subErr) {
        console.error('Error executing error listener:', subErr);
      }
    });
  }
}

// Singleton export
export const errorHandler = new ErrorHandler();
