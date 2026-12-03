// Look squarely at each side of the raised detail. Verify its rising outline is visible
// in one elevation at street-shelf scale. All input geometry has already passed the format check.
function elevation(part, alongX) {
  const [x, y, z] = part.position;
  const [w, h, d] = part.size;
  const sideways = (part.rotation_y ?? 0) % 180 !== 0;
  const width = sideways ? d : w;
  const depth = sideways ? w : d;
  const side = alongX ? x : z;
  return {
    side, back: alongX ? z : x, bottom: y, top: y + h, h,
    width: alongX ? width : depth, depth: alongX ? depth : width,
    isGable: part.shape === 'prism' && alongX !== sideways,
    isCrossSlope: part.shape === 'prism' && alongX === sideways, color: part.color,
  };
}

function frontAt(scene, side, height, direction) {
  let nearest = -Infinity, visible;
  for (const p of scene) {
    if (height <= p.bottom || height >= p.top) continue;
    const fraction = (p.top - height) / p.h;
    const width = p.width * (p.isGable ? fraction : 1);
    if (Math.abs(side - p.side) * 2 >= width) continue;
    const depth = p.depth * (p.isCrossSlope ? fraction : 1);
    const edge = direction * p.back + depth / 2;
    if (edge > nearest) { nearest = edge; visible = p; }
  }
  return visible;
}

function readable(scene, points, direction) {
  return points.every(([part, side, top]) => {
    const below = frontAt(scene, side, top - 1, direction);
    const above = frontAt(scene, side, top + 1, direction);
    return below === part && above?.color !== part.color;
  });
}

function innerCourse(lower, upper) {
  return upper.bottom === lower.top && upper.h >= 6 && upper.width >= 8 &&
    lower.width / 2 - upper.width / 2 - Math.abs(lower.side - upper.side) >= 4 &&
    Math.abs(upper.back - lower.back) <= (lower.depth + upper.depth) / 2 - 4;
}

function profiles(scene, minDepth) {
  const groups = [];
  for (const base of scene) {
    if (base.bottom < 30 || base.width < 24 || base.depth < minDepth) continue;
    if (base.isGable && base.h >= 12) {
      const points = [-0.36, -0.18, 0.18, 0.36].map(offset =>
        [base, base.side + offset * base.width, base.top - 2 * Math.abs(offset) * base.h]);
      groups.push({base, points});
    }
    if (base.isGable || base.isCrossSlope || base.h < 6) continue;
    const boxes = scene.filter(p => !p.isGable && !p.isCrossSlope && p.depth >= minDepth);
    for (const middle of boxes.filter(p => innerCourse(base, p))) {
      for (const cap of boxes.filter(p => innerCourse(middle, p))) {
        const points = [];
        for (const [lower, upper] of [[base, middle], [middle, cap]]) {
          for (const sign of [-1, 1]) {
            const shoulder = (lower.side + sign * lower.width/2 + upper.side + sign * upper.width/2)/2;
            points.push([lower, shoulder, lower.top]);
          }
        }
        points.push([cap, cap.side, cap.top]);
        groups.push({base, points});
      }
    }
  }
  return groups;
}

function isHandle(handle, head) {
  return !handle.isGable && !handle.isCrossSlope && handle.top === head.bottom &&
    handle.width >= 4 && handle.width <= 16 && handle.depth >= 4 && handle.depth <= 16 &&
    handle.h >= 24 && handle.h >= 2 * Math.max(handle.width, handle.depth) &&
    Math.abs(handle.side - head.side) <= head.width / 4 &&
    Math.abs(handle.back - head.back) < (handle.depth + head.depth) / 2 &&
    head.width >= handle.width * 1.6;
}

export function hasShowcaseProfile(parts, kind) {
  for (const alongX of [true, false]) {
    const scene = parts.map(part => elevation(part, alongX));
    for (const {base, points} of profiles(scene, kind === 'print' ? 4 : 8)) {
      for (const direction of [1, -1]) {
        if (!readable(scene, points, direction)) continue;
        if (kind !== 'tools') return true;
        const handles = scene.filter(handle => isHandle(handle, base) &&
          frontAt(scene, handle.side, (handle.top + handle.bottom)/2, direction) === handle);
        for (const first of handles) {
          const other = scene.some(head => !head.isGable && !head.isCrossSlope &&
            head.width >= 22 && head.h >= 8 && head.depth >= 6 &&
            Math.abs(head.side - base.side) >= (base.width + head.width)/2 + 6 &&
            frontAt(scene, head.side, (head.top + head.bottom)/2, direction) === head &&
            scene.some(handle => handle !== first && isHandle(handle, head) &&
              frontAt(scene, handle.side, (handle.top + handle.bottom)/2, direction) === handle));
          if (other) return true;
        }
      }
    }
  }
  return false;
}
