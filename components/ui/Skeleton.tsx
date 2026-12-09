"use client";

interface Props {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  className?: string;
  style?: React.CSSProperties;
}

export function Skeleton({
  width = "100%",
  height = 16,
  borderRadius = 6,
  className,
  style,
}: Props) {
  const h = typeof height === "number" ? `${height}px` : height;
  const br =
    typeof borderRadius === "number" ? `${borderRadius}px` : borderRadius;
  return (
    <div
      className={["cg-skeleton", className].filter(Boolean).join(" ")}
      aria-hidden="true"
      data-skeleton
      style={{
        width,
        height: h,
        borderRadius: br,
        flexShrink: 0,
        ...style,
      }}
    />
  );
}
