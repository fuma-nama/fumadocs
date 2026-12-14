// Generated from @pierre/highlights 0.7.0 by `pnpm generate:languages`.
import type { Language } from '@pierre/highlights/core';

type Loader = () => Promise<{ default: Language }>;

const abap: Loader = () => import('@pierre/highlights/langs/abap');
const ada: Loader = () => import('@pierre/highlights/langs/ada');
const ahk: Loader = () => import('@pierre/highlights/langs/ahk');
const angularHtml: Loader = () => import('@pierre/highlights/langs/angular-html');
const apache: Loader = () => import('@pierre/highlights/langs/apache');
const apex: Loader = () => import('@pierre/highlights/langs/apex');
const apl: Loader = () => import('@pierre/highlights/langs/apl');
const applescript: Loader = () => import('@pierre/highlights/langs/applescript');
const asciidoc: Loader = () => import('@pierre/highlights/langs/asciidoc');
const asm: Loader = () => import('@pierre/highlights/langs/asm');
const astro: Loader = () => import('@pierre/highlights/langs/astro');
const awk: Loader = () => import('@pierre/highlights/langs/awk');
const ballerina: Loader = () => import('@pierre/highlights/langs/ballerina');
const bat: Loader = () => import('@pierre/highlights/langs/bat');
const beancount: Loader = () => import('@pierre/highlights/langs/beancount');
const berry: Loader = () => import('@pierre/highlights/langs/berry');
const bibtex: Loader = () => import('@pierre/highlights/langs/bibtex');
const bicep: Loader = () => import('@pierre/highlights/langs/bicep');
const blade: Loader = () => import('@pierre/highlights/langs/blade');
const bsl: Loader = () => import('@pierre/highlights/langs/bsl');
const c: Loader = () => import('@pierre/highlights/langs/c');
const c3: Loader = () => import('@pierre/highlights/langs/c3');
const cadence: Loader = () => import('@pierre/highlights/langs/cadence');
const cairo: Loader = () => import('@pierre/highlights/langs/cairo');
const chapel: Loader = () => import('@pierre/highlights/langs/chapel');
const clojure: Loader = () => import('@pierre/highlights/langs/clojure');
const cmake: Loader = () => import('@pierre/highlights/langs/cmake');
const cobol: Loader = () => import('@pierre/highlights/langs/cobol');
const codeowners: Loader = () => import('@pierre/highlights/langs/codeowners');
const codeql: Loader = () => import('@pierre/highlights/langs/codeql');
const coffee: Loader = () => import('@pierre/highlights/langs/coffee');
const commonLisp: Loader = () => import('@pierre/highlights/langs/common-lisp');
const coq: Loader = () => import('@pierre/highlights/langs/coq');
const cpp: Loader = () => import('@pierre/highlights/langs/cpp');
const csharp: Loader = () => import('@pierre/highlights/langs/csharp');
const css: Loader = () => import('@pierre/highlights/langs/css');
const csv: Loader = () => import('@pierre/highlights/langs/csv');
const cuda: Loader = () => import('@pierre/highlights/langs/cuda');
const cue: Loader = () => import('@pierre/highlights/langs/cue');
const cypher: Loader = () => import('@pierre/highlights/langs/cypher');
const d: Loader = () => import('@pierre/highlights/langs/d');
const dart: Loader = () => import('@pierre/highlights/langs/dart');
const dax: Loader = () => import('@pierre/highlights/langs/dax');
const diff: Loader = () => import('@pierre/highlights/langs/diff');
const docker: Loader = () => import('@pierre/highlights/langs/docker');
const dotenv: Loader = () => import('@pierre/highlights/langs/dotenv');
const dreamMaker: Loader = () => import('@pierre/highlights/langs/dream-maker');
const elixir: Loader = () => import('@pierre/highlights/langs/elixir');
const elm: Loader = () => import('@pierre/highlights/langs/elm');
const erb: Loader = () => import('@pierre/highlights/langs/erb');
const erlang: Loader = () => import('@pierre/highlights/langs/erlang');
const fish: Loader = () => import('@pierre/highlights/langs/fish');
const fluent: Loader = () => import('@pierre/highlights/langs/fluent');
const fortranFixedForm: Loader = () => import('@pierre/highlights/langs/fortran-fixed-form');
const fortranFreeForm: Loader = () => import('@pierre/highlights/langs/fortran-free-form');
const fsharp: Loader = () => import('@pierre/highlights/langs/fsharp');
const gdresource: Loader = () => import('@pierre/highlights/langs/gdresource');
const gdscript: Loader = () => import('@pierre/highlights/langs/gdscript');
const gdshader: Loader = () => import('@pierre/highlights/langs/gdshader');
const gherkin: Loader = () => import('@pierre/highlights/langs/gherkin');
const gleam: Loader = () => import('@pierre/highlights/langs/gleam');
const glimmerJs: Loader = () => import('@pierre/highlights/langs/glimmer-js');
const glimmerTs: Loader = () => import('@pierre/highlights/langs/glimmer-ts');
const glsl: Loader = () => import('@pierre/highlights/langs/glsl');
const gnuplot: Loader = () => import('@pierre/highlights/langs/gnuplot');
const go: Loader = () => import('@pierre/highlights/langs/go');
const graphql: Loader = () => import('@pierre/highlights/langs/graphql');
const groovy: Loader = () => import('@pierre/highlights/langs/groovy');
const groq: Loader = () => import('@pierre/highlights/langs/groq');
const hack: Loader = () => import('@pierre/highlights/langs/hack');
const haml: Loader = () => import('@pierre/highlights/langs/haml');
const handlebars: Loader = () => import('@pierre/highlights/langs/handlebars');
const haskell: Loader = () => import('@pierre/highlights/langs/haskell');
const haxe: Loader = () => import('@pierre/highlights/langs/haxe');
const hjson: Loader = () => import('@pierre/highlights/langs/hjson');
const hlsl: Loader = () => import('@pierre/highlights/langs/hlsl');
const html: Loader = () => import('@pierre/highlights/langs/html');
const http: Loader = () => import('@pierre/highlights/langs/http');
const hurl: Loader = () => import('@pierre/highlights/langs/hurl');
const imba: Loader = () => import('@pierre/highlights/langs/imba');
const ini: Loader = () => import('@pierre/highlights/langs/ini');
const java: Loader = () => import('@pierre/highlights/langs/java');
const jinja: Loader = () => import('@pierre/highlights/langs/jinja');
const json: Loader = () => import('@pierre/highlights/langs/json');
const json5: Loader = () => import('@pierre/highlights/langs/json5');
const jsonl: Loader = () => import('@pierre/highlights/langs/jsonl');
const jsonnet: Loader = () => import('@pierre/highlights/langs/jsonnet');
const julia: Loader = () => import('@pierre/highlights/langs/julia');
const just: Loader = () => import('@pierre/highlights/langs/just');
const kdl: Loader = () => import('@pierre/highlights/langs/kdl');
const kotlin: Loader = () => import('@pierre/highlights/langs/kotlin');
const kusto: Loader = () => import('@pierre/highlights/langs/kusto');
const latex: Loader = () => import('@pierre/highlights/langs/latex');
const lean: Loader = () => import('@pierre/highlights/langs/lean');
const less: Loader = () => import('@pierre/highlights/langs/less');
const liquid: Loader = () => import('@pierre/highlights/langs/liquid');
const llvm: Loader = () => import('@pierre/highlights/langs/llvm');
const log: Loader = () => import('@pierre/highlights/langs/log');
const lua: Loader = () => import('@pierre/highlights/langs/lua');
const luau: Loader = () => import('@pierre/highlights/langs/luau');
const make: Loader = () => import('@pierre/highlights/langs/make');
const markdown: Loader = () => import('@pierre/highlights/langs/markdown');
const marko: Loader = () => import('@pierre/highlights/langs/marko');
const matlab: Loader = () => import('@pierre/highlights/langs/matlab');
const mdx: Loader = () => import('@pierre/highlights/langs/mdx');
const mermaid: Loader = () => import('@pierre/highlights/langs/mermaid');
const moonbit: Loader = () => import('@pierre/highlights/langs/moonbit');
const move: Loader = () => import('@pierre/highlights/langs/move');
const nginx: Loader = () => import('@pierre/highlights/langs/nginx');
const nim: Loader = () => import('@pierre/highlights/langs/nim');
const nix: Loader = () => import('@pierre/highlights/langs/nix');
const nsis: Loader = () => import('@pierre/highlights/langs/nsis');
const nushell: Loader = () => import('@pierre/highlights/langs/nushell');
const objectiveC: Loader = () => import('@pierre/highlights/langs/objective-c');
const ocaml: Loader = () => import('@pierre/highlights/langs/ocaml');
const odin: Loader = () => import('@pierre/highlights/langs/odin');
const openscad: Loader = () => import('@pierre/highlights/langs/openscad');
const org: Loader = () => import('@pierre/highlights/langs/org');
const pascal: Loader = () => import('@pierre/highlights/langs/pascal');
const perl: Loader = () => import('@pierre/highlights/langs/perl');
const php: Loader = () => import('@pierre/highlights/langs/php');
const pkl: Loader = () => import('@pierre/highlights/langs/pkl');
const plsql: Loader = () => import('@pierre/highlights/langs/plsql');
const po: Loader = () => import('@pierre/highlights/langs/po');
const powerquery: Loader = () => import('@pierre/highlights/langs/powerquery');
const powershell: Loader = () => import('@pierre/highlights/langs/powershell');
const prisma: Loader = () => import('@pierre/highlights/langs/prisma');
const prolog: Loader = () => import('@pierre/highlights/langs/prolog');
const promql: Loader = () => import('@pierre/highlights/langs/promql');
const proto: Loader = () => import('@pierre/highlights/langs/proto');
const pug: Loader = () => import('@pierre/highlights/langs/pug');
const puppet: Loader = () => import('@pierre/highlights/langs/puppet');
const python: Loader = () => import('@pierre/highlights/langs/python');
const qml: Loader = () => import('@pierre/highlights/langs/qml');
const r: Loader = () => import('@pierre/highlights/langs/r');
const raku: Loader = () => import('@pierre/highlights/langs/raku');
const razor: Loader = () => import('@pierre/highlights/langs/razor');
const reg: Loader = () => import('@pierre/highlights/langs/reg');
const regexp: Loader = () => import('@pierre/highlights/langs/regexp');
const rosmsg: Loader = () => import('@pierre/highlights/langs/rosmsg');
const rst: Loader = () => import('@pierre/highlights/langs/rst');
const ruby: Loader = () => import('@pierre/highlights/langs/ruby');
const rust: Loader = () => import('@pierre/highlights/langs/rust');
const sas: Loader = () => import('@pierre/highlights/langs/sas');
const sass: Loader = () => import('@pierre/highlights/langs/sass');
const scala: Loader = () => import('@pierre/highlights/langs/scala');
const scss: Loader = () => import('@pierre/highlights/langs/scss');
const sdbl: Loader = () => import('@pierre/highlights/langs/sdbl');
const shaderlab: Loader = () => import('@pierre/highlights/langs/shaderlab');
const shellscript: Loader = () => import('@pierre/highlights/langs/shellscript');
const smalltalk: Loader = () => import('@pierre/highlights/langs/smalltalk');
const smithy: Loader = () => import('@pierre/highlights/langs/smithy');
const solidity: Loader = () => import('@pierre/highlights/langs/solidity');
const sparql: Loader = () => import('@pierre/highlights/langs/sparql');
const splunk: Loader = () => import('@pierre/highlights/langs/splunk');
const sql: Loader = () => import('@pierre/highlights/langs/sql');
const stata: Loader = () => import('@pierre/highlights/langs/stata');
const stylus: Loader = () => import('@pierre/highlights/langs/stylus');
const surrealql: Loader = () => import('@pierre/highlights/langs/surrealql');
const svelte: Loader = () => import('@pierre/highlights/langs/svelte');
const swift: Loader = () => import('@pierre/highlights/langs/swift');
const talonscript: Loader = () => import('@pierre/highlights/langs/talonscript');
const tcl: Loader = () => import('@pierre/highlights/langs/tcl');
const templ: Loader = () => import('@pierre/highlights/langs/templ');
const terraform: Loader = () => import('@pierre/highlights/langs/terraform');
const toml: Loader = () => import('@pierre/highlights/langs/toml');
const tsrx: Loader = () => import('@pierre/highlights/langs/tsrx');
const tsv: Loader = () => import('@pierre/highlights/langs/tsv');
const turtle: Loader = () => import('@pierre/highlights/langs/turtle');
const twig: Loader = () => import('@pierre/highlights/langs/twig');
const typescript: Loader = () => import('@pierre/highlights/langs/typescript');
const typst: Loader = () => import('@pierre/highlights/langs/typst');
const v: Loader = () => import('@pierre/highlights/langs/v');
const vb: Loader = () => import('@pierre/highlights/langs/vb');
const verilog: Loader = () => import('@pierre/highlights/langs/verilog');
const vhdl: Loader = () => import('@pierre/highlights/langs/vhdl');
const viml: Loader = () => import('@pierre/highlights/langs/viml');
const vue: Loader = () => import('@pierre/highlights/langs/vue');
const wasm: Loader = () => import('@pierre/highlights/langs/wasm');
const wgsl: Loader = () => import('@pierre/highlights/langs/wgsl');
const wikitext: Loader = () => import('@pierre/highlights/langs/wikitext');
const wit: Loader = () => import('@pierre/highlights/langs/wit');
const wolfram: Loader = () => import('@pierre/highlights/langs/wolfram');
const xml: Loader = () => import('@pierre/highlights/langs/xml');
const yaml: Loader = () => import('@pierre/highlights/langs/yaml');
const zenscript: Loader = () => import('@pierre/highlights/langs/zenscript');
const zig: Loader = () => import('@pierre/highlights/langs/zig');

/** The language modules of Highlights by name and alias, it has no index of them. */
export const languages = new Map<string, Loader>([
  ['abap', abap],
  ['ada', ada],
  ['adb', ada],
  ['ads', ada],
  ['ahk', ahk],
  ['ahk1', ahk],
  ['ahk2', ahk],
  ['autohotkey', ahk],
  ['angular-html', angularHtml],
  ['apache', apache],
  ['apacheconf', apache],
  ['htaccess', apache],
  ['qmldir', apache],
  ['ssh-config', apache],
  ['apex', apex],
  ['apl', apl],
  ['applescript', applescript],
  ['asciidoc', asciidoc],
  ['adoc', asciidoc],
  ['asm', asm],
  ['assembly', asm],
  ['mips', asm],
  ['mipsasm', asm],
  ['riscv', asm],
  ['s', asm],
  ['astro', astro],
  ['awk', awk],
  ['ballerina', ballerina],
  ['bal', ballerina],
  ['bat', bat],
  ['batch', bat],
  ['batchfile', bat],
  ['cmd', bat],
  ['dos', bat],
  ['beancount', beancount],
  ['berry', berry],
  ['be', berry],
  ['bibtex', bibtex],
  ['bib', bibtex],
  ['bicep', bicep],
  ['blade', blade],
  ['edge', blade],
  ['bsl', bsl],
  ['1c', bsl],
  ['c', c],
  ['h', c],
  ['c3', c3],
  ['cadence', cadence],
  ['cdc', cadence],
  ['cairo', cairo],
  ['chapel', chapel],
  ['chpl', chapel],
  ['clojure', clojure],
  ['clj', clojure],
  ['cljc', clojure],
  ['cljs', clojure],
  ['edn', clojure],
  ['fennel', clojure],
  ['hy', clojure],
  ['cmake', cmake],
  ['cobol', cobol],
  ['cbl', cobol],
  ['cob', cobol],
  ['codeowners', codeowners],
  ['codeql', codeql],
  ['ql', codeql],
  ['coffee', coffee],
  ['coffeescript', coffee],
  ['common-lisp', commonLisp],
  ['cl', commonLisp],
  ['clarity', commonLisp],
  ['el', commonLisp],
  ['elisp', commonLisp],
  ['emacs-lisp', commonLisp],
  ['lisp', commonLisp],
  ['lsp', commonLisp],
  ['racket', commonLisp],
  ['rkt', commonLisp],
  ['scheme', commonLisp],
  ['scm', commonLisp],
  ['coq', coq],
  ['rocq', coq],
  ['cpp', cpp],
  ['c++', cpp],
  ['cc', cpp],
  ['cxx', cpp],
  ['hh', cpp],
  ['hpp', cpp],
  ['hxx', cpp],
  ['csharp', csharp],
  ['c#', csharp],
  ['cs', csharp],
  ['genie', csharp],
  ['vala', csharp],
  ['css', css],
  ['postcss', css],
  ['qss', css],
  ['csv', csv],
  ['cuda', cuda],
  ['cu', cuda],
  ['cuh', cuda],
  ['cue', cue],
  ['cypher', cypher],
  ['cql', cypher],
  ['d', d],
  ['dart', dart],
  ['dax', dax],
  ['diff', diff],
  ['git-commit', diff],
  ['git-rebase', diff],
  ['patch', diff],
  ['docker', docker],
  ['containerfile', docker],
  ['dockerfile', docker],
  ['dotenv', dotenv],
  ['env', dotenv],
  ['dream-maker', dreamMaker],
  ['dm', dreamMaker],
  ['elixir', elixir],
  ['ex', elixir],
  ['exs', elixir],
  ['elm', elm],
  ['erb', erb],
  ['erlang', erlang],
  ['erl', erlang],
  ['hrl', erlang],
  ['fish', fish],
  ['fluent', fluent],
  ['ftl', fluent],
  ['fortran-fixed-form', fortranFixedForm],
  ['f', fortranFixedForm],
  ['f77', fortranFixedForm],
  ['for', fortranFixedForm],
  ['fortran-free-form', fortranFreeForm],
  ['f03', fortranFreeForm],
  ['f08', fortranFreeForm],
  ['f18', fortranFreeForm],
  ['f90', fortranFreeForm],
  ['f95', fortranFreeForm],
  ['fortran', fortranFreeForm],
  ['fsharp', fsharp],
  ['f#', fsharp],
  ['fs', fsharp],
  ['fsi', fsharp],
  ['fsx', fsharp],
  ['gdresource', gdresource],
  ['godot-resource', gdresource],
  ['tres', gdresource],
  ['tscn', gdresource],
  ['gdscript', gdscript],
  ['gd', gdscript],
  ['gdshader', gdshader],
  ['gdshaderinc', gdshader],
  ['godot-shader', gdshader],
  ['gherkin', gherkin],
  ['cucumber', gherkin],
  ['feature', gherkin],
  ['gleam', gleam],
  ['glimmer-js', glimmerJs],
  ['gjs', glimmerJs],
  ['glimmer-ts', glimmerTs],
  ['gts', glimmerTs],
  ['glsl', glsl],
  ['comp', glsl],
  ['frag', glsl],
  ['geom', glsl],
  ['vert', glsl],
  ['gnuplot', gnuplot],
  ['gp', gnuplot],
  ['go', go],
  ['golang', go],
  ['graphql', graphql],
  ['gql', graphql],
  ['groovy', groovy],
  ['gradle', groovy],
  ['gsh', groovy],
  ['gvy', groovy],
  ['gy', groovy],
  ['nextflow', groovy],
  ['nextflow-groovy', groovy],
  ['nf', groovy],
  ['groq', groq],
  ['hack', hack],
  ['ara', hack],
  ['haml', haml],
  ['handlebars', handlebars],
  ['hbs', handlebars],
  ['mustache', handlebars],
  ['haskell', haskell],
  ['hs', haskell],
  ['purescript', haskell],
  ['haxe', haxe],
  ['hx', haxe],
  ['hjson', hjson],
  ['hlsl', hlsl],
  ['html', html],
  ['htm', html],
  ['html-derivative', html],
  ['http', http],
  ['hurl', hurl],
  ['imba', imba],
  ['ini', ini],
  ['desktop', ini],
  ['properties', ini],
  ['systemd', ini],
  ['java', java],
  ['jinja', jinja],
  ['j2', jinja],
  ['jinja2', jinja],
  ['json', json],
  ['jsonc', json],
  ['json5', json5],
  ['jsonl', jsonl],
  ['jsonnet', jsonnet],
  ['libsonnet', jsonnet],
  ['julia', julia],
  ['jl', julia],
  ['just', just],
  ['justfile', just],
  ['kdl', kdl],
  ['kotlin', kotlin],
  ['kt', kotlin],
  ['kts', kotlin],
  ['kusto', kusto],
  ['kql', kusto],
  ['latex', latex],
  ['tex', latex],
  ['lean', lean],
  ['lean4', lean],
  ['less', less],
  ['liquid', liquid],
  ['llvm', llvm],
  ['log', log],
  ['lua', lua],
  ['luau', luau],
  ['make', make],
  ['makefile', make],
  ['mk', make],
  ['markdown', markdown],
  ['md', markdown],
  ['mdc', markdown],
  ['marko', marko],
  ['matlab', matlab],
  ['octave', matlab],
  ['mdx', mdx],
  ['mermaid', mermaid],
  ['mmd', mermaid],
  ['moonbit', moonbit],
  ['mbt', moonbit],
  ['mbti', moonbit],
  ['move', move],
  ['nginx', nginx],
  ['bird', nginx],
  ['bird2', nginx],
  ['nim', nim],
  ['nix', nix],
  ['nsis', nsis],
  ['nsh', nsis],
  ['nsi', nsis],
  ['nushell', nushell],
  ['nu', nushell],
  ['objective-c', objectiveC],
  ['m', objectiveC],
  ['mm', objectiveC],
  ['objc', objectiveC],
  ['objcpp', objectiveC],
  ['objective-cpp', objectiveC],
  ['objectivec', objectiveC],
  ['ocaml', ocaml],
  ['ml', ocaml],
  ['mli', ocaml],
  ['odin', odin],
  ['openscad', openscad],
  ['scad', openscad],
  ['org', org],
  ['pascal', pascal],
  ['delphi', pascal],
  ['dpk', pascal],
  ['dpr', pascal],
  ['lpr', pascal],
  ['object-pascal', pascal],
  ['objectpascal', pascal],
  ['pas', pascal],
  ['pp', pascal],
  ['perl', perl],
  ['pl', perl],
  ['pm', perl],
  ['php', php],
  ['pkl', pkl],
  ['plsql', plsql],
  ['po', po],
  ['pot', po],
  ['potx', po],
  ['powerquery', powerquery],
  ['pq', powerquery],
  ['powershell', powershell],
  ['ps', powershell],
  ['ps1', powershell],
  ['psd1', powershell],
  ['psm1', powershell],
  ['pwsh', powershell],
  ['prisma', prisma],
  ['prolog', prolog],
  ['promql', promql],
  ['proto', proto],
  ['protobuf', proto],
  ['pug', pug],
  ['jade', pug],
  ['puppet', puppet],
  ['python', python],
  ['mojo', python],
  ['py', python],
  ['vy', python],
  ['vyper', python],
  ['qml', qml],
  ['r', r],
  ['rscript', r],
  ['raku', raku],
  ['perl6', raku],
  ['razor', razor],
  ['cshtml', razor],
  ['reg', reg],
  ['regexp', regexp],
  ['regex', regexp],
  ['rosmsg', rosmsg],
  ['rst', rst],
  ['restructuredtext', rst],
  ['ruby', ruby],
  ['crystal', ruby],
  ['rb', ruby],
  ['rbs', ruby],
  ['ruby-signature', ruby],
  ['rust', rust],
  ['ron', rust],
  ['rs', rust],
  ['sas', sas],
  ['sass', sass],
  ['scala', scala],
  ['sbt', scala],
  ['sc', scala],
  ['scss', scss],
  ['sdbl', sdbl],
  ['1c-query', sdbl],
  ['shaderlab', shaderlab],
  ['shader', shaderlab],
  ['shellscript', shellscript],
  ['bash', shellscript],
  ['console', shellscript],
  ['hxml', shellscript],
  ['sh', shellscript],
  ['shell', shellscript],
  ['shellsession', shellscript],
  ['zsh', shellscript],
  ['smalltalk', smalltalk],
  ['st', smalltalk],
  ['smithy', smithy],
  ['solidity', solidity],
  ['sol', solidity],
  ['sparql', sparql],
  ['splunk', splunk],
  ['spl', splunk],
  ['sql', sql],
  ['stata', stata],
  ['stylus', stylus],
  ['styl', stylus],
  ['surrealql', surrealql],
  ['surql', surrealql],
  ['svelte', svelte],
  ['swift', swift],
  ['talonscript', talonscript],
  ['talon', talonscript],
  ['tcl', tcl],
  ['templ', templ],
  ['terraform', terraform],
  ['gn', terraform],
  ['hcl', terraform],
  ['tf', terraform],
  ['tfvars', terraform],
  ['toml', toml],
  ['tsrx', tsrx],
  ['tsv', tsv],
  ['turtle', turtle],
  ['ttl', turtle],
  ['twig', twig],
  ['typescript', typescript],
  ['cjs', typescript],
  ['javascript', typescript],
  ['js', typescript],
  ['mjs', typescript],
  ['jsx', typescript],
  ['tsx', typescript],
  ['actionscript', typescript],
  ['actionscript-3', typescript],
  ['angular-ts', typescript],
  ['as3', typescript],
  ['cts', typescript],
  ['lit', typescript],
  ['mts', typescript],
  ['ts', typescript],
  ['ts-tags', typescript],
  ['tsp', typescript],
  ['typespec', typescript],
  ['vue-vine', typescript],
  ['typst', typst],
  ['typ', typst],
  ['v', v],
  ['vb', vb],
  ['vba', vb],
  ['vbnet', vb],
  ['vbscript', vb],
  ['verilog', verilog],
  ['sv', verilog],
  ['svh', verilog],
  ['system-verilog', verilog],
  ['systemverilog', verilog],
  ['vhdl', vhdl],
  ['vhd', vhdl],
  ['viml', viml],
  ['vim', viml],
  ['vimscript', viml],
  ['vue', vue],
  ['vue-html', vue],
  ['wasm', wasm],
  ['wat', wasm],
  ['wgsl', wgsl],
  ['wikitext', wikitext],
  ['mediawiki', wikitext],
  ['wiki', wikitext],
  ['wit', wit],
  ['wolfram', wolfram],
  ['mathematica', wolfram],
  ['wl', wolfram],
  ['xml', xml],
  ['svg', xml],
  ['xsd', xml],
  ['xsl', xml],
  ['xslt', xml],
  ['yaml', yaml],
  ['yml', yaml],
  ['zenscript', zenscript],
  ['zs', zenscript],
  ['zig', zig],
  ['zon', zig],
]);
