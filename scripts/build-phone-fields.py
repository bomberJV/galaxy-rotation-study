"""Bake the four Earth-view point fields for mobile previews that disable scripts.

Use the same seeded sampler, source maps and sky orientation as the live volume.
Run from any directory with Python, NumPy, SciPy, Pillow and Node 22 installed.
"""
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from phone_volume import bake_volume, write_geometry, bake_sky

ROOT = Path(__file__).resolve().parents[1]
SIZE = 768
SAMPLER = """
import {sampleVolume, PHONE_OPTICS, sampleSky} from './src/sparc-spiral.js';
import {VOLUME_DATA} from './src/sparc-volume-data.js';
const chunks=[];for await (const chunk of process.stdin)chunks.push(chunk);
const rgba=Buffer.concat(chunks), id=process.argv[1], size=Math.sqrt(rgba.length/4);
const groups=sampleVolume(rgba,size,VOLUME_DATA[id]);
const header=Buffer.from(JSON.stringify({geometry:VOLUME_DATA[id],optics:PHONE_OPTICS,sky:sampleSky(),lengths:groups.map(g=>g.length)})+'\\n');
process.stdout.write(header);
for(const group of groups)process.stdout.write(Buffer.from(group.buffer));
"""
PALETTE = np.array([[87,137,196],[155,202,241],[225,237,255],[247,228,201],
                    [236,181,126],[116,197,210]]) / 255


def sample(tile, galaxy):
    packet = subprocess.run(["node", "--input-type=module", "-e", SAMPLER, galaxy],
                            input=tile.tobytes(), cwd=ROOT, check=True, capture_output=True)
    header, data = packet.stdout.split(b"\n", 1)
    info = json.loads(header)
    geometry = info["geometry"]
    groups = np.split(np.frombuffer(data, dtype=np.float32), np.cumsum(info["lengths"])[:-1])
    return groups, geometry, info["optics"], info["sky"]


def project(group, phase, tilt, roll, travel):
    x, y, z, point_size = group.reshape(-1, 4).T
    across = x*np.cos(phase) - y*np.sin(phase)
    along = x*np.sin(phase) + y*np.cos(phase)
    minor = along*np.cos(tilt) - z*np.sin(tilt)
    depth = along*np.sin(tilt) + z*np.cos(tilt)
    perspective = 1/(1-depth*.19*travel)
    return (np.cos(roll)*across - np.sin(roll)*minor,
            np.sin(roll)*across + np.cos(roll)*minor, perspective, point_size)


def framed_unit(projected):
    # A sparse outlier in the modeled depth should not set the image scale.
    radii = np.concatenate([np.maximum(abs(x), abs(y))*k for x, y, k, _ in projected])
    extent = np.quantile(radii, .997)
    return min(.52, .46 / extent) if extent > 0 else .52


def render(groups, geometry, optics, size=SIZE, phase=0, preset=None):
    inc, pa = np.radians([geometry["inclination"], geometry["pa"]])
    travel = (1-np.cos(phase))/2
    tilt = inc + (np.radians(30)-inc)*travel
    roll = np.arctan2(-np.cos(pa), -np.sin(pa)) - .24*travel
    if preset is not None:
        tilt = np.radians(preset)
        roll, travel = -.2, 1
    light = np.zeros((size, size, 3), dtype=np.float32)
    reference_unit = size * .52
    unit = reference_unit
    projected = [project(group, phase, tilt, roll, travel) for group in groups]
    if preset is not None:
        unit = size * framed_unit(projected)
    for index, (x, y, perspective, point_size) in enumerate(projected):
        sx = size/2 + unit*x*perspective
        sy = size/2 + unit*y*perspective
        ix, iy = np.floor(sx).astype(int), np.floor(sy).astype(int)
        dx, dy = sx-ix, sy-iy
        tier, color = divmod(index, len(PALETTE))
        scale = optics['pointSizeScale'] if tier == 1 else 1
        diameter = np.maximum(optics['pointFloor'], point_size * unit * scale) * perspective
        intensity = diameter**2 * [optics['diffuseOpacity'], optics['pointOpacity'], 3.3][tier]
        layer = np.zeros((size,size), dtype=np.float32)
        for ox, wx in [(0,1-dx),(1,dx)]:
            for oy, wy in [(0,1-dy),(1,dy)]:
                xx, yy = ix+ox, iy+oy
                use = (xx>=0)&(xx<size)&(yy>=0)&(yy<size)
                np.add.at(layer, (yy[use],xx[use]), (intensity*wx*wy)[use])
        radiance = gaussian_filter(layer, [.94,.40,1.35][tier]*size/SIZE)
        light += radiance[:,:,None]*PALETTE[color]
    # Keep fine light samples legible when a still camera pulls back.
    exposure = .95 * (reference_unit / unit)
    color = 1-np.exp(-light*exposure)
    alpha = color.max(axis=2)
    rgba = np.dstack((color/np.maximum(alpha[:,:,None],1e-8), alpha))
    return Image.fromarray((np.clip(rgba,0,1)*255).astype('uint8'))


def main():
    atlas = Image.open(ROOT/'assets/sparc-light-maps.webp').convert('RGBA')
    phone = Image.new('RGBA', (4*SIZE,SIZE))
    angles = Image.new('RGBA', (4*SIZE,2*SIZE))
    volumes = {}
    for index, galaxy in enumerate(['NGC3198','NGC2403','IC2574','DDO154']):
        side = atlas.height
        tile = atlas.crop((index*side,0,(index+1)*side,side))
        groups, geometry, optics, sky = sample(tile, galaxy)
        if index == 0:
            bake_sky(sky, ROOT/'assets')
        phone.paste(render(groups, geometry, optics), (index*SIZE, 0))
        for row, tilt in enumerate([0,90]):
            angles.paste(render(groups, geometry, optics, preset=tilt), (index*SIZE,row*SIZE))
        volume = bake_volume(groups, galaxy, ROOT/'assets', optics, geometry['inclination'])
        volume['frame'] = {name:round(100 * framed_unit([project(g, 0, np.radians(tilt), -.2, 1)
                                            for g in groups]), 2) for name, tilt in [('face', 0), ('edge', 90)]}
        volumes[galaxy] = volume
    write_geometry(ROOT, volumes)
    subprocess.run(['node', 'scripts/build-phone-css.mjs'], cwd=ROOT, check=True)
    phone.save(ROOT/'assets/sparc-phone-fields.webp', quality=88, method=6)
    angles.save(ROOT/'assets/sparc-phone-angles.webp', quality=85, method=6)


if __name__ == '__main__':
    main()

