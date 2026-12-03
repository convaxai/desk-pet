#!/usr/bin/env node
/**
 * Package all skins under `skins/<id>/` into per-skin `.tar.gz` packs + `skins-registry.json`
 * for GitHub Release distribution and dynamic in-app downloading/updating.
 *
 * Usage:
 *   node scripts/package-skins.mjs --repo convaxai/desk-pet --tag latest --out dist-skins [--sync-default]
 */
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
function argValue(flag, fallback) {
  const idx = args.indexOf(flag)
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback
}

const repo = argValue('--repo', process.env.SKINS_REPO || 'convaxai/desk-pet')
const tag = argValue('--tag', process.env.SKINS_TAG || 'skins-v1')
const outDir = path.resolve(argValue('--out', 'dist-skins'))
const syncDefault = args.includes('--sync-default')
const rootDir = process.cwd()
const skinsRoot = path.join(rootDir, 'skins')

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
}

function contentVersion(dir, files) {
  const hash = crypto.createHash('sha256')
  for (const name of [...files].sort()) {
    hash.update(name)
    hash.update('\0')
    hash.update(fs.readFileSync(path.join(dir, name)))
    hash.update('\0')
  }
  return hash.digest('hex').slice(0, 10)
}

fs.mkdirSync(outDir, { recursive: true })

const categoriesPath = path.join(skinsRoot, 'categories.json')
const categories = fs.existsSync(categoriesPath)
  ? JSON.parse(fs.readFileSync(categoriesPath, 'utf8'))
  : []
const categoryMap = new Map(categories.map(c => [c.id, c]))

const builtinPath = path.join(skinsRoot, 'builtin-skins.json')
const builtinSkins = fs.existsSync(builtinPath)
  ? JSON.parse(fs.readFileSync(builtinPath, 'utf8'))
  : []

const spriteDirs = fs.readdirSync(skinsRoot, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(skinsRoot, d.name, 'skin.json')))
  .map(d => d.name)

const packagedSkins = []

for (const folder of spriteDirs) {
  const dir = path.join(skinsRoot, folder)
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'skin.json'), 'utf8'))
  const id = meta.id || folder
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error(`Invalid skin id "${id}" in ${dir}`)
  }

  const pngs = fs.readdirSync(dir)
    .filter(f => f.endsWith('.png'))
    .sort()
  if (!pngs.includes('idle.png')) {
    throw new Error(`Skin "${id}" is missing required idle.png`)
  }
  const standardFrames = ['idle', 'lower', 'tap_left', 'tap_right', 'mouse', 'happy', 'cover', 'thin', 'fat']
  const missingStandard = standardFrames.filter(f => !pngs.includes(`${f}.png`))
  if (missingStandard.length > 0) {
    console.warn(`WARN: Skin "${id}" is missing unified frames: ${missingStandard.join(', ')}`)
  }

  const packFiles = ['skin.json', ...pngs]
  const version = contentVersion(dir, packFiles)
  const assetName = `skin-${id}.tar.gz`
  const archivePath = path.join(outDir, assetName)

  execFileSync('tar', ['-czf', archivePath, '-C', dir, ...packFiles], { stdio: 'inherit' })

  const archiveSize = fs.statSync(archivePath).size
  const archiveSha = sha256File(archivePath)

  const catId = meta.category || 'nailong'
  if (!categoryMap.has(catId)) {
    const newCat = {
      id: catId,
      name: meta.categoryName || catId,
      order: categories.length + 10,
    }
    categories.push(newCat)
    categoryMap.set(catId, newCat)
  }
  const cat = categoryMap.get(catId)

  const downloadUrl = tag === 'latest'
    ? `https://github.com/${repo}/releases/latest/download/${assetName}`
    : `https://github.com/${repo}/releases/download/${tag}/${assetName}`

  packagedSkins.push({
    id,
    name: meta.name,
    subtitle: meta.subtitle || '',
    author: meta.author || 'Desk Pet',
    category: cat.id,
    categoryName: cat.name,
    order: meta.order ?? 100,
    renderer: meta.renderer || 'sprite',
    version,
    frames: pngs.map(f => f.slice(0, -4)),
    asset: assetName,
    downloadUrl,
    size: archiveSize,
    sha256: archiveSha,
    theme: meta.theme,
    food: meta.food || null,
    palette: meta.palette,
    shape: meta.shape,
  })
}

for (const builtin of builtinSkins) {
  const catId = builtin.category || 'classic'
  if (!categoryMap.has(catId)) {
    const newCat = {
      id: catId,
      name: builtin.categoryName || catId,
      order: categories.length + 10,
    }
    categories.push(newCat)
    categoryMap.set(catId, newCat)
  }
  const cat = categoryMap.get(catId)
  packagedSkins.push({
    id: builtin.id,
    name: builtin.name,
    subtitle: builtin.subtitle || '',
    author: builtin.author || 'Desk Pet',
    category: cat.id,
    categoryName: cat.name,
    order: builtin.order ?? 200,
    renderer: builtin.renderer,
    version: builtin.version || 'builtin',
    frames: builtin.frames || [],
    asset: null,
    downloadUrl: null,
    size: 0,
    sha256: null,
    theme: builtin.theme || null,
    food: builtin.food || null,
    palette: builtin.palette,
    shape: builtin.shape,
  })
}

categories.sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
packagedSkins.sort((a, b) => {
  const ca = categoryMap.get(a.category)?.order ?? 999
  const cb = categoryMap.get(b.category)?.order ?? 999
  if (ca !== cb) return ca - cb
  if ((a.order ?? 999) !== (b.order ?? 999)) return (a.order ?? 999) - (b.order ?? 999)
  return a.id.localeCompare(b.id)
})

const registry = {
  schemaVersion: 2,
  repo,
  tag,
  generatedAt: new Date().toISOString(),
  categories,
  skins: packagedSkins,
}

const registryJson = JSON.stringify(registry, null, 2) + '\n'
fs.writeFileSync(path.join(outDir, 'skins-registry.json'), registryJson)

if (syncDefault) {
  fs.writeFileSync(path.join(rootDir, 'src-tauri/src/default_registry.json'), registryJson)
  fs.writeFileSync(path.join(rootDir, 'src/skins/default-registry.json'), registryJson)
}

console.log(`Packaged ${packagedSkins.length} skins (${spriteDirs.length} downloadable packs) into ${outDir}`)
