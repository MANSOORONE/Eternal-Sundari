/**
 * Eternal Sundari - Product Data Validator
 * Ensures catalog integrity, correct schema types, and uniqueness constraints.
 */

import { AppError } from './errorHandler.js';

export const REQUIRED_FIELDS = [
  'id',
  'sku',
  'name',
  'slug',
  'category',
  'subcategory',
  'price',
  'currency',
  'images',
  'thumbnail',
  'colors',
  'sizes',
  'stockByVariant'
];

/**
 * Validates a single product object
 * @param {Object} product
 * @returns {{ isValid: boolean, errors: string[] }}
 */
export function validateProduct(product) {
  const errors = [];

  if (!product || typeof product !== 'object') {
    return {
      isValid: false,
      errors: ['Product must be a valid non-null object.']
    };
  }

  // 1. Required Fields Check
  for (const field of REQUIRED_FIELDS) {
    if (product[field] === undefined || product[field] === null || product[field] === '') {
      errors.push(`Missing or empty required field: "${field}".`);
    }
  }

  // 2. Price Validations
  if (typeof product.price !== 'number' || isNaN(product.price) || product.price <= 0) {
    errors.push(`Invalid price: "${product.price}". Price must be a positive number.`);
  }

  if (product.comparePrice !== undefined && product.comparePrice !== null) {
    if (typeof product.comparePrice !== 'number' || isNaN(product.comparePrice) || product.comparePrice < product.price) {
      errors.push(`Invalid comparePrice: "${product.comparePrice}". Must be >= regular price (${product.price}).`);
    }
  }

  if (product.discountPercentage !== undefined && product.discountPercentage !== null) {
    if (
      typeof product.discountPercentage !== 'number' ||
      isNaN(product.discountPercentage) ||
      product.discountPercentage < 0 ||
      product.discountPercentage > 100
    ) {
      errors.push(`Invalid discountPercentage: "${product.discountPercentage}". Must be between 0 and 100.`);
    }
  }

  // 3. Stock Validations
  if (
    !product.stockByVariant ||
    typeof product.stockByVariant !== 'object' ||
    Array.isArray(product.stockByVariant) ||
    Object.keys(product.stockByVariant).length === 0
  ) {
    errors.push('stockByVariant must be a non-empty key-value object mapping variant SKU to stock quantity.');
  } else {
    for (const [variantKey, qty] of Object.entries(product.stockByVariant)) {
      if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 0) {
        errors.push(`Invalid stock quantity for variant "${variantKey}": ${qty}. Must be a non-negative integer.`);
      }
    }
  }

  // 4. Image Validations
  if (!Array.isArray(product.images) || product.images.length === 0) {
    errors.push('images must be a non-empty array of image paths or URLs.');
  } else {
    product.images.forEach((img, index) => {
      if (typeof img !== 'string' || img.trim() === '') {
        errors.push(`images[${index}] must be a valid non-empty string.`);
      }
    });
  }

  if (typeof product.thumbnail !== 'string' || product.thumbnail.trim() === '') {
    errors.push('thumbnail must be a non-empty string referencing an image path or URL.');
  }

  // 5. Colors & Sizes Array Validations
  if (!Array.isArray(product.colors) || product.colors.length === 0) {
    errors.push('colors must be a non-empty array of color definitions.');
  } else {
    product.colors.forEach((c, index) => {
      if (!c || typeof c !== 'object' || !c.name || !c.hex) {
        errors.push(`colors[${index}] must be an object with at least "name" and "hex" properties.`);
      }
    });
  }

  if (!Array.isArray(product.sizes) || product.sizes.length === 0) {
    errors.push('sizes must be a non-empty array of size strings.');
  }

  // 6. Slug Format
  if (product.slug && typeof product.slug === 'string') {
    const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (!slugRegex.test(product.slug)) {
      errors.push(`Invalid slug format: "${product.slug}". Must be lowercase alphanumeric with hyphens.`);
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Validates an entire collection of products, verifying uniqueness of SKU and Slug.
 * @param {Array<Object>} products
 * @returns {{ isValid: boolean, errors: string[] }}
 */
export function validateProductCatalog(products) {
  if (!Array.isArray(products)) {
    throw new AppError('Product catalog must be an array.', 'CATALOG_INVALID_FORMAT', 400);
  }

  const catalogErrors = [];
  const seenSkus = new Set();
  const seenSlugs = new Set();
  const seenIds = new Set();

  products.forEach((product, index) => {
    const itemPrefix = `Product #${index + 1} (${product?.sku || product?.id || 'Unknown'}):`;
    const singleValidation = validateProduct(product);

    if (!singleValidation.isValid) {
      singleValidation.errors.forEach((err) => catalogErrors.push(`${itemPrefix} ${err}`));
    }

    // ID uniqueness
    if (product?.id) {
      if (seenIds.has(product.id)) {
        catalogErrors.push(`${itemPrefix} Duplicate product ID detected: "${product.id}".`);
      }
      seenIds.add(product.id);
    }

    // SKU uniqueness
    if (product?.sku) {
      if (seenSkus.has(product.sku)) {
        catalogErrors.push(`${itemPrefix} Duplicate SKU detected: "${product.sku}".`);
      }
      seenSkus.add(product.sku);
    }

    // Slug uniqueness
    if (product?.slug) {
      if (seenSlugs.has(product.slug)) {
        catalogErrors.push(`${itemPrefix} Duplicate slug detected: "${product.slug}".`);
      }
      seenSlugs.add(product.slug);
    }
  });

  return {
    isValid: catalogErrors.length === 0,
    errors: catalogErrors
  };
}
