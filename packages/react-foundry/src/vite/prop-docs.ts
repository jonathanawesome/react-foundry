import { existsSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { ControlDocs, PropDoc } from '@react-foundry/core'
import type {
  CallExpression,
  Expression,
  Identifier,
  Node,
  ObjectLiteralExpression,
  SourceFile,
} from 'typescript/unstable/ast'
import type {
  API,
  Checker,
  Snapshot,
  Symbol as TsSymbol,
  Type,
} from 'typescript/unstable/sync'

/**
 * The TypeScript 7 API, loaded at runtime. `typescript` is the consumer's, never
 * bundled. `sync` is the client for the compiler process, and `ast` holds the
 * node guards the classic API kept on its root export.
 */
interface Compiler {
  sync: typeof import('typescript/unstable/sync')
  ast: typeof import('typescript/unstable/ast')
}

/**
 * The docs a file's previews can show: per preview export, per control key, the
 * prop it drives as declared on the component.
 */
export type FileDocs = Record<string, ControlDocs>

export interface PropDocsService {
  /** Docs for one preview file, or nothing for a file that binds no schema to a component. */
  docsFor(file: string): FileDocs
  /** Ends the compiler process. The service is not usable afterwards. */
  close(): void
}

/**
 * Where the API lives. TypeScript 7.1 serves it from `typescript/sync`, and 7.0
 * from `typescript/unstable/sync`.
 */
const ENTRIES = [
  ['typescript/sync', 'typescript/ast'],
  ['typescript/unstable/sync', 'typescript/unstable/ast'],
] as const

/**
 * Loads the consumer's TypeScript 7 API, falling back to the one next to foundry
 * itself (a workspace, or a hoisted install). Null when neither resolves, which
 * is a JavaScript project or one on TypeScript 6 or older: those have no API
 * here to read prop types with, and nothing below runs.
 *
 * The entries are ES modules loaded with `require`, since everything here is
 * synchronous. A Node too old to do that lands on null like any other miss.
 */
function loadCompiler(root: string): Compiler | null {
  for (const from of [join(root, 'package.json'), import.meta.url]) {
    const require = createRequire(from)
    for (const [sync, ast] of ENTRIES) {
      try {
        return { sync: require(sync), ast: require(ast) }
      } catch {
        // Try the next location.
      }
    }
  }
  return null
}

/** The files a refresh has to tell the compiler about. */
interface Changes {
  /** Every file to have open afterwards. */
  files: string[]
  /** The files that were open before. */
  previous: string[]
  changed: string[]
  deleted: string[]
}

/**
 * The part of the API that differs between TypeScript 7.0 and 7.1: how a
 * snapshot is made, and how it is brought up to date. What is read off a
 * snapshot is the same in both.
 */
interface Session {
  open(files: string[]): Snapshot
  refresh(snapshot: Snapshot, changes: Changes): Snapshot
}

/** The snapshot calls TypeScript 7.1 has in place of 7.0's `updateSnapshot`. */
interface NextAPI {
  createSnapshot(params: { openFiles: string[] }): NextSnapshot
}

interface NextSnapshot extends Snapshot {
  update(params: {
    openFiles: string[]
    closeFiles: string[]
    fileNotifications: { changed: string[]; deleted: string[] }
    ensurePrograms: true
  }): NextSnapshot
}

/**
 * Opening a file puts it in the project of the nearest tsconfig that includes
 * it, so a component's props resolve the way their own editor resolves them. A
 * file no tsconfig includes goes to an inferred project, which has what a React
 * project would have set (`jsx`, ESNext modules, bundler resolution).
 *
 * In both versions a program is only rebuilt when it is asked for again, never
 * by being told a file changed. 7.1 has `ensurePrograms` for that. 7.0 has
 * nothing of the kind, so there the files are closed along with the change
 * notice and opened again.
 */
function createSession(api: API): Session {
  const next = api as unknown as Partial<NextAPI>

  if (typeof next.createSnapshot === 'function') {
    const { createSnapshot } = next as NextAPI
    return {
      open: (files) => createSnapshot.call(next, { openFiles: files }),
      refresh(snapshot, { files, previous, changed, deleted }) {
        const updated = (snapshot as NextSnapshot).update({
          openFiles: files.filter((file) => !previous.includes(file)),
          closeFiles: previous.filter((file) => !files.includes(file)),
          fileNotifications: { changed, deleted },
          ensurePrograms: true,
        })
        if (updated !== snapshot) snapshot.dispose()
        return updated
      },
    }
  }

  return {
    open: (files) => api.updateSnapshot({ openFiles: files }),
    refresh(snapshot, { files, previous, changed, deleted }) {
      api
        .updateSnapshot({ closeFiles: previous, fileChanges: { changed, deleted } })
        .dispose()
      const updated = api.updateSnapshot({ openFiles: files })
      snapshot.dispose()
      return updated
    },
  }
}

function mtimeOf(file: string): number {
  try {
    return statSync(file).mtimeMs
  } catch {
    return 0
  }
}

/**
 * Creates the service that reads prop docs off preview files, or null when the
 * project has no TypeScript 7 to read them with.
 *
 * TypeScript 7 runs the compiler in a child process, started here and kept for
 * the life of the service. The first request pays for loading the project the
 * previews belong to (under a second with React's types in the graph), and the
 * rest reuse that snapshot. Each request compares the modified times of the
 * project's own files against the last ones seen, and only refreshes the
 * snapshot when one moved. `getFiles` is asked for the preview files on every
 * request, so a preview added since the service was created is open by the time
 * its docs are wanted.
 */
export function createPropDocsService(
  root: string,
  getFiles: () => string[]
): PropDocsService | null {
  const compiler = loadCompiler(root)
  if (!compiler) return null

  const api = new compiler.sync.API({ cwd: root })
  const session = createSession(api)

  let snapshot: Snapshot | undefined
  let open: string[] = []
  /** Modified times of the files the snapshot was built from, dependencies aside. */
  let seen = new Map<string, number>()

  function watch(current: Snapshot, files: string[]) {
    seen = new Map()
    const names = current
      .getProjects()
      .flatMap((project) => project.program.getSourceFileNames())
    for (const file of [...files, ...names]) {
      if (!file.includes('/node_modules/')) seen.set(file, mtimeOf(file))
    }
  }

  function current(): Snapshot | undefined {
    const files = getFiles().filter((file) => existsSync(file))

    if (!snapshot) {
      if (files.length === 0) return undefined
      snapshot = session.open(files)
      open = files
      watch(snapshot, files)
      return snapshot
    }

    const changed: string[] = []
    const deleted: string[] = []
    for (const [file, mtime] of seen) {
      const now = mtimeOf(file)
      if (now === mtime) continue
      if (now === 0) deleted.push(file)
      else changed.push(file)
    }
    const sameFiles =
      files.length === open.length && files.every((file) => open.includes(file))
    if (sameFiles && changed.length === 0 && deleted.length === 0) return snapshot

    snapshot = session.refresh(snapshot, { files, previous: open, changed, deleted })
    open = files
    watch(snapshot, files)
    return snapshot
  }

  return {
    docsFor(file) {
      // A file that is not open belongs to no project here, which the two
      // versions report differently: 7.0 returns nothing and 7.1 throws.
      if (!existsSync(file)) return {}
      const project = current()?.getDefaultProjectForFile(file)
      const source = project?.program.getSourceFile(file)
      if (!project || !source) return {}

      return extractFileDocs(compiler, project.checker, source)
    },

    close() {
      snapshot = undefined
      api.close()
    },
  }
}

/**
 * Reads every `export const X = createPreview({ controls })` in a file, follows
 * `controls` to the `controlsFor(Component, schema)` it came from, and documents
 * each schema key from the component's props.
 *
 * The same authoring convention the previews parser enforces, read from the
 * syntax tree here rather than by regex: a preview is an exported const, and
 * its `controls` is a `controlsFor` call, a name bound to one, or a spread of
 * one inside another. `defineControls` binds no component, so a preview built
 * on it documents nothing.
 */
export function extractFileDocs(
  compiler: Compiler,
  checker: Checker,
  source: SourceFile
): FileDocs {
  const { ast } = compiler
  const docs: FileDocs = {}

  for (const statement of source.statements) {
    if (!ast.isVariableStatement(statement)) continue
    if (!statement.modifiers?.some((m) => m.kind === ast.SyntaxKind.ExportKeyword))
      continue

    for (const declaration of statement.declarationList.declarations) {
      if (!ast.isIdentifier(declaration.name) || !declaration.initializer) continue
      const call = unwrap(compiler, declaration.initializer)
      if (!isCallTo(compiler, call, 'createPreview')) continue

      const options = call.arguments[0]
      if (!options || !ast.isObjectLiteralExpression(options)) continue

      const controls = propertyValue(compiler, options, 'controls')
      if (!controls) continue

      const binding = resolveControlsFor(compiler, checker, controls)
      if (!binding) continue

      const propDocs = docsForBinding(compiler, checker, binding.component, binding.keys)
      if (propDocs) docs[declaration.name.text] = propDocs
    }
  }

  return docs
}

/** A schema's component and its keys, once `controls` has been followed to a `controlsFor` call. */
interface Binding {
  component: Expression
  keys: string[]
}

/**
 * Follows a `controls` expression to the `controlsFor` call behind it.
 *
 * Through a name (`controls: buttonControls`), including one imported from
 * another file, and through a spread (`controlsFor(Button, { ...buttonControls,
 * variant })`), where the outer call names the component and the keys come from
 * both. Anything else, an inline schema or a `defineControls` call, binds no
 * component.
 */
function resolveControlsFor(
  compiler: Compiler,
  checker: Checker,
  expr: Expression,
  depth = 0
): Binding | undefined {
  if (depth > 8) return undefined
  const node = unwrap(compiler, expr)

  if (isCallTo(compiler, node, 'controlsFor')) {
    const [component, schema] = node.arguments
    if (!component || !schema) return undefined
    return { component, keys: schemaKeys(compiler, checker, schema, depth) }
  }

  if (compiler.ast.isIdentifier(node)) {
    const initializer = initializerOf(compiler, checker, node)
    return initializer
      ? resolveControlsFor(compiler, checker, initializer, depth + 1)
      : undefined
  }

  return undefined
}

/**
 * The keys a schema expression declares, spreads included. Read from the syntax
 * rather than the type so a schema still reads when foundry's own types cannot
 * be resolved from where the file sits.
 */
function schemaKeys(
  compiler: Compiler,
  checker: Checker,
  schema: Expression,
  depth: number
): string[] {
  const { ast } = compiler
  const node = unwrap(compiler, schema)
  if (depth > 8) return []

  if (ast.isObjectLiteralExpression(node)) {
    const keys: string[] = []
    for (const property of node.properties) {
      if (ast.isSpreadAssignment(property)) {
        const spread = resolveControlsFor(
          compiler,
          checker,
          property.expression,
          depth + 1
        )
        if (spread) keys.push(...spread.keys)
        else keys.push(...schemaKeys(compiler, checker, property.expression, depth + 1))
        continue
      }
      const name = property.name
      if (name && (ast.isIdentifier(name) || ast.isStringLiteral(name)))
        keys.push(name.text)
    }
    return [...new Set(keys)]
  }

  if (ast.isIdentifier(node)) {
    const bound = resolveControlsFor(compiler, checker, node, depth + 1)
    if (bound) return bound.keys
    const initializer = initializerOf(compiler, checker, node)
    return initializer ? schemaKeys(compiler, checker, initializer, depth + 1) : []
  }

  return []
}

/**
 * Documents each key from the component's props. Undefined when the component's
 * props cannot be read at all, such as an intrinsic element given as a string,
 * so the preview shows the control definition instead of an empty entry.
 */
function docsForBinding(
  compiler: Compiler,
  checker: Checker,
  component: Expression,
  keys: string[]
): ControlDocs | undefined {
  const props = propsTypeOf(compiler, checker, component)
  if (!props) return undefined

  const docs: ControlDocs = {}
  for (const key of keys) {
    const prop = checker.getPropertyOfType(props, key)
    if (!prop) continue
    docs[key] = documentProp(compiler, checker, prop, component)
  }
  return docs
}

/** The props type of a component expression: the first parameter of its call or construct signature. */
function propsTypeOf(
  compiler: Compiler,
  checker: Checker,
  component: Expression
): Type | undefined {
  const { SignatureKind } = compiler.sync
  const type = checker.getTypeAtLocation(component)
  if (!type) return undefined
  const signature =
    checker.getSignaturesOfType(type, SignatureKind.Call)[0] ??
    checker.getSignaturesOfType(type, SignatureKind.Construct)[0]
  const param = signature?.getParameters()[0]
  if (!param) return undefined
  return checker.getTypeOfSymbolAtLocation(param, component)
}

/**
 * One prop, as declared. The type text is what the author wrote when the
 * declaration has a type node, alias names and all, and the checker's rendering
 * of the type otherwise (a mapped type's member, say), minus the `undefined` an
 * optional prop carries implicitly.
 */
function documentProp(
  compiler: Compiler,
  checker: Checker,
  prop: TsSymbol,
  at: Node
): PropDoc {
  const { ast, sync } = compiler
  const optional = (prop.flags & sync.SymbolFlags.Optional) !== 0

  let written: string | undefined
  for (const handle of prop.declarations) {
    const declaration = handle.resolve()
    if (
      declaration &&
      (ast.isPropertySignatureDeclaration(declaration) ||
        ast.isPropertyDeclaration(declaration)) &&
      declaration.type
    ) {
      written = declaration.type.getText()
      break
    }
  }

  let type: string
  if (written !== undefined) {
    type = written
  } else {
    const text = checker.typeToString(
      checker.getTypeOfSymbolAtLocation(prop, at),
      undefined,
      sync.NodeBuilderFlags.NoTruncation |
        sync.NodeBuilderFlags.UseAliasDefinedOutsideCurrentScope
    )
    type = optional
      ? text.replace(/^undefined \| /, '').replace(/ \| undefined$/, '')
      : text
  }

  const description = prop.getDocumentationComment(checker).trim()

  return {
    name: prop.name,
    type,
    optional,
    ...(description ? { description } : {}),
  }
}

/** The initializer an identifier was declared with, following an import to its source. */
function initializerOf(
  compiler: Compiler,
  checker: Checker,
  identifier: Identifier
): Expression | undefined {
  const { ast, sync } = compiler
  let symbol = checker.getSymbolAtLocation(identifier)
  if (symbol && symbol.flags & sync.SymbolFlags.Alias)
    symbol = checker.getAliasedSymbol(symbol)
  const declaration = (symbol?.valueDeclaration ?? symbol?.declarations[0])?.resolve()
  return declaration && ast.isVariableDeclaration(declaration)
    ? declaration.initializer
    : undefined
}

/** The value of a named property of an object literal, shorthand included. */
function propertyValue(
  compiler: Compiler,
  object: ObjectLiteralExpression,
  name: string
): Expression | undefined {
  const { ast } = compiler
  for (const property of object.properties) {
    if (ast.isSpreadAssignment(property)) continue
    if (!ast.isIdentifier(property.name) || property.name.text !== name) continue
    if (ast.isPropertyAssignment(property)) return property.initializer
    if (ast.isShorthandPropertyAssignment(property)) return property.name
  }
  return undefined
}

/** Steps through parentheses and `as`/`satisfies` to the expression they wrap. */
function unwrap(compiler: Compiler, expr: Expression): Expression {
  const { ast } = compiler
  let node = expr
  while (
    ast.isParenthesizedExpression(node) ||
    ast.isAsExpression(node) ||
    ast.isSatisfiesExpression(node)
  ) {
    node = node.expression
  }
  return node
}

function isCallTo(compiler: Compiler, node: Node, name: string): node is CallExpression {
  const { ast } = compiler
  return (
    ast.isCallExpression(node) &&
    ast.isIdentifier(node.expression) &&
    node.expression.text === name
  )
}
