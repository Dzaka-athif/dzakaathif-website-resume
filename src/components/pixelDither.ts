/* Shared by the house and the walk: the last step of the 3D pixel-art look. */

/* ------------------------------------------------------------------ */
/* Ordered (Bayer 4×4) dither + colour quantisation, applied per pixel  */
/* block so it lines up with the pixelated render.                      */
/* ------------------------------------------------------------------ */

export const DitherShader = {
  uniforms: {
    tDiffuse: { value: null },
    pixelSize: { value: 3 },
    levels: { value: 7 },
    strength: { value: 1 },
    /* How much of the picture is in, 0 to 1: below 1 it comes in through the same dither, from the bottom up, and
       what is not in yet is see-through (on a canvas with alpha, the page behind shows) */
    reveal: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float pixelSize;
    uniform float levels;
    uniform float strength;
    uniform float reveal;
    varying vec2 vUv;

    float bayer4(vec2 p) {
      int x = int(mod(p.x, 4.0));
      int y = int(mod(p.y, 4.0));
      int i = x + y * 4;
      float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
      return m[i] / 16.0;
    }

    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 cell = floor(gl_FragCoord.xy / pixelSize);
      float t = bayer4(cell) - 0.5;
      vec3 q = floor(c.rgb * levels + t * strength + 0.5) / levels;
      float a = step(vUv.y * 0.6 + (t + 0.5) * 0.4, reveal);
      gl_FragColor = vec4(clamp(q, 0.0, 1.0) * a, a);
    }
  `,
};
