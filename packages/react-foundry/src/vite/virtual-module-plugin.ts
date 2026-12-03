import { existsSync, readFileSync, watch } from 'node:fs'
import { glob } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import pc from 'picocolors'
import type { Plugin, ViteDevServer } from 'vite'

import { createPropDocsService, type PropDocsService } from './prop-docs'

const VIRTUAL_MODULE_ID = 'virtual:react-foundry-previews'
const RESOLVED_VIRTUAL_MODULE_ID = `\0${VIRTUAL_MODULE_ID}`

/**
 * One docs module per preview file, addressed by the file's path. Its own module
 * rather than part of the previews module so reading prop types with the
 * TypeScript checker happens when a preview is opened, never on the first load.
 */
const DOCS_MODULE_PREFIX = 'virtual:react-foundry-docs:'
const RESOLVED_DOCS_MODULE_PREFIX = `\0${DOCS_MODULE_PREFIX}`

/** The docs module id for a preview file. */
export function docsModuleId(normalizedPath: string): string {
  return `${DOCS_MODULE_PREFIX}${encodeURIComponent(normalizedPath)}`
}

/** The preview file a resolved docs module id addresses, or null for any other id. */
function docsModuleFile(id: string): string | null {
  return id.startsWith(RESOLVED_DOCS_MODULE_PREFIX)
    ? decodeURIComponent(id.slice(RESOLVED_DOCS_MODULE_PREFIX.length))
    : null
}

/**
 * Where the dev server serves a file's docs over HTTP. A request, not a module,
 * because the browser caches a module by its URL: once a preview's docs module
 * has been imported, importing it again after a component edit would hand back
 * the stale copy. A fetch reads fresh every time, which is what lets the panel
 * refresh in place. The static build has nothing to refresh and keeps the module.
 */
export const DOCS_ENDPOINT = '/@react-foundry-docs'

/** The event the dev server sends when a source file other than a preview changes. */
export const DOCS_CHANGED_EVENT = 'react-foundry:docs-changed'

/** The URL the previews module fetches a file's docs from, under the app's base. */
export function docsUrl(base: string, normalizedPath: string): string {
  return `${base.replace(/\/$/, '')}${DOCS_ENDPOINT}?file=${encodeURIComponent(normalizedPath)}`
}

const PREVIEW_SUFFIX = '.preview.tsx'
const NOTES_SUFFIX = '.md'

/**
 * Where a preview file's notes would be: the markdown file of the same name beside
 * it, `button.md` for `button.preview.tsx`. Null for a path that is not a preview.
 */
export function notesPathFor(previewPath: string): string | null {
  return previewPath.endsWith(PREVIEW_SUFFIX)
    ? `${previewPath.slice(0, -PREVIEW_SUFFIX.length)}${NOTES_SUFFIX}`
    : null
}

/** The preview file a markdown file would be the notes of. The inverse of {@link notesPathFor}. */
export function previewPathForNotes(notesPath: string): string | null {
  return notesPath.endsWith(NOTES_SUFFIX)
    ? `${notesPath.slice(0, -NOTES_SUFFIX.length)}${PREVIEW_SUFFIX}`
    : null
}

/** True when a preview file has a notes file beside it. */
function hasNotesFile(previewPath: string): boolean {
  const notesPath = notesPathFor(previewPath)
  return notesPath !== null && existsSync(notesPath)
}

/** True for a source file whose edit could change a component's props. */
export function isSourceFile(file: string): boolean {
  return /\.[cm]?[jt]sx?$/.test(file) && !file.endsWith('.preview.tsx')
}

/** Matches `export const nav = '...'`, with or without a type annotation. */
const NAV_PATTERN = /^export\s+const\s+nav\s*(?::[^=]+)?=\s*['"]([^'"]*)['"]/m

/**
 * Reads a file's declared nav path, which decides where its previews sit.
 *
 * Emitted into the generated module so discovery can place the file without
 * evaluating it, and read here too so the watcher can report a move.
 */
export function parseNavPath(source: string): string | null {
  return source.match(NAV_PATTERN)?.[1] ?? null
}

/** A preview export, as read statically from source. */
export interface ParsedPreview {
  exportName: string
  /** An explicit string-literal label, or null to derive one from the name. */
  label: string | null
  /**
   * The raw source of the preview's `controls` value, or null when it has none.
   *
   * Compared, never emitted: it exists so an edit to a control schema can be told
   * apart from an edit to a render body. The props panel reads `controls` off the
   * object the route loader captured, and a Fast Refresh patch swaps the rendered
   * implementation without replacing that object, so a schema change has to force a
   * reload or the panel keeps describing the previous shape.
   */
  controlsSource: string | null
}

/** Matches `export const <Name> = createPreview(`, capturing the export name. */
const PREVIEW_DECLARATION =
  /^export\s+const\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*createPreview\s*\(/gm

/**
 * Reads the previews a file declares, in the order they are written.
 *
 * This is a static parse: it lets the nav tree be built without evaluating any
 * preview module, which is what keeps each preview in its own lazy chunk rather
 * than the initial bundle. It replaces the older runtime approach, where
 * discovery imported every module and brand-checked each export with
 * `isPreview`.
 *
 * The parse imposes a small authoring convention, which the whole demo already
 * follows: a preview must be `export const <Name> = createPreview(...)` with
 * `createPreview` referenced by that name (not aliased), and an explicit label
 * must be a string literal at the top level of the options object. Anything
 * else, a bare-function preview, a computed label, or a `label` nested inside
 * `controls` or `render`, yields `label: null`, and discovery falls back to a
 * name derived from the export. Exports that are not `createPreview` calls
 * (helpers, `nav`, re-exports) are simply skipped.
 */
export function parsePreviewExports(source: string): ParsedPreview[] {
  const previews: ParsedPreview[] = []

  PREVIEW_DECLARATION.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = PREVIEW_DECLARATION.exec(source)) !== null) {
    previews.push({
      exportName: match[1],
      ...extractOptions(source, PREVIEW_DECLARATION.lastIndex),
    })
  }

  return previews
}

/** What one pass over a `createPreview` options object yields. */
type ParsedOptions = Pick<ParsedPreview, 'label' | 'controlsSource'>

const NO_OPTIONS: ParsedOptions = { label: null, controlsSource: null }

/**
 * Reads the `label` and `controls` off the options object of a `createPreview`
 * call, given the index just past its opening `(`.
 *
 * Yields nulls unless the first argument is an object literal carrying those keys
 * at its own top level. The scan skips strings and comments so their braces and
 * quotes cannot throw off the nesting count, and only accepts a key at
 * brace-depth 1, so one nested inside `controls` or a `render` body is ignored.
 * `label` must be a string literal; `controls` is taken as raw source, since it is
 * only ever compared against the previous parse of the same file.
 *
 * The first occurrence of each key wins, matching how the two were read when this
 * only looked for `label`.
 */
function extractOptions(source: string, cursor: number): ParsedOptions {
  let i = cursor
  while (i < source.length && /\s/.test(source[i] ?? '')) i++
  if (source[i] !== '{') return NO_OPTIONS // a bare-function preview, or a non-object arg

  let label: string | null = null
  let controlsSource: string | null = null
  let seenLabel = false
  let seenControls = false
  let depth = 0

  while (i < source.length) {
    const ch = source[i] as string
    const next = source[i + 1]

    if (ch === '/' && next === '/') {
      const newline = source.indexOf('\n', i)
      i = newline === -1 ? source.length : newline + 1
      continue
    }
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end === -1 ? source.length : end + 2
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(source, i) + 1
      continue
    }
    if (ch === '{' || ch === '[' || ch === '(') {
      depth++
      i++
      continue
    }
    if (ch === '}' || ch === ']' || ch === ')') {
      depth--
      if (depth === 0) break // reached the end of the options object
      i++
      continue
    }
    if (depth === 1 && !seenLabel && ch === 'l' && isKeyAt(source, i, 'label')) {
      seenLabel = true
      label = readLabelString(source, i)
      // Step past the key only. Its value is a string, which the branch above
      // skips on the next pass, so nesting stays balanced either way.
      i += 'label'.length
      continue
    }
    if (depth === 1 && !seenControls && ch === 'c' && isKeyAt(source, i, 'controls')) {
      seenControls = true
      const span = readValueSpan(source, i + 'controls'.length)
      if (span) {
        controlsSource = span.text
        // The span is balanced, so `depth` is still 1 on the far side of it.
        i = span.end
        continue
      }
      i += 'controls'.length
      continue
    }
    i++
  }

  return { label, controlsSource }
}

/** True when `name` sits at `i` as a standalone identifier (a key, not part of `labelText`). */
function isKeyAt(source: string, i: number, name: string): boolean {
  if (!source.startsWith(name, i)) return false
  const before = source[i - 1]
  if (before !== undefined && /[\w$]/.test(before)) return false
  const after = source[i + name.length]
  return after === undefined || !/[\w$]/.test(after)
}

/**
 * Reads the raw source of the value following a key, given the index just past
 * the key name.
 *
 * Stops at the comma that ends the property or at the brace that ends the
 * enclosing object, whichever comes first, so the span covers the value and
 * nothing else. Strings and comments are skipped so a comma or brace inside one
 * cannot end the span early. Returns null when no `:` follows, which is what a
 * shorthand property looks like.
 */
function readValueSpan(
  source: string,
  cursor: number
): { text: string; end: number } | null {
  let i = cursor
  while (i < source.length && /\s/.test(source[i] ?? '')) i++
  if (source[i] !== ':') return null
  i++
  while (i < source.length && /\s/.test(source[i] ?? '')) i++

  const start = i
  let depth = 0

  while (i < source.length) {
    const ch = source[i] as string
    const next = source[i + 1]

    if (ch === '/' && next === '/') {
      const newline = source.indexOf('\n', i)
      i = newline === -1 ? source.length : newline + 1
      continue
    }
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end === -1 ? source.length : end + 2
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      i = skipString(source, i) + 1
      continue
    }
    if (ch === '{' || ch === '[' || ch === '(') {
      depth++
      i++
      continue
    }
    if (ch === '}' || ch === ']' || ch === ')') {
      if (depth === 0) break // the brace closing the options object
      depth--
      i++
      continue
    }
    if (ch === ',' && depth === 0) break
    i++
  }

  return { text: source.slice(start, i).trim(), end: i }
}

/** Reads the single- or double-quoted string following a `label` key, or null if the value is not one. */
function readLabelString(source: string, i: number): string | null {
  let j = i + 5 // past 'label'
  while (j < source.length && /\s/.test(source[j] ?? '')) j++
  if (source[j] !== ':') return null
  j++
  while (j < source.length && /\s/.test(source[j] ?? '')) j++

  const quote = source[j]
  // Only literal quotes count; a template literal is treated as computed.
  if (quote !== '"' && quote !== "'") return null

  let value = ''
  for (let k = j + 1; k < source.length; k++) {
    const ch = source[k] as string
    if (ch === '\\') {
      value += source[k + 1] ?? ''
      k++
      continue
    }
    if (ch === quote) return value
    value += ch
  }
  return null
}

/** Returns the index of the closing quote of the string starting at `open`. */
function skipString(source: string, open: number): number {
  const quote = source[open]
  for (let k = open + 1; k < source.length; k++) {
    const ch = source[k]
    if (ch === '\\') {
      k++
      continue
    }
    if (ch === quote) return k
  }
  return source.length
}

/** Strips the magic portion off a glob, leaving the deepest static directory. */
export function globBaseDir(pattern: string): string {
  const segments = pattern.split('/')
  const firstMagic = segments.findIndex((segment) => /[*?[\]{}]/.test(segment))
  const staticSegments =
    firstMagic === -1 ? segments.slice(0, -1) : segments.slice(0, firstMagic)

  return staticSegments.join('/') || '.'
}

/** Absolute glob for a project's previews. Shared so callers cannot disagree. */
export function resolvePreviewsGlob(pattern: string, userRoot: string): string {
  return resolve(userRoot, pattern.replace(/^\.?\//, ''))
}

export interface PreviewMeta {
  nav: string | null
  previews: ParsedPreview[]
  /** Whether a notes file sat beside the preview. Absent reads as none. */
  hasNotes?: boolean
}

/**
 * Describes what changed about a preview file, for the reload log.
 *
 * Every case but `edited` reloads, which {@link isStructuralChange} is the
 * decision on. The fields compared here are exactly the ones the generated module
 * carries or the props panel renders from, so anything they miss is a render body,
 * which Vite hot-patches without foundry's help.
 */
export function classifyChange(
  previous: PreviewMeta | undefined,
  next: PreviewMeta | null
): string {
  if (next === null) return 'preview removed'
  if (!previous) return 'preview added'
  if (next.nav !== previous.nav) return `moved to ${next.nav}`

  // Only the file appearing or going away. What it says is not compared: the notes
  // are imported as their own module, so an edit to them is Vite's to deliver.
  if (Boolean(next.hasNotes) !== Boolean(previous.hasNotes)) {
    return next.hasNotes ? 'notes added' : 'notes removed'
  }

  const structureChanged =
    next.previews.length !== previous.previews.length ||
    next.previews.some(
      (p, index) => p.exportName !== previous.previews[index]?.exportName
    )
  if (structureChanged) return 'previews added or reordered'

  const labelChanged = next.previews.some(
    (p, index) => p.label !== previous.previews[index]?.label
  )
  if (labelChanged) return 'label changed'

  // Last, because it is the most expensive comparison and the least common edit.
  const controlsChanged = next.previews.some(
    (p, index) => p.controlsSource !== previous.previews[index]?.controlsSource
  )
  if (controlsChanged) return 'controls changed'

  // The comparison above only sees what the call site spells out. A schema can reach
  // it from elsewhere in the module (`controls: buttonControls`, or a spread of one),
  // and then it reads identically before and after that schema is edited. Judging
  // which spans are self-contained means resolving identifiers, so any file that
  // declares controls at all reloads on every edit instead.
  //
  // That is what these files do today, so nothing regresses; every file without
  // controls is what gains a hot patch. The precise branch above still fires when the
  // change is visible, so the common case reads accurately in the log.
  if (next.previews.some((p) => p.controlsSource !== null)) {
    return 'controls may have changed'
  }

  return 'edited'
}

/**
 * True when a change needs a reload rather than leaving it to Fast Refresh.
 *
 * Defined off {@link classifyChange} so the two cannot disagree about what counts
 * as structure: every branch it names is a change to the nav tree, the shelf, or
 * the props panel, none of which a hot patch to a preview module would reach.
 */
export function isStructuralChange(
  previous: PreviewMeta | undefined,
  next: PreviewMeta | null
): boolean {
  return classifyChange(previous, next) !== 'edited'
}

/** What one preview change did, so the caller can report it. */
export interface PreviewChangeResult {
  /** How the change reads in the log. */
  change: string
  /** False when the change was left to Fast Refresh, which drops nothing. */
  reloaded: boolean
  /** Modules dropped from Vite's graph. Zero unless something reloaded. */
  dropped: number
}

/**
 * Collapses a burst of calls for the same key into one, made once the key has been
 * quiet for `delayMs`. Keys wait independently: a call for one never cancels a call
 * still pending for another.
 *
 * That independence is the point. Editors fire several events per save, which is the
 * burst to collapse, but a format-on-save across files, a branch switch, or a preview
 * saved with its notes puts different files inside the same window, and a single
 * shared timer would report only the last of them.
 */
export function debounceByKey(
  fn: (key: string) => void,
  delayMs: number
): (key: string) => void {
  const timers = new Map<string, ReturnType<typeof setTimeout>>()

  return (key) => {
    clearTimeout(timers.get(key))
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key)
        fn(key)
      }, delayMs)
    )
  }
}

/**
 * Re-reads a changed preview file and decides what the browser should do about it.
 *
 * Split out from the watcher so it can be exercised directly: the watcher is
 * `fs.watch` inside `configureServer`, which no test can reach. Deliberately
 * silent, leaving the reporting to the caller.
 *
 * Returns null when the file could not be read, which is what a half-written file
 * looks like; the next event carries the finished one.
 */
export function applyPreviewChange(
  server: ViteDevServer,
  file: string,
  fileMeta: Map<string, PreviewMeta>
): PreviewChangeResult | null {
  const normalizedPath = file.split('\\').join('/')
  const previous = fileMeta.get(normalizedPath)

  let next: PreviewMeta | null = null
  if (existsSync(file)) {
    try {
      const source = readFileSync(file, 'utf-8')
      next = {
        nav: parseNavPath(source),
        previews: parsePreviewExports(source),
        hasNotes: hasNotesFile(normalizedPath),
      }
    } catch {
      return null
    }
  }

  const change = classifyChange(previous, next)

  // Record what the file looks like now even when nothing else happens here, so the
  // next change is measured against it. On a reload `load` rebuilds this map anyway,
  // but a hot-patched file never goes through `load` again.
  if (next === null) fileMeta.delete(normalizedPath)
  else fileMeta.set(normalizedPath, next)

  // A render body is all that is left once nothing above changed, and Vite watches
  // the user's project, so it is already hot-patching that file. Dropping the module
  // here would throw away the very update it is applying.
  if (!isStructuralChange(previous, next)) {
    return { change, reloaded: false, dropped: 0 }
  }

  // The generated module names each file's previews and nav path, so it has to be
  // rebuilt before the reload reads it. The edited file goes too: its own transform
  // would otherwise still be the one Vite serves for the entry the module points at.
  const dropped =
    invalidateFile(server, file) +
    invalidateVirtualModule(server) +
    invalidateDocsModule(server, normalizedPath)

  // The tree is memoized per module instance, so a hot update alone would leave the
  // shelf showing the previous structure.
  server.ws.send({ type: 'full-reload' })

  return { change, reloaded: true, dropped }
}

/**
 * Appends a React Fast Refresh registration for each preview's `render` to a
 * transformed preview module.
 *
 * The refresh transform registers a function passed straight to a call on a
 * capitalized export, so a bare-form preview's render already has a refresh
 * family and keeps its state across a patch. One written in the options form
 * only gets a hook signature: on a patch React sees a new component type for it
 * and remounts it, state and all. This registers it under the export's name, the
 * same id on every evaluation, so the runtime treats the new function as an
 * update of the old one.
 *
 * `$RefreshReg$` is declared by the wrapper that `@vitejs/plugin-react` applies
 * after this runs, gated on the code containing a call to it, so these lines
 * also give a file whose previews are all options-form the refresh boundary it
 * otherwise never gets. The `typeof` guard covers `server.hmr: false`, where the
 * wrapper is skipped and the name is undeclared. Appended after the transform's
 * own registrations, so for a bare-form preview the first registration, the
 * transform's, keeps its id and this one is a no-op on the same function.
 */
export function appendRenderRegistrations(
  code: string,
  previews: ParsedPreview[]
): string {
  if (previews.length === 0) return code

  const lines = previews.map(
    ({ exportName }) =>
      `if (typeof $RefreshReg$ === 'function') $RefreshReg$(${exportName}.render, ${JSON.stringify(`${exportName}$render`)});`
  )
  return `${code}\n${lines.join('\n')}\n`
}

export function createVirtualModulePlugin(
  previewsPattern: string,
  userRoot: string
): Plugin {
  const searchPattern = resolvePreviewsGlob(previewsPattern, userRoot)
  let lastCount: number | null = null

  // What each file looked like at the last load, so a change can be described.
  const fileMeta = new Map<string, PreviewMeta>()

  // Whether Fast Refresh is on at all. Mirrors the condition `@vitejs/plugin-react`
  // skips its wrapper on, so a registration is never appended where nothing would
  // declare `$RefreshReg$` or act on the call.
  let refresh = false

  // Built on first use, since it loads the consumer's TypeScript and a project
  // without one has no docs to read. Fed the files the last load found, so the
  // program covers every preview and reuses what it has checked between requests.
  let propDocs: PropDocsService | null | undefined
  const docsService = () => {
    if (propDocs === undefined) {
      propDocs = createPropDocsService(userRoot, () => [...fileMeta.keys()])
    }
    return propDocs
  }

  // How a file's docs reach the browser: fetched from the dev server, or imported
  // as a module from the static build. Set once the config is resolved.
  let docsSource: DocsSource = { kind: 'import' }

  return {
    name: 'react-foundry:virtual-previews',
    resolveId(id) {
      if (id === VIRTUAL_MODULE_ID) {
        return RESOLVED_VIRTUAL_MODULE_ID
      }
      if (id.startsWith(DOCS_MODULE_PREFIX)) {
        return `\0${id}`
      }
    },

    configResolved(config) {
      refresh = config.command === 'serve' && config.server.hmr !== false
      docsSource =
        config.command === 'serve'
          ? { kind: 'fetch', base: config.base ?? '/' }
          : { kind: 'import' }
    },

    // A component edit hot-patches the canvas without touching any preview file,
    // so nothing here reloads. The docs the panel shows may have changed, though,
    // and the service will read the new file on its next request, so tell the
    // panel to ask again. Preview files reload on their own path.
    hotUpdate({ file, server }) {
      if (!isSourceFile(file)) return
      server.ws.send({ type: 'custom', event: DOCS_CHANGED_EVENT, data: { file } })
    },

    // Runs after Vite's own transform and before the react plugin's refresh
    // wrapper: this plugin sits ahead of `react()` in the plugin list and both
    // hooks are normal order. Only files the virtual module has already parsed are
    // touched, which is every preview file, since the route loader reaches them
    // through that module. Append-only, so no source map is needed to keep the
    // existing positions right.
    transform(code, id) {
      if (!refresh) return

      const file = id.split('?')[0].split('\\').join('/')
      const meta = fileMeta.get(file)
      if (!meta || meta.previews.length === 0) return

      return { code: appendRenderRegistrations(code, meta.previews), map: null }
    },

    // Runs when a build finishes and when the dev server closes, a restart
    // included. The service owns a compiler process, which would otherwise live
    // until this one exits. Cleared rather than left closed, so a later request
    // builds a new one.
    closeBundle() {
      propDocs?.close()
      propDocs = undefined
    },

    configureServer(server) {
      server.middlewares.use(docsMiddleware(docsService))

      const watchDir = globBaseDir(searchPattern)
      if (!existsSync(watchDir)) return

      const handle = (file: string) => {
        const result = applyPreviewChange(server, file, fileMeta)
        if (!result || !result.reloaded) return

        console.log(
          pc.green(`  Preview changed (${result.change}), reloading`),
          pc.dim(`[${result.dropped} module(s) invalidated]`)
        )
      }

      // Use fs.watch rather than server.watcher, which only reports files Vite has
      // already transformed. A preview file that is new, or that no route has
      // reached yet, is exactly the case this has to catch. Same reason the config
      // HMR plugin watches the config file this way.
      //
      // Only preview files: a component one imports is Vite's to handle now, and
      // widening this would put every component edit back on the reload path.
      const schedule = debounceByKey(handle, 50)

      watch(watchDir, { recursive: true }, (_event, filename) => {
        if (!filename) return

        const name = filename.toString()

        // A notes file reports as a change to the preview it sits beside, since that
        // is the entry it shows up on. One with no preview beside it resolves to a
        // file that does not exist and was never seen, which is no change at all.
        const changed = name.endsWith(PREVIEW_SUFFIX) ? name : previewPathForNotes(name)
        if (changed === null) return

        const file = resolve(watchDir, changed)
        if (changed !== name && !fileMeta.has(file.split('\\').join('/'))) return

        // Editors fire several events per save.
        schedule(file)
      })

      console.log(pc.dim(`  Watching ${watchDir} for preview changes`))
    },

    async load(id) {
      const docsFile = docsModuleFile(id)
      if (docsFile !== null) {
        const docs = docsService()?.docsFor(docsFile) ?? {}
        return `export default ${JSON.stringify(docs)};\n`
      }

      if (id !== RESOLVED_VIRTUAL_MODULE_ID) return

      const files: string[] = []
      for await (const file of glob(searchPattern)) files.push(file)

      // Log on the first load and whenever the count changes, so adding or
      // removing a preview is visible without spamming on every reload.
      if (lastCount !== files.length) {
        console.log(
          pc.green(`  Found ${files.length} preview file${files.length === 1 ? '' : 's'}`)
        )
        lastCount = files.length
      }

      fileMeta.clear()

      const entries = files.flatMap((file) => {
        const normalizedPath = file.split('\\').join('/')

        // A file deleted between the glob and this read would otherwise throw
        // out of the hook and take the whole module with it.
        let source: string
        try {
          source = readFileSync(file, 'utf-8')
        } catch {
          return []
        }

        const nav = parseNavPath(source)
        const previews = parsePreviewExports(source)
        const notes = hasNotesFile(normalizedPath) ? notesPathFor(normalizedPath) : null
        fileMeta.set(normalizedPath, { nav, previews, hasNotes: notes !== null })

        // The static parse only sees `export const X = createPreview(...)`. A
        // file that calls createPreview some other way (aliased, wrapped, or
        // re-exported) would silently show no previews, so say so.
        if (previews.length === 0 && source.includes('createPreview')) {
          console.log(
            pc.yellow(
              `  ${normalizedPath} calls createPreview but no preview was detected. Author each as \`export const X = createPreview(...)\`.`
            )
          )
        }

        return [{ normalizedPath, nav, previews, notes }]
      })

      return generateModuleSource(entries, docsSource)
    },
  }
}

export interface ModuleEntry {
  normalizedPath: string
  nav: string | null
  previews: ParsedPreview[]
  /** Path of the notes file beside the preview, when there is one. */
  notes?: string | null
}

/** How the generated module gets a file's docs. See {@link DOCS_ENDPOINT}. */
export type DocsSource = { kind: 'import' } | { kind: 'fetch'; base: string }

/**
 * Answers the docs endpoint with a file's docs as JSON. Any other request passes
 * through. `docsService` is called per request, so the service is built on the
 * first request rather than at server start.
 */
export function docsMiddleware(
  docsService: () => Pick<PropDocsService, 'docsFor'> | null
): (req: IncomingMessage, res: ServerResponse, next: () => void) => void {
  return (req, res, next) => {
    const url = req.url ?? ''
    if (!url.includes(`${DOCS_ENDPOINT}?`)) return next()

    const file = new URL(url, 'http://localhost').searchParams.get('file')
    const docs = file ? (docsService()?.docsFor(file) ?? {}) : {}

    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(docs))
  }
}

/**
 * Emits the virtual module: a map keyed by absolute path, each entry carrying
 * the file's statically parsed metadata and a `load` thunk that dynamically
 * imports it.
 *
 * The dynamic `import()` is the point: it is a code-split boundary, so each
 * preview file becomes its own chunk instead of riding in the initial bundle.
 * Everything else (nav, previews) is a plain JSON value, so discovery builds the
 * tree without ever evaluating a preview module.
 *
 * Paths and metadata go through `JSON.stringify` so a path containing a quote
 * produces valid source rather than a broken module.
 *
 * A file's notes, when it has any, get a loader of their own: the markdown imported
 * as raw text, so it too is a chunk fetched only when its page is opened. A file
 * without notes gets no `notes` key at all, which is how discovery tells them apart.
 *
 * Only the two fields discovery reads are emitted. `controlsSource` is parsed for
 * change detection on the server and would otherwise ship a copy of every control
 * schema to the browser for nothing.
 */
export function generateModuleSource(
  entries: ModuleEntry[],
  docsSource: DocsSource = { kind: 'import' }
): string {
  const moduleObject = entries
    .map(({ normalizedPath, nav, previews, notes }) => {
      const leaves = previews.map(({ exportName, label }) => ({ exportName, label }))
      const docs =
        docsSource.kind === 'fetch'
          ? `fetch(${JSON.stringify(docsUrl(docsSource.base, normalizedPath))}).then((r) => r.json())`
          : `import(${JSON.stringify(docsModuleId(normalizedPath))}).then((m) => m.default)`

      const notesLoader = notes
        ? `, notes: () => import(${JSON.stringify(`${notes}?raw`)}).then((m) => m.default)`
        : ''

      return `  ${JSON.stringify(normalizedPath)}: { nav: ${JSON.stringify(nav)}, previews: ${JSON.stringify(leaves)}, load: () => import(${JSON.stringify(normalizedPath)}), docs: () => ${docs}${notesLoader} },`
    })
    .join('\n')

  return `const previewModules = {
${moduleObject}
};

export default previewModules;
`
}

/** The shape of a module graph node this file needs: an id and its importers. */
interface GraphModule {
  id: string | null
  importers: Set<GraphModule>
}

/**
 * Drops a module and everything that imports it, recording each id in `seen`.
 *
 * Importers matter because foundry's app memoizes at module scope: discovery
 * reads the generated modules once and caches the tree, so leaving an importer
 * cached serves the old structure even after a refresh.
 */
function invalidateWithImporters(
  server: ViteDevServer,
  mod: GraphModule,
  seen: Set<string>
): void {
  if (!mod.id || seen.has(mod.id)) return
  seen.add(mod.id)

  server.moduleGraph.invalidateModule(mod as never)
  for (const importer of mod.importers) invalidateWithImporters(server, importer, seen)
}

/**
 * Drops the modules Vite holds for a file on disk, and their importers,
 * returning how many.
 *
 * Used for the files Vite's own watcher does not reach: the cache dir the config
 * module is written into sits under node_modules, and a preview file may not have
 * been transformed yet. Without this a stale transform survives a full page reload.
 */
export function invalidateFile(server: ViteDevServer, file: string): number {
  const mods = server.moduleGraph.getModulesByFile(file)
  if (!mods) return 0

  const seen = new Set<string>()
  for (const mod of mods) {
    invalidateWithImporters(server, mod as unknown as GraphModule, seen)
  }

  return seen.size
}

/**
 * Drops the generated previews module and everything that imports it, returning
 * how many.
 */
export function invalidateVirtualModule(server: ViteDevServer): number {
  const mod =
    server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MODULE_ID) ??
    server.moduleGraph.getModuleById(VIRTUAL_MODULE_ID)

  if (!mod) return 0

  const seen = new Set<string>()
  invalidateWithImporters(server, mod as unknown as GraphModule, seen)

  return seen.size
}

/**
 * Drops a preview file's docs module, if it was ever loaded, so the next open
 * reads the prop types again. Returns how many modules went, zero or one.
 */
export function invalidateDocsModule(
  server: ViteDevServer,
  normalizedPath: string
): number {
  const id = docsModuleId(normalizedPath)
  const mod =
    server.moduleGraph.getModuleById(`\0${id}`) ?? server.moduleGraph.getModuleById(id)

  if (!mod) return 0

  const seen = new Set<string>()
  invalidateWithImporters(server, mod as unknown as GraphModule, seen)

  return seen.size
}
