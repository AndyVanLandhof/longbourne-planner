"""Run from repo root with blender -b -t 4 --python-exit-code 1 -P scripts/bake-library.py."""
import gzip
import os
import subprocess
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

# Keep Three coordinates throughout, including +Y up. Each probe has six
# cosine-weighted receivers. Pack them in the order +X +Y +Z -X -Y -Z.
nx, ny, nz = 48, 24, 42
width, height = nx * ny, nz * 6
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.getenv('SAMPLES', '128'))
scene.cycles.diffuse_bounces = 4
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.world = bpy.data.worlds.new('Daylight')
scene.world.use_nodes = True
bg = scene.world.node_tree.nodes['Background']
bg.inputs[0].default_value = (.74, .86, 1, 1)
bg.inputs[1].default_value = 2.4


def mesh(name, xyz, sides, rgb):
    data = bpy.data.meshes.new(name)
    xyz = np.ascontiguousarray(xyz, np.float32).reshape(-1, 3)
    count = len(xyz)
    data.vertices.add(count)
    data.vertices.foreach_set('co', xyz.ravel())
    data.loops.add(count)
    data.loops.foreach_set('vertex_index', np.arange(count, dtype='i'))
    data.polygons.add(count // sides)
    data.polygons.foreach_set('loop_start', np.arange(0, count, sides, dtype='i'))
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    diffuse.inputs[0].default_value = (*rgb, 1)
    mat.node_tree.links.new(diffuse.outputs[0], nodes['Material Output'].inputs[0])
    data.materials.append(mat)
    return obj


raw = np.frombuffer(subprocess.check_output(['node', 'scripts/library-shell.mjs']), np.float32)
while len(raw):
    n = int(raw[0]) * 3 + 4
    mesh('Room', raw[4:n], 3, raw[1:4].clip(.02, .78))
    raw = raw[n:]


def light(kind, origin, direction, colour, energy):
    lamp = bpy.data.lights.new(kind, kind)
    lamp.energy = energy
    lamp.color = colour
    obj = bpy.data.objects.new(kind, lamp)
    obj.location = origin
    obj.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(obj)
    return lamp


light('SUN', (-47, 26, -37), (47, -26, 37), (1, .81, .59), 5).angle = .04
for x in [-.086, 1.462, 3.01, 4.558]:
    lamp = light('AREA', (x, 2.61, -3.86), (0, -1, .32), (1, .58, .24), 2.4)
    lamp.shape = 'RECTANGLE'
    lamp.size, lamp.size_y = .36, .06

# A tiny quad per texel. They must never intercept a secondary or shadow ray.
z, y, x = np.indices((nz, ny, nx))
centres = np.stack([x, y, z], axis=-1).reshape(-1, 3)
centres = [-3.2, 0, -10.3] + (centres + .5) * (np.array([8.2, 4, 7.2]) / [nx, ny, nz])
corners = np.array([[-1,-1], [1,-1], [1,1], [-1,1]])
faces = []
for sign in [1, -1]:
    for i in range(3):
        axes = np.eye(3)[[(i+1) % 3, (i+2) % 3]]
        axes[1] *= sign
        faces.append(centres[:, None, :] + .001 * (corners @ axes))
receiver = mesh('Probes', faces, 4, (1, 1, 1))
receiver.visible_diffuse = receiver.visible_shadow = False
v, u = np.indices((height, width))
uv = np.stack([u,v], axis=-1).reshape(-1, 1, 2)
uv = (uv + .5 + .49 * corners) / [width, height]
receiver.data.uv_layers.new().data.foreach_set('uv', uv.astype('f').ravel())
image = bpy.data.images.new('Irradiance', width, height, float_buffer=True)
nodes = receiver.active_material.node_tree.nodes
target = nodes.new('ShaderNodeTexImage')
target.image = image
nodes.active = target
receiver.select_set(True)
bpy.context.view_layer.objects.active = receiver
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0)
pixels = np.empty(width * height * 4, 'f')
image.pixels.foreach_get(pixels)
rgb = pixels.reshape(6, nz, ny, nx, 4)[..., :3]
print('Irradiance percentiles', np.percentile(rgb, [0, 5, 25, 50, 75, 95, 100]))
assert np.isfinite(rgb).all() and rgb.mean() > .01
# Short separable tent filter to suppress Monte Carlo noise.
for axis in (1, 2, 3):
    indices = np.arange(rgb.shape[axis])
    rgb = .6 * rgb + .2 * (rgb.take(indices-1, axis, mode='clip') + rgb.take(indices+1, axis, mode='clip'))
packed = np.rint(127.5 * np.sqrt(rgb.clip(0, 4))).astype('u1')
Path('photo/library-light.bin').write_bytes(gzip.compress(packed.tobytes(), mtime=0))
