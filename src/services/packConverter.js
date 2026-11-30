"use client"

import { packLoader } from './packLoader.js'
import { packWriter } from './packWriter.js'
import { modrinthAPI } from './modrinthAPI.js'
import { Project, PackMetadata, ConversionResult, type PackFile, type PackEntry } from '../types.js'

// Enum for pack types
export const PackFormat = {
  STANDARD: 'standard',
  CUSTOM: 'custom'
}

// Validates a standard .mrpack by reading modrinth.index.json
export async function validateStandardMrpack(blob) {
  const zip = await packLoader.loadStandardMrpack(blob)
  const index = zip.modrinth.index.json

  // Validate schema
  if (!index || typeof index !== 'object') {
    throw new Error('Invalid .mrpack: modrinth.index.json is missing or malformed')
  }

  if (!index.files || !Array.isArray(index.files)) {
    throw new Error('Invalid .mrpack: files field is missing or not an array')
  }

  // Validate each file entry
  for (let i = 0; i < index.files.length; i++) {
    const file = index.files[i]
    if (!file.path) {
      throw new Error(`Invalid .mrpack: file entry at index ${i} has no path`)
    }
    if (file.hashes && (file.hashes.sha1 || file.hashes.sha512)) {
      if (!/^[0-9a-f]+$/i.test(file.hashes.sha1 || '')) {
        throw new Error(`Invalid .mrpack: invalid SHA-1 hash for file ${file.path}`)
      }
      if (!/^[0-9a-f]+$/i.test(file.hashes.sha512 || '')) {
        throw new Error(`Invalid .mrpack: invalid SHA-512 hash for file ${file.path}`)
      }
    }
  }

  return {
    format: PackFormat.STANDARD,
    index,
    files: index.files,
    overrides: index.overrides || {},
    dependencies: index.dependencies || {}
  }
}

// Extracts and preserves overrides/ contents according to .mrpack spec
export function extractOverrides(index, zip) {
  const overrides = index.overrides || {}
  const extracted = {}

  for (const [path, override] of Object.entries(overrides)) {
    if (!override.file) continue

    extracted[path] = {
      ...override,
      content: zip.file(override.file) ? zip.file(override.file).async('string') : null
    }
  }

  return extracted
}

// Preserves Minecraft version and loader name/version metadata from the index; does not substitute a latest release for an exact pinned file
export function preserveVersions(index) {
  const dependencies = index.dependencies || {}

  // Extract Minecraft version (can be from dependencies.minecraft or default)
  const minecraft = dependencies.minecraft || 'latest'

  // Determine loader and plugin platform
  const loader = (() => {
    for (const [key, val] of Object.entries(dependencies)) {
      if (key.endsWith('-loader')) {
        return val.replace('-fabric', '').replace('-quilt', '').replace('-forge', '').replace('-neoforge', '')
      }
    }
    return null
  })()

  const ploader = (() => {
    if (dependencies['fabric-loader'] || dependencies['quilt-loader']) {
      return 'fabric'
    } else if (dependencies['forge'] || dependencies['neoforge']) {
      return 'forge'
    }
    return null
  })()

  return {
    minecraft,
    loader,
    ploader,
    dependencies
  }
}

// Main converter function
export async function convertMrpack(blob, options = {}) {
  const result = {
    metadata: null,
    files: [],
    overrides: {},
    missing: [],
    failed: [],
    environmentRules: {},
    format: PackFormat.STANDARD
  }

  try {
    // Validate .mrpack
    const validation = await validateStandardMrpack(blob)

    // Extract overrides
    const extractedOverrides = extractOverrides(validation.index, packLoader.loadStandardMrpack(blob))

    // Preserve version information
    const versions = preserveVersions(validation.index)

    // Convert files to Modrinth format
    const files = []
    for (const file of validation.files || []) {
      try {
        // Validate file entry
        if (!file.path) {
          result.missing.push(file)
          continue
        }

        // Skip directories and special entries
        if (file.path.endsWith('/')) {
          continue
        }

        // Extract environment rules
        const envRules = {
          client: file.environment?.client ?? true,
          server: file.environment?.server ?? true,
          ...(file.required && { required: true })
        }

        // Add to files array
        files.push({
          path: file.path,
          hashes: file.hashes,
          downloads: file.downloads || [],
          filename: file.filename || file.path.split('/').pop(),
          environment: envRules,
          reason: 'required'
        })

        result.environmentRules[file.path] = envRules
      } catch (error) {
        result.failed.push({
          file,
          error: error.message
        })
      }
    }

    // Add overrides
    result.overrides = extractedOverrides

    // Build metadata
    result.metadata = {
      minecraft: versions.minecraft,
      loader: versions.loader,
      ploader: versions.ploader,
      dependencies: versions.dependencies,
      created: new Date().toISOString(),
      source: 'modrinth-index'
    }

    result.files = files

    return {
      success: true,
      data: result
    }

  } catch (error) {
    return {
      success: false,
      error: error.message,
      data: result
    }
  }
}

// Helper function to resolve file downloads with exact versions
export async function resolvePackFiles(packData) {
  const resolvedFiles = []
  const unresolved = []

  for (const file of packData.files || []) {
    try {
      // Validate file entry
      if (!file.path || !file.filename) {
        unresolved.push({
          ...file,
          reason: 'Invalid file entry'
        })
        continue
      }

      // Try to find matching file from Modrinth using exact hashes
      const matches = await modrinthAPI.findByHash(file.hashes)

      if (matches.length > 0) {
        // Use the first exact match
        const match = matches[0]
        resolvedFiles.push({
          ...file,
          projectId: match.projectId,
          versionId: match.versionId,
          downloadUrl: match.downloadUrl,
          resolved: true
        })
      } else {
        // No match found
        unresolved.push({
          ...file,
          reason: 'File not found on Modrinth'
        })
      }
    } catch (error) {
      unresolved.push({
        ...file,
        reason: error.message
      })
    }
  }

  return {
    resolved: resolvedFiles,
    unresolved
  }
}

// Export types for use elsewhere
export { type PackMetadata, type ConversionResult, type PackFile, type PackEntry }

// Default export for backward compatibility
export default {
  validateStandardMrpack,
  extractOverrides,
  preserveVersions,
  convertMrpack,
  resolvePackFiles,
  PackFormat
}