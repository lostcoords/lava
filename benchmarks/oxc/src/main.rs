use oxc_allocator::Allocator;
use oxc_parser::{ParseOptions, Parser};
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;
use std::{hint::black_box, path::Path, time::Instant};
unsafe extern "C" { fn proc_pid_rusage(pid: i32, flavor: i32, buffer: *mut u64) -> i32; fn getpid() -> i32; }
fn now() -> (Instant, u64) { let mut raw = [0u64; 64]; unsafe { proc_pid_rusage(getpid(), 4, raw.as_mut_ptr()) }; (Instant::now(), raw[32]) }
fn main() {
    let path = std::env::args().nth(1).unwrap();
    let text = std::fs::read_to_string(&path).unwrap();
    let kind = SourceType::from_path(Path::new(&path)).unwrap();
    let is_js = kind.is_javascript();
    let kind = if path.contains(".module.js") { SourceType::mjs() } else if is_js { SourceType::script() } else { kind };
    let mut steps: [Vec<(u128, u64)>; 4] = Default::default();
    let options = |hashes| ParseOptions { parse_regular_expression: true, enable_ident_hashes: hashes, ..ParseOptions::default() };
    for _ in 0..21 {
        let allocator = Allocator::default();
        let a = now();
        let parsed = Parser::new(&allocator, &text, kind).with_options(options(false)).parse();
        let b = now();
        assert!(parsed.diagnostics.is_empty());
        steps[0].push(((b.0 - a.0).as_micros(), b.1 - a.1));
        drop(parsed);
        let allocator = Allocator::default();
        let a = now();
        let parsed = Parser::new(&allocator, &text, kind).with_options(options(true)).parse();
        let b = now();
        steps[1].push(((b.0 - a.0).as_micros(), b.1 - a.1));
        if !is_js { continue }
        let c = now();
        let semantic = SemanticBuilder::new().with_check_syntax_error(true).build(&parsed.program);
        let d = now();
        assert!(semantic.diagnostics.is_empty(), "{:?}", semantic.diagnostics.first());
        black_box(&semantic);
        steps[2].push(((d.0 - c.0).as_micros(), d.1 - c.1));
        steps[3].push(((b.0 - a.0 + (d.0 - c.0)).as_micros(), b.1 - a.1 + d.1 - c.1));
    }
    for (name, mut v) in ["parse-nohash", "parse", "scopes", "both"].iter().zip(steps) {
        if v.is_empty() { continue }
        let cycles = v.iter().map(|x| x.1).min().unwrap();
        v.sort(); println!("{name} {} {cycles}", v[v.len() / 2].0);
    }
}
