const CODE128_PATTERNS = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112",
] as const;

export function code128Modules(value: string) {
  const codes = [...value].map((character) => character.charCodeAt(0) - 32);
  if (!value || codes.some((code) => code < 0 || code > 94)) throw new Error("관리번호를 바코드로 표시할 수 없습니다.");
  let checksum = 104;
  codes.forEach((code, index) => { checksum += code * (index + 1); });
  return [104, ...codes, checksum % 103, 106].map((code) => CODE128_PATTERNS[code]);
}

export default function Barcode({ value }: { value: string }) {
  const moduleWidth = 2;
  const quiet = 10 * moduleWidth;
  const patterns = code128Modules(value);
  const bars: { x: number; width: number }[] = [];
  let x = quiet;
  for (const pattern of patterns) {
    [...pattern].forEach((digit, index) => {
      const width = Number(digit) * moduleWidth;
      if (index % 2 === 0) bars.push({ x, width });
      x += width;
    });
  }
  const totalWidth = x + quiet;
  return (
    <figure className="text-center" aria-label={`관리번호 바코드 ${value}`}>
      <svg role="img" aria-label={`Code 128 바코드 ${value}`} viewBox={`0 0 ${totalWidth} 72`} className="mx-auto h-[72px] max-w-full bg-white text-black">
        <rect width={totalWidth} height="72" fill="white" />
        {bars.map((bar, index) => <rect key={`${bar.x}-${index}`} x={bar.x} y="0" width={bar.width} height="56" fill="currentColor" />)}
      </svg>
      <figcaption className="mt-1 font-mono text-xs tracking-wider text-black">{value}</figcaption>
    </figure>
  );
}
