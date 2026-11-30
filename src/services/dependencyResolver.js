/**
 * Dependency resolution utilities for DIV Modpack Builder.
 * Handles conflict detection, performance mod recommendations,
 * and dependency categorization (required/optional/incompatible).
 */

import { PLUGIN_LOADERS } from '../types.js'

// Known mod conflicts (heuristic-based, not from API metadata)
export const CONFLICTS = [
  ['starlight', 'scalablelux'],
  ['starlight', 'phosphor'],
  ['scalablelux', 'phosphor'],
  ['lithium', 'canary'],
  ['sodium', 'embeddium'],
  ['sodium', 'rubidium'],
  ['embeddium', 'rubidium'],
  ['iris', 'oculus']
]

// Performance-focused mods by loader
export const PERF = {
  fabric: ['sodium', 'lithium', 'ferrite-core', 'modernfix', 'entityculling', 'immediatelyfast'],
  forge: ['embeddium', 'modernfix', 'ferrite-core', 'entityculling', 'immediatelyfast']
}
PERF.quilt = PERF.fabric
PERF.neoforge = PERF.forge

/**
 * Get performance mods for a given loader.
 */
export function getPerfMods(loader) {
  return PERF[loader] || []
}

/**
 * Check if two mods have a known conflict.
 */
export function hasConflict(idA, idB) {
  return CONFLICTS.some(([a, b]) => (a === idA && b === idB) || (a === idB && b === idA))
}

/**
 * Find all conflicts among a list of mod IDs.
 */
export function findConflicts(ids) {
  const conflicts = []
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (hasConflict(ids[i], ids[j])) {
        conflicts.push([ids[i], ids[j]])
      }
    }
  }
  return conflicts
}

/**
 * Categorize a plan entry's dependency type.
 * Returns 'root', 'required', 'optional', 'incompatible', or 'error'.
 */
export function categorizeDependency(p) {
  if (p.error) return 'error'
  if (p.root) return 'root'
  if (p.incompat && p.incompat.length > 0) return 'incompatible'
  if (p.optIds && p.optIds.length > 0) return 'optional'
  return 'required'
}

/**
 * Check if a loader is valid for the current content type.
 */
export function isValidLoader(loader, type) {
  const loaders = ['fabric', 'forge', 'neoforge', 'quilt']
  if (!loaders.includes(loader)) return false
  if (type === 'plugin' && !PLUGIN_LOADERS[loader]) return false
  return true
}

/**
 * Get the appropriate Modrinth loader for a plugin platform.
 */
export function getPluginLoader(ploader) {
  return PLUGIN_LOADERS[ploader] ? ploader : 'paper'
}