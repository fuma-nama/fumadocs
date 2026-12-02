import { readFile } from 'node:fs/promises';
import type { PageData } from 'fumadocs-core/source';
import { measure } from 'takumi-js';
import type { ImageResponseOptions } from 'takumi-js/response';
import { type GoogleFontFamily, googleFonts } from 'takumi-js/helpers';
import { headingBreak } from '@/lib/heading';
import { command, copy, frameworks } from '@/app/[lang]/(landing)/content';

// a sheet at the size a feed shows it, printed at 2x, so the landing's measures carry over
const paper = '#cfcdc6';
const ink = '#191917';
const muted = '#4f4e4a';
/** the signal: the docs' primary, `--framework-color` in `app/global.css` */
const signal = 'hsl(41, 100%, 40%)';
const sheet = { width: 600, height: 315 };
const margin = { x: 32, y: 28 };

const didone = {
  name: 'Noto Serif Display',
  weight: 600,
  style: ['normal', 'italic'],
} satisfies GoogleFontFamily;

/** per language, as Han glyphs differ between Chinese and Japanese */
interface Faces {
  serif: string;
  sans: string;
}

const cjk: Record<string, Faces> = {
  ja: { serif: 'Noto Serif JP', sans: 'Noto Sans JP' },
  'zh-TW': { serif: 'Noto Serif TC', sans: 'Noto Sans TC' },
};

// Geist is built into Takumi, and the mono is the file of the registry's `og/mono`
const mono = readFile('./lib/og/JetBrainsMono-Regular.ttf').then((data) => ({
  name: 'JetBrains Mono',
  data,
  weight: 400,
}));
let latin: ReturnType<typeof googleFonts> | undefined;
const scripts = new Map<Faces, ReturnType<typeof googleFonts>>();

/**
 * CJK faces come cut to `text`: one file a face, where the unicode-range subsets of a script take
 * dozens of downloads.
 */
export async function getImageResponseOptions(
  locale?: string,
  text?: () => string,
): Promise<ImageResponseOptions> {
  const faces = locale ? cjk[locale] : undefined;
  let script = faces && scripts.get(faces);
  if (faces && !script) {
    script = googleFonts({
      families: [
        { name: faces.serif, weight: 600 },
        { name: faces.sans, weight: 400 },
      ],
      baseUrl:
        text &&
        `https://fonts.googleapis.com/css2?text=${encodeURIComponent([...new Set(text())].join(''))}`,
    });
    scripts.set(faces, script);
  }
  latin ??= googleFonts([didone]);

  const fonts = await Promise.all([mono, latin, script ?? []]);
  return {
    width: sheet.width * 2,
    height: sheet.height * 2,
    devicePixelRatio: 2,
    format: 'webp',
    fonts: fonts.flat(),
  };
}

function stack(family: string, locale: string | undefined, face: keyof Faces) {
  const fallback = locale && cjk[locale]?.[face];
  return fallback ? `'${family}', '${fallback}'` : `'${family}'`;
}

const readout = {
  fontFamily: 'JetBrains Mono',
  fontSize: 11,
  lineHeight: '16px',
  letterSpacing: '0.01em',
  fontVariantLigatures: 'none',
} as const;

/** at any `size`, the strokes keep the pens' widths */
function Moon({ size }: { size: number }) {
  const unit = 104 / size;
  return (
    <svg width={size} height={size} viewBox="0 0 104 104">
      <defs>
        <clipPath id="moon">
          <circle cx={52} cy={52} r={32} />
        </clipPath>
      </defs>
      <circle cx={52} cy={52} r={47} fill="none" stroke={ink} strokeWidth={1.5 * unit} />
      <circle cx={38} cy={38} r={32} fill={ink} clipPath="url(#moon)" />
      <circle cx={52} cy={52} r={32} fill="none" stroke={ink} strokeWidth={3 * unit} />
    </svg>
  );
}

function Corners({ width, height }: { width: number; height: number }) {
  const x = width - 1;
  const y = height - 1;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: 'absolute', inset: 0, opacity: 0.45 }}
    >
      <path
        d={`M1 13V1H13M${x - 12} 1H${x}V13M${x} ${y - 12}V${y}H${x - 12}M13 ${y}H1V${y - 12}`}
        fill="none"
        stroke={ink}
        strokeWidth={1.5}
      />
    </svg>
  );
}

function Sign({ size }: { size: number }) {
  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: size,
        height: size,
        flexShrink: 0,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Corners width={size} height={size} />
      <Moon size={size * 0.75} />
    </div>
  );
}

function Perforation() {
  return (
    <div
      style={{
        height: 1.5,
        flexShrink: 0,
        opacity: 0.45,
        backgroundImage: `repeating-linear-gradient(to right, ${ink} 0 6px, transparent 6px 11px)`,
      }}
    />
  );
}

export interface GenerateProps extends Pick<PageData, 'title' | 'description'> {
  /** the page's docs section, from `getSection()` */
  section: string;
  url: string;
  locale?: string;
}

const sign = 152;
const gap = 32;
const column = sheet.width - 2 * margin.x - sign - gap;

export async function generate(
  { title = '', description, section, url, locale }: GenerateProps,
  { fonts }: ImageResponseOptions,
) {
  const style = {
    fontFamily: stack(didone.name, locale, 'serif'),
    fontSize: 46,
    fontWeight: 600,
    letterSpacing: '-0.012em',
  } as const;
  // A title is a name, unlike the landing's sentences: one line where it fits at the headings'
  // size, else the headings' two lines.
  const { width } = await measure(<span style={{ ...style, whiteSpace: 'nowrap' }}>{title}</span>, {
    fonts,
  });
  const at = width > column ? headingBreak(title) : title.length;
  // the second line in the italic, which the CJK faces don't have
  const italic = !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(title);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: `${margin.y}px ${margin.x}px`,
        backgroundColor: paper,
        color: ink,
        fontFamily: stack('Geist', locale, 'sans'),
      }}
    >
      <div style={{ display: 'flex', flex: 1, gap, borderTop: `1.5px solid ${ink}` }}>
        <div
          style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, paddingTop: 24 }}
        >
          {/* two lines shrink alike to fit, down to the smallest size that still leads the prose,
              28 px; past it, each line ends in an ellipsis */}
          <p
            style={{
              ...style,
              margin: 0,
              lineHeight: 1.04,
              whiteSpace: 'pre',
              textFit: 'shrink consistent 61%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {title.slice(0, at)}
            {at < title.length && (
              <span style={{ fontStyle: italic ? 'italic' : 'normal' }}>
                {'\n'}
                {title.slice(at + 1)}
              </span>
            )}
          </p>
          {description && (
            <p
              style={{
                margin: 0,
                marginTop: 16,
                fontSize: 17,
                lineHeight: 1.42,
                lineClamp: 2,
                textWrap: 'pretty',
              }}
            >
              {description}
            </p>
          )}
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            // the frame's top on the title's cap height
            paddingTop: 7,
          }}
        >
          <span style={{ ...readout, color: muted }}>{section}</span>
          <Sign size={sign} />
          <span
            style={{
              color: signal,
              fontFamily: 'Geist',
              fontWeight: 700,
              fontSize: 24,
              lineHeight: 1,
              letterSpacing: '-0.055em',
            }}
          >
            Fumadocs
          </span>
        </div>
      </div>
      <Perforation />
      <span
        style={{
          ...readout,
          marginTop: 10,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        fumadocs.dev{url}
      </span>
    </div>
  );
}

/** larger than the sheet, so its top and right edges crop it */
const moon = { cx: 506, cy: 74.5, r: 160 };
const orbit = { rx: 226, ry: 64, angle: -12 };
/** the light edition's object white, `--body` of the landing */
const body = '#f1f0ec';
const strip = { top: 80, frame: 48, rule: 168 };

/** a point of the orbit at `t` radians, where 0 to π is its near half, in front of the moon */
function orbitAt(t: number) {
  const a = (orbit.angle * Math.PI) / 180;
  const x = orbit.rx * Math.cos(t);
  const y = orbit.ry * Math.sin(t);
  return {
    x: moon.cx + x * Math.cos(a) - y * Math.sin(a),
    y: moon.cy + x * Math.sin(a) + y * Math.cos(a),
  };
}

function orbitHalf(t: number) {
  const from = orbitAt(t);
  const to = orbitAt(t + Math.PI);
  return `M${from.x} ${from.y}A${orbit.rx} ${orbit.ry} ${orbit.angle} 0 1 ${to.x} ${to.y}`;
}

function circle(cx: number, cy: number, r: number) {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}

/**
 * The moon covers the top sixth of the x-height of "cs": shallower than their strokes, so no piece
 * of a letter is cut loose, and clear of the "o" before them. It is drawn for its size, never the
 * emblem scaled up.
 */
export function banner() {
  // Geist's "Fumadocs" at 700 and -0.055em is 4.5468em of ink, starting 0.074em in, with a cap
  // height of 0.71em: fitted between the margins, its baseline on the bottom margin
  const em = (sheet.width - 2 * margin.x) / 4.5468;
  const baseline = sheet.height - margin.y + 4;
  const { cx, cy, r } = moon;
  // the crescent's cut, moved toward the light's source
  const cut = { cx: cx - 0.3 * r * Math.SQRT1_2, cy: cy - 0.3 * r * Math.SQRT1_2 };
  // broken above the word
  const ticks = { long: '', short: '' };
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 2 * Math.PI;
    const long = i % 5 === 0;
    const from = r + 6;
    const to = r + (long ? 13 : 9);
    if (cy + (to + 4) * Math.sin(a) > baseline - 0.76 * em) continue;
    ticks[long ? 'long' : 'short'] +=
      `M${cx + from * Math.cos(a)} ${cy + from * Math.sin(a)}L${cx + to * Math.cos(a)} ${cy + to * Math.sin(a)}`;
  }
  const near = orbitAt(0.85 * Math.PI);
  const front = orbitAt(0.5 * Math.PI);
  const far = orbitAt(1.12 * Math.PI);
  const frame = { x: margin.x, y: strip.top + 12, size: strip.frame };
  const planet = { x: frame.x + frame.size / 2, y: frame.y + frame.size / 2 };
  const { title } = copy.hero;
  const at = headingBreak(title);
  const corner = 8;
  const { x: fx, y: fy, size } = frame;

  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundColor: paper,
        color: ink,
      }}
    >
      <svg
        width={sheet.width}
        height={sheet.height}
        viewBox={`0 0 ${sheet.width} ${sheet.height}`}
        style={{ position: 'absolute', inset: 0 }}
      >
        <defs>
          <clipPath id="body">
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
          <clipPath id="lit">
            <path
              d={`M0 0H${sheet.width}V${sheet.height}H0Z${circle(cut.cx, cut.cy, r)}`}
              clipRule="evenodd"
            />
          </clipPath>
          <clipPath id="emblem">
            <circle cx={near.x} cy={near.y} r={9} />
          </clipPath>
          <clipPath id="planet">
            <rect x={planet.x - 12} y={planet.y} width={24} height={12} />
          </clipPath>
        </defs>
        <text
          x={margin.x - 0.074 * em}
          y={baseline}
          fill={signal}
          fontFamily="Geist"
          fontWeight={700}
          fontSize={em}
          letterSpacing={-0.055 * em}
        >
          Fumadocs
        </text>
        <g fill="none" stroke={ink} strokeWidth={1.5}>
          <path d={ticks.short} opacity={0.45} />
          <path d={ticks.long} />
          <path d={orbitHalf(Math.PI)} opacity={0.45} />
          <path
            d={`M${fx} ${fy + corner}V${fy}H${fx + corner}M${fx + size - corner} ${fy}H${fx + size}V${fy + corner}M${fx + size} ${fy + size - corner}V${fy + size}H${fx + size - corner}M${fx + corner} ${fy + size}H${fx}V${fy + size - corner}`}
            opacity={0.45}
          />
          <path
            d={`M${margin.x} ${strip.top}H${margin.x + strip.rule}`}
            strokeDasharray="6 5"
            opacity={0.45}
          />
        </g>
        <g opacity={0.45}>
          <circle cx={far.x} cy={far.y} r={6} fill={paper} stroke={ink} strokeWidth={1.5} />
          <circle cx={far.x} cy={far.y} r={2.5} fill={ink} />
        </g>
        <path d={`M${planet.x - 20} ${planet.y}H${planet.x + 20}`} stroke={ink} strokeWidth={1.5} />
        <circle cx={planet.x} cy={planet.y} r={11} fill={ink} clipPath="url(#planet)" />
        <circle cx={planet.x} cy={planet.y} r={11} fill="none" stroke={ink} strokeWidth={3} />
        <path
          d={`M${margin.x + strip.rule + 8} ${strip.top - 5}l4 5l-4 5m3 -10l4 5l-4 5m3 -10l4 5l-4 5`}
          fill="none"
          stroke={ink}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={cx} cy={cy} r={r + 4} fill={paper} />
        <circle cx={cx} cy={cy} r={r} fill={body} />
        <path d={circle(cx, cy, r)} fill={signal} clipPath="url(#lit)" />
        <g fill="none" stroke={ink} strokeWidth={1.5}>
          <path d={circle(cut.cx, cut.cy, r)} opacity={0.45} />
          <circle cx={cx} cy={cy} r={r} />
        </g>
        {/* the near half's margin, in the colour of what it crosses */}
        <g fill="none" strokeWidth={6}>
          <path d={orbitHalf(0)} stroke={paper} />
          <g clipPath="url(#body)">
            <path d={orbitHalf(0)} stroke={body} />
            <path d={orbitHalf(0)} stroke={signal} clipPath="url(#lit)" />
          </g>
        </g>
        <path d={orbitHalf(0)} fill="none" stroke={ink} strokeWidth={1.5} />
        <circle cx={front.x} cy={front.y} r={7} fill={body} stroke={ink} strokeWidth={1.5} />
        <circle cx={front.x} cy={front.y} r={3} fill={ink} />
        <circle cx={near.x} cy={near.y} r={15} fill={paper} stroke={ink} strokeWidth={1.5} />
        <circle cx={near.x - 4} cy={near.y - 4} r={9} fill={ink} clipPath="url(#emblem)" />
        <circle cx={near.x} cy={near.y} r={9} fill="none" stroke={ink} strokeWidth={3} />
      </svg>
      <p
        style={{
          display: 'flex',
          flexDirection: 'column',
          position: 'absolute',
          left: margin.x,
          top: margin.y,
          margin: 0,
          fontFamily: didone.name,
          fontWeight: 600,
          fontSize: 18,
          lineHeight: 1.04,
          letterSpacing: '-0.012em',
        }}
      >
        <span>{title.slice(0, at)}</span>
        <span style={{ fontStyle: 'italic' }}>{title.slice(at + 1)}</span>
      </p>
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          left: fx + size + 12,
          top: fy,
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontFamily: 'Geist', fontWeight: 600, fontSize: 24, lineHeight: 1 }}>
            {frameworks.length}
          </span>
          <span style={{ ...readout, fontSize: 9, lineHeight: '12px', marginTop: 4 }}>
            frameworks
          </span>
        </div>
        <span
          style={{
            ...readout,
            fontSize: 9,
            lineHeight: '11px',
            display: 'flex',
            flexDirection: 'column',
            opacity: 0.6,
          }}
        >
          {frameworks.map((framework) => (
            <span key={framework.name}>{framework.name}</span>
          ))}
        </span>
      </div>
      <span
        style={{
          ...readout,
          display: 'flex',
          flexDirection: 'column',
          position: 'absolute',
          left: margin.x,
          top: fy + size + 10,
        }}
      >
        <span>{command}</span>
        <span>fumadocs.dev</span>
      </span>
    </div>
  );
}
