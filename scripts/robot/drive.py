"""Makes the robot drive on its two wheels, instead of sliding around with the film's camera.

	uv run --with numpy scripts/robot/drive.py film.glb static/story/robot.bin

The film matched the robot to a handheld shot, so the whole thing shook and its wheels
slid. Here it is a two-wheeled cart: the point between the wheels only ever moves the way
they face, and both stay on the floor once they have landed. Everything above the wheels
is still the film's animation, with its corners eased.

The wheels don't turn in this file. The page turns them by however far they went, since
they also have to roll while the robot idles or gets dragged around.
"""

import sys

import numpy as np

from glb import (
	FLOAT,
	FPS,
	SHORT,
	accessor,
	continuous,
	load,
	pad,
	parents,
	reduceKeys,
	rotationMatrix,
	sample,
	save,
	tracks,
	worlds,
)

# Nodes, by the order export.py wrote them in. The robot's wheels are the camcorder's
# zoom and focus rings, and its eyelids are the two flaps of the lens hood.
CAMERA, BODY, PLATE, ZOOM, FOCUS, FLAPS = 0, 1, 2, 63, 21, (68, 69)
WHEELS = (ZOOM, FOCUS)
WHEEL_RADIUS = 0.04306917

TRANSFORM_FRAMES, OVERHEAT_FRAMES = 100, 140
TOUCH = 34  # the wheels reach the floor
STAND = 66  # it is upright
BLINK = 88
LUNGE = 88  # where the overheat starts throwing it around

UP = np.array([0, 1.0, 0])
FLOOR = [1, 0, 1]
XZ = [0, 2]

film, film_buffer = load(sys.argv[1])
transform = tracks(film, film_buffer, "transform")
overheat = tracks(film, film_buffer, "overheat")
film_transform = worlds(film, transform, TRANSFORM_FRAMES)
film_overheat = worlds(film, overheat, OVERHEAT_FRAMES)
frames = np.arange(TRANSFORM_FRAMES)


def smooth(x):
	x = np.clip(x, 0, 1)
	return x**2 * (3 - 2 * x)


def smoother(x):
	x = np.clip(x, 0, 1)
	return x**3 * (x * (x * 6 - 15) + 10)


def quaternion(m):
	trace = np.trace(m)
	if trace > 0:
		s = np.sqrt(trace + 1) * 2
		return np.array(
			[
				(m[2, 1] - m[1, 2]) / s,
				(m[0, 2] - m[2, 0]) / s,
				(m[1, 0] - m[0, 1]) / s,
				s / 4,
			]
		)
	i = int(np.argmax(np.diag(m)))
	j, k = (i + 1) % 3, (i + 2) % 3
	s = np.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2
	q = np.zeros(4)
	q[i] = s / 4
	q[j] = (m[j, i] + m[i, j]) / s
	q[k] = (m[k, i] + m[i, k]) / s
	q[3] = (m[k, j] - m[j, k]) / s
	return q / np.linalg.norm(q)


def slerp(a, b, t):
	likeness = a @ b
	if likeness < 0:
		b, likeness = -b, -likeness
	if likeness > 0.9999:
		q = a + (b - a) * t
		return q / np.linalg.norm(q)
	angle = np.arccos(likeness)
	return (np.sin((1 - t) * angle) * a + np.sin(t * angle) * b) / np.sin(angle)


def turnAbout(axis, angle):
	axis = np.array(axis) / np.linalg.norm(axis)
	return rotationMatrix(np.append(axis * np.sin(angle / 2), np.cos(angle / 2)))


def unit(matrix):
	return matrix / np.linalg.norm(matrix, axis=0)


def heading(axle):
	"""Which way it faces, from where its axle points: columns are axle, ahead, up."""
	level = np.array([axle[0], 0, axle[2]])
	level /= np.linalg.norm(level)
	return np.stack([level, np.cross(UP, level), UP], 1)


# ---- the body's turn: the film's, until it stands and catches its balance


def settle(frame):
	"""A tipped-up robot goes a little too far, and rolls to catch itself."""
	x = np.maximum(frame - (STAND - 5), 0)
	sway = np.sin(x * 2 * np.pi / 20) * np.exp(-x / 8.5)
	return sway * smooth(x / 5) * smooth((TRANSFORM_FRAMES - 1 - frame) / 8)


standing = film_overheat[BODY][0]
lying = film_transform[BODY][0]
body_turns = []
for f in range(TRANSFORM_FRAMES):
	turn = rotationMatrix(
		slerp(
			quaternion(film_transform[BODY][f][:3, :3]),
			quaternion(standing[:3, :3]),
			smooth((f - 56) / 12),
		)
	)
	axle = heading(turn[:, 0])[:, 0]
	body_turns.append(turnAbout(axle, np.radians(-4.2) * settle(f)) @ turn)
body_turns = np.array(body_turns)
headings = np.array([heading(turn[:, 0]) for turn in body_turns])
over_turns = film_overheat[BODY][:, :3, :3]
over_headings = np.array([heading(turn[:, 0]) for turn in over_turns])


# ---- where the wheels sit under the body

wheel_ends = {
	w: standing[:3, :3].T @ (film_overheat[w][0][:3, 3] - standing[:3, 3]) for w in WHEELS
}
sideways = {
	w: (over_headings[0].T @ standing[:3, :3] @ wheel_ends[w])[0] for w in WHEELS
}
half_axle = (sideways[ZOOM] - sideways[FOCUS]) / 2
axle_end = (wheel_ends[ZOOM] + wheel_ends[FOCUS]) / 2

parent = parents(film)
points = {
	i: np.concatenate(
		[
			accessor(film, film_buffer, primitive["attributes"]["POSITION"])
			for primitive in film["meshes"][node["mesh"]]["primitives"]
		]
	)
	for i, node in enumerate(film["nodes"])
	if "mesh" in node
}


def onWheel(i):
	while i in parent:
		i = parent[i]
		if i in WHEELS:
			return True
	return False


def bodyPoints(f):
	"""Everything but the wheels, in the body's space."""
	inverse = np.linalg.inv(film_transform[BODY][f])
	out = []
	for i in points:
		if not onWheel(i):
			matrix = inverse @ film_transform[i][f]
			out.append(points[i] @ matrix[:3, :3].T + matrix[:3, 3])
	return np.concatenate(out)


def wheelHeight(w, f):
	inverse = np.linalg.inv(film_transform[BODY][f])
	return (inverse[:3, :3] @ film_transform[w][f][:3, 3] + inverse[:3, 3])[1]


clouds = [bodyPoints(f) for f in range(TRANSFORM_FRAMES)]
rest_height = max(-(cloud @ lying[1, :3]).min() for cloud in clouds[: TOUCH - 4])
# The middle of the axle, from touchdown until it stands.
axle_touch = np.array(
	[axle_end[0], (wheelHeight(ZOOM, TOUCH) + wheelHeight(FOCUS, TOUCH)) / 2, 0]
)
axle_touch[2] = (
	WHEEL_RADIUS
	- rest_height
	- lying[1, 1] * axle_touch[1]
	- lying[1, 0] * axle_touch[0]
) / lying[1, 2]
axles = np.array(
	[
		axle_touch + (axle_end - axle_touch) * smoother((f - TOUCH) / (STAND - TOUCH))
		for f in frames
	]
)

# Tipping up over the wheels would push its back edge through the floor, so it rises.
needed = np.zeros(TRANSFORM_FRAMES)
for f in range(TOUCH + 1, TRANSFORM_FRAMES):
	lowest = (clouds[f] @ body_turns[f].T)[:, 1].min()
	needed[f] = max(0, -(WHEEL_RADIUS + lowest - (body_turns[f] @ axles[f])[1]) + 0.0012)
needed = np.array([needed[max(0, f - 3) : f + 4].max() for f in frames])


def blur(values, sigma):
	bell = np.exp(-0.5 * (np.arange(-9, 10) / sigma) ** 2)
	bell /= bell.sum()
	return np.convolve(np.pad(values, 9, "edge"), bell, "valid")


lift = blur(needed, 2.6) * smooth(frames - TOUCH + 1) * (1 - smooth((frames - 84) / 12))


# ---- the path of the point between the wheels

outline = (clouds[0] @ lying[:3, :3].T)[:, XZ]
middle = (outline.max(0) + outline.min(0)) / 2
body_start = np.array([-middle[0], rest_height, -middle[1]])  # centered on the turntable
path_start = body_start + lying[:3, :3] @ axle_touch
path_start[1] = 0
goal = -path_start  # it ends up standing on the center


def ahead(all_headings):
	"""The way it faces between each frame and the one before."""
	along = all_headings[:, :, 1]
	return np.concatenate([[along[0]], (along[1:] + along[:-1]) / 2])


def cruise(directions, start, end, goal):
	"""The smoothest speed along the heading, from rest to rest, that gets there."""
	count = len(directions)
	moving = (np.arange(count) > start) & (np.arange(count) < end)
	bend = np.zeros((count + 2, count))
	for i in range(count + 2):
		for offset, weight in ((-2, 1), (-1, -2), (0, 1)):
			if 0 <= i + offset < count:
				bend[i, i + offset] = weight
	cost = (bend.T @ bend)[np.ix_(moving, moving)] + 1e-9 * np.eye(moving.sum())
	reach = directions[moving][:, XZ].T
	solved = np.linalg.solve(cost, reach.T)
	speed = np.zeros(count)
	speed[moving] = solved @ np.linalg.solve(reach @ solved, goal[XZ])
	return speed


directions = ahead(headings)
catch = np.concatenate([[0], np.diff(0.011 * settle(frames - 2.0))])
speed = cruise(
	directions, TOUCH, STAND + 4, goal - (directions * catch[:, None]).sum(0)
)
path = path_start + np.cumsum(directions * (speed + catch)[:, None], 0)

# Overheating, it rolls as far as the film moved it along its heading, and comes back.
over_directions = ahead(over_headings)
over_frames = np.arange(OVERHEAT_FRAMES)
film_path = film_overheat[BODY][:, :3, 3]
over_speed = np.zeros(OVERHEAT_FRAMES)
for f in range(LUNGE, OVERHEAT_FRAMES):
	over_speed[f] = (film_path[f] - film_path[f - 1]) @ over_directions[f]
over_speed *= smooth((over_frames - LUNGE + 1) / 4)
forward = over_speed > 0
over_speed[forward] *= -over_speed[~forward].sum() / over_speed[forward].sum()
over_path = path[-1] + np.cumsum(over_directions * over_speed[:, None], 0)


# ---- body and wheels in the world


def placeBody(turns, axles, lift, path):
	matrices = np.tile(np.eye(4), (len(turns), 1, 1))
	matrices[:, :3, :3] = turns
	above = -np.einsum("fij,fj->fi", turns, axles)
	above[:, 1] += WHEEL_RADIUS + lift
	matrices[:, :3, 3] = path * FLOOR + above
	return matrices


body = placeBody(body_turns, axles, lift, path)
body[:TOUCH, :3, :3] = lying[:3, :3]
body[:TOUCH, :3, 3] = body_start
over_body = placeBody(
	over_turns, np.tile(axle_end, (OVERHEAT_FRAMES, 1)), 0, over_path
)

wheel_turns = {
	w: headings[TOUCH].T @ unit(film_transform[w][TOUCH][:3, :3]) for w in WHEELS
}


def wheelOnFloor(w, heading, position):
	matrix = np.eye(4)
	side = 1 if w == ZOOM else -1
	matrix[:3, :3] = heading @ wheel_turns[w]
	matrix[:3, 3] = position * FLOOR + heading[:, 0] * side * half_axle
	matrix[1, 3] = WHEEL_RADIUS
	return matrix


def wheelUnfolding(w, f):
	"""Before touchdown, in the body's space: out to the sides first, then down."""
	out, down = smooth((f - (TOUCH - 12)) / 8), smooth((f - (TOUCH - 8)) / 8)
	folded = np.linalg.inv(film_transform[BODY][f]) @ film_transform[w][f]
	landed = np.linalg.inv(body[TOUCH]) @ wheelOnFloor(w, headings[TOUCH], path[TOUCH])
	matrix = np.eye(4)
	share = np.array([out, out, down])
	matrix[:3, 3] = folded[:3, 3] * (1 - share) + landed[:3, 3] * share
	matrix[:3, :3] = rotationMatrix(
		slerp(quaternion(unit(folded[:3, :3])), quaternion(landed[:3, :3]), out)
	)
	return matrix


def drivenTracks(film_worlds, body, headings, path, unfolds):
	camera = np.linalg.inv(film_worlds[CAMERA][0])
	plate = np.linalg.inv(film_worlds[BODY][0]) @ film_worlds[PLATE][0]
	local = np.array([camera @ matrix for matrix in body])
	out = {
		(BODY, "translation"): local[:, :3, 3],
		(BODY, "rotation"): np.array([quaternion(m[:3, :3]) for m in local]),
	}
	for w in WHEELS:
		wheel = []
		for f in range(len(body)):
			if unfolds and f < TOUCH:
				world = body[f] @ wheelUnfolding(w, f)
			else:
				world = wheelOnFloor(w, headings[f], path[f])
			# The focus ring hangs off the plate on the body's back.
			holder = body[f] @ plate if w == FOCUS else body[f]
			wheel.append(np.linalg.inv(holder) @ world)
		wheel = np.array(wheel)
		out[w, "translation"] = wheel[:, :3, 3]
		out[w, "rotation"] = np.array([quaternion(unit(m[:3, :3])) for m in wheel])
	return out


new = {
	"transform": drivenTracks(film_transform, body, headings, path, True),
	"overheat": drivenTracks(film_overheat, over_body, over_headings, over_path, False),
}


# ---- the flaps lie flat in the hood, and only leave it to blink


def blink(at, count):
	x = np.arange(count) - at
	return np.where(x < 0, smooth((x + 4) / 4), 1 - smooth(x / 6)) * np.radians(60)


for flap, sign in zip(FLAPS, (-1, 1)):
	for clip, angle in (
		("transform", blink(BLINK, TRANSFORM_FRAMES)),
		("overheat", np.zeros(OVERHEAT_FRAMES)),
	):
		half = sign * angle / 2
		none = np.zeros(len(half))
		new[clip][flap, "rotation"] = np.stack([np.sin(half), none, none, np.cos(half)], 1)
for clip in new.values():
	for node, kind in clip:
		if kind == "rotation":
			clip[node, kind] = continuous(clip[node, kind])


# ---- the film's keys are straight lines between poses; its motion blur hid the corners


def soften(values, is_rotation, until, sigma):
	if is_rotation:
		values = continuous(values)
	soft = np.stack([blur(column, sigma) for column in values.T], 1)
	exact = smooth((np.arange(len(values)) - until + 5) / 5)[:, None]  # the end pose stays
	out = values * exact + soft * (1 - exact)
	return out / np.linalg.norm(out, axis=1, keepdims=True) if is_rotation else out


for w in WHEELS:
	for kind in ("translation", "rotation"):
		new["transform"][w, kind] = soften(
			new["transform"][w, kind], kind == "rotation", TOUCH, 2
		)
for (node, kind), (times, values) in transform.items():
	if (node, kind) not in new["transform"] and node != CAMERA and len(times) > 1:
		is_rotation = kind == "rotation"
		every_frame = sample(times, values, frames / FPS, is_rotation)
		new["transform"][node, kind] = soften(
			every_frame, is_rotation, TRANSFORM_FRAMES - 1, 1.7
		)

# The film's flaps sit a hair off center and leave gaps at the sides that light leaks
# through. Center them and seat their edges in the hood.
for flap in FLAPS:
	film["nodes"][flap]["translation"][0] = 0.000905
	film["nodes"][flap]["scale"] = [1.035, 1, 1]


# ---- write it out, leaving behind whatever nothing refers to anymore

buffer, views, accessors = bytearray(), [], []
kept, key_times = {}, {}


def keep(i):
	"""Carries an accessor over from the film's file."""
	if i not in kept:
		info = dict(film["accessors"][i])
		view = dict(film["bufferViews"][info["bufferView"]])
		start = view["byteOffset"]
		pad(buffer)
		view["byteOffset"] = len(buffer)
		buffer.extend(film_buffer[start : start + view["byteLength"]])
		views.append(view)
		info["bufferView"] = len(views) - 1
		accessors.append(info)
		kept[i] = len(accessors) - 1
	return kept[i]


def add(values, component, kind, normalized=False, bounds=False):
	pad(buffer)
	views.append({"buffer": 0, "byteOffset": len(buffer), "byteLength": values.nbytes})
	buffer.extend(values.tobytes())
	info = {
		"bufferView": len(views) - 1,
		"componentType": component,
		"count": len(values),
		"type": kind,
	}
	if normalized:
		info["normalized"] = True
	if bounds:
		info["min"], info["max"] = [float(values.min())], [float(values.max())]
	accessors.append(info)
	return len(accessors) - 1


def timesFor(at):
	at = tuple(at)
	if at not in key_times:
		times = np.array(at, "<f4") / np.float32(FPS)
		key_times[at] = add(times, FLOAT, "SCALAR", bounds=True)
	return key_times[at]


for mesh in film["meshes"]:
	for primitive in mesh["primitives"]:
		primitive["indices"] = keep(primitive["indices"])
		primitive["attributes"] = {
			name: keep(i) for name, i in primitive["attributes"].items()
		}
for animation in film["animations"]:
	replaced = new[animation["name"]]
	samplers, channels = [], []

	def addChannel(target, input, output):
		samplers.append({"input": input, "output": output, "interpolation": "LINEAR"})
		channels.append({"sampler": len(samplers) - 1, "target": target})

	for channel in animation["channels"]:
		target = channel["target"]
		if (target["node"], target["path"]) not in replaced:
			sampler = animation["samplers"][channel["sampler"]]
			addChannel(target, keep(sampler["input"]), keep(sampler["output"]))
	for (node, kind), values in replaced.items():
		is_rotation = kind == "rotation"
		at = reduceKeys(values, 0.0008 if is_rotation else 0.00012)
		if is_rotation:
			packed = np.round(values[at] * 32767).astype("<i2")
			output = add(packed, SHORT, "VEC4", normalized=True)
		else:
			output = add(values[at].astype("<f4"), FLOAT, "VEC3")
		addChannel({"node": node, "path": kind}, timesFor(at), output)
	animation["samplers"], animation["channels"] = samplers, channels
for (node, kind), values in new["transform"].items():
	film["nodes"][node][kind] = [float(x) for x in values[0]]
film["accessors"], film["bufferViews"] = accessors, views
save(sys.argv[2], film, buffer)
