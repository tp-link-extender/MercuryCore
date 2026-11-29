
attribute vec2 position;
attribute vec2 uvNorm;

uniform mat4 projectionMatrix;
uniform vec2 resolution;
uniform float u_time;
uniform vec3 u_colors[4];

varying vec3 v_color;

void main() {
  float time = u_time * 5e-6;
  vec2 noiseCoord = resolution * uvNorm * vec2(14e-5, 29e-5);

  // Tilt the plane towards the viewer
  float tilt = resolution.y / 2.0 * uvNorm.y;

  // Vertex noise, faded to zero at the edges and clamped to 0
  float noise = snoise(vec3(
    noiseCoord.x * 3.0 + time * 3.0,
    noiseCoord.y * 4.0,
    time * 10.0 + 5.0
  )) * 320.0;
  noise *= 1.0 - pow(abs(uvNorm.y), 2.0);
  noise = max(0.0, noise);

  vec3 pos = vec3(position.x, tilt + noise, position.y);

  // Blend each wave layer over the base colour
  v_color = u_colors[0];
  for (int i = 0; i < 3; i++) {
    float e = float(i + 1);
    vec2 freq = vec2(2.0 + e / 4.0, 3.0 + e / 4.0);

    float layer = smoothstep(
      0.1,
      0.63 + 0.07 * e,
      snoise(vec3(
        noiseCoord.x * freq.x + time * (6.5 + 0.3 * e),
        noiseCoord.y * freq.y,
        time * (11.0 + 0.3 * e) + 5.0 + 10.0 * e
      )) / 2.0 + 0.5
    );

    v_color = mix(v_color, u_colors[i + 1], pow(layer, 4.0));
  }

  gl_Position = projectionMatrix * vec4(pos, 1.0);
}
