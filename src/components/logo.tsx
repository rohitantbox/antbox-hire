/* eslint-disable @next/next/no-img-element -- tiny static brand assets; next/image adds nothing here */

/** The AntBox "a" mark (with the purple antenna). */
export function LogoMark({ size = 22 }: { size?: number }) {
  return <img src="/brand/mark-64.png" alt="" width={size} height={size} className="logo-adaptive shrink-0" style={{ width: size, height: size }} />;
}

/** The full "antbox" wordmark. Height drives the size. */
export function Wordmark({ height = 18, className }: { height?: number; className?: string }) {
  return (
    <img
      src="/brand/antbox-wordmark.png"
      alt="AntBox"
      height={height}
      width={Math.round((height * 326) / 74)}
      className={`logo-adaptive shrink-0 ${className ?? ""}`}
      style={{ height, width: "auto" }}
    />
  );
}
