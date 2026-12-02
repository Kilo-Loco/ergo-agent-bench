import bpy
import math
import os
import random
from mathutils import Vector

# Neon Courier — 10-second primitive-only previz
# Run:
#   Blender --background --python neon_courier_previz.py
# Optional contact-sheet stills:
#   PREVIZ_MODE=stills Blender --background --python neon_courier_previz.py

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
MODE = os.environ.get("PREVIZ_MODE", "video").lower()
FPS = 24
DURATION = 10
END_FRAME = FPS * DURATION
random.seed(12)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.materials, bpy.data.curves, bpy.data.meshes):
    # Keep the startup collection clean without removing anything newly made.
    pass

scene = bpy.context.scene
scene.name = "Neon Courier — Primitive Previz"
scene.frame_start = 1
scene.frame_end = END_FRAME
scene.render.fps = FPS

# ---------- Materials ----------
def material(name, color, metallic=0.0, roughness=0.5, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat

mat_asphalt = material("Wet midnight asphalt", (0.012, 0.018, 0.028), 0.35, 0.24)
mat_puddle = material("Reflective puddles", (0.018, 0.055, 0.085), 0.82, 0.12)
mat_wall = material("Blue-black alley walls", (0.025, 0.032, 0.052), 0.12, 0.72)
mat_wall_alt = material("Stained wall panels", (0.04, 0.032, 0.06), 0.08, 0.8)
mat_dark = material("Dark metal", (0.018, 0.023, 0.032), 0.8, 0.3)
mat_steel = material("Brushed steel", (0.28, 0.34, 0.4), 0.88, 0.25)
mat_black = material("Rubber and shadows", (0.006, 0.008, 0.012), 0.0, 0.72)
mat_cyan = material("Cyan neon", (0.01, 0.65, 1.0), 0.25, 0.25, (0.01, 0.7, 1.0), 7.0)
mat_pink = material("Hot pink neon", (1.0, 0.015, 0.32), 0.15, 0.25, (1.0, 0.01, 0.25), 8.0)
mat_orange_neon = material("Amber neon", (1.0, 0.26, 0.025), 0.15, 0.3, (1.0, 0.16, 0.015), 6.0)
mat_lime = material("Courier hi-vis", (0.48, 1.0, 0.035), 0.08, 0.4, (0.22, 0.65, 0.01), 0.55)
mat_orange = material("Courier bicycle", (1.0, 0.17, 0.025), 0.5, 0.3)
mat_skin = material("Courier skin", (0.52, 0.25, 0.13), 0.0, 0.62)
mat_helmet = material("Courier helmet", (0.02, 0.72, 0.95), 0.5, 0.24, (0.0, 0.2, 0.32), 0.45)
mat_visor = material("Helmet visor", (0.015, 0.06, 0.09), 0.75, 0.12)
mat_bag = material("Insulated courier bag", (0.95, 0.055, 0.34), 0.05, 0.5)
mat_drone = material("Drone graphite", (0.055, 0.065, 0.085), 0.85, 0.24)
mat_drone_glow = material("Drone warning lights", (1.0, 0.02, 0.04), 0.2, 0.25, (1.0, 0.0, 0.025), 10.0)
mat_rotor = material("Drone rotor", (0.18, 0.22, 0.27), 0.75, 0.3)
mat_white_light = material("Drone headlamp", (0.7, 0.9, 1.0), 0.1, 0.2, (0.65, 0.85, 1.0), 7.0)

# ---------- Primitive helpers ----------
def finish(obj, name, mat=None, parent=None, smooth=False):
    obj.name = name
    if mat is not None:
        obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    if smooth and getattr(obj.data, "polygons", None):
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def cube(name, loc, dims, mat, parent=None, bevel=0.0, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.object
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if rot is not None:
        obj.rotation_euler = rot
    if bevel:
        mod = obj.modifiers.new("Soft manufactured edges", "BEVEL")
        mod.width = bevel
        mod.segments = 1
    return finish(obj, name, mat, parent)


def sphere(name, loc, scale, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=1.0, location=loc)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, parent, smooth=True)


def cylinder(name, loc, radius, depth, mat, parent=None, vertices=16, rot=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    obj = bpy.context.object
    if rot is not None:
        obj.rotation_euler = rot
    return finish(obj, name, mat, parent, smooth=True)


def rod(name, a, b, radius, mat, parent=None, vertices=12):
    a, b = Vector(a), Vector(b)
    delta = b - a
    obj = cylinder(name, (a + b) * 0.5, radius, delta.length, mat, parent, vertices)
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    return obj


def torus(name, loc, major, minor, mat, parent=None, rot=None):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=32,
        minor_segments=8,
        location=loc,
        major_radius=major,
        minor_radius=minor,
    )
    obj = bpy.context.object
    if rot is not None:
        obj.rotation_euler = rot
    return finish(obj, name, mat, parent, smooth=True)


def empty(name, loc, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.3
    obj.location = loc
    obj.parent = parent
    return obj


def point_light(name, loc, color, energy, radius=0.25, parent=None):
    data = bpy.data.lights.new(name, "POINT")
    data.color = color
    data.energy = energy
    data.shadow_soft_size = radius
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.parent = parent
    return obj


def area_light(name, loc, color, energy, size, target=None, parent=None):
    data = bpy.data.lights.new(name, "AREA")
    data.color = color
    data.energy = energy
    data.shape = "DISK"
    data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.parent = parent
    if target is not None:
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj

# ---------- Alley set ----------
alley = empty("ALLEY — primitive set", (0, 0, 0))
cube("Continuous wet alley floor", (0, 20, -0.15), (7.2, 92, 0.3), mat_asphalt, alley, bevel=0.04)
cube("Left alley wall", (-3.5, 20, 3.1), (0.4, 92, 6.2), mat_wall, alley)
cube("Right alley wall", (3.5, 20, 3.1), (0.4, 92, 6.2), mat_wall_alt, alley)
cube("Left curb", (-2.93, 20, 0.08), (0.42, 92, 0.16), mat_dark, alley, bevel=0.025)
cube("Right curb", (2.93, 20, 0.08), (0.42, 92, 0.16), mat_dark, alley, bevel=0.025)
cube("Long glossy center track", (0, 20, 0.012), (1.15, 90, 0.024), mat_puddle, alley)

# Puddles, wall panels, downpipes, vents, utility boxes and overhead beams.
for i in range(24):
    x = random.uniform(-2.45, 2.45)
    y = random.uniform(-22, 62)
    sx = random.uniform(0.3, 1.1)
    sy = random.uniform(0.5, 2.0)
    cube(f"Puddle reflection {i + 1:02d}", (x, y, 0.025), (sx, sy, 0.018), mat_puddle, alley, bevel=0.08)

for side in (-1, 1):
    for i, y in enumerate(range(-20, 63, 8)):
        cube(
            f"Wall bay {side}:{i}",
            (side * 3.27, y, 2.4),
            (0.08, 6.8, 4.8),
            mat_wall_alt if i % 2 else mat_wall,
            alley,
            bevel=0.02,
        )
        cylinder(
            f"Vertical rain pipe {side}:{i}",
            (side * 3.02, y + 2.6, 2.8),
            0.065,
            5.6,
            mat_steel,
            alley,
            vertices=12,
        )
        if i % 2 == 0:
            cube(
                f"Utility box {side}:{i}",
                (side * 2.83, y - 1.4, 1.05),
                (0.65, 1.05, 1.15),
                mat_dark,
                alley,
                bevel=0.06,
            )
            for slat in range(4):
                cube(
                    f"Vent slat {side}:{i}:{slat}",
                    (side * 2.49, y - 1.72 + slat * 0.2, 1.12),
                    (0.04, 0.1, 0.58),
                    mat_steel,
                    alley,
                    bevel=0.01,
                )
        if i % 3 == 1:
            cylinder(
                f"Alley bin {side}:{i}",
                (side * 2.55, y + 1.1, 0.52),
                0.38,
                1.04,
                mat_dark,
                alley,
                vertices=20,
            )
            cylinder(
                f"Bin lid {side}:{i}",
                (side * 2.55, y + 1.1, 1.07),
                0.41,
                0.09,
                mat_steel,
                alley,
                vertices=20,
            )

for i, y in enumerate(range(-18, 63, 10)):
    cube("Overhead alley beam", (0, y, 5.75), (6.75, 0.14, 0.16), mat_dark, alley, bevel=0.025)
    cube("Cyan roof marker", (-2.6, y, 5.62), (0.55, 0.16, 0.07), mat_cyan, alley)
    cube("Pink roof marker", (2.6, y, 5.62), (0.55, 0.16, 0.07), mat_pink, alley)

# Long broken neon runs make the speed and perspective readable.
for side in (-1, 1):
    for j, y in enumerate(range(-16, 61, 12)):
        mat = mat_cyan if (j + (side > 0)) % 2 == 0 else mat_pink
        cube(f"Neon wall run {side}:{j}", (side * 3.20, y, 4.45), (0.065, 9.4, 0.065), mat, alley, bevel=0.025)
        cube(f"Low neon wall run {side}:{j}", (side * 3.18, y + 2, 0.47), (0.055, 6.2, 0.055), mat_pink if j % 2 == 0 else mat_cyan, alley, bevel=0.02)
        cylinder(
            f"Neon vertical {side}:{j}",
            (side * 3.16, y - 4.7, 2.35),
            0.038,
            3.55,
            mat_cyan if j % 2 == 0 else mat_pink,
            alley,
            vertices=12,
        )

# Geometric neon signs: rings and bars, no text or imported assets.
for idx, (y, side) in enumerate(((0, -1), (13, 1), (29, -1), (46, 1))):
    glow = (mat_pink, mat_cyan, mat_orange_neon, mat_cyan)[idx]
    cube(f"Neon sign backplate {idx}", (side * 3.18, y, 2.75), (0.13, 2.25, 1.35), mat_dark, alley, bevel=0.08)
    torus(
        f"Neon sign ring {idx}",
        (side * 3.08, y, 2.8),
        0.43,
        0.038,
        glow,
        alley,
        rot=(0, math.pi / 2, 0),
    )
    for bar in range(3):
        cube(
            f"Neon sign bar {idx}:{bar}",
            (side * 3.04, y - 0.58 + bar * 0.55, 2.15),
            (0.055, 0.85 - bar * 0.18, 0.045),
            glow,
            alley,
            bevel=0.015,
        )

# Night lighting, with real lights supplementing emissive geometry.
world = bpy.data.worlds.new("Night world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.018, 0.027, 0.065, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.28
scene.world = world

sun_data = bpy.data.lights.new("Cool moonlight", "SUN")
sun_data.color = (0.42, 0.6, 1.0)
sun_data.energy = 0.32
sun_data.angle = math.radians(18)
sun = bpy.data.objects.new("Cool moonlight", sun_data)
bpy.context.collection.objects.link(sun)
sun.rotation_euler = (math.radians(24), math.radians(-28), math.radians(-22))

for i, y in enumerate(range(-12, 58, 12)):
    color = (0.05, 0.55, 1.0) if i % 2 == 0 else (1.0, 0.035, 0.25)
    point_light(f"Neon bounce {i}", (0, y, 4.25), color, 85, 0.65, alley)
    area_light(f"Soft overhead pool {i}", (0, y + 4, 5.4), (0.3, 0.48, 1.0), 210, 2.4, (0, y + 4, 0), alley)

# ---------- Bicycle and courier ----------
bike = empty("COURIER BICYCLE — animated root", (0, 0, 0))
wheel_pivots = []
for label, y in (("Rear", -0.86), ("Front", 0.86)):
    pivot = empty(f"{label} wheel — spinning", (0, y, 0.61), bike)
    torus(f"{label} tire", (0, 0, 0), 0.515, 0.055, mat_black, pivot, rot=(0, math.pi / 2, 0))
    torus(f"{label} rim", (0, 0, 0), 0.445, 0.014, mat_steel, pivot, rot=(0, math.pi / 2, 0))
    rod(f"{label} hub", (-0.14, 0, 0), (0.14, 0, 0), 0.045, mat_steel, pivot)
    for spoke in range(10):
        angle = spoke * math.tau / 10
        end = (0, math.cos(angle) * 0.44, math.sin(angle) * 0.44)
        rod(f"{label} spoke {spoke}", (0, 0, 0), end, 0.007, mat_steel, pivot, vertices=6)
    wheel_pivots.append(pivot)

frame_joints = {
    "rear": (0, -0.86, 0.61),
    "crank": (0, -0.08, 0.74),
    "seat": (0, -0.46, 1.27),
    "head": (0, 0.53, 1.25),
    "front": (0, 0.86, 0.61),
}
for a, b, r in (
    ("rear", "crank", 0.035),
    ("rear", "seat", 0.032),
    ("seat", "crank", 0.04),
    ("seat", "head", 0.038),
    ("head", "crank", 0.04),
    ("head", "front", 0.032),
):
    rod(f"Bicycle frame {a}-{b}", frame_joints[a], frame_joints[b], r, mat_orange, bike)
rod("Front fork left", (-0.07, 0.55, 1.22), (-0.07, 0.86, 0.61), 0.026, mat_steel, bike)
rod("Front fork right", (0.07, 0.55, 1.22), (0.07, 0.86, 0.61), 0.026, mat_steel, bike)
cube("Bicycle saddle", (0, -0.48, 1.34), (0.28, 0.38, 0.08), mat_black, bike, bevel=0.05, rot=(math.radians(-6), 0, 0))
rod("Handlebar stem", (0, 0.53, 1.25), (0, 0.59, 1.49), 0.025, mat_steel, bike)
rod("Handlebars", (-0.35, 0.59, 1.48), (0.35, 0.59, 1.48), 0.023, mat_steel, bike)
cylinder("Left grip", (-0.34, 0.59, 1.48), 0.039, 0.18, mat_black, bike, rot=(0, math.pi / 2, 0))
cylinder("Right grip", (0.34, 0.59, 1.48), 0.039, 0.18, mat_black, bike, rot=(0, math.pi / 2, 0))

crank = empty("Pedal crank — spinning", (0, -0.08, 0.74), bike)
rod("Crank axle", (-0.24, 0, 0), (0.24, 0, 0), 0.025, mat_steel, crank)
cube("Left pedal", (-0.27, 0.14, 0), (0.16, 0.2, 0.045), mat_dark, crank, bevel=0.015)
cube("Right pedal", (0.27, -0.14, 0), (0.16, 0.2, 0.045), mat_dark, crank, bevel=0.015)

# Courier: forward-leaning torso, backpack, helmet, arms and bent legs.
sphere("Courier pelvis", (0, -0.4, 1.47), (0.25, 0.22, 0.18), mat_dark, bike)
cube("Courier leaning torso", (0, -0.15, 1.78), (0.5, 0.4, 0.68), mat_lime, bike, bevel=0.16, rot=(math.radians(-32), 0, 0))
cube("Reflective jacket stripe", (0, 0.055, 1.83), (0.52, 0.055, 0.12), mat_white_light, bike, bevel=0.015, rot=(math.radians(-32), 0, 0))
sphere("Courier neck", (0, 0.12, 2.08), (0.105, 0.105, 0.12), mat_skin, bike)
sphere("Courier head", (0, 0.18, 2.22), (0.2, 0.18, 0.23), mat_skin, bike)
sphere("Courier helmet", (0, 0.15, 2.36), (0.235, 0.24, 0.14), mat_helmet, bike)
cube("Dark helmet visor", (0, 0.345, 2.29), (0.31, 0.055, 0.1), mat_visor, bike, bevel=0.025, rot=(math.radians(-12), 0, 0))
cube("Courier delivery backpack", (0, -0.53, 1.84), (0.57, 0.34, 0.63), mat_bag, bike, bevel=0.09, rot=(math.radians(-18), 0, 0))
cube("Backpack reflective strip", (0, -0.716, 1.88), (0.37, 0.025, 0.1), mat_orange_neon, bike, bevel=0.01)

for side in (-1, 1):
    shoulder = (side * 0.27, 0.01, 1.96)
    elbow = (side * 0.32, 0.34, 1.69)
    hand = (side * 0.34, 0.59, 1.49)
    rod("Courier upper arm", shoulder, elbow, 0.073, mat_lime, bike)
    rod("Courier forearm", elbow, hand, 0.058, mat_skin, bike)
    sphere("Courier glove", hand, (0.075, 0.075, 0.075), mat_dark, bike)
    hip = (side * 0.15, -0.4, 1.43)
    knee = (side * 0.18, 0.02, 1.04)
    ankle = (side * 0.21, 0.29, 0.76)
    rod("Courier thigh", hip, knee, 0.105, mat_dark, bike)
    rod("Courier shin", knee, ankle, 0.073, mat_lime, bike)
    cube("Courier shoe", (side * 0.21, 0.39, 0.73), (0.16, 0.33, 0.11), mat_black, bike, bevel=0.04)

# Small lights travel with the courier so the silhouette remains readable.
area_light("Courier soft key", (0, -2.3, 4.0), (0.65, 0.8, 1.0), 340, 2.2, (0, 0.3, 1.3), bike)
point_light("Courier tail light", (0, -0.79, 1.16), (1.0, 0.015, 0.03), 12, 0.12, bike)

# ---------- Drone ----------
drone = empty("DRONE — animated root", (0, 0, 0))
sphere("Drone central body", (0, 0, 0), (0.43, 0.32, 0.17), mat_drone, drone)
cube("Drone top shell", (0, -0.02, 0.13), (0.46, 0.35, 0.12), mat_drone, drone, bevel=0.07)
sphere("Drone camera eye", (0, 0.29, -0.035), (0.13, 0.08, 0.11), mat_visor, drone)
cylinder("Drone red beacon", (0, 0, 0.23), 0.065, 0.08, mat_drone_glow, drone, vertices=16)
rod("Drone front cyan marker", (-0.21, 0.27, 0.04), (0.21, 0.27, 0.04), 0.018, mat_cyan, drone)

rotors = []
for x in (-0.52, 0.52):
    for y in (-0.4, 0.4):
        rod("Drone rotor arm", (0, 0, 0.03), (x, y, 0.09), 0.027, mat_steel, drone)
        motor = cylinder("Drone rotor motor", (x, y, 0.11), 0.07, 0.13, mat_dark, drone)
        rotor = empty("Drone rotor — spinning", (x, y, 0.19), drone)
        torus("Rotor guard", (0, 0, 0), 0.245, 0.012, mat_rotor, rotor)
        cube("Rotor blade A", (0, 0, 0), (0.43, 0.027, 0.012), mat_rotor, rotor, bevel=0.008)
        cube("Rotor blade B", (0, 0, 0), (0.027, 0.43, 0.012), mat_rotor, rotor, bevel=0.008)
        rotors.append(rotor)

for x in (-0.28, 0.28):
    sphere("Drone red running light", (x, 0.25, -0.075), (0.045, 0.045, 0.045), mat_drone_glow, drone)
point_light("Drone pool of light", (0, 0.1, -0.35), (1.0, 0.05, 0.18), 20, 0.2, drone)

# ---------- Animation ----------
# Bicycle travels 44 m in ten seconds. The drone stays ahead, weaving and bobbing.
for frame in range(1, END_FRAME + 1):
    t = (frame - 1) / (END_FRAME - 1)
    bike_y = -4.0 + 44.0 * t
    bike_x = 0.13 * math.sin(t * math.tau * 2.0)
    bike.location = (bike_x, bike_y, 0.018 * math.sin(t * math.tau * 12.0))
    bike.rotation_euler = (0, math.radians(2.2) * math.sin(t * math.tau * 2.0), 0)
    bike.keyframe_insert(data_path="location", frame=frame)
    bike.keyframe_insert(data_path="rotation_euler", frame=frame)

    wheel_angle = -(44.0 * t) / 0.57
    for pivot in wheel_pivots:
        pivot.rotation_euler = (wheel_angle, 0, 0)
        pivot.keyframe_insert(data_path="rotation_euler", frame=frame)
    crank.rotation_euler = (wheel_angle * 0.42, 0, 0)
    crank.keyframe_insert(data_path="rotation_euler", frame=frame)

    drone_y = 6.0 + 44.0 * t
    drone_x = 0.82 * math.sin(t * math.tau * 1.35 + 0.45)
    drone_z = 2.8 + 0.3 * math.sin(t * math.tau * 2.2) + 0.35 * t
    drone.location = (drone_x, drone_y, drone_z)
    drone.rotation_euler = (
        math.radians(5) * math.sin(t * math.tau * 1.7),
        math.radians(7) * math.sin(t * math.tau * 1.35 + 0.45),
        math.radians(10) * math.sin(t * math.tau * 0.8),
    )
    drone.keyframe_insert(data_path="location", frame=frame)
    drone.keyframe_insert(data_path="rotation_euler", frame=frame)

for i, rotor in enumerate(rotors):
    rotor.rotation_euler = (0, 0, 0)
    rotor.keyframe_insert(data_path="rotation_euler", frame=1)
    rotor.rotation_euler = (0, 0, (1 if i % 2 == 0 else -1) * math.tau * 95)
    rotor.keyframe_insert(data_path="rotation_euler", frame=END_FRAME)

# Subtle neon flicker on one material, deliberately brief and not a strobe.
mat_orange_neon.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 6.0
for frame, strength in ((1, 6.0), (52, 6.0), (54, 2.4), (56, 6.5), (157, 6.5), (159, 3.0), (161, 6.0), (240, 6.0)):
    node = mat_orange_neon.node_tree.nodes["Principled BSDF"]
    node.inputs["Emission Strength"].default_value = strength
    node.inputs["Emission Strength"].keyframe_insert(data_path="default_value", frame=frame)

# ---------- Moving chase camera ----------
camera_data = bpy.data.cameras.new("Previz camera")
camera = bpy.data.objects.new("CAMERA — moving alley chase", camera_data)
bpy.context.collection.objects.link(camera)
scene.camera = camera
camera_data.lens = 33
camera_data.sensor_width = 36
camera_data.clip_start = 0.08
camera_data.clip_end = 180

camera_target = empty("Camera aim — between courier and drone", (0, 0, 1.6))
track = camera.constraints.new(type="TRACK_TO")
track.target = camera_target
track.track_axis = "TRACK_NEGATIVE_Z"
track.up_axis = "UP_Y"

for frame in range(1, END_FRAME + 1, 6):
    t = (frame - 1) / (END_FRAME - 1)
    bike_y = -4.0 + 44.0 * t
    # The camera dollies forward and across the alley, then cranes slightly.
    camera.location = (
        -1.65 + 3.25 * t + 0.24 * math.sin(t * math.tau),
        bike_y - 9.0 + 0.55 * math.sin(t * math.pi),
        3.25 + 0.9 * t + 0.14 * math.sin(t * math.tau * 1.5),
    )
    camera.keyframe_insert(data_path="location", frame=frame)
    camera_target.location = (
        0.4 * math.sin(t * math.tau * 1.35 + 0.45),
        bike_y + 5.4,
        1.12 + 0.35 * t,
    )
    camera_target.keyframe_insert(data_path="location", frame=frame)

# ---------- Look and output ----------
try:
    scene.render.engine = "BLENDER_EEVEE_NEXT"
except Exception:
    scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 480
scene.render.resolution_y = 270
scene.render.resolution_percentage = 100
scene.render.image_settings.media_type = "IMAGE"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.film_transparent = False

try:
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.35
    scene.view_settings.gamma = 1.0
except Exception:
    pass

if hasattr(scene, "eevee"):
    if hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 24
    if hasattr(scene.eevee, "use_raytracing"):
        scene.eevee.use_raytracing = True

# A light glow pass makes the practical neon read on a low-resolution preview.
try:
    if hasattr(scene, "compositing_node_group"):
        group = bpy.data.node_groups.new("Neon glow compositor", "CompositorNodeTree")
        group.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        nodes, links = group.nodes, group.links
        render_layers = nodes.new("CompositorNodeRLayers")
        glare = nodes.new("CompositorNodeGlare")
        composite = nodes.new("NodeGroupOutput")
        scene.compositing_node_group = group
    else:
        scene.use_nodes = True
        nodes, links = scene.node_tree.nodes, scene.node_tree.links
        render_layers = nodes.get("Render Layers")
        composite = nodes.get("Composite")
        glare = nodes.new("CompositorNodeGlare")
    if "Type" in glare.inputs:
        glare.inputs["Type"].default_value = "Fog Glow"
        glare.inputs["Quality"].default_value = "High"
    else:
        glare.glare_type = "FOG_GLOW"
        glare.quality = "HIGH"
    if hasattr(glare, "threshold"):
        glare.threshold = 1.4
    if "Threshold" in glare.inputs:
        glare.inputs["Threshold"].default_value = 1.4
    if "Strength" in glare.inputs:
        glare.inputs["Strength"].default_value = 0.75
    links.new(render_layers.outputs["Image"], glare.inputs["Image"])
    links.new(glare.outputs["Image"], composite.inputs[0])
except Exception as exc:
    if hasattr(scene, "compositing_node_group"):
        scene.compositing_node_group = None
    print("Glow compositor skipped:", exc)

blend_path = os.path.join(OUT_DIR, "neon_courier_previz.blend")
bpy.ops.wm.save_as_mainfile(filepath=blend_path)

if MODE == "stills":
    scene.render.image_settings.file_format = "PNG"
    for index, frame in enumerate((1, 60, 120, 180, 240), start=1):
        scene.frame_set(frame)
        scene.render.filepath = os.path.join(OUT_DIR, f"previz_still_{index}.png")
        bpy.ops.render.render(write_still=True)
        print(f"STILL_RENDERED frame={frame} path={scene.render.filepath}")
else:
    movie_path = os.path.join(OUT_DIR, "neon_courier_previz.mp4")
    scene.render.filepath = movie_path
    scene.render.image_settings.media_type = "VIDEO"
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.ffmpeg.constant_rate_factor = "MEDIUM"
    scene.render.ffmpeg.ffmpeg_preset = "GOOD"
    scene.render.ffmpeg.audio_codec = "NONE"
    bpy.ops.render.render(animation=True)
    print(f"PREVIEW_VIDEO={movie_path}")
