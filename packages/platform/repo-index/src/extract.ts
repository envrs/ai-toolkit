import * as ts from 'typescript';
import type {
  ExtractionCompleteness,
  ImportEdge,
  ImportKind,
  LanguageId,
  ParserKind,
  Provenance,
  SymbolEntry,
  SymbolKind,
} from './types';
import { resolveRelativeSpecifier } from './resolve';

export interface ExtractedFile {
  symbols: SymbolEntry[];
  imports: Omit<ImportEdge, 'provenance'>[];
  parser: ParserKind;
  completeness: ExtractionCompleteness;
}

function makeProvenance(
  path: string,
  revision: string,
  parser: ParserKind,
  completeness: ExtractionCompleteness,
  startLine?: number,
  endLine?: number,
): Provenance {
  return {
    extractor: 'repo-index',
    parser,
    completeness,
    sourcePath: path,
    revision,
    startLine,
    endLine,
  };
}

function lineOf(sf: ts.SourceFile, pos: number): number {
  return sf.getLineAndCharacterOfPosition(pos).line + 1;
}

function endLineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
}

function isExported(node: ts.Node): boolean {
  const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  return mods?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ?? false;
}

const TS_SCRIPT_KIND: Partial<Record<LanguageId, ts.ScriptKind>> = {
  typescript: ts.ScriptKind.TS,
  tsx: ts.ScriptKind.TSX,
  javascript: ts.ScriptKind.JS,
  jsx: ts.ScriptKind.JSX,
};

function symbolKindFor(node: ts.Node): SymbolKind | undefined {
  switch (node.kind) {
    case ts.SyntaxKind.FunctionDeclaration:
      return 'function';
    case ts.SyntaxKind.ClassDeclaration:
      return 'class';
    case ts.SyntaxKind.InterfaceDeclaration:
      return 'interface';
    case ts.SyntaxKind.TypeAliasDeclaration:
      return 'type';
    case ts.SyntaxKind.EnumDeclaration:
      return 'enum';
    case ts.SyntaxKind.ModuleDeclaration:
      return 'module';
    default:
      return undefined;
  }
}

function nodeName(node: ts.Node): string | undefined {
  const named = node as ts.NamedDeclaration;
  return named.name && ts.isIdentifier(named.name)
    ? named.name.text
    : undefined;
}

/** TypeScript/JavaScript extraction via the TypeScript Compiler API. */
function extractTypeScript(
  path: string,
  language: LanguageId,
  content: string,
  revision: string,
  rootDir: string,
): ExtractedFile {
  const scriptKind = TS_SCRIPT_KIND[language] ?? ts.ScriptKind.TS;
  const sf = ts.createSourceFile(
    path,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  );
  const symbols: SymbolEntry[] = [];
  const imports: Omit<ImportEdge, 'provenance'>[] = [];

  const visit = (node: ts.Node): void => {
    // Only top-level declarations become symbols (methods/nested decls are
    // reachable through their parent symbol).
    const parentIsSource =
      node.parent === sf ||
      (node.parent !== undefined && ts.isModuleBlock(node.parent));
    const kind = symbolKindFor(node);
    if (kind && parentIsSource) {
      const name = nodeName(node);
      if (name) {
        const start = lineOf(sf, node.getStart(sf));
        const end = endLineOf(sf, node);
        symbols.push({
          id: `${path}#${start}#${name}`,
          name,
          kind,
          path,
          startLine: start,
          endLine: end,
          exported: isExported(node),
          provenance: makeProvenance(
            path,
            revision,
            'tsc',
            'semantic',
            start,
            end,
          ),
        });
      }
    }

    if (ts.isVariableStatement(node) && parentIsSource) {
      const exported = isExported(node);
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          const start = lineOf(sf, decl.getStart(sf));
          symbols.push({
            id: `${path}#${start}#${decl.name.text}`,
            name: decl.name.text,
            kind: 'variable',
            path,
            startLine: start,
            endLine: endLineOf(sf, decl),
            exported,
            provenance: makeProvenance(
              path,
              revision,
              'tsc',
              'semantic',
              start,
              endLineOf(sf, decl),
            ),
          });
        }
      }
    }

    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const spec = node.moduleSpecifier;
      if (spec && ts.isStringLiteral(spec)) {
        const isExport =
          ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined;
        imports.push({
          fromPath: path,
          specifier: spec.text,
          toPath: resolveRelativeSpecifier(rootDir, path, spec.text),
          kind: isExport ? 're-export' : 'import',
          line: lineOf(sf, node.getStart(sf)),
        });
      }
    }

    if (ts.isCallExpression(node)) {
      const expr = node.expression;
      const arg = node.arguments[0];
      if (
        ts.isIdentifier(expr) &&
        expr.text === 'require' &&
        arg &&
        ts.isStringLiteral(arg)
      ) {
        imports.push({
          fromPath: path,
          specifier: arg.text,
          toPath: resolveRelativeSpecifier(rootDir, path, arg.text),
          kind: 'require',
          line: lineOf(sf, node.getStart(sf)),
        });
      }
      if (
        expr.kind === ts.SyntaxKind.ImportKeyword &&
        arg &&
        ts.isStringLiteral(arg)
      ) {
        imports.push({
          fromPath: path,
          specifier: arg.text,
          toPath: resolveRelativeSpecifier(rootDir, path, arg.text),
          kind: 'dynamic-import',
          line: lineOf(sf, node.getStart(sf)),
        });
      }
    }

    ts.forEachChild(node, visit);
  };
  visit(sf);

  return { symbols, imports, parser: 'tsc', completeness: 'semantic' };
}

/** Line-based baseline extraction for Python/Rust/Go. Syntax-only, not semantic. */
function extractRegex(
  path: string,
  language: LanguageId,
  content: string,
  revision: string,
  rootDir: string,
): ExtractedFile {
  const symbols: SymbolEntry[] = [];
  const imports: Omit<ImportEdge, 'provenance'>[] = [];
  const lines = content.split('\n');

  lines.forEach((raw, idx) => {
    const line = idx + 1;
    const text = raw.replace(/\s+$/, '');

    const push = (
      name: string,
      kind: SymbolKind,
      start: number,
      exported: boolean,
    ) => {
      symbols.push({
        id: `${path}#${start}#${name}`,
        name,
        kind,
        path,
        startLine: start,
        endLine: start,
        exported,
        provenance: makeProvenance(
          path,
          revision,
          'regex',
          'syntax',
          start,
          start,
        ),
      });
    };

    const pushImport = (specifier: string, kind: ImportKind = 'import') => {
      imports.push({
        fromPath: path,
        specifier,
        toPath: resolveRelativeSpecifier(rootDir, path, specifier),
        kind,
        line,
      });
    };

    if (language === 'python') {
      let m = /^(?:async\s+)?def\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'function', line, false);
        return;
      }
      m = /^class\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'class', line, false);
        return;
      }
      m = /^import\s+([A-Za-z_][\w.]*)/.exec(text);
      if (m) {
        pushImport(m[1]);
        return;
      }
      m = /^from\s+([A-Za-z_][\w.]*)\s+import/.exec(text);
      if (m) {
        pushImport(m[1]);
      }
      return;
    }

    if (language === 'rust') {
      let m =
        /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+([A-Za-z_]\w*)/.exec(
          text,
        );
      if (m) {
        push(m[1], 'function', line, /pub/.test(text));
        return;
      }
      m = /^\s*(?:pub\s+)?struct\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'class', line, /pub/.test(text));
        return;
      }
      m = /^\s*(?:pub\s+)?enum\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'enum', line, /pub/.test(text));
        return;
      }
      m = /^\s*(?:pub\s+)?trait\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'interface', line, /pub/.test(text));
        return;
      }
      m = /^\s*(?:pub\s+)?(?:const|static)\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'constant', line, /pub/.test(text));
        return;
      }
      m = /^\s*(?:pub\s+)?mod\s+([A-Za-z_]\w*)/.exec(text);
      if (m) {
        push(m[1], 'module', line, /pub/.test(text));
        return;
      }
      m = /^\s*use\s+([A-Za-z_][\w:]*)/.exec(text);
      if (m) {
        pushImport(m[1]);
      }
      return;
    }

    if (language === 'go') {
      let m = /^func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/.exec(text);
      if (m) {
        push(m[1], 'function', line, /^[A-Z]/.test(m[1]));
        return;
      }
      m = /^type\s+([A-Za-z_]\w*)\s+(struct|interface)/.exec(text);
      if (m) {
        push(
          m[1],
          m[2] === 'struct' ? 'class' : 'interface',
          line,
          /^[A-Z]/.test(m[1]),
        );
        return;
      }
    }
  });

  return { symbols, imports, parser: 'regex', completeness: 'syntax' };
}

export function extractFile(
  rootDir: string,
  path: string,
  language: LanguageId,
  content: string,
  revision: string,
): ExtractedFile {
  switch (language) {
    case 'typescript':
    case 'tsx':
    case 'javascript':
    case 'jsx':
      return extractTypeScript(path, language, content, revision, rootDir);
    case 'python':
    case 'rust':
    case 'go':
      return extractRegex(path, language, content, revision, rootDir);
    default:
      return { symbols: [], imports: [], parser: 'none', completeness: 'none' };
  }
}
