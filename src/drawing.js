const svgNamespace = 'http://www.w3.org/2000/svg';

export function projectMeshes(meshes) {
  const faces = [], contacts = [];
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
    if (mesh.position[1] - height <= .001) contacts.push(projected.slice(0,4).map(([x,y]) => [x,y]));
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
  return { contacts, faces: faces.sort((a,b) => a.depth-b.depth), viewBox: [left-margin, top-margin, right-left+2*margin, bottom-top+2*margin] };
}

let nextDrawing = 0;
function element(name, attributes) {
  const node = document.createElementNS(svgNamespace, name);
  for (const [key,value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function tone(color, multiplier) {
  const channels = color.slice(1).match(/../g).map(byte => Math.min(255, Math.round(parseInt(byte,16) * multiplier)));
  return 'rgb(' + channels.join(',') + ')';
}

export function drawing(meshes) {
  const { faces, contacts, viewBox } = projectMeshes(meshes);
  const svg = element('svg', {viewBox:viewBox.join(' '), 'aria-hidden':'true'});
  const defs = element('defs', {});
  svg.append(defs);
  const prefix = 'ink-' + (++nextDrawing) + '-';
  const extent = Math.max(viewBox[2],viewBox[3]);
  const shadow = element('filter', {id: prefix+'soft', x:'-40%', y:'-70%', width:'180%', height:'240%'});
  shadow.append(element('feGaussianBlur', {stdDeviation:extent*.015}));
  defs.append(shadow);
  for (const points of contacts) {
    svg.append(element('polygon', {points: points.map(([x,y]) => [x+extent*.018,y+extent*.019].join(',')).join(' '),
      fill:'#3c362b', opacity:'.5', filter:'url(#'+prefix+'soft)'}));
  }
  const colors = new Map();
  for (const face of faces) {
    const key = face.color + face.shade;
    if (!colors.has(key)) {
      const id = prefix + colors.size;
      const gradient = element('linearGradient', {id, x1:'0%',y1:'0%',x2:'70%',y2:'100%'});
      gradient.append(element('stop', {offset:0, 'stop-color':tone(face.color,face.shade*1.09)}),
        element('stop', {offset:1, 'stop-color':tone(face.color,face.shade*.9)}));
      defs.append(gradient);
      colors.set(key,id);
    }
    const points = face.points.map(point => point.join(',')).join(' ');
    svg.append(element('polygon', {points, fill:'url(#'+colors.get(key)+')',
      stroke:tone(face.color,face.shade*1.18), 'stroke-width':extent*.0018, 'stroke-linejoin':'round'}));
  }
  return svg;
}
