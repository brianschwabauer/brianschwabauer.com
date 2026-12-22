"""Reads meshes, hierarchy and animation out of a 3ds Max scene, without 3ds Max.

A `.max` file is an OLE container (7z opens it) whose `Scene` stream is a tree of
chunks: a 16-bit id, a size, then either data or more chunks. Every object in the
scene is one top-level chunk, and refers to the others by their position in the file.
`ClassDirectory3` says what kind of object each chunk is.

The format isn't documented. This covers what the camera robot from Exposure uses:
editable meshes, position/rotation/scale controllers and Bezier keys. Anything else
raises or reads as missing.
"""

import gzip
import math
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np

TICKS_PER_FRAME = 160

# Chunk ids
CLASS_ENTRY, CLASS_NAME, CLASS_HEADER = 0x2040, 0x2042, 0x2060
REFS_LIST, REFS_MAP = 0x2034, 0x2035
NODE_PARENT, NODE_NAME = 0x960, 0x962
OFFSET_POSITION, OFFSET_ROTATION, OFFSET_SCALE = 0x96A, 0x96B, 0x96C
FLOAT_VALUE, FLOAT_KEYS = 0x2501, 0x2525
SCALE_VALUE, SCALE_KEYS = 0x2505, 0x2528
MESH, MESH_FACES, MESH_VERTICES = 0x8FE, 0x912, 0x914
MESH_UVS, MESH_UV_FACES = 0x2394, 0x2396

NO_SCALE = (1, 1, 1, 0, 0, 0, 1)


class Chunk:
	__slots__ = ("id", "data", "children")

	def __init__(self, id, data, children):
		self.id, self.data, self.children = id, data, children

	def first(self, id):
		return next((c for c in self.children or [] if c.id == id), None)


def parseChunks(data, start=0, end=None):
	end = len(data) if end is None else end
	chunks = []
	while start < end:
		id, size = struct.unpack_from("<HI", data, start)
		header = 6
		# The top bit of the size marks a chunk that holds chunks. A size of zero
		# means the real one follows, in 64 bits.
		if size == 0:
			size = struct.unpack_from("<Q", data, start + 6)[0]
			header = 14
			nested = size >> 63
			size &= (1 << 63) - 1
		else:
			nested = size >> 31
			size &= 0x7FFFFFFF
		if nested:
			chunks.append(Chunk(id, None, parseChunks(data, start + header, start + size)))
		else:
			chunks.append(Chunk(id, data[start + header : start + size], None))
		start += size
	return chunks


def loadStream(path):
	data = path.read_bytes()
	if data[:2] == b"\x1f\x8b":
		data = gzip.decompress(data)
	return parseChunks(data)


def text(data):
	return data.decode("utf-16le", errors="replace").rstrip("\0")


def quaternionMatrix(q):
	"""3ds Max stores rotations the other way around, hence the flipped signs."""
	length = math.sqrt(sum(a * a for a in q)) or 1
	x, y, z, w = [a / length for a in q]
	x, y, z = -x, -y, -z
	return np.array(
		[
			[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
			[2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
			[2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
		]
	)


def bezier(u, p0, c0, c1, p1):
	return (
		(1 - u) ** 3 * p0
		+ 3 * (1 - u) ** 2 * u * c0
		+ 3 * (1 - u) * u * u * c1
		+ u**3 * p1
	)


class Mesh:
	def __init__(self, vertices, faces, uvs, uv_faces):
		self.vertices = vertices
		self.triangles = faces[:, :3].astype(int)
		self.smoothing = faces[:, 3]
		self.material_ids = (faces[:, 4] >> 16).astype(int)
		self.uvs, self.uv_triangles = uvs, uv_faces


class MaxScene:
	"""Nodes are identified by their position in the file. Times are in ticks."""

	def __init__(self, path):
		with tempfile.TemporaryDirectory() as folder:
			subprocess.run(
				["7z", "x", "-y", f"-o{folder}", str(path)],
				check=True,
				stdin=subprocess.DEVNULL,
				stdout=subprocess.DEVNULL,
			)
			directory = loadStream(Path(folder, "ClassDirectory3"))
			self.objects = loadStream(Path(folder, "Scene"))[0].children
		self.class_names = [
			text(c.first(CLASS_NAME).data) for c in directory if c.id == CLASS_ENTRY
		]
		self.nodes = [
			i for i in range(len(self.objects)) if self.className(i) == "Node"
		]
		self.name = {i: text(self.objects[i].first(NODE_NAME).data) for i in self.nodes}
		self.parent = {
			i: struct.unpack_from("<I", self.objects[i].first(NODE_PARENT).data)[0]
			for i in self.nodes
		}
		self.key_cache = {}

	def className(self, i):
		id = self.objects[i].id
		return self.class_names[id] if id < len(self.class_names) else f"?{id:x}"

	def refs(self, i):
		"""What an object refers to, by slot."""
		for chunk in self.objects[i].children or []:
			if chunk.id in (REFS_LIST, REFS_MAP):
				values = struct.unpack(f"<{len(chunk.data) // 4}i", chunk.data)
				if chunk.id == REFS_LIST:
					return dict(enumerate(values))
				return dict(zip(values[1::2], values[2::2]))
		return {}

	def ref(self, i, slot):
		return self.refs(i).get(slot, -1)

	def keys(self, i, keys_id, value_id, layout, fallback):
		"""A controller's keys, and the value it holds when it has none."""
		if i not in self.key_cache:
			keys, value = self.objects[i].first(keys_id), self.objects[i].first(value_id)
			self.key_cache[i] = (
				list(struct.iter_unpack(layout, keys.data)) if keys else [],
				struct.unpack(f"<{len(value.data) // 4}f", value.data)
				if value
				else fallback,
			)
		return self.key_cache[i]

	def floatAt(self, i, time):
		if i < 0:
			return 0.0
		if self.className(i) != "Bezier Float":
			raise ValueError(f"Can't read a {self.className(i)} controller")
		# time, flags, value, tangent in, tangent out, handle in, handle out
		keys, value = self.keys(i, FLOAT_KEYS, FLOAT_VALUE, "<iI5f", (0.0,))
		if not keys:
			return value[0]
		if time <= keys[0][0]:
			return keys[0][2]
		if time >= keys[-1][0]:
			return keys[-1][2]
		for a, b in zip(keys, keys[1:]):
			if a[0] <= time <= b[0]:
				span = b[0] - a[0]
				u = (time - a[0]) / span
				return bezier(
					u, a[2], a[2] + a[4] * span * a[6], b[2] + b[3] * span * b[5], b[2]
				)

	def scaleAt(self, i, time):
		"""Scale along x, y and z, then the quaternion of the axes it applies to."""
		if i < 0:
			return NO_SCALE
		# time, flags, scale (3), axes (4), tangent in (7), tangent out (7),
		# handle in (7), handle out (7)
		keys, value = self.keys(i, SCALE_KEYS, SCALE_VALUE, "<iI35f", NO_SCALE)
		if not keys:
			return value
		if time <= keys[0][0]:
			return keys[0][2:9]
		if time >= keys[-1][0]:
			return keys[-1][2:9]
		for a, b in zip(keys, keys[1:]):
			if a[0] <= time <= b[0]:
				span = b[0] - a[0]
				u = (time - a[0]) / span
				scale = [
					bezier(
						u,
						a[2 + c],
						a[2 + c] + a[16 + c] * span * a[30 + c],
						b[2 + c] + b[9 + c] * span * b[23 + c],
						b[2 + c],
					)
					for c in range(3)
				]
				q0, q1 = np.array(a[5:9]), np.array(b[5:9])
				q1 = q1 if q0 @ q1 >= 0 else -q1
				return (*scale, *(q0 * (1 - u) + q1 * u))

	def local(self, i, time):
		controller = self.ref(i, 0)
		position, rotation, scale = (self.ref(controller, k) for k in range(3))
		while position >= 0 and self.className(position) == "Position List":
			active = self.ref(position, 2)
			position = active if active >= 0 else self.ref(position, 0)
		angles = [self.floatAt(self.ref(rotation, k), time) for k in range(3)]
		cx, cy, cz = [math.cos(a) for a in angles]
		sx, sy, sz = [math.sin(a) for a in angles]
		x = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
		y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
		z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
		stretch = self.scaleAt(scale, time)
		axes = quaternionMatrix(stretch[3:])
		matrix = np.eye(4)
		matrix[:3, :3] = (z @ y @ x) @ (axes @ np.diag(stretch[:3]) @ axes.T)
		matrix[:3, 3] = [self.floatAt(self.ref(position, k), time) for k in range(3)]
		return matrix

	def world(self, i, time):
		matrix = np.eye(4)
		while i in self.name:
			matrix = self.local(i, time) @ matrix
			i = self.parent[i]
		return matrix

	def offset(self, i):
		"""From the mesh's own space to its node's."""
		node = self.objects[i]
		position = struct.unpack("<3f", node.first(OFFSET_POSITION).data)
		rotation = struct.unpack("<4f", node.first(OFFSET_ROTATION).data)
		scale = struct.unpack("<7f", node.first(OFFSET_SCALE).data)
		axes = quaternionMatrix(scale[3:])
		matrix = np.eye(4)
		matrix[:3, :3] = quaternionMatrix(rotation) @ (
			axes @ np.diag(scale[:3]) @ axes.T
		)
		matrix[:3, 3] = position
		return matrix

	def mesh(self, i):
		"""The node's editable mesh, under whatever modifiers sit on it."""
		target = self.ref(i, 1)
		while target >= 0 and self.className(target) != "Editable Mesh":
			target = next(
				(
					r
					for r in self.refs(target).values()
					if r >= 0 and self.className(r) == "Editable Mesh"
				),
				-1,
			)
		if target < 0:
			return None
		chunk = self.objects[target].first(MESH)

		def table(id, kind, columns):
			part = chunk.first(id)
			if part is None:
				return None
			return np.frombuffer(part.data, kind, offset=4).reshape(-1, columns)

		return Mesh(
			table(MESH_VERTICES, "<f4", 3),
			table(MESH_FACES, "<u4", 5),
			table(MESH_UVS, "<f4", 3),
			table(MESH_UV_FACES, "<u4", 3),
		)
