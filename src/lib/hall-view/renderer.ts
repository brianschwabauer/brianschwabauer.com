/**
 * Draws a cylindrical panorama with real perspective: every pixel's ray is
 * turned into an angle around the cylinder and a height on it, the way
 * QuickTime VR did it. Two texture slots, so one node can crossfade into the
 * next with both images facing the same way.
 */

const VERTEX = `#version 300 es
in vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_a;
uniform sampler2D u_b;
uniform vec2 u_res;
uniform vec2 u_f;
uniform float u_pitch;
uniform vec2 u_yaw;
uniform vec2 u_rh;
uniform float u_mix;
out vec4 color;
const float TAU = 6.28318530718;

vec4 slot(sampler2D image, float f, float yaw, float rh, vec2 p) {
	float c = cos(u_pitch);
	float s = sin(u_pitch);
	float up = p.y * c + f * s;
	float ahead = f * c - p.y * s;
	float turn = atan(p.x, ahead) / TAU;
	float rise = up / length(vec2(p.x, ahead));
	return texture(image, vec2(fract(yaw + turn), 0.5 - rise * rh));
}

void main() {
	vec2 p = gl_FragCoord.xy - 0.5 * u_res;
	vec4 a = slot(u_a, u_f.x, u_yaw.x, u_rh.x, p);
	if (u_mix <= 0.0) {
		color = a;
		return;
	}
	color = mix(a, slot(u_b, u_f.y, u_yaw.y, u_rh.y, p), u_mix);
}`;

export interface PanoramaSlot {
	/** Image u (0–1) at the center of the view. */
	yaw: number;
	/** Cylinder radius over image height: width / (2π · height). */
	rh: number;
	/** Focal length in drawing-buffer pixels. */
	f: number;
}

export interface PanoramaView {
	pitch: number;
	a: PanoramaSlot;
	b: PanoramaSlot;
	/** 0 shows slot a, 1 shows slot b. */
	mix: number;
}

export class PanoramaRenderer {
	readonly max_texture: number;
	private gl: WebGL2RenderingContext;
	private program: WebGLProgram;
	private textures: WebGLTexture[];
	private uniforms: Record<string, WebGLUniformLocation | null> = {};

	constructor(canvas: HTMLCanvasElement) {
		const gl = canvas.getContext('webgl2', {
			alpha: false,
			antialias: false,
			depth: false,
			stencil: false,
		});
		if (!gl) throw { status: 500, message: 'WebGL 2 is not available' };
		this.gl = gl;
		this.max_texture = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

		const program = gl.createProgram();
		for (const [type, source] of [
			[gl.VERTEX_SHADER, VERTEX],
			[gl.FRAGMENT_SHADER, FRAGMENT],
		] as const) {
			const shader = gl.createShader(type);
			if (!shader) throw { status: 500, message: 'Could not create a shader' };
			gl.shaderSource(shader, source);
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
				throw { status: 500, message: gl.getShaderInfoLog(shader) ?? 'Shader failed' };
			}
			gl.attachShader(program, shader);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			throw { status: 500, message: gl.getProgramInfoLog(program) ?? 'Program failed' };
		}
		this.program = program;
		gl.useProgram(program);

		// One triangle that covers the screen.
		const buffer = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
		gl.bufferData(
			gl.ARRAY_BUFFER,
			new Float32Array([-1, -1, 3, -1, -1, 3]),
			gl.STATIC_DRAW,
		);
		const pos = gl.getAttribLocation(program, 'a_pos');
		gl.enableVertexAttribArray(pos);
		gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

		for (const name of [
			'u_a',
			'u_b',
			'u_res',
			'u_f',
			'u_pitch',
			'u_yaw',
			'u_rh',
			'u_mix',
		]) {
			this.uniforms[name] = gl.getUniformLocation(program, name);
		}
		gl.uniform1i(this.uniforms.u_a, 0);
		gl.uniform1i(this.uniforms.u_b, 1);

		this.textures = [this.createTexture(), this.createTexture()];
	}

	private createTexture() {
		const gl = this.gl;
		const texture = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, texture);
		// Repeat across the seam so 359° blends into 0°. No mipmaps: the view
		// always magnifies, and a mip pick at the seam would draw a line there.
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		const black = new Uint8Array([0, 0, 0, 255]);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, black);
		return texture;
	}

	/** Upload an image into slot 0 (a) or 1 (b). */
	upload(slot: 0 | 1, image: ImageBitmap) {
		const gl = this.gl;
		gl.activeTexture(slot === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, this.textures[slot]);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
	}

	/** Swap the slots, so what was showing in b is now a. */
	swap() {
		this.textures.reverse();
	}

	draw(view: PanoramaView) {
		const gl = this.gl;
		const { width, height } = gl.canvas;
		gl.viewport(0, 0, width, height);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.textures[0]);
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, this.textures[1]);
		gl.uniform2f(this.uniforms.u_res, width, height);
		gl.uniform2f(this.uniforms.u_f, view.a.f, view.b.f);
		gl.uniform1f(this.uniforms.u_pitch, view.pitch);
		gl.uniform2f(this.uniforms.u_yaw, view.a.yaw, view.b.yaw);
		gl.uniform2f(this.uniforms.u_rh, view.a.rh, view.b.rh);
		gl.uniform1f(this.uniforms.u_mix, view.mix);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	destroy() {
		const gl = this.gl;
		for (const texture of this.textures) gl.deleteTexture(texture);
		gl.deleteProgram(this.program);
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}
