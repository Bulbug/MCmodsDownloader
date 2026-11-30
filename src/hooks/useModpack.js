/**
 * Hook for managing modpack state: selected mods, saved packs, favorites,
 * pack operations (save, open, rename, duplicate, delete).
 */

import { useState, useCallback } from 'react'
import { PLUGIN_LOADERS } from '../types.js'

export function useModpack() {
  const [packs, setPacks] = useState([])
  const [favs, setFavs] = useState([])
  const [packName, setPackName] = useState('')

  const savePack = useCallback((selected, version, loader, ploader, packs, setPacks, setPackName, setNote, toast) => {
    const p = {
      id: crypto.randomUUID(),
      name: packName.trim() || `Pack ${packs.length + 1}`,
      version, loader, ploader,
      mods: selected,
      saved: Date.now(),
      vers: Object.fromEntries(selected.map((x) => [x.id, { vid: x.version?.id, num: x.version?.version_number, title: x.title }]))
    }
    setPacks((ps) => [...ps, p])
    setPackName('')
    toast(`Pack "${p.name}" saved`, 'success', 3000)
  }, [])

  const openPack = useCallback((p, setVersion, setLoader, setPloader, setSelected, setView) => {
    setVersion(p.version)
    setLoader(p.loader || 'fabric')
    setPloader(p.ploader || 'paper')
    setSelected(p.mods.filter((m) => m && m.id))
    setView('browse')
  }, [])

  const renamePack = useCallback((p, newName, setPacks) => {
    if (!newName) return
    setPacks((a) => a.map((x) => (x.id === p.id ? { ...x, name: newName } : x)))
  }, [])

  const dupPack = useCallback((p, setPacks) => {
    setPacks((a) => [...a, { ...p, id: crypto.randomUUID(), name: p.name + ' (copy)' }])
  }, [])

  const delPack = useCallback((p, setPacks) => {
    setPacks((a) => a.filter((x) => x.id !== p.id))
  }, [])

  const toggleFav = useCallback((f, setFavs) => {
    setFavs((a) => (a.some((x) => x.id === f.id) ? a.filter((x) => x.id !== f.id) : [...a, f]))
  }, [])

  return {
    packs,
    setPacks,
    favs,
    setFavs,
    packName,
    setPackName,
    savePack,
    openPack,
    renamePack,
    dupPack,
    delPack,
    toggleFav
  }
}