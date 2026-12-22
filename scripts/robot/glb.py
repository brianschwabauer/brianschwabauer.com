"""Reading and writing the bits of glTF the robot uses."""

import gzip
import json
import struct

import numpy as np

FLOAT, SHORT, BYTE, UNSIGNED_SHORT = 5126, 5122, 5120, 5123
KINDS = {FLOAT: "<f4", SHORT: "<i2", BYTE: "<i1", UNSIGNED_SHORT: "<u2"}
COLUMNS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
FPS = 30


def load(path):
	"""A `.glb`, or a gzipped one."""
	with open(path, "rb") as file:
		data = file.read()
	if data[:2] == b"\x1f\x8b":
		data = gzip.decompress(data)
	size = struct.unpack_from("<I", data, 12)[0]
	return json.loads(data[20 : 20 + size]), data[28 + size :]


def save(path, gltf, buffer):
	"""Gzipped when the name doesn't end in `.glb`."""
	pad(buffer)
	gltf["buffers"] = [{"byteLength": len(buffer)}]
	header = json.dumps(gltf, separators=(",", ":")).encode()
	header += b" " * (-len(header) % 4)
	data = (
		struct.pack("<4sII", b"glTF", 2, 28 + len(header) + len(buffer))
		+ struct.pack("<I4s", len(header), b"JSON")
		+ header
		+ struct.pack("<I4s", len(buffer), b"BIN\0")
		+ bytes(buffer)
	)
	if not path.endswith(".glb"):
		data = gzip.compress(data, 9, mtime=0)
	with open(path, "wb") as file:
		file.write(data)
	print(path, len(data), "bytes")


def pad(buffer):
	while len(buffer) % 4:
		buffer.append(0)


def accessor(gltf, buffer, i):
	info = gltf["accessors"][i]
	view = gltf["bufferViews"][info["bufferView"]]
	columns = COLUMNS[info["type"]]
	values = (
		np.frombuffer(
			buffer,
			KINDS[info["componentType"]],
			info["count"] * columns,
			view.get("byteOffset", 0),
		)
		.reshape(-1, columns)
		.astype(float)
	)
	if info.get("normalized"):
		values = values / {SHORT: 32767, BYTE: 127}[info["componentType"]]
	return values


def continuous(quaternions):
	"""The same rotations, with no sign flips between neighbors."""
	quaternions = quaternions.copy()
	for i in range(1, len(quaternions)):
		if quaternions[i] @ quaternions[i - 1] < 0:
			quaternions[i] = -quaternions[i]
	return quaternions


def sample(times, values, at, is_rotation):
	if is_rotation:
		values = continuous(values)
	out = np.stack([np.interp(at, times, column) for column in values.T], 1)
	if is_rotation:
		out /= np.linalg.norm(out, axis=1, keepdims=True)
	return out


def tracks(gltf, buffer, name):
	"""One animation, as (node, path) -> (times, values)."""
	animation = next(a for a in gltf["animations"] if a["name"] == name)
	out = {}
	for channel in animation["channels"]:
		sampler = animation["samplers"][channel["sampler"]]
		target = channel["target"]
		out[target["node"], target["path"]] = (
			accessor(gltf, buffer, sampler["input"])[:, 0],
			accessor(gltf, buffer, sampler["output"]),
		)
	return out


def rotationMatrix(q):
	x, y, z, w = q
	return np.array(
		[
			[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
			[2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
			[2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
		]
	)


def parents(gltf):
	return {c: i for i, n in enumerate(gltf["nodes"]) for c in n.get("children", [])}


def worlds(gltf, moves, frames):
	"""Every node's world matrix on every frame."""
	parent = parents(gltf)
	at = np.arange(frames) / FPS
	local = np.zeros((len(gltf["nodes"]), frames, 4, 4))
	for i, node in enumerate(gltf["nodes"]):
		pose = {}
		for path, rest in (
			("translation", [0, 0, 0]),
			("rotation", [0, 0, 0, 1]),
			("scale", [1, 1, 1]),
		):
			if (i, path) in moves:
				pose[path] = sample(*moves[i, path], at, path == "rotation")
			else:
				pose[path] = np.tile(node.get(path, rest), (frames, 1))
		for f in range(frames):
			local[i, f] = np.eye(4)
			local[i, f, :3, :3] = rotationMatrix(pose["rotation"][f]) * pose["scale"][f]
			local[i, f, :3, 3] = pose["translation"][f]
	out = {}

	def world(i):
		if i not in out:
			out[i] = local[i] if i not in parent else world(parent[i]) @ local[i]
		return out[i]

	for i in range(len(local)):
		world(i)
	return out


def reduceKeys(values, tolerance):
	"""The frames worth keeping: straight lines between them stay within tolerance."""
	if abs(values - values[0]).max() <= tolerance:
		return [0]
	kept, start, last = [0], 0, len(values) - 1
	while start < last:
		end = last
		while end > start + 1:
			u = (np.arange(start, end + 1) - start) / (end - start)
			line = values[start] + (values[end] - values[start]) * u[:, None]
			if abs(values[start : end + 1] - line).max() <= tolerance:
				break
			end -= 1
		kept.append(end)
		start = end
	return kept
