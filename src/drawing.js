const svgNamespace = 'http://www.w3.org/2000/svg';

export function projectMeshes(meshes) {
  const faces = [];
  for (const mesh of meshes) {
    const [width, height, depth] = mesh.size.map(value => value / 2);
    const box = mesh.shape === 'box';
    const base = [[-width, -height, depth], [width, -height, depth], [width, -height, -depth], [-width, -height, -depth]];
    const vertices = base.concat(box ? base.map(([x, , z]) => [x, height, z]) : [[0, height, depth], [0, height, -depth]]);
    const projected = vertices.map(([x, y, z]) => {
      const east = mesh.position[0] + x * Math.cos(mesh.rotation) + z * Math.sin(mesh.rotation);
      const north = mesh.position[2] + z * Math.cos(mesh.rotation) - x * Math.sin(mesh.rotation);
      const up = mesh.position[1] + y;
      return [east * .83 - north * .56, -up * .90 + (east * .56 + north * .83) * .44, (east * .56 + north * .83) * .90 + up * .44];
    });
    const surfaces = box ? [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]] : [[0,1,4],[1,2,5,4],[2,3,5],[3,0,4,5]];
    for (const indices of surfaces) {
      const points = indices.map(index => projected[index]);
      const [first, second, third] = points;
      if ((second[0]-first[0])*(third[1]-first[1]) - (second[1]-first[1])*(third[0]-first[0]) >= 0) continue;
      const shade = indices[0] === 4 ? 1.12 : Math.abs(second[1]-first[1]) > Math.abs(second[0]-first[0]) * .4 ? .82 : 1;
      faces.push({ points: points.map(([x,y]) => [x,y]), depth: points.reduce((sum, point) => sum + point[2], 0) / points.length, color: mesh.color, shade });
    }
  }
  const points = faces.flatMap(face => face.points);
  const bounds = axis => points.reduce(([low, high], point) => [Math.min(low, point[axis]), Math.max(high, point[axis])], [Infinity, -Infinity]);
  const [left, right] = bounds(0), [top, bottom] = bounds(1);
  const margin = Math.max(right-left, bottom-top) * .09;
  return { faces: faces.sort((a,b) => a.depth-b.depth), viewBox: [left-margin, top-margin, right-left+2*margin, bottom-top+2*margin] };
}

export function drawing(meshes) {
  const { faces, viewBox } = projectMeshes(meshes);
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('viewBox', viewBox.join(' '));
  svg.setAttribute('aria-hidden', 'true');
  for (const face of faces) {
    const polygon = document.createElementNS(svgNamespace, 'polygon');
    polygon.setAttribute('points', face.points.map(point => point.join(',')).join(' '));
    const channels = face.color.slice(1).match(/../g).map(value => Math.min(255, Math.round(parseInt(value, 16) * face.shade)));
    polygon.setAttribute('fill', `rgb(${channels.join(',')})`);
    svg.append(polygon);
  }
  return svg;
}
