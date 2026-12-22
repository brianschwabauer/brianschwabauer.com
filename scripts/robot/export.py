"""Exports the camera robot from the film's 3ds Max scenes, moving as it does in the film.

	uv run --with numpy scripts/robot/export.py \\
		"camera untransform.max" "camera freak out.max" film.glb
	uv run --with numpy scripts/robot/drive.py film.glb static/story/robot.bin

Both scenes are in the Exposure project's "Over Exposed Camera Shots" folder. The first
holds the transformation, the second what the robot does when it overheats. Needs 7z.

3ds Max lets a parent's uneven scale shear its children, which glTF can't store. So the
rig here carries no scale at all: each mesh hangs off its joint in a holder that does the
stretching, along whatever axes 3ds Max stretched it.
"""

import math
import sys

import numpy as np

from glb import BYTE, FLOAT, SHORT, UNSIGNED_SHORT, pad, reduceKeys, save
from max_reader import TICKS_PER_FRAME, MaxScene

METERS_PER_UNIT = 0.0075
VERTICES, INDICES = 34962, 34963  # buffer targets
Y_UP = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.0]])
SCREEN, HOOD = "Layer:viewer3", "Layer:lense hood"

# Name, color, metalness, roughness. The page swaps in its own finishes by name.
MATERIALS = [
	("body", (0.075, 0.08, 0.09), 0.25, 0.5),
	("dark", (0.022, 0.024, 0.028), 0.2, 0.5),
	("rubber", (0.016, 0.016, 0.018), 0.0, 0.85),
	("panel", (0.105, 0.11, 0.122), 0.3, 0.46),
	("gloss", (0.03, 0.031, 0.036), 0.4, 0.3),
	("screen", (0.0, 0.02, 0.05), 0.0, 0.25),
	("lens", (0.02, 0.02, 0.03), 0.2, 0.08),
	("metal", (0.42, 0.43, 0.45), 0.9, 0.3),
]
MATERIAL_INDEX = {material[0]: i for i, material in enumerate(MATERIALS)}
# Which of those each material in the film's scene became, by its place in the file.
FILM_MATERIALS = {
	500: "panel",
	529: "body",
	540: "dark",
	551: "gloss",
	557: "dark",
	568: "body",
	579: "rubber",
	590: "rubber",
	601: "dark",
	607: "dark",
	655: "gloss",
}

transform_path, overheat_path, out_path = sys.argv[1:4]
transform_scene, overheat_scene = MaxScene(transform_path), MaxScene(overheat_path)


# ---- the robot's parts, matched up between the two scenes


def robotParts(scene):
	"""(name, vertex count, how many like it came before) -> node."""
	parts, seen = {}, {}
	for i in scene.nodes:
		name = scene.name[i]
		if "Track" in name or name.startswith(
			("Text", "Omni", "Plane", "Line", "Camera01")
		):
			continue
		mesh = scene.mesh(i)
		if mesh is None and name != "Camera":
			continue
		key = (name, len(mesh.vertices) if mesh else 0)
		seen[key] = seen.get(key, 0) + 1
		parts[(*key, seen[key] - 1)] = i
	return parts


transform_parts, overheat_parts = robotParts(transform_scene), robotParts(overheat_scene)
if set(transform_parts) != set(overheat_parts):
	raise ValueError("The two scenes don't hold the same robot")
order = sorted(transform_parts, key=lambda key: transform_parts[key])
COUNT = len(order)
index = {transform_parts[key]: n for n, key in enumerate(order)}
parent = [index.get(transform_scene.parent[transform_parts[key]], -1) for key in order]

# scene, parts, first frame, last frame, and the frame it stands still on
CLIPS = [
	(transform_scene, transform_parts, 112, 211, 211),
	(overheat_scene, overheat_parts, 0, 139, 0),
]


# ---- one space for both: standing on the origin, screen to the back, in meters


def placed(scene, i, frame):
	matrix = scene.world(i, frame * TICKS_PER_FRAME) @ scene.offset(i)
	return scene.mesh(i).vertices @ matrix[:3, :3].T + matrix[:3, 3]


def screenNormal(scene, parts, frame):
	i = next(parts[key] for key in order if key[0] == SCREEN)
	mesh = scene.mesh(i)
	corners = placed(scene, i, frame)[mesh.triangles[mesh.material_ids == 1]]
	normal = np.cross(
		corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]
	).sum(0)
	return normal / np.linalg.norm(normal)


def footing(scene, parts, frame):
	points = np.concatenate([placed(scene, parts[key], frame) for key in order if key[1]])
	floor = points[:, 2].min()
	low = points[points[:, 2] < floor + 8]
	return np.array(
		[
			(low[:, 0].min() + low[:, 0].max()) / 2,
			(low[:, 1].min() + low[:, 1].max()) / 2,
			floor,
		]
	)


def alignment(scene, parts, frame):
	normal = screenNormal(scene, parts, frame)
	turn = -math.pi / 2 - math.atan2(normal[1], normal[0])
	spin, center = np.eye(4), np.eye(4)
	spin[:2, :2] = [
		[math.cos(turn), -math.sin(turn)],
		[math.sin(turn), math.cos(turn)],
	]
	center[:3, 3] = -footing(scene, parts, frame)
	scale = np.diag([METERS_PER_UNIT, METERS_PER_UNIT, METERS_PER_UNIT, 1.0])
	return Y_UP @ scale @ spin @ center


worlds = []  # clip -> [frame, part]
for scene, parts, first, last, still in CLIPS:
	align = alignment(scene, parts, still)
	worlds.append(
		np.array(
			[
				[align @ scene.world(parts[key], f * TICKS_PER_FRAME) for key in order]
				for f in range(first, last + 1)
			]
		)
	)


# ---- every joint as a turn and a move, every mesh as a stretch


def polar(matrix):
	"""Splits a matrix into a rotation and a stretch along some axes."""
	u, s, vt = np.linalg.svd(matrix)
	rotation, sign = u @ vt, 1.0
	if np.linalg.det(rotation) < 0:
		rotation, sign = -rotation, -1.0
	return rotation, (vt.T * s * sign) @ vt


def quaternion(m):
	trace = np.trace(m)
	if trace > 0:
		s = math.sqrt(trace + 1) * 2
		q = [
			(m[2, 1] - m[1, 2]) / s,
			(m[0, 2] - m[2, 0]) / s,
			(m[1, 0] - m[0, 1]) / s,
			s / 4,
		]
	else:
		i = int(np.argmax(np.diag(m)))
		j, k = (i + 1) % 3, (i + 2) % 3
		s = math.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
		q = [0] * 4
		q[i] = s / 4
		q[j] = (m[j, i] + m[i, j]) / s
		q[k] = (m[k, i] + m[i, k]) / s
		q[3] = (m[k, j] - m[j, k]) / s
	q = np.array(q)
	return q / np.linalg.norm(q)


def quaternions(matrices):
	out = np.array([quaternion(m) for m in matrices])
	for f in range(1, len(out)):
		if out[f] @ out[f - 1] < 0:
			out[f] = -out[f]
	return out


def rightHanded(axes):
	return axes if np.linalg.det(axes) > 0 else axes * [-1, 1, 1]


def stretchAxes(n):
	"""The axes a part stretches along, from the frame that stretches it most."""
	most, stretch = 0, None
	for world in worlds:
		for matrix in world[:, n, :3, :3]:
			candidate = polar(matrix)[1]
			sizes = abs(np.linalg.eigvalsh(candidate))
			uneven = sizes.max() / max(sizes.min(), 1e-9)
			if stretch is None or uneven > most:
				most, stretch = uneven, candidate
	if most < 1.02:
		return np.eye(3)
	return rightHanded(np.linalg.eigh(stretch)[1])


axes = [stretchAxes(n) for n in range(COUNT)]
moves, turns, scales = [], [], []  # clip -> [frame, part]
shear = np.zeros(COUNT)
for world in worlds:
	frames = len(world)
	move, turn = np.zeros((frames, COUNT, 3)), np.zeros((frames, COUNT, 4))
	scale = np.zeros((frames, COUNT, 3))
	for f in range(frames):
		joints = []
		for n in range(COUNT):
			rotation, stretch = polar(world[f, n, :3, :3])
			joint = np.eye(4)
			joint[:3, :3], joint[:3, 3] = rotation, world[f, n, :3, 3]
			joints.append(joint)
			along = axes[n].T @ stretch @ axes[n]
			scale[f, n] = np.diag(along)
			skew = abs(along - np.diag(np.diag(along))).max() / METERS_PER_UNIT
			shear[n] = max(shear[n], skew)
			local = joint if parent[n] < 0 else np.linalg.inv(joints[parent[n]]) @ joint
			move[f, n] = local[:3, 3]
			q = quaternion(local[:3, :3])
			turn[f, n] = q if f == 0 or q @ turn[f - 1, n] >= 0 else -q
	moves.append(move)
	turns.append(turn)
	scales.append(scale)


def followAxes(matrices, previous=None):
	"""Stretch axes that change over time, each frame's matched up with the last one's."""
	all_axes, all_sizes = [], []
	for matrix in matrices:
		sizes, found = np.linalg.eigh(polar(matrix)[1])
		if previous is None:
			found = rightHanded(found)
		else:
			likeness = previous.T @ found
			match, used = [-1] * 3, set()
			for a in np.argsort(-abs(likeness).max(1)):
				b = max((b for b in range(3) if b not in used), key=lambda b: abs(likeness[a, b]))
				used.add(b)
				match[a] = b
			sizes = sizes[match]
			found = found[:, match] * np.sign([likeness[a, match[a]] for a in range(3)])
		previous = found
		all_axes.append(found)
		all_sizes.append(sizes)
	return np.array(all_axes), np.array(all_sizes)


# A few parts are stretched along axes that move, so theirs are animated as well. The clips
# meet at the standing pose: the overheat runs on from it, the transformation back from it.
moving_axes = {}  # part -> clip -> [frame]
for n in np.flatnonzero(shear >= 0.05):
	over, over_scale = followAxes(worlds[1][:, n, :3, :3])
	back, back_scale = followAxes(worlds[0][::-1, n, :3, :3], over[0])
	moving_axes[n] = (back[::-1], over)
	scales[0][:, n], scales[1][:, n] = back_scale[::-1], over_scale
	axes[n] = np.eye(3)


# ---- meshes

buffer, views, accessors = bytearray(), [], []


def add(values, component, kind, target=None, normalized=False, bounds=False, stride=None):
	pad(buffer)
	data = values.tobytes()
	view = {"buffer": 0, "byteOffset": len(buffer), "byteLength": len(data)}
	if target:
		view["target"] = target
	if stride:
		view["byteStride"] = stride
	buffer.extend(data)
	views.append(view)
	info = {
		"bufferView": len(views) - 1,
		"componentType": component,
		"count": len(values),
		"type": kind,
	}
	if normalized:
		info["normalized"] = True
	if bounds:
		columns = values.reshape(len(values), -1)
		info["min"] = [float(x) for x in columns.min(0)]
		info["max"] = [float(x) for x in columns.max(0)]
	accessors.append(info)
	return len(accessors) - 1


def materialOf(key, node, material_id):
	name, vertex_count = key[:2]
	if name == SCREEN and material_id == 1:
		return "screen"
	if name == HOOD and material_id == 1:
		return "lens"
	if name == HOOD and vertex_count == 48:
		return "metal"
	return FILM_MATERIALS.get(transform_scene.ref(node, 3), "body")


def buildPrimitives(n, key):
	node = transform_parts[key]
	mesh, offset = transform_scene.mesh(node), transform_scene.offset(node)
	vertices = (mesh.vertices @ offset[:3, :3].T + offset[:3, 3]) @ axes[n]
	triangles, uv_triangles = mesh.triangles, mesh.uv_triangles
	if np.linalg.det(offset[:3, :3]) < 0:  # mirrored
		triangles = triangles[:, ::-1]
		uv_triangles = None if uv_triangles is None else uv_triangles[:, ::-1]
	uvs = None
	if mesh.uvs is not None and uv_triangles is not None:
		uvs = mesh.uvs[uv_triangles.astype(int)][:, :, :2]

	normals = np.cross(
		vertices[triangles[:, 1]] - vertices[triangles[:, 0]],
		vertices[triangles[:, 2]] - vertices[triangles[:, 0]],
	)
	units = normals / (np.linalg.norm(normals, axis=1, keepdims=True) + 1e-12)
	# Smoothing goes by position, so it crosses vertices that were doubled up.
	spot = np.unique(np.round(vertices, 4), axis=0, return_inverse=True)[1].ravel()
	touching = {}
	for t, corners in enumerate(triangles):
		for v in corners:
			touching.setdefault(spot[v], []).append(t)

	def cornerNormal(t, v):
		"""3ds Max smooths between faces that share a smoothing group."""
		if not mesh.smoothing[t]:
			return units[t]
		near = (
			normals[o]
			for o in touching[spot[v]]
			if mesh.smoothing[o] & mesh.smoothing[t] and units[o] @ units[t] > 0.3
		)
		total = sum(near, np.zeros(3))
		return total / (np.linalg.norm(total) + 1e-12)

	groups = {}
	for t in range(len(triangles)):
		if np.linalg.norm(normals[t]) > 1e-9:
			name = materialOf(key, node, mesh.material_ids[t])
			groups.setdefault(name, []).append(t)

	primitives = []
	for name, members in groups.items():
		textured = name in ("screen", "lens")
		seen, points, point_normals, point_uvs, indices = {}, [], [], [], []
		for t in members:
			for corner, v in enumerate(triangles[t]):
				normal = cornerNormal(t, v)
				uv = uvs[t][corner] if textured and uvs is not None else (0, 0)
				same = (v, *np.round(normal, 2), *np.round(uv, 3))
				if same not in seen:
					seen[same] = len(points)
					points.append(vertices[v])
					point_normals.append(normal)
					point_uvs.append(uv)
				indices.append(seen[same])
		packed = np.round(np.array(point_normals) * 127).astype("i1")
		packed = np.c_[packed, np.zeros(len(packed), "i1")]  # rows must be 4 bytes
		attributes = {
			"POSITION": add(np.array(points, "f4"), FLOAT, "VEC3", VERTICES, bounds=True),
			"NORMAL": add(packed, BYTE, "VEC3", VERTICES, normalized=True, stride=4),
		}
		if textured:
			flipped = np.array(point_uvs, "f4")
			flipped[:, 1] = 1 - flipped[:, 1]
			attributes["TEXCOORD_0"] = add(flipped, FLOAT, "VEC2", VERTICES)
		primitives.append(
			{
				"attributes": attributes,
				"indices": add(np.array(indices, "<u2"), UNSIGNED_SHORT, "SCALAR", INDICES),
				"material": MATERIAL_INDEX[name],
			}
		)
	return primitives


meshes, mesh_of = [], {}
for n, key in enumerate(order):
	if key[1]:
		mesh_of[n] = len(meshes)
		meshes.append({"name": key[0], "primitives": buildPrimitives(n, key)})


# ---- nodes: the joints first, in order, then the holders their meshes hang in


def floats(values):
	return [float(x) for x in values]


nodes = [
	{"name": f"{key[0].replace('Layer:', '').replace(' ', '_')}_{n}", "children": []}
	for n, key in enumerate(order)
]
for n in range(COUNT):
	if parent[n] >= 0:
		nodes[parent[n]]["children"].append(n)
holder = {}
for n in range(COUNT):
	nodes[n]["translation"] = floats(moves[0][0, n])
	nodes[n]["rotation"] = floats(turns[0][0, n])
	if n not in mesh_of:
		continue
	holder[n] = len(nodes)
	nodes[n]["children"].append(holder[n])
	stretcher = {"name": f"m_{n}"}
	if n in moving_axes:
		# Turned onto the axes, stretched, and turned back.
		found = moving_axes[n][0]
		stretcher["rotation"] = floats(quaternions(found)[0])
		stretcher["scale"] = floats(scales[0][0, n])
		stretcher["children"] = [len(nodes) + 1]
		back = quaternions(np.swapaxes(found, 1, 2))[0]
		nodes.append(stretcher)
		nodes.append({"name": f"i_{n}", "mesh": mesh_of[n], "rotation": floats(back)})
	else:
		stretcher["mesh"] = mesh_of[n]
		stretcher["rotation"] = floats(quaternion(axes[n]))
		stretcher["scale"] = floats(scales[0][0, n])
		nodes.append(stretcher)


# ---- animation

key_times = {}


def timesFor(frames):
	frames = tuple(frames)
	if frames not in key_times:
		times = np.array(frames, "f4") / 30
		key_times[frames] = add(times, FLOAT, "SCALAR", bounds=True)
	return key_times[frames]


def buildAnimation(name, clip):
	samplers, channels = [], []
	for n in range(COUNT):
		curves = []
		if n in moving_axes:
			found = moving_axes[n][clip]
			curves.append(("rotation", quaternions(found), 0.0012, holder[n]))
			back = quaternions(np.swapaxes(found, 1, 2))
			curves.append(("rotation", back, 0.0012, holder[n] + 1))
		curves.append(("translation", moves[clip][:, n], METERS_PER_UNIT * 0.02, n))
		curves.append(("rotation", turns[clip][:, n], 0.0012, n))
		if n in holder:
			curves.append(("scale", scales[clip][:, n], METERS_PER_UNIT * 0.01, holder[n]))
		for path, values, tolerance, node in curves:
			rest = np.array(nodes[node][path])
			if path == "rotation" and values[0] @ rest < 0:
				values = -values
			kept = reduceKeys(values, tolerance)
			if len(kept) == 1 and abs(values[0] - rest).max() <= tolerance:
				continue  # it never leaves its rest pose
			values = values[kept]
			if path == "rotation":
				values = values / np.linalg.norm(values, axis=1, keepdims=True)
				packed = np.round(values * 32767).astype("<i2")
				output = add(packed, SHORT, "VEC4", normalized=True)
			else:
				output = add(values.astype("f4"), FLOAT, "VEC3")
			samplers.append(
				{"input": timesFor(kept), "output": output, "interpolation": "LINEAR"}
			)
			channels.append(
				{"sampler": len(samplers) - 1, "target": {"node": node, "path": path}}
			)
	return {"name": name, "samplers": samplers, "channels": channels}


animations = [buildAnimation("transform", 0), buildAnimation("overheat", 1)]
save(
	out_path,
	{
		"asset": {"version": "2.0", "generator": "exposure-robot"},
		"scene": 0,
		"scenes": [{"nodes": [n for n in range(COUNT) if parent[n] < 0]}],
		"nodes": [{k: v for k, v in node.items() if v != []} for node in nodes],
		"meshes": meshes,
		"materials": [
			{
				"name": name,
				"pbrMetallicRoughness": {
					"baseColorFactor": [*color, 1],
					"metallicFactor": metalness,
					"roughnessFactor": roughness,
				},
			}
			for name, color, metalness, roughness in MATERIALS
		],
		"accessors": accessors,
		"bufferViews": views,
		"buffers": [],
		"animations": animations,
		"extensionsUsed": ["KHR_mesh_quantization"],
		"extensionsRequired": ["KHR_mesh_quantization"],
	},
	buffer,
)
