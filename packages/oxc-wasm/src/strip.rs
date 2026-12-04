//! Removes the TypeScript syntax of a module and keeps everything else as written, including
//! comments, blank lines and quotes. Declarations are erased by the rules of `oxc_transformer`
//! in `typescript/annotations.rs`, except that unused imports stay: a code example shows them on
//! purpose.

use oxc_ast::ast::*;
use oxc_ast_visit::{Visit, walk};
use oxc_parser::{Kind, Token};
use oxc_semantic::{Scoping, SemanticBuilder, SymbolFlags};
use oxc_span::{GetSpan, Span};

/// What a cut takes along with its span.
#[derive(Clone, Copy)]
enum Cut {
    Span,
    /// its lines, with the comments above
    Statement,
    /// its comma, or its line
    Item,
    /// the spaces before it
    Word,
}

struct Stripper<'s> {
    source: &'s str,
    tokens: &'s [Token],
    scoping: Scoping,
    cuts: Vec<(Span, Cut)>,
    has_jsx: bool,
    /// the first syntax with runtime semantics
    error: Option<(u32, &'static str)>,
}

/// The source code without TypeScript syntax, or the byte offset and message of an error.
pub fn strip_types(
    source: &str,
    program: &Program,
    tokens: &[Token],
) -> Result<String, (u32, String)> {
    let mut stripper = Stripper {
        source,
        tokens,
        scoping: SemanticBuilder::new()
            .build(program)
            .semantic
            .into_scoping(),
        cuts: Vec::new(),
        has_jsx: false,
        error: None,
    };
    stripper.visit_program(program);
    if let Some((offset, syntax)) = stripper.error {
        return Err((
            offset,
            format!("Cannot strip {syntax}, which has runtime semantics"),
        ));
    }
    stripper.cut_module_declarations(&program.body);
    Ok(stripper.apply())
}

impl Stripper<'_> {
    fn cut(&mut self, span: Span, cut: Cut) {
        self.cuts.push((span, cut));
    }

    /// The first token of `kind` at or after `from`.
    fn token(&self, from: u32, kind: Kind) -> Span {
        let index = self.tokens.partition_point(|token| token.start() < from);
        self.tokens[index..]
            .iter()
            .find(|token| token.kind() == kind)
            .expect("the parser has read the token")
            .span()
    }

    /// Whether to erase the statement, or the syntax with runtime semantics that it has.
    fn erase(&self, statement: &Statement) -> Result<bool, &'static str> {
        Ok(match statement {
            Statement::ExportDeclaration(export) => {
                return self.erase_declaration(&export.declaration);
            }
            Statement::ExportDefaultDeclaration(export) => match &export.declaration {
                ExportDefaultDeclarationKind::TSInterfaceDeclaration(_) => true,
                ExportDefaultDeclarationKind::FunctionDeclaration(function) => {
                    function.is_typescript_syntax()
                }
                ExportDefaultDeclarationKind::Identifier(id) => self.refers_to_type(id),
                _ => false,
            },
            Statement::ImportDeclaration(import) => import.import_kind.is_type(),
            Statement::ExportNamedDeclaration(export) => export.export_kind.is_type(),
            Statement::ExportFromDeclaration(export) => export.export_kind.is_type(),
            Statement::ExportAllDeclaration(export) => export.export_kind.is_type(),
            Statement::TSNamespaceExportDeclaration(_) => true,
            Statement::TSExportAssignment(_) => return Err("`export =`"),
            _ => match statement.as_declaration() {
                Some(declaration) => return self.erase_declaration(declaration),
                None => false,
            },
        })
    }

    fn erase_declaration(&self, declaration: &Declaration) -> Result<bool, &'static str> {
        Ok(match declaration {
            Declaration::TSTypeAliasDeclaration(_)
            | Declaration::TSInterfaceDeclaration(_)
            | Declaration::TSGlobalDeclaration(_)
            | Declaration::TSExternalModuleDeclaration(_) => true,
            Declaration::VariableDeclaration(variable) => variable.declare,
            Declaration::FunctionDeclaration(function) => function.is_typescript_syntax(),
            Declaration::ClassDeclaration(class) => class.declare,
            Declaration::TSNamespaceDeclaration(namespace) => {
                let flags = self.scoping.symbol_flags(namespace.id.symbol_id());
                if !namespace.declare && flags.contains(SymbolFlags::ValueModule) {
                    return Err("a namespace with values");
                }
                true
            }
            Declaration::TSEnumDeclaration(declaration) => {
                if !declaration.declare {
                    return Err("an enum");
                }
                true
            }
            Declaration::TSImportEqualsDeclaration(import) => {
                if import.import_kind.is_value()
                    && self
                        .scoping
                        .get_resolved_references(import.id.symbol_id())
                        .any(|reference| !reference.is_type())
                {
                    return Err("`import =`");
                }
                true
            }
        })
    }

    /// `is_refers_to_type()` of `oxc_transformer`
    fn refers_to_type(&self, id: &IdentifierReference) -> bool {
        let reference = self.scoping.get_reference(id.reference_id());
        reference.symbol_id().is_some_and(|symbol| {
            reference.is_type()
                || self.scoping.symbol_flags(symbol).is_ambient()
                    && self
                        .scoping
                        .symbol_redeclarations(symbol)
                        .iter()
                        .all(|redeclaration| redeclaration.flags.is_ambient())
        })
    }

    /// Whether the import is only used as a type, like `has_value_reference()` of
    /// `oxc_transformer`. An import that a declaration shadows stays, as code examples show
    /// changes with both.
    fn is_type_import(&self, specifier: &ImportDeclarationSpecifier) -> bool {
        if let ImportDeclarationSpecifier::ImportSpecifier(specifier) = specifier
            && specifier.import_kind.is_type()
        {
            return true;
        }
        let local = specifier.local();
        let symbol = local.symbol_id();
        if self.scoping.get_resolved_reference_ids(symbol).is_empty() {
            return false;
        }
        // the classic JSX runtime reads `React`
        !(self
            .scoping
            .get_resolved_references(symbol)
            .any(|reference| !reference.is_type())
            || self.has_jsx && local.name == "React")
    }

    /// Cuts the type imports and exports of the module scope.
    fn cut_module_declarations(&mut self, body: &[Statement]) {
        for statement in body {
            let mut removed = Vec::new();
            let len = match statement {
                Statement::ImportDeclaration(import) if !import.import_kind.is_type() => {
                    let Some(specifiers) = &import.specifiers else {
                        continue;
                    };
                    for specifier in specifiers {
                        if self.is_type_import(specifier) {
                            removed.push(specifier.span());
                        }
                    }
                    specifiers.len()
                }
                Statement::ExportNamedDeclaration(export) if !export.export_kind.is_type() => {
                    self.type_exports(&export.specifiers, &mut removed)
                }
                Statement::ExportFromDeclaration(export) if !export.export_kind.is_type() => {
                    self.type_exports(&export.specifiers, &mut removed)
                }
                _ => continue,
            };
            if !removed.is_empty() && removed.len() == len {
                self.cut(statement.span(), Cut::Statement);
            } else {
                for span in removed {
                    self.cut(span, Cut::Item);
                }
            }
        }
    }

    /// Collects the specifiers that export types, `can_retain_export_specifier()` of
    /// `oxc_transformer`, and returns the number of specifiers.
    fn type_exports(&self, specifiers: &[ExportSpecifier], removed: &mut Vec<Span>) -> usize {
        for specifier in specifiers {
            if specifier.export_kind.is_type()
                || matches!(&specifier.local, ModuleExportName::IdentifierReference(id) if self.refers_to_type(id))
            {
                removed.push(specifier.span);
            }
        }
        specifiers.len()
    }

    /// The source code without the cuts.
    fn apply(mut self) -> String {
        let code = self.source;
        self.cuts
            .sort_unstable_by(|(a, _), (b, _)| a.start.cmp(&b.start).then(b.end.cmp(&a.end)));
        let mut out = String::with_capacity(code.len());
        let mut last = 0;

        for &(span, cut) in &self.cuts {
            let (mut start, mut end) = (span.start as usize, span.end as usize);
            if end <= last {
                continue;
            }
            start = start.max(last);

            match cut {
                Cut::Span => {}
                Cut::Statement => {
                    let line_start = line_start(code, start);
                    let line_end = code[end..].find('\n').map(|i| end + i);
                    let rest = code[end..line_end.unwrap_or(code.len())]
                        .trim_start_matches([' ', '\t', ';']);
                    if is_indent(&code[line_start..start])
                        && (rest.is_empty() || rest.starts_with("//"))
                    {
                        start = last.max(comments_above(code, line_start));
                        end = line_end.map_or(code.len(), |i| i + 1);
                        // one blank line between the code around it
                        if start == 0 || code[..start].ends_with("\n\n") {
                            end += line_break(&code[end..]).unwrap_or(0);
                        }
                    }
                }
                Cut::Item => {
                    let after = &code[end..];
                    let comma = after.trim_start_matches([' ', '\t']);
                    let line = line_break(comma.strip_prefix(',').unwrap_or(comma)).map(|len| {
                        after.len() - comma.len() + len + usize::from(comma.starts_with(','))
                    });
                    let line_start = line_start(code, start);
                    let before = code[last..start].trim_end();
                    // an item on its own line takes the line, others the comma before them, which
                    // leaves the comma after them to the next item
                    if let Some(line) = line
                        && line_start >= last
                        && is_indent(&code[line_start..start])
                    {
                        start = line_start;
                        end += line;
                    } else if before.ends_with(',') {
                        start = last + before.len() - 1;
                    } else if let Some(rest) = after.trim_start().strip_prefix(',') {
                        end += after.len() - rest.trim_start_matches([' ', '\t']).len();
                    }
                }
                Cut::Word => {
                    start = last + code[last..start].trim_end_matches([' ', '\t']).len();
                }
            }

            out.push_str(&code[last..start]);
            last = end;
        }
        out.push_str(&code[last..]);

        // the blank lines at the start
        let indent = out.len() - out.trim_start().len();
        let start = out[..indent].rfind('\n').map_or(0, |i| i + 1);
        out[start..].trim_end().to_string()
    }
}

impl<'a> Visit<'a> for Stripper<'_> {
    fn visit_statement(&mut self, it: &Statement<'a>) {
        if self.error.is_some() {
            return;
        }
        match self.erase(it) {
            Ok(true) => self.cut(it.span(), Cut::Statement),
            Ok(false) => walk::walk_statement(self, it),
            Err(syntax) => self.error = Some((it.span().start, syntax)),
        }
    }

    fn visit_ts_type_annotation(&mut self, it: &TSTypeAnnotation<'a>) {
        self.cut(it.span, Cut::Span);
    }

    fn visit_ts_type_parameter_declaration(&mut self, it: &TSTypeParameterDeclaration<'a>) {
        self.cut(it.span, Cut::Span);
    }

    fn visit_ts_type_parameter_instantiation(&mut self, it: &TSTypeParameterInstantiation<'a>) {
        self.cut(it.span, Cut::Span);
    }

    fn visit_ts_this_parameter(&mut self, it: &TSThisParameter<'a>) {
        self.cut(it.span, Cut::Item);
    }

    // `visit_class()` cuts the `implements` clause
    fn visit_ts_class_implements_list(
        &mut self,
        _: &oxc_allocator::Vec<'a, TSClassImplements<'a>>,
    ) {
    }

    fn visit_ts_as_expression(&mut self, it: &TSAsExpression<'a>) {
        let keyword = self.token(it.expression.span().end, Kind::As);
        self.cut(Span::new(keyword.start, it.span.end), Cut::Word);
        self.visit_expression(&it.expression);
    }

    fn visit_ts_satisfies_expression(&mut self, it: &TSSatisfiesExpression<'a>) {
        let keyword = self.token(it.expression.span().end, Kind::Satisfies);
        self.cut(Span::new(keyword.start, it.span.end), Cut::Word);
        self.visit_expression(&it.expression);
    }

    fn visit_ts_non_null_expression(&mut self, it: &TSNonNullExpression<'a>) {
        self.cut(Span::new(it.span.end - 1, it.span.end), Cut::Span);
        self.visit_expression(&it.expression);
    }

    fn visit_ts_type_assertion(&mut self, it: &TSTypeAssertion<'a>) {
        let end = self.token(it.type_annotation.span().end, Kind::RAngle).end;
        self.cut(Span::new(it.span.start, end), Cut::Span);
        self.visit_expression(&it.expression);
    }

    fn visit_formal_parameter(&mut self, it: &FormalParameter<'a>) {
        if it.has_modifier() {
            self.error
                .get_or_insert((it.span.start, "a parameter property"));
            return;
        }
        if it.optional {
            let mark = self.token(it.pattern.span().end, Kind::Question);
            self.cut(mark, Cut::Span);
        }
        walk::walk_formal_parameter(self, it);
    }

    fn visit_variable_declarator(&mut self, it: &VariableDeclarator<'a>) {
        if it.definite {
            let mark = self.token(it.id.span().end, Kind::Bang);
            self.cut(mark, Cut::Span);
        }
        walk::walk_variable_declarator(self, it);
    }

    fn visit_class(&mut self, it: &Class<'a>) {
        if it.r#abstract {
            let from = it
                .decorators
                .last()
                .map_or(it.span.start, |decorator| decorator.span.end);
            let abstract_keyword = self.token(from, Kind::Abstract);
            let class_keyword = self.token(abstract_keyword.end, Kind::Class);
            self.cut(
                Span::new(abstract_keyword.start, class_keyword.start),
                Cut::Span,
            );
        }
        if let (Some(first), Some(last)) = (it.implements.first(), it.implements.last()) {
            let index = self
                .tokens
                .partition_point(|token| token.start() < first.span.start);
            let keyword = self.tokens[index - 1].span();
            self.cut(Span::new(keyword.start, last.span.end), Cut::Word);
        }
        walk::walk_class(self, it);
    }

    fn visit_class_element(&mut self, it: &ClassElement<'a>) {
        let (decorators, key, mark) = match it {
            _ if it.is_typescript_syntax() => {
                return self.cut(it.span(), Cut::Statement);
            }
            ClassElement::PropertyDefinition(property) if property.declare => {
                return self.cut(it.span(), Cut::Statement);
            }
            ClassElement::PropertyDefinition(property) => {
                let mark = if property.optional {
                    Some(Kind::Question)
                } else {
                    property.definite.then_some(Kind::Bang)
                };
                (&property.decorators, &property.key, mark)
            }
            ClassElement::MethodDefinition(method) => (
                &method.decorators,
                &method.key,
                method.optional.then_some(Kind::Question),
            ),
            ClassElement::AccessorProperty(property) => (
                &property.decorators,
                &property.key,
                property.definite.then_some(Kind::Bang),
            ),
            _ => return walk::walk_class_element(self, it),
        };

        let from = decorators
            .last()
            .map_or(it.span().start, |decorator| decorator.span.end);
        let key = key.span();
        let tokens = self.tokens;
        let index = tokens.partition_point(|token| token.start() < from);
        for token in &tokens[index..] {
            if token.start() >= key.start {
                break;
            }
            if matches!(
                token.kind(),
                Kind::Public | Kind::Private | Kind::Protected | Kind::Readonly | Kind::Override
            ) {
                let end = token.end() as usize;
                let spaces = self.source[end..].len() - self.source[end..].trim_start().len();
                self.cut(Span::new(token.start(), (end + spaces) as u32), Cut::Span);
            }
        }
        if let Some(kind) = mark {
            let mark = self.token(key.end, kind);
            self.cut(mark, Cut::Span);
        }
        walk::walk_class_element(self, it);
    }

    fn visit_jsx_element(&mut self, it: &JSXElement<'a>) {
        self.has_jsx = true;
        walk::walk_jsx_element(self, it);
    }

    fn visit_jsx_fragment(&mut self, it: &JSXFragment<'a>) {
        self.has_jsx = true;
        walk::walk_jsx_fragment(self, it);
    }
}

/// The start of the line at `offset`.
fn line_start(code: &str, offset: usize) -> usize {
    code[..offset].rfind('\n').map_or(0, |i| i + 1)
}

fn is_indent(text: &str) -> bool {
    text.bytes().all(|byte| byte == b' ' || byte == b'\t')
}

/// The length of the spaces and the line break at the start of `text`.
fn line_break(text: &str) -> Option<usize> {
    let rest = text.trim_start_matches([' ', '\t']);
    rest.starts_with('\n').then(|| text.len() - rest.len() + 1)
}

/// The start of the comment lines right above `line_start`.
fn comments_above(code: &str, line_start: usize) -> usize {
    let mut start = line_start;
    while start > 0 {
        let prev = code[..start - 1].rfind('\n').map_or(0, |i| i + 1);
        let line = code[prev..start - 1].trim();
        if line.is_empty()
            || !(line.starts_with("//")
                || line.starts_with("/*")
                || line.starts_with('*')
                || line.ends_with("*/"))
        {
            break;
        }
        start = prev;
    }
    start
}
