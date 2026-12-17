import assert from 'node:assert/strict'
import path from 'node:path'
import ts from '../config-web-ui/node_modules/typescript/lib/typescript.js'

const root = path.resolve(import.meta.dirname, '..')
const core = path.join(root, 'utils/f-core.js')
const probe = path.join(root, '__fast_navigation_probe__.js')
const consumers = ['hotkey/ctrl+shift+f22.js', 'handlers/clipboard.js'].map(file => path.join(root, file))
const options = {allowJs: true, skipLibCheck: true, target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, maxNodeModuleJsDepth: 0}

const applicationRoots = [path.resolve(root, '..', 'fastjs')]
if(process.env.FASTJS_TEST_APP_ROOT) applicationRoots.push(path.resolve(process.env.FASTJS_TEST_APP_ROOT))
for(const appRoot of applicationRoots) {
  const app = path.basename(appRoot)
  const globals = path.join(appRoot, 'fastjs.d.ts')
  let text = ''
  const host = {
    getScriptFileNames: () => [probe, globals, path.join(root, 'utils/f.js'), ...consumers],
    getScriptVersion: () => '0',
    /** Supplies source snapshots without executing runtime initialization. */
    getScriptSnapshot(file) {
      const content = path.resolve(file) === probe ? text : ts.sys.readFile(file)
      return content === undefined ? undefined : ts.ScriptSnapshot.fromString(path.resolve(file) === globals ? content.replace('var f: RuntimeF & AppExtensions', "interface FastJsFacade extends RuntimeF, AppExtensions {fast: typeof import('fastjs-runtime/utils/f-core.js').fast} var f: FastJsFacade") : content)
    },
    getCurrentDirectory: () => root,
    getCompilationSettings: () => options,
    getDefaultLibFileName: config => ts.getDefaultLibFilePath(config),
    directoryExists: ts.sys.directoryExists, getDirectories: ts.sys.getDirectories,
    realpath: ts.sys.realpath, fileExists: ts.sys.fileExists, readFile: ts.sys.readFile, readDirectory: ts.sys.readDirectory,
  }
  // Probe every declared state, clipboard, window and display member through global f.
  const declarations = ts.createProgram([core], options)
  const checker = declarations.getTypeChecker()
  const file = declarations.getSourceFile(core)
  const exports = checker.getExportsOfModule(checker.getSymbolAtLocation(file))
  const state = checker.getTypeOfSymbolAtLocation(exports.find(symbol => symbol.name === 'fast'), file)
  assert.equal(state.flags & ts.TypeFlags.Any, 0, 'fast must retain its type')
  const paths = state.getProperties().map(symbol => 'f.fast.' + symbol.name)
  for(const name of ['FastClipboardInfo', 'FastWindowInfo', 'WindowScreenInfo']) {
    const symbol = checker.resolveName(name, file, ts.SymbolFlags.Type, false)
    assert.ok(symbol, name)
    const prefix = {FastClipboardInfo: 'clipboard', FastWindowInfo: 'currentWindow', WindowScreenInfo: 'currentWindow.monitor'}[name]
    for(const property of checker.getDeclaredTypeOfSymbol(symbol).getProperties()) {
      paths.push('f.fast.' + prefix + '.' + property.name)
      if(name === 'FastWindowInfo') paths.push('f.fast.lastWindow.' + property.name)
      if(name === 'WindowScreenInfo') {
        paths.push('f.fast.lastWindow.monitor.' + property.name)
        paths.push('f.fast.currentWindow.screens[0].' + property.name)
        paths.push('f.fast.windows["handle"].monitor.' + property.name)
      }
    }
  }
  text = "export {};\n" + paths.map(expression => expression + ';').join('\n')
  const service = ts.createLanguageService(host)
  let offset = text.indexOf('\n') + 1
  for(const expression of paths) {
    const position = offset + expression.lastIndexOf('.') + 2
    const definitions = service.getDefinitionAtPosition(probe, position) || []
    assert.ok(definitions.some(definition => path.resolve(definition.fileName) === core), app + ': ' + expression)
    if(expression.startsWith('f.fast.clipboard.')) {
      const field = expression.slice('f.fast.clipboard.'.length)
      const declaration = file.statements.flatMap(statement => ts.isVariableStatement(statement)
        ? [...statement.declarationList.declarations] : []).find(declaration => declaration.name.getText() === 'fast')
      const clipboard = declaration.initializer.arguments[0].properties.find(property => property.name?.getText() === 'clipboard')
      const property = clipboard.initializer.properties.find(property => property.name?.getText() === field)
      assert.ok(property, field)
      assert.ok(definitions.some(definition => definition.textSpan.start === property.name.getStart()),
        app + ': must jump to the clipboard property itself: ' + field)
    }
    offset += expression.length + 2
  }
  const program = service.getProgram()
  assert.deepEqual(program.getSemanticDiagnostics(program.getSourceFile(globals)), [], app + ': global declaration compilation')
  let consumerTargets = 0
  for(const consumer of consumers) {
    /** Checks real hotkey and clipboard-handler references through global f. */
    function visit(node) {
      if(ts.isPropertyAccessExpression(node) && node.getText().startsWith('f.fast.')) {
        const definitions = service.getDefinitionAtPosition(consumer, node.name.getStart() + 1) || []
        assert.ok(definitions.some(definition => path.resolve(definition.fileName) === core), app + ': ' + node.getText())
        consumerTargets++
      }
      ts.forEachChild(node, visit)
    }
    visit(program.getSourceFile(consumer))
  }
  assert.ok(consumerTargets > 0)
  service.dispose()
  console.log(`PASS: ${app}: ${paths.length} generated + ${consumerTargets} real global f.fast navigation targets resolve to f-core.js`)
}
