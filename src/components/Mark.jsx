/** Draws one mark of the board as SVG. */
export function Mark({ mark, ...rest }) {
  const line = { fill: 'none', stroke: mark.color, strokeWidth: mark.size, strokeLinecap: 'round', strokeLinejoin: 'round' };
  const box = { x: Math.min(mark.x, mark.x + mark.w), y: Math.min(mark.y, mark.y + mark.h), width: Math.abs(mark.w), height: Math.abs(mark.h) };

  switch (mark.shape) {
    case 'pen':
      return <path {...line} {...rest} d={smooth(mark.points)} />;
    case 'line':
      return <line {...line} {...rest} x1={mark.x} y1={mark.y} x2={mark.x + mark.w} y2={mark.y + mark.h} />;
    case 'rect':
      return <rect {...line} {...rest} {...box} />;
    case 'ellipse':
      return (
        <ellipse {...line} {...rest} cx={mark.x + mark.w / 2} cy={mark.y + mark.h / 2} rx={box.width / 2} ry={box.height / 2} />
      );
    case 'text':
      return (
        <text {...rest} x={mark.x} y={mark.y} fill={mark.color} fontSize={mark.size} dominantBaseline="hanging">
          {mark.text}
        </text>
      );
    default:
      return <image {...rest} {...box} href={mark.src} preserveAspectRatio="none" />;
  }
}

/** Curves through the middles between points, so a fast line has no corners. */
function smooth(points) {
  const [x, y] = points;
  if (points.length < 6) return `M${x} ${y}L${points.at(-2)} ${points.at(-1)}`;
  let path = `M${x} ${y}`;
  for (let i = 2; i < points.length - 2; i += 2)
    path += `Q${points[i]} ${points[i + 1]} ${(points[i] + points[i + 2]) / 2} ${(points[i + 1] + points[i + 3]) / 2}`;
  return `${path}L${points.at(-2)} ${points.at(-1)}`;
}
