// Enum for pack types
export const PackFormat = {
  STANDARD: 'standard',
  CUSTOM: 'custom'
}

// Validates a standard .mrpack by reading modrinth.index.json
export async function validateStandardMrpack(blob) {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(blob)
  const entry = zip.file('modrinth.index.json')
  if (!entry) throw new Error('modrinth.index.json is missing')
  const index = JSON.parse(await entry.async('string'))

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

// Preserves Minecraft version and loader name/version metadata from the index
export function preserveVersions(index) {
  const dependencies = index.dependencies || {}

  const minecraft = dependencies.minecraft || 'latest'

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
    const JSZip = (await import('jszip')).default
    const zip = await JSZip.loadAsync(blob)
    const extractedOverrides = extractOverrides(validation.index, zip)

    // Preserve version information
    const versions = preserveVersions(validation.index)

    // Convert files to Modrinth format
    const files = []
    for (const file of validation.files || []) {
      try {
        if (!file.path) {
          result.missing.push(file)
          continue
        }

        if (file.path.endsWith('/')) {
          continue
        }

        const envRules = {
          client: file.environment?.client ?? true,
          server: file.environment?.server ?? true,
          ...(file.required && { required: true })
        }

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

    result.overrides = extractedOverrides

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
      if (!file.path || !file.filename) {
        unresolved.push({
          ...file,
          reason: 'Invalid file entry'
        })
        continue
      }

      unresolved.push({
        ...file,
        reason: 'Resolution requires Modrinth API lookup'
      })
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

export default {
  validateStandardMrpack,
  extractOverrides,
  preserveVersions,
  convertMrpack,
  resolvePackFiles,
  PackFormat
}