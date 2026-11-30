// Both markers use the same schematic orbit at the selected measured radius.
export const DISK = Object.freeze({cx:450, cy:302, rx:337, ry:174, tilt:-16});
export const START_ANGLE = -Math.PI * 0.16;

export function tracerPosition(laps) {
  const a = START_ANGLE + laps * 2 * Math.PI;
  return {x:DISK.cx + DISK.rx*Math.cos(a), y:DISK.cy + DISK.ry*Math.sin(a)};
}

export function galaxyScene(point) {
  const laps = point.observed > 0 ? point.baryonic / point.observed : 0;
  let seed = 3801;
  const random = () => {seed = (Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const stars = Array.from({length:160}, () => {
    const x=(random()*900).toFixed(1), y=(random()*580).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="${(.35+random()**3*1.15).toFixed(2)}" opacity="${(.15+random()*.5).toFixed(2)}"/>`;
  }).join('');
  const ring = (kind, turns) => {
    const p = tracerPosition(turns);
    const marker = kind==='observed' ? '<circle r="5.5" fill="#e5f5ad" stroke="#1c281c" stroke-width="2"/>' : '<path d="M0 -10L10 0 0 10 -10 0Z" fill="none" stroke="#ffbb86" stroke-width="2.8"/>';
    return `<g class="space-${kind}"><g transform="translate(450 302) scale(337 174) rotate(${START_ANGLE*180/Math.PI})"><circle data-trail="${kind}" r="1" pathLength="1" stroke-dasharray="${Math.min(1,turns)} 1" vector-effect="non-scaling-stroke" fill="none"/></g><g data-tracer="${kind}" transform="translate(${p.x} ${p.y})">${marker}</g></g>`;
  };
  const start=tracerPosition(0);
  return `<svg class="galaxy-scene orbit-view" xmlns="http://www.w3.org/2000/svg" viewBox="0 65 900 470" role="img" aria-label="Illustrative speed comparison on a shared orbit">
    <g fill="#d2e2ff">${stars}</g>
    <g transform="rotate(-16 450 302)">
      <ellipse cx="450" cy="302" rx="337" ry="174" class="shared-track"/>
      <circle cx="${start.x}" cy="${start.y}" r="14" class="starting-line"/>
      ${ring('observed',1)}${ring('baryonic',laps)}
    </g></svg>`;
}

