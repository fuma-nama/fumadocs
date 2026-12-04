//! The functions of `src/index.ts`: the host writes UTF-8 source code into `input()`, calls
//! `parse()` or `strip_types()`, and reads the result from `output()`.

mod strip;

use std::cell::RefCell;
use std::fmt::Write;

use oxc_allocator::Allocator;
use oxc_ast::ast::Program;
use oxc_ast_visit::utf8_to_utf16::{Utf8ToUtf16, Utf8ToUtf16Converter};
use oxc_parser::{ParseOptions, Parser, ParserReturn, config::RuntimeParserConfig};
use oxc_semantic::SemanticBuilder;
use oxc_span::{GetSpan, SourceType};

thread_local! {
    static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<String> = const { RefCell::new(String::new()) };
}

/// A buffer of `len` bytes for the source code.
#[unsafe(no_mangle)]
pub extern "C" fn input(len: usize) -> *mut u8 {
    INPUT.with_borrow_mut(|input| {
        input.resize(len, 0);
        input.as_mut_ptr()
    })
}

/// Parses the source code as a module. The output is ESTree JSON with UTF-16 offsets, or
/// `{ program, symbols }` with `symbols`.
#[unsafe(no_mangle)]
pub extern "C" fn parse(typescript: bool, jsx: bool, symbols: bool) -> i32 {
    run(typescript, jsx, false, |source, ret| {
        let mut program = ret.program;
        let utf16 = Utf8ToUtf16::new(source);
        let symbols = symbols.then(|| module_symbols(&program, &utf16));
        utf16.convert_program(&mut program);
        let program = program.to_estree_json(typescript, true);
        Ok(match symbols {
            Some(symbols) => format!(r#"{{"program":{program},"symbols":{symbols}}}"#),
            None => program,
        })
    })
}

/// Removes the TypeScript syntax of the source code. The output is the code as written without
/// it.
#[unsafe(no_mangle)]
pub extern "C" fn strip_types(jsx: bool) -> i32 {
    run(true, jsx, true, |source, ret| {
        strip::strip_types(source, &ret.program, &ret.tokens)
    })
}

/// Parses the input as a module and writes the output of `f`. It returns -1, or the UTF-16 offset
/// of an error and writes its message.
fn run(
    typescript: bool,
    jsx: bool,
    tokens: bool,
    f: impl FnOnce(&str, ParserReturn) -> Result<String, (u32, String)>,
) -> i32 {
    INPUT.with_borrow(|input| {
        // SAFETY: the host writes it with `TextEncoder`, which always encodes valid UTF-8
        let source = unsafe { std::str::from_utf8_unchecked(input) };
        let allocator = Allocator::default();
        let source_type = SourceType::mjs().with_typescript(typescript).with_jsx(jsx);
        let options = ParseOptions {
            preserve_parens: false,
            ..ParseOptions::default()
        };
        // one parser for both, with tokens decided at runtime
        let ret = Parser::new(&allocator, source, source_type)
            .with_options(options)
            .with_config(RuntimeParserConfig::new(tokens))
            .parse();
        let error = ret.diagnostics.errors().next().map(|error| {
            let offset = error
                .labels
                .first()
                .map_or(0, |label| label.offset() as u32);
            (offset, error.to_string())
        });
        let result = match error {
            Some(error) => Err(error),
            None => f(source, ret),
        };
        let (pos, output) = match result {
            Ok(output) => (-1, output),
            Err((offset, message)) => (
                source[..offset as usize].encode_utf16().count() as i32,
                message,
            ),
        };
        OUTPUT.set(output);
        pos
    })
}

/// The symbols of the module scope as JSON: `{ name, declarations, references }[]`, with the
/// offsets of their declarations and of the identifiers that read or write their values.
fn module_symbols(program: &Program, utf16: &Utf8ToUtf16) -> String {
    let semantic = SemanticBuilder::new()
        .with_build_nodes(true)
        .build(program)
        .semantic;
    let scoping = semantic.scoping();
    let mut converter = utf16.converter();
    let mut json = String::from("[");
    for id in scoping.symbol_ids() {
        if scoping.symbol_scope_id(id) != scoping.root_scope_id() {
            continue;
        }
        let redeclarations = scoping.symbol_redeclarations(id);
        let declarations = if redeclarations.is_empty() {
            offsets(
                &mut converter,
                std::iter::once(scoping.symbol_span(id).start),
            )
        } else {
            offsets(
                &mut converter,
                redeclarations
                    .iter()
                    .map(|declaration| declaration.span.start),
            )
        };
        let references = offsets(
            &mut converter,
            scoping
                .get_resolved_reference_ids(id)
                .iter()
                .filter_map(|&reference| {
                    let reference = scoping.get_reference(reference);
                    reference
                        .is_value()
                        .then(|| semantic.nodes().kind(reference.node_id()).span().start)
                }),
        );
        if json.len() > 1 {
            json.push(',');
        }
        // identifier names have no characters to escape in JSON
        let name = scoping.symbol_name(id);
        let _ = write!(
            json,
            r#"{{"name":"{name}","declarations":{declarations},"references":{references}}}"#
        );
    }
    json.push(']');
    json
}

/// A JSON array of the offsets in UTF-16.
fn offsets(
    converter: &mut Option<Utf8ToUtf16Converter>,
    offsets: impl Iterator<Item = u32>,
) -> String {
    let mut json = String::from("[");
    for mut offset in offsets {
        if let Some(converter) = converter {
            converter.convert_offset(&mut offset);
        }
        if json.len() > 1 {
            json.push(',');
        }
        let _ = write!(json, "{offset}");
    }
    json.push(']');
    json
}

#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const u8 {
    OUTPUT.with_borrow(|output| output.as_ptr())
}

#[unsafe(no_mangle)]
pub extern "C" fn output_len() -> usize {
    OUTPUT.with_borrow(|output| output.len())
}
