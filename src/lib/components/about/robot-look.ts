/**
 * How the Exposure robot is lit and shaded: the studio it reflects, its plastics
 * and metals, ambient occlusion, and the glossy floor it stands on.
 *
 * The canvas is transparent and antialiased, so nothing here is a full-screen
 * effect over the finished picture. Occlusion is worked out first, from depth and
 * normals, and read back inside the materials, where it can darken only the light
 * that comes from the surroundings.
 */
import {
	BackSide,
	BoxGeometry,
	CanvasTexture,
	CircleGeometry,
	Color,
	CustomBlending,
	HalfFloatType,
	LinearFilter,
	LinearMipmapLinearFilter,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	NearestFilter,
	NoBlending,
	Object3D,
	OneFactor,
	OneMinusSrcAlphaFactor,
	OrthographicCamera,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	RepeatWrapping,
	Scene,
	ShaderChunk,
	ShaderMaterial,
	Texture,
	Vector2,
	Vector3,
	WebGLRenderTarget,
	type WebGLRenderer,
} from 'three';

interface Finish {
	color: number;
	metalness: number;
	roughness: number;
	/** A hard, clear layer over the top: gloss paint, or glass. */
	clearcoat?: number;
	clearcoat_roughness?: number;
	/** How uneven the sheen is, from handling. */
	wear: number;
	/** Molded texture you can feel but barely see. */
	grain: number;
}

/** The camcorder's parts, by the material names in the model. */
const FINISHES: Record<string, Finish> = {
	body: { color: 0x474952, metalness: 0.6, roughness: 0.34, wear: 0.2, grain: 0.05 },
	panel: { color: 0x565962, metalness: 0.8, roughness: 0.29, wear: 0.2, grain: 0.035 },
	dark: { color: 0x15161a, metalness: 0.15, roughness: 0.4, wear: 0.18, grain: 0.09 },
	gloss: {
		color: 0x17181d,
		metalness: 0.2,
		roughness: 0.4,
		clearcoat: 1,
		clearcoat_roughness: 0.14,
		wear: 0.12,
		grain: 0.02,
	},
	rubber: { color: 0x131317, metalness: 0, roughness: 0.78, wear: 0.12, grain: 0.14 },
	wheel: { color: 0x3a3c44, metalness: 0.65, roughness: 0.36, wear: 0.2, grain: 0.03 },
	metal: { color: 0xb4b8c2, metalness: 1, roughness: 0.2, wear: 0.12, grain: 0.01 },
	screen: {
		color: 0x000000,
		metalness: 0,
		roughness: 0.4,
		clearcoat: 1,
		clearcoat_roughness: 0.06,
		wear: 0,
		grain: 0,
	},
	lens: {
		color: 0x050508,
		metalness: 0,
		roughness: 0.3,
		clearcoat: 1,
		clearcoat_roughness: 0.03,
		wear: 0,
		grain: 0,
	},
};

/**
 * The wheels are flat discs in the film's model, which hides that they turn. This
 * cuts five windows, a groove and an axle into their faces and leaves the tread rubber.
 */
const WHEEL_PARS = /* glsl */ `
	// How deep the face is cut at this point: 0 is the face, 1 the bottom of a window.
	float wheelCut() {
		vec2 p = vPart.xz / 0.04307;
		float r = length( p );
		float turn = fract( atan( p.y, p.x ) * 5.0 / 6.2831853 );
		float from_spoke = ( 0.5 - abs( turn - 0.5 ) ) * 6.2831853 / 5.0 * r;
		float inside = min( from_spoke - 0.085, min( r - 0.34, 0.76 - r ) );
		float groove = 0.4 * ( 1.0 - smoothstep( 0.008, 0.028, abs( r - 0.87 ) ) );
		float axle = 0.6 * ( 1.0 - smoothstep( 0.09, 0.115, r ) );
		return max( smoothstep( 0.0, 0.035, inside ), max( groove, axle ) );
	}
`;

/** How far the lit floor reaches where there is room for it, in meters. */
const FLOOR_RADIUS = 0.46;
/** The square under the robot that catches contact shadows. */
const CONTACT_SIZE = 0.9;
const OCCLUSION_RADIUS = 0.055;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** A softbox with a hot middle and soft edges, so its reflection has a gradient. */
function softboxTexture() {
	const size = 64;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const image = ctx.createImageData(size, size);
		for (let y = 0; y < size; y++)
			for (let x = 0; x < size; x++) {
				const edge = (n: number) =>
					smooth(Math.min(1, Math.min(n + 0.5, size - n - 0.5) / (size * 0.3)));
				const at = (y * size + x) * 4;
				const value = 255 * edge(x) * edge(y);
				image.data.set([value, value, value, 255], at);
			}
		ctx.putImageData(image, 0, 0);
	}
	return new CanvasTexture(canvas);
}

/** The dark studio around it: violet to the left, cyan to the right, white above. */
function buildEnvironment(renderer: WebGLRenderer) {
	const studio = new Scene();
	const box = new BoxGeometry();
	const map = softboxTexture();
	const room = new Mesh(
		box,
		new MeshBasicMaterial({ color: new Color(0.07, 0.07, 0.09), side: BackSide }),
	);
	room.scale.setScalar(12);
	studio.add(room);
	const softbox = (color: Color, position: Vector3, w: number, h: number) => {
		const panel = new Mesh(
			new PlaneGeometry(w, h),
			new MeshBasicMaterial({ color, map }),
		);
		panel.position.copy(position);
		panel.lookAt(0, 0, 0);
		studio.add(panel);
	};
	softbox(new Color(17, 17, 17.6), new Vector3(0.9, 4.8, 2.4), 5.4, 3.4);
	softbox(new Color(5.4, 4.9, 16), new Vector3(-4.9, 0.9, -1), 2, 6.4);
	softbox(new Color(2.8, 10.5, 11.5), new Vector3(4.9, 0.7, -1.3), 1.7, 6);
	// Two narrow strips in front, for the crisp lines down a rounded edge.
	softbox(new Color(9, 9, 10), new Vector3(-2.6, 1.4, 4.6), 0.7, 5);
	softbox(new Color(3.6, 3.6, 4), new Vector3(3, 0.6, 4.6), 2.6, 3);
	softbox(new Color(3, 2.8, 6), new Vector3(0, 1.4, -5), 6, 1.6);

	const pmrem = new PMREMGenerator(renderer);
	const target = pmrem.fromScene(studio, 0.012);
	pmrem.dispose();
	studio.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		node.geometry.dispose();
		node.material.dispose();
	});
	map.dispose();
	return target;
}

/** Tiling noise. R: broad smudges. G: fine grain. */
function surfaceTexture() {
	const size = 256;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		const image = ctx.createImageData(size, size);
		const layer = (cells: number) => {
			const grid = Array.from({ length: cells * cells }, Math.random);
			return (x: number, y: number) => {
				const u = (x / size) * cells;
				const v = (y / size) * cells;
				const x0 = Math.floor(u);
				const y0 = Math.floor(v);
				const fx = smooth(u - x0);
				const fy = smooth(v - y0);
				const at = (i: number, k: number) => grid[(k % cells) * cells + (i % cells)];
				return (
					(at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
					(at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
				);
			};
		};
		const [a, b, c, d] = [layer(4), layer(9), layer(23), layer(96)];
		for (let y = 0; y < size; y++)
			for (let x = 0; x < size; x++) {
				const broad = a(x, y) * 0.5 + b(x, y) * 0.3 + c(x, y) * 0.2;
				const fine = d(x, y) * 0.6 + Math.random() * 0.4;
				image.data.set([broad * 255, fine * 255, 0, 255], (y * size + x) * 4);
			}
		ctx.putImageData(image, 0, 0);
	}
	const texture = new CanvasTexture(canvas);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = LinearMipmapLinearFilter;
	return texture;
}

const FULLSCREEN_VERTEX = /* glsl */ `
	varying vec2 vUv;
	void main() {
		vUv = uv;
		gl_Position = vec4(position.xy, 0.0, 1.0);
	}
`;

/** View-space normal, and distance from the camera in alpha. */
const GEOMETRY_VERTEX = /* glsl */ `
	varying vec3 vNormalView;
	varying float vDistance;
	void main() {
		vec4 view = modelViewMatrix * vec4(position, 1.0);
		vNormalView = normalMatrix * normal;
		vDistance = -view.z;
		gl_Position = projectionMatrix * view;
	}
`;
const GEOMETRY_FRAGMENT = /* glsl */ `
	varying vec3 vNormalView;
	varying float vDistance;
	void main() {
		gl_FragColor = vec4(normalize(vNormalView), vDistance);
	}
`;

/**
 * Ground-truth ambient occlusion: along a few directions on screen, how high the
 * horizon rises on either side, and how much of the sky that leaves.
 * R: open sky, 0–1. G: how sharply the surface turns outward here. B: distance.
 */
const OCCLUSION_FRAGMENT = /* glsl */ `
	varying vec2 vUv;
	uniform sampler2D uGeometry;
	uniform vec2 uTexel;
	uniform vec2 uHalfView;
	uniform float uRadius;

	vec3 viewPosition(vec2 uv, float d) {
		return vec3((uv * 2.0 - 1.0) * uHalfView * d, -d);
	}
	void main() {
		vec4 here = texture2D(uGeometry, vUv);
		if (here.a == 0.0) {
			gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);
			return;
		}
		vec3 P = viewPosition(vUv, here.a);
		vec3 N = normalize(here.rgb);
		vec3 V = normalize(-P);
		float reach = min(uRadius / (here.a * uHalfView.y * 2.0), 0.14);
		vec2 aspect = vec2(uTexel.x / uTexel.y, 1.0);
		// Repeats every four pixels, which is exactly what the blur averages over.
		ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
		float noise = (float((((cell.x + cell.y) & 3) << 2) + cell.x) + 0.5) / 16.0;
		float jitter = (float((cell.y - cell.x) & 3) + 0.5) / 4.0;

		float sky = 0.0;
		for (int slice = 0; slice < SLICES; slice++) {
			float phi = (float(slice) + noise) * PI / float(SLICES);
			vec3 dir = vec3(cos(phi), sin(phi), 0.0);
			vec3 along = dir - dot(dir, V) * V;
			vec3 axis = normalize(cross(dir, V));
			vec3 flatN = N - axis * dot(N, axis);
			float size = length(flatN);
			float cosN = clamp(dot(flatN, V) / max(size, 1e-4), -1.0, 1.0);
			float n = sign(dot(along, flatN)) * acos(cosN);
			for (int side = 0; side < 2; side++) {
				float way = side == 0 ? -1.0 : 1.0;
				float horizon = -1.0;
				for (int i = 0; i < STEPS; i++) {
					float s = (float(i) + jitter) / float(STEPS);
					vec2 uv = vUv + way * dir.xy * aspect * reach * (s * s + 0.004);
					float d = texture2D(uGeometry, uv).a;
					if (d == 0.0) continue;
					vec3 to = viewPosition(uv, d) - P;
					float far = length(to);
					// What is well in front is in front, not a wall beside us.
					float near = 1.0 - smoothstep(uRadius * 0.55, uRadius * 1.15, far);
					horizon = max(horizon, mix(-1.0, dot(to, V) / max(far, 1e-5), near));
				}
				float h = n + clamp(way * acos(clamp(horizon, -1.0, 1.0)) - n, -PI * 0.5, PI * 0.5);
				sky += size * (cosN + 2.0 * h * sin(n) - cos(2.0 * h - n)) * 0.25;
			}
		}
		sky = clamp(sky / float(SLICES), 0.0, 1.0);

		// Molded parts have a small radius on every edge, and it catches the light.
		vec4 r = texture2D(uGeometry, vUv + vec2(uTexel.x, 0.0));
		vec4 l = texture2D(uGeometry, vUv - vec2(uTexel.x, 0.0));
		vec4 u = texture2D(uGeometry, vUv + vec2(0.0, uTexel.y));
		vec4 b = texture2D(uGeometry, vUv - vec2(0.0, uTexel.y));
		float joined = step(max(max(abs(r.a - here.a), abs(l.a - here.a)),
			max(abs(u.a - here.a), abs(b.a - here.a))), 0.006);
		float edge = joined * clamp((r.x - l.x) + (u.y - b.y), 0.0, 1.0);

		gl_FragColor = vec4(sky, edge, here.a, 1.0);
	}
`;

/** Averages out the noise, without letting one surface bleed onto another. */
const SOFTEN_FRAGMENT = /* glsl */ `
	varying vec2 vUv;
	uniform sampler2D uOcclusion;
	uniform vec2 uTexel;
	void main() {
		vec4 here = texture2D(uOcclusion, vUv);
		float sum = 0.0;
		float weights = 0.0;
		for (int y = -2; y <= 2; y++)
			for (int x = -2; x <= 2; x++) {
				vec4 tap = texture2D(uOcclusion, vUv + vec2(float(x), float(y)) * uTexel);
float w = exp(-abs(tap.b - here.b) * 260.0) * (abs(x) == 2 ? 0.5 : 1.0) * (abs(y) == 2 ? 0.5 : 1.0);
				sum += tap.r * w;
				weights += w;
			}
		gl_FragColor = vec4(sum / max(weights, 1e-4), here.g, here.b, 1.0);
	}
`;

/** Seen from under the floor. R: touching or nearly. G: anywhere overhead. */
const CONTACT_VERTEX = /* glsl */ `
	varying float vHeight;
	void main() {
		vec4 world = modelMatrix * vec4(position, 1.0);
		vHeight = world.y;
		gl_Position = projectionMatrix * viewMatrix * world;
	}
`;
const CONTACT_FRAGMENT = /* glsl */ `
	varying float vHeight;
	void main() {
		float h = max(vHeight, 0.0);
		gl_FragColor = vec4(exp(-h * 70.0), exp(-h * 6.0), 0.0, 1.0);
	}
`;
const CONTACT_BLUR_FRAGMENT = /* glsl */ `
	varying vec2 vUv;
	uniform sampler2D uSource;
	uniform vec2 uStep;
	void main() {
		vec2 sum = vec2(0.0);
		float weights = 0.0;
		for (int i = -8; i <= 8; i++) {
			float t = float(i) / 8.0;
			float w = exp(-t * t * 3.2);
			// Close contact stays tight; the shadow of the whole robot is broad.
			sum.r += texture2D(uSource, vUv + uStep * t * 0.011).r * w;
			sum.g += texture2D(uSource, vUv + uStep * t * 0.085).g * w;
			weights += w;
		}
		gl_FragColor = vec4(sum / weights, 0.0, 1.0);
	}
`;

const FLOOR_VERTEX = /* glsl */ `
	uniform mat4 uMirrorMatrix;
	varying vec3 vWorld;
	varying vec4 vMirror;
	void main() {
		vec4 world = modelMatrix * vec4(position, 1.0);
		vWorld = world.xyz;
		vMirror = uMirrorMatrix * world;
		gl_Position = projectionMatrix * viewMatrix * world;
	}
`;
/** Adds light to the page behind it, and takes some away where the shadow falls. */
const FLOOR_FRAGMENT = /* glsl */ `
	uniform sampler2D uContact;
	uniform sampler2D uMirror;
	uniform float uMirrorAmount;
	uniform vec3 uPool;
	uniform float uReach;
	varying vec3 vWorld;
	varying vec4 vMirror;
	void main() {
		float out_ = clamp(length(vWorld.xz) / uReach, 0.0, 1.0);
		float fade = 1.0 - out_;
		fade = fade * fade * (3.0 - 2.0 * fade);
		vec2 under = vec2(vWorld.x, vWorld.z) / ${CONTACT_SIZE.toFixed(3)} + 0.5;
		vec2 contact = texture2D(uContact, under).rg;
		float shadow = 1.0 - (1.0 - contact.r * 0.98) * (1.0 - contact.g * 0.9);

		vec3 light = uPool * fade * fade * (1.0 - shadow);
		if (uMirrorAmount > 0.0) {
			vec2 uv = vMirror.xy / vMirror.w;
			vec3 image = vec3(0.0);
			float weights = 0.0;
			for (int y = -3; y <= 3; y++)
				for (int x = -1; x <= 1; x++) {
					float w = 1.0 - abs(float(y)) * 0.2;
					image += texture2D(uMirror, uv + vec2(float(x) * 0.0022, float(y) * 0.0034)).rgb * w;
					weights += w;
				}
			image /= weights;
			float slant = 1.0 - abs(normalize(cameraPosition - vWorld).y);
			image *= uMirrorAmount * mix(0.35, 1.0, slant * slant * slant) * fade;
			light += min(image, vec3(4.0));
		}
		gl_FragColor = vec4(light, 1.0);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		gl_FragColor.a = shadow * fade * 0.95;
	}
`;

const SURFACE_PARS = /* glsl */ `
	uniform sampler2D uSurface;
	uniform sampler2D uOcclusion;
	uniform vec2 uOcclusionTexel;
	uniform float uOcclusionOn;
	uniform float uWear;
	uniform float uGrain;
	varying vec3 vPart;
	varying vec3 vPartNormal;
	varying vec3 vStage;

	/* The studio is a few feet away, not at infinity: without this every flat face
	   reflects a single point and comes out one flat color. */
	vec3 roomReflection(vec3 ray) {
		vec3 center = vec3(0.0, 0.16, 0.0);
		vec3 walls = vec3(0.62, 0.5, 0.62);
		vec3 from = vStage - center;
		vec3 far = max((walls - from) / ray, (-walls - from) / ray);
		return normalize(from + ray * min(min(far.x, far.y), far.z));
	}
	vec4 surfaceNoise(float scale) {
		vec3 w = pow(abs(normalize(vPartNormal)), vec3(4.0));
		w /= w.x + w.y + w.z;
		return texture2D(uSurface, vPart.yz * scale) * w.x +
			texture2D(uSurface, vPart.zx * scale) * w.y +
			texture2D(uSurface, vPart.xy * scale) * w.z;
	}
	/* The occlusion is drawn smaller than the picture, so take only the texels that
	   belong to this surface. */
	vec2 surroundings(float d) {
		if (uOcclusionOn < 0.5) return vec2(1.0, 0.0);
		vec2 at = gl_FragCoord.xy * uOcclusionTexel - 0.5;
		vec2 size = vec2(textureSize(uOcclusion, 0));
		vec2 base = floor(at);
		vec2 f = at - base;
		vec2 sum = vec2(0.0);
		float weights = 0.0;
		for (int i = 0; i < 4; i++) {
			vec2 o = vec2(float(i & 1), float(i >> 1));
			vec3 tap = texture2D(uOcclusion, (base + o + 0.5) / size).rgb;
			vec2 mixed = mix(1.0 - f, f, o);
			float w = mixed.x * mixed.y * exp(-abs(tap.b - d) * 220.0) + 1e-5;
			sum += tap.rg * w;
			weights += w;
		}
		return sum / weights;
	}
`;

export interface RobotLook {
	/** Gives a part its finish, by the material name it has in the model. */
	finish(name: string): MeshPhysicalMaterial;
	/** Builds every shader the robot needs, without holding up the page for them. */
	compile(): Promise<void>;
	/** Draws the frame. `burn` is how far the room has filled with light, 0–1. */
	render(burn: number): void;
	resize(width: number, height: number, ratio: number): void;
	/** Drops the mirror image, on a machine that can't keep up. */
	simplify(): void;
	dispose(): void;
}

export function createRobotLook(options: {
	renderer: WebGLRenderer;
	scene: Scene;
	camera: PerspectiveCamera;
	/** Everything that is not the robot itself, such as smoke. */
	extras: Object3D;
	touch: boolean;
}): RobotLook {
	const { renderer, scene, camera, extras, touch } = options;

	const environment = buildEnvironment(renderer);
	scene.environment = environment.texture;
	const surface = surfaceTexture();

	const target = (
		size: number,
		type = HalfFloatType,
		filter: typeof LinearFilter | typeof NearestFilter = LinearFilter,
	) =>
		new WebGLRenderTarget(size, size, {
			type,
			minFilter: filter,
			magFilter: filter,
			depthBuffer: false,
		});
	const geometry_target = target(4, HalfFloatType, NearestFilter);
	geometry_target.depthBuffer = true;
	const occlusion_raw = target(4, HalfFloatType, NearestFilter);
	const occlusion = target(4, HalfFloatType, NearestFilter);
	const contact_size = touch ? 256 : 512;
	const contact_raw = target(contact_size);
	contact_raw.depthBuffer = true;
	const contact_half = target(contact_size);
	const contact = target(contact_size);
	const mirror = target(4);
	mirror.depthBuffer = true;

	const shared = {
		uSurface: { value: surface as Texture },
		uOcclusion: { value: occlusion.texture as Texture },
		uOcclusionTexel: { value: new Vector2(1, 1) },
		uOcclusionOn: { value: 1 },
	};

	// ---- the parts
	const finishes = new Map<string, MeshPhysicalMaterial>();
	function finish(name: string) {
		const made = finishes.get(name);
		if (made) return made;
		const spec = FINISHES[name] ?? FINISHES.body;
		const material = new MeshPhysicalMaterial({
			name,
			color: spec.color,
			metalness: spec.metalness,
			roughness: spec.roughness,
			clearcoat: spec.clearcoat ?? 0,
			clearcoatRoughness: spec.clearcoat_roughness ?? 0,
			// Only the lens's domed front reflects; the picture behind it is flat.
			specularIntensity: name === 'lens' ? 0 : 1,
		});
		const own = { uWear: { value: spec.wear }, uGrain: { value: spec.grain } };
		const glass = name === 'lens';
		const wheel = name === 'wheel';
		material.customProgramCacheKey = () =>
			glass ? 'robot-glass' : wheel ? 'robot-wheel' : 'robot';
		material.onBeforeCompile = (shader) => {
			Object.assign(shader.uniforms, shared, own);
			shader.vertexShader = shader.vertexShader
				.replace(
					'#include <common>',
					'#include <common>\nvarying vec3 vPart;\nvarying vec3 vPartNormal;\nvarying vec3 vStage;',
				)
				.replace(
					'#include <worldpos_vertex>',
					/* glsl */ `#include <worldpos_vertex>
					// The parts are modeled at different scales; meters keep the grain even.
					vPart = position * vec3(length(modelMatrix[0]), length(modelMatrix[1]), length(modelMatrix[2]));
					vPartNormal = normal;
					vStage = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
				);
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', `#include <common>\n${SURFACE_PARS}`)
				.replace(
					'#include <envmap_physical_pars_fragment>',
					ShaderChunk.envmap_physical_pars_fragment.replace(
						'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
						'reflectVec = roomReflection( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ) );',
					),
				)
				.replace(
					'#include <roughnessmap_fragment>',
					/* glsl */ `#include <roughnessmap_fragment>
					vec2 around = surroundings( vViewPosition.z );
					float worn = around.y;
					float smudge = surfaceNoise( 9.0 ).r - 0.5;
					roughnessFactor = clamp( roughnessFactor + smudge * uWear * 2.0 - worn * 0.12, 0.05, 1.0 );
					diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 2.4 + 0.025, worn * 0.7 );`,
				)
				.replace(
					'#include <normal_fragment_maps>',
					/* glsl */ `#include <normal_fragment_maps>
					{
						vec2 bump = vec2( surfaceNoise( 46.0 ).g, surfaceNoise( 57.0 ).g ) - 0.5;
						normal = normalize( normal + vec3( bump, 0.0 ) * uGrain );
					}`,
				)
				.replace(
					'#include <aomap_fragment>',
					/* glsl */ `{
						float open = pow( around.x, 1.35 );
						float facing = saturate( dot( geometryNormal, geometryViewDir ) );
						reflectedLight.indirectDiffuse *= open;
						reflectedLight.indirectSpecular *= computeSpecularOcclusion( facing, open, material.roughness );
						// A deep corner is shaded from the lamps too.
						float lamps = mix( 0.35, 1.0, open );
						reflectedLight.directDiffuse *= lamps;
						reflectedLight.directSpecular *= lamps;
						#ifdef USE_CLEARCOAT
							clearcoatSpecularIndirect *= computeSpecularOcclusion( facing, open, material.clearcoatRoughness );
						#endif
					}`,
				);
			if (wheel) {
				shader.fragmentShader = shader.fragmentShader
					.replace('void main() {', `${WHEEL_PARS}\nvoid main() {`)
					.replace(
						'#include <metalnessmap_fragment>',
						/* glsl */ `#include <metalnessmap_fragment>
						bool face = abs( vPartNormal.y ) > 0.5;
						float cut = face ? wheelCut() : 0.0;
						float rubber = face ? cut : 1.0;
						diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.006 ), rubber );
						roughnessFactor = mix( roughnessFactor, 0.78, rubber );
						metalnessFactor *= 1.0 - rubber;`,
					)
					.replace(
						'#include <clearcoat_normal_fragment_begin>',
						/* glsl */ `#include <clearcoat_normal_fragment_begin>
						if ( face ) {
							// Slope the edges of the cuts, so they catch the light.
							vec3 right = dFdx( -vViewPosition );
							vec3 up = dFdy( -vViewPosition );
							vec3 r1 = cross( up, normal );
							vec3 r2 = cross( normal, right );
							float det = dot( right, r1 );
							vec3 slope = sign( det ) * ( dFdx( cut ) * r1 + dFdy( cut ) * r2 ) * -0.0011;
							normal = normalize( abs( det ) * normal - slope );
						}`,
					);
			}
			if (glass) {
				// The front element is a dome: bend the reflection, not the picture.
				shader.fragmentShader = shader.fragmentShader
					.replace(
						'#include <opaque_fragment>',
						/* glsl */ `// Coated glass: most of the light goes in, so the picture stays clear.
						outgoingLight = totalEmissiveRadiance + ( outgoingLight - totalEmissiveRadiance ) * 0.4;
						#include <opaque_fragment>`,
					)
					.replace(
						'#include <clearcoat_normal_fragment_maps>',
						/* glsl */ `#include <clearcoat_normal_fragment_maps>
					{
						vec2 dome = ( vEmissiveMapUv - 0.5 ) * 1.5;
						vec3 across = normalize( dFdx( vViewPosition ) * dFdy( dome.y ) - dFdy( vViewPosition ) * dFdx( dome.y ) );
						vec3 down = normalize( dFdy( vViewPosition ) * dFdx( dome.x ) - dFdx( vViewPosition ) * dFdy( dome.x ) );
						// Strongly curved, so a lamp is a small glint and not a pane of white.
						clearcoatNormal = normalize( clearcoatNormal - ( across * dome.x + down * dome.y ) * 1.4 );
					}`,
					);
			}
		};
		finishes.set(name, material);
		return material;
	}

	// ---- full-screen steps
	const quad = new Mesh(new PlaneGeometry(2, 2));
	quad.frustumCulled = false;
	const quad_scene = new Scene();
	quad_scene.add(quad);
	const quad_camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
	const pass = (material: ShaderMaterial, into: WebGLRenderTarget) => {
		quad.material = material;
		renderer.setRenderTarget(into);
		renderer.render(quad_scene, quad_camera);
	};
	const shader = (
		vertexShader: string,
		fragmentShader: string,
		uniforms: ShaderMaterial['uniforms'] = {},
		defines: Record<string, number> = {},
	) =>
		new ShaderMaterial({
			vertexShader,
			fragmentShader,
			uniforms,
			defines,
			blending: NoBlending,
		});

	const texel = { value: new Vector2(1, 1) };
	const geometry_material = shader(GEOMETRY_VERTEX, GEOMETRY_FRAGMENT);
	const occlusion_material = shader(
		FULLSCREEN_VERTEX,
		OCCLUSION_FRAGMENT.replaceAll('PI', '3.14159265'),
		{
			uGeometry: { value: geometry_target.texture },
			uTexel: texel,
			uHalfView: { value: new Vector2(1, 1) },
			uRadius: { value: OCCLUSION_RADIUS },
		},
		{ SLICES: touch ? 2 : 3, STEPS: touch ? 4 : 6 },
	);
	const soften_material = shader(FULLSCREEN_VERTEX, SOFTEN_FRAGMENT, {
		uOcclusion: { value: occlusion_raw.texture },
		uTexel: texel,
	});
	const contact_material = shader(CONTACT_VERTEX, CONTACT_FRAGMENT);
	const contact_blur = shader(FULLSCREEN_VERTEX, CONTACT_BLUR_FRAGMENT, {
		uSource: { value: contact_raw.texture as Texture },
		uStep: { value: new Vector2(1, 0) },
	});
	/** Lies on its back under the floor, looking up. */
	const half = CONTACT_SIZE / 2;
	const contact_camera = new OrthographicCamera(-half, half, half, -half, 0, 0.6);
	contact_camera.position.set(0, -0.01, 0);
	contact_camera.up.set(0, 0, 1);
	contact_camera.lookAt(0, 1, 0);
	contact_camera.updateMatrixWorld();

	// ---- the floor
	const mirror_camera = new PerspectiveCamera();
	mirror_camera.matrixAutoUpdate = false;
	mirror_camera.matrixWorldAutoUpdate = false;
	const mirror_matrix = new Matrix4();
	const floor_material = new ShaderMaterial({
		vertexShader: FLOOR_VERTEX,
		fragmentShader: FLOOR_FRAGMENT,
		uniforms: {
			uContact: { value: contact.texture },
			uMirror: { value: mirror.texture },
			uMirrorAmount: { value: 0.4 },
			uMirrorMatrix: { value: mirror_matrix },
			uReach: { value: FLOOR_RADIUS },
			uPool: { value: new Color(0.03, 0.03, 0.075) },
		},
		transparent: true,
		depthWrite: false,
		blending: CustomBlending,
		blendSrc: OneFactor,
		blendDst: OneMinusSrcAlphaFactor,
	});
	const floor = new Mesh(new CircleGeometry(FLOOR_RADIUS, 64), floor_material);
	floor.rotation.x = -Math.PI / 2;
	floor.renderOrder = -1;
	scene.add(floor);

	const BIAS = new Matrix4().set(
		0.5,
		0,
		0,
		0.5,
		0,
		0.5,
		0,
		0.5,
		0,
		0,
		0.5,
		0.5,
		0,
		0,
		0,
		1,
	);
	const FLIP = new Matrix4().makeScale(1, -1, 1);
	function renderMirror() {
		// The world turned upside down through the floor. The picture is flipped as
		// well, which keeps triangles facing the way the renderer expects.
		mirror_camera.projectionMatrix.multiplyMatrices(FLIP, camera.projectionMatrix);
		mirror_camera.projectionMatrixInverse.copy(mirror_camera.projectionMatrix).invert();
		mirror_camera.matrixWorld.multiplyMatrices(FLIP, camera.matrixWorld);
		mirror_camera.matrixWorldInverse.copy(mirror_camera.matrixWorld).invert();
		mirror_matrix
			.copy(BIAS)
			.multiply(mirror_camera.projectionMatrix)
			.multiply(mirror_camera.matrixWorldInverse);
		renderer.setRenderTarget(mirror);
		renderer.clear();
		renderer.render(scene, mirror_camera);
	}

	/** The widest circle of floor that stays inside the picture, so its light always
	 *  dies away before the canvas ends. */
	const rim = new Vector3();
	function floorReach() {
		let reach = FLOOR_RADIUS;
		for (; reach > 0.12; reach -= 0.01) {
			const fits = [0, 0.4, 0.8, 1.2, Math.PI / 2].every((angle) => {
				rim.set(Math.cos(angle) * reach, 0, Math.sin(angle) * reach).project(camera);
				return Math.abs(rim.x) < 1 && rim.y > -1;
			});
			if (fits) break;
		}
		return reach;
	}

	let mirrored = true;
	return {
		finish,
		async compile() {
			// A shader drawn into a texture is a different program from the same one
			// drawn on screen, so the mirror's and the screen's are both asked for.
			// Whatever is left out here compiles in the first frame instead, and the
			// page stops until it has.
			const steps = new Scene();
			for (const material of [
				geometry_material,
				occlusion_material,
				soften_material,
				contact_material,
				contact_blur,
			])
				steps.add(new Mesh(quad.geometry, material));
			renderer.setRenderTarget(mirror);
			const offscreen = [
				renderer.compileAsync(steps, quad_camera),
				renderer.compileAsync(scene, camera),
			];
			renderer.setRenderTarget(null);
			await Promise.all(offscreen);
			await renderer.compileAsync(scene, camera);
		},
		render(burn) {
			const shadows = renderer.shadowMap.autoUpdate;
			floor.visible = false;
			extras.visible = false;

			scene.overrideMaterial = geometry_material;
			renderer.shadowMap.autoUpdate = false;
			renderer.setRenderTarget(geometry_target);
			renderer.clear();
			renderer.render(scene, camera);
			scene.overrideMaterial = contact_material;
			renderer.setRenderTarget(contact_raw);
			renderer.clear();
			renderer.render(scene, contact_camera);
			scene.overrideMaterial = null;

			const view = Math.tan((camera.fov * Math.PI) / 360);
			occlusion_material.uniforms.uHalfView.value.set(view * camera.aspect, view);
			pass(occlusion_material, occlusion_raw);
			pass(soften_material, occlusion);
			contact_blur.uniforms.uSource.value = contact_raw.texture;
			contact_blur.uniforms.uStep.value.set(1, 0);
			pass(contact_blur, contact_half);
			contact_blur.uniforms.uSource.value = contact_half.texture;
			contact_blur.uniforms.uStep.value.set(0, 1);
			pass(contact_blur, contact);

			renderer.shadowMap.autoUpdate = shadows;
			renderer.shadowMap.needsUpdate = true;
			if (mirrored) {
				shared.uOcclusionOn.value = 0;
				renderMirror();
				shared.uOcclusionOn.value = 1;
				// Nothing has moved since: the key light's shadow is still good.
				renderer.shadowMap.autoUpdate = false;
			}
			floor.visible = true;
			extras.visible = true;
			// The room fills with light, and the floor with it.
			floor_material.uniforms.uPool.value.setRGB(
				0.03 + burn * 0.06,
				0.03 + burn * 0.06,
				0.075 + burn * 0.01,
			);
			floor_material.uniforms.uReach.value = floorReach();
			renderer.setRenderTarget(null);
			renderer.render(scene, camera);
			renderer.shadowMap.autoUpdate = shadows;
		},
		resize(width, height, ratio) {
			// Occlusion is soft, so it is worked out at no more than one per CSS pixel.
			const scale = touch ? 0.85 : 1;
			const w = Math.max(4, Math.round(width * scale));
			const h = Math.max(4, Math.round(height * scale));
			for (const each of [geometry_target, occlusion_raw, occlusion]) each.setSize(w, h);
			texel.value.set(1 / w, 1 / h);
			const drawn = Math.floor(width * ratio);
			const drawn_height = Math.floor(height * ratio);
			shared.uOcclusionTexel.value.set(w / drawn, h / drawn_height);
			mirror.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1));
		},
		simplify() {
			mirrored = false;
			floor_material.uniforms.uMirrorAmount.value = 0;
		},
		dispose() {
			for (const each of [
				environment,
				geometry_target,
				occlusion_raw,
				occlusion,
				contact_raw,
				contact_half,
				contact,
				mirror,
				surface,
				geometry_material,
				occlusion_material,
				soften_material,
				contact_material,
				contact_blur,
				floor_material,
				floor.geometry,
				quad.geometry,
				...finishes.values(),
			])
				each.dispose();
		},
	};
}
