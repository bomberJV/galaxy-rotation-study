"""Represent light as three orthogonal sets of thin slices and screen-facing stars."""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

DENSITY = 512
PAGE_WIDTH = 4096
REFERENCE_UNIT = 220
# Each axis carries the entire diffuse field. At most one copy of its light
# reaches the screen because the squared direction cosines sum to one.
STACKS = {'xy': (0, 1, 2, 9), 'xz': (0, 2, 1, 23), 'yz': (1, 2, 0, 19)}


def optical_tile(xy, sizes, ink, palette, optics, thickness):
    xy = xy * DENSITY
    pad = int(np.ceil(3 * thickness + 5))
    corner = np.floor(xy.min(axis=0)).astype(int) - pad
    width, height = np.ceil(xy.max(axis=0)).astype(int) + pad - corner + 1
    diffuse = np.zeros((height, width, 3), dtype=np.float32)
    compact = np.zeros_like(diffuse)
    xy -= corner
    is_compact = ink >= len(palette)
    diameters = sizes * np.where(is_compact, optics['pointSizeScale'], 1)
    half = np.maximum(diameters, optics['pointFloor'] / REFERENCE_UNIT) * DENSITY / 2
    start = np.floor(xy - half[:, None]).astype(int)
    colors = palette[ink % len(palette)] * np.where(
        ink < len(palette), optics['diffuseOpacity'], optics['pointOpacity']
    )[:, None]
    # Integrate each square sample over the texels it actually covers.
    steps = int(np.ceil(2 * half.max())) + 1
    for dx in range(steps):
        x = start[:, 0] + dx
        wx = np.clip(np.minimum(x+1, xy[:,0]+half) - np.maximum(x, xy[:,0]-half), 0, 1)
        for dy in range(steps):
            y = start[:, 1] + dy
            wy = np.clip(np.minimum(y+1, xy[:,1]+half) - np.maximum(y, xy[:,1]-half), 0, 1)
            contribution = colors * (wx*wy)[:,None]
            np.add.at(diffuse, (y[~is_compact], x[~is_compact]), contribution[~is_compact])
            np.add.at(compact, (y[is_compact], x[is_compact]), contribution[is_compact])
    # Only spread unresolved disk light across the modeled depth interval.
    # The compact knots retain the sharp footprint of the survey samples.
    if thickness > 0:
        diffuse = gaussian_filter(diffuse, (thickness,0,0), truncate=3)
    light = diffuse + compact
    # Recover subpixel radiance lost when the phone filters the baked texels.
    color = np.minimum(light * 1.11, 1)
    alpha = color.max(axis=2)
    tile = Image.fromarray(np.rint(np.dstack((color / np.maximum(alpha[:,:,None], 1e-8), alpha)) * 255).astype('uint8'))
    box = tile.getchannel('A').getbbox()
    if box:
        corner += box[:2]
        tile = tile.crop(box)
    return tile, int(corner[0]), int(corner[1])


def depth_bins(values, count):
    # Lloyd iterations keep the populated disk sharp while representing the
    # sparse wings on both sides. Empty bins are unnecessary geometry.
    centers = np.quantile(values, np.linspace(.002, .998, count))
    for _ in range(18):
        indices = np.searchsorted((centers[1:]+centers[:-1])/2, values)
        sizes = np.bincount(indices, minlength=count)
        centers = np.divide(np.bincount(indices, weights=values, minlength=count),
                            sizes, out=centers.copy(), where=sizes>0)
    return np.searchsorted((centers[1:]+centers[:-1])/2, values)


def pack(tiles, name, assets):
    # A page is uploaded to the compositor once. Keep each dimension within
    # 4096 texels and keep interpolation outside a tile transparent.
    pages, layout = [], {axis: [] for axis in STACKS}
    for axis, depth, left, top, tile in sorted(tiles, key=lambda item: -item[-1].height):
        best = None
        for page, placements in enumerate(pages):
            for x in {1, *(px + prior.width + 2 for prior,px,_ in placements)}:
                if x+tile.width+1 > PAGE_WIDTH:
                    continue
                y = max((py+prior.height+2 for prior,px,py in placements
                         if x<px+prior.width+2 and px<x+tile.width+2), default=1)
                if y+tile.height+1 <= PAGE_WIDTH:
                    candidate = (y, page, x)
                    best = min(best, candidate) if best else candidate
        if best is None:
            if max(tile.size)+2 > PAGE_WIDTH:
                raise ValueError(f'{name} has an optical tile wider than its page')
            best = (1, len(pages), 1)
            pages.append([])
        y,page,x = best
        pages[page].append((tile,x,y))
        layout[axis].append([depth,left,top,page,x,y,tile.width,tile.height])
    sizes = []
    for page, placements in enumerate(pages):
        size = (max(x+tile.width+1 for tile,x,y in placements),
                max(y+tile.height+1 for tile,x,y in placements))
        sheet = Image.new('RGBA', size)
        for tile,x,y in placements:
            sheet.paste(tile,(x,y))
        suffix = '' if page==0 else '-'+str(page+1)
        sheet.save(assets/f'sparc-phone-volume-{name}{suffix}.webp',quality=91,method=3)
        sizes.append(size)
    return sizes,layout


def bake_sky(stars, assets):
    # This fixed layer sits behind the galaxy, just like the live canvas sky.
    side = 1024
    sky = np.zeros((side,side,4), dtype=np.uint8)
    for x, y, size in stars:
        x, y = x*side, y*side
        span = size*side/410
        for py in range(int(y),min(side,int(y+span)+1)):
            for px in range(int(x),min(side,int(x+span)+1)):
                area = max(0, min(px+1,x+span)-max(px,x))*max(0,min(py+1,y+span)-max(py,y))
                sky[py,px] = [150,170,192,round(255*.52*area)]
    Image.fromarray(sky).save(assets/'sparc-phone-sky.webp', lossless=True)


def slice_coordinates(points, axes, normal, depth, inclination):
    """Move samples onto the slice along the observed line of sight when possible."""
    uv = points[:, axes].copy()
    offset = points[:, normal] - depth
    angle = np.radians(inclination)
    slope = np.tan(angle)
    # Observed minor-axis position is y*cos(i) - z*sin(i). Preserve it in
    # both sheets that contribute from Earth. A yz sheet is edge-on there.
    if normal == 2 and abs(np.cos(angle)) > .1:
        uv[:,1] -= offset * slope
    elif normal == 1 and abs(np.sin(angle)) > .1:
        uv[:,1] -= offset / slope
    return uv


def bake_volume(groups, name, assets, optics, inclination):
    points = np.concatenate([group.reshape(-1,4) for group in groups])
    ink = np.repeat(np.arange(len(groups)),[len(group)//4 for group in groups])
    palette = np.array([[int(color[i:i+2],16)/255 for i in (1,3,5)] for color in optics['palette']])
    tones = len(palette)
    # Keep flares as individual screen-facing marks with a stable diameter.
    stars = ink >= 2*tones
    emitters = []
    for (x,y,z,size), group in zip(points[stars], ink[stars]):
        emitters.append([*(round(float(v)*DENSITY,3) for v in (x,y,z,size)), int(group)])
    field, field_ink = points[~stars], ink[~stars]
    tiles = []
    for axis,(u,v,normal,count) in STACKS.items():
        values = field[:,normal]
        bins = depth_bins(values,count)
        for index in np.unique(bins):
            take = bins==index
            selected = field[take]
            depth = round(float(values[take].mean())*DENSITY,3)
            uv = slice_coordinates(selected, [u,v], normal, depth/DENSITY, inclination)
            thickness = 0 if normal==2 else min(.035,float(values[take].std())) * DENSITY
            if normal == 1:
                thickness /= max(1, np.tan(np.radians(inclination)))
            tile,left,top = optical_tile(uv,selected[:,3],field_ink[take],palette,optics,thickness)
            tiles.append((axis,depth,left,top,tile))
    sizes,planes = pack(tiles,name,assets)
    return {'pages':sizes,'planes':planes,'stars':emitters,'samples':len(points),'fieldSamples':len(field)}


def write_geometry(root, volumes):
    path = Path(root) / 'src/sparc-phone-layers.js'
    data = json.dumps(volumes,separators=(',',':'))
    path.write_text('// Generated from the seeded survey sample by scripts/build-phone-fields.py.\n'
                    f'export const PHONE_TEXELS_PER_UNIT = {DENSITY};\n'
                    f'export const PHONE_LAYERS = {data};\n',encoding='utf-8',newline='\n')
