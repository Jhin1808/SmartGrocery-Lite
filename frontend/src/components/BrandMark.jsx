export default function BrandMark({ size = 32 }) {
  return (
    <img src="/favicon.svg?v=3" alt="" width={size} height={size}
      style={{ flexShrink: 0, display: "inline-block", verticalAlign: "middle" }} />
  );
}
